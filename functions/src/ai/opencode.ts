import { appError } from '../shared/errors';
import { recordAiUsage, usageFromResponse, type AiUsageContext } from '../shared/usage';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export function isMockMode(): boolean {
  const key = process.env.OPENCODE_API_KEY;
  return process.env.OPENCODE_MOCK === '1' || !key || key.startsWith('EMULATOR_MOCK');
}

const BASE_URL = process.env.OPENCODE_BASE_URL ?? 'https://opencode.ai/inference/go';
const MODEL = process.env.OPENCODE_MODEL ?? 'deepseek-v4.1-flash';

interface CallOptions {
  messages: ChatMessage[];
  sessionId: string;
  effort?: 'none' | 'low' | 'high' | 'max';
  temperature?: number;
  maxTokens?: number;
  requestId: string;
  jsonMode?: boolean;
  usageContext?: AiUsageContext;
  timeoutMs?: number;
  deadlineAt?: number;
}

export async function callOpenCode({
  messages,
  sessionId,
  effort = 'low',
  temperature = 0.4,
  maxTokens = 800,
  requestId,
  jsonMode = true,
  usageContext,
  timeoutMs = 45_000,
  deadlineAt,
}: CallOptions): Promise<{ text: string; usage?: unknown }> {
  const body = {
    model: MODEL,
    messages,
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    temperature,
    max_tokens: maxTokens,
    reasoning_effort: effort,
  };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const remaining = deadlineAt ? deadlineAt - Date.now() : undefined;
    if (remaining !== undefined && remaining < 1_000) {
      throw appError('AI_UNAVAILABLE', undefined, requestId);
    }
    const callTimeout = Math.max(1_000, Math.min(timeoutMs, remaining ?? timeoutMs, 45_000));
    let res: Response;
    try {
      res = await fetch(`${BASE_URL}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.OPENCODE_API_KEY}`,
          'Content-Type': 'application/json',
          'User-Agent': process.env.OPENCODE_USER_AGENT ?? 'fact-check-detective/1.0',
          'x-opencode-session': sessionId,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(callTimeout),
      });
    } catch {
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }
      throw appError('AI_UNAVAILABLE', undefined, requestId);
    }

    if (res.status === 429 && attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      continue;
    }
    if (res.status === 429) throw appError('AI_BUSY', undefined, requestId);
    if (!res.ok) throw appError('AI_UNAVAILABLE', undefined, requestId);

    const json = (await res.json()) as {
      choices?: { message?: { content?: unknown }; finish_reason?: string }[];
      usage?: unknown;
    };

    if (usageContext) {
      try {
        await recordAiUsage({
          ...usageContext,
          usage: usageFromResponse(json.usage),
          model: MODEL,
          sessionId,
        });
      } catch (error) {
        console.log(
          JSON.stringify({
            severity: 'WARNING',
            fn: 'aiUsage',
            code: 'USAGE_RECORD_FAILED',
            message: error instanceof Error ? error.message : 'unknown',
          }),
        );
      }
    }

    const content = json.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim() === '') {
      throw appError('AI_EMPTY', undefined, requestId);
    }
    return { text: content, usage: json.usage };
  }

  throw appError('AI_BUSY', undefined, requestId);
}
