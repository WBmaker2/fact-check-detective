import { appError } from '../shared/errors';
import { recordAiUsage, usageFromResponse, type AiUsageContext } from '../shared/usage';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export const GEMINI_MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite';

const BASE_URL = (process.env.GEMINI_API_BASE_URL ?? 'https://generativelanguage.googleapis.com/v1beta').replace(
  /\/$/,
  '',
);

/** 에뮬레이터에서는 실제 키 없이도 흐름을 시험한다. 배포 환경에서는 항상 실제 Gemini를 호출한다. */
export function isMockMode(): boolean {
  return process.env.FUNCTIONS_EMULATOR === 'true' || process.env.GEMINI_MOCK === '1';
}

export function requireGeminiKey(apiKey: string | undefined, requestId: string): string {
  const key = apiKey?.trim() ?? '';
  if (!key) throw appError('AI_KEY_MISSING', undefined, requestId);
  return key;
}

interface CallOptions {
  apiKey: string;
  messages: ChatMessage[];
  sessionId: string;
  maxTokens?: number;
  requestId: string;
  jsonMode?: boolean;
  usageContext?: AiUsageContext;
  timeoutMs?: number;
  deadlineAt?: number;
}

interface GeminiErrorBody {
  error?: { status?: string; message?: string; details?: unknown };
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    finishReason?: string;
  }>;
  usageMetadata?: unknown;
}

function buildContents(messages: ChatMessage[]): {
  systemText: string;
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
} {
  const systemText = messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content)
    .join('\n\n')
    .trim();
  const contents = messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({
      role: message.role === 'assistant' ? ('model' as const) : ('user' as const),
      parts: [{ text: message.content }],
    }));
  return { systemText, contents };
}

function looksLikeInvalidKey(body: GeminiErrorBody): boolean {
  const text = `${body.error?.status ?? ''} ${body.error?.message ?? ''}`.toLowerCase();
  return text.includes('api_key_invalid') || text.includes('api key not valid') || text.includes('api key invalid');
}

async function readErrorBody(res: Response): Promise<GeminiErrorBody> {
  try {
    return (await res.json()) as GeminiErrorBody;
  } catch {
    return {};
  }
}

function responseText(json: GeminiResponse): string {
  const parts = json.candidates?.[0]?.content?.parts ?? [];
  return parts
    .filter((part) => typeof part.text === 'string' && part.thought !== true)
    .map((part) => part.text ?? '')
    .join('');
}

export async function callGemini({
  apiKey,
  messages,
  sessionId,
  maxTokens = 800,
  requestId,
  jsonMode = true,
  usageContext,
  timeoutMs = 45_000,
  deadlineAt,
}: CallOptions): Promise<{ text: string; usage?: unknown }> {
  if (!apiKey.trim()) throw appError('AI_KEY_MISSING', undefined, requestId);

  const { systemText, contents } = buildContents(messages);
  const body = {
    contents,
    ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
    generationConfig: {
      maxOutputTokens: maxTokens,
      ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const remaining = deadlineAt ? deadlineAt - Date.now() : undefined;
    if (remaining !== undefined && remaining < 1_000) {
      throw appError('AI_UNAVAILABLE', undefined, requestId);
    }
    const callTimeout = Math.max(1_000, Math.min(timeoutMs, remaining ?? timeoutMs, 45_000));
    let res: Response;
    try {
      res = await fetch(`${BASE_URL}/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`, {
        method: 'POST',
        headers: {
          'x-goog-api-key': apiKey,
          'Content-Type': 'application/json',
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
    if (res.status === 429) {
      throw appError(
        'AI_BUSY',
        'Gemini API 사용 한도에 도달했어요. 잠시 뒤 다시 시도해 주세요.',
        requestId,
      );
    }
    if (res.status === 401 || res.status === 403) {
      throw appError('AI_KEY_INVALID', undefined, requestId);
    }
    if (res.status === 400) {
      const errorBody = await readErrorBody(res);
      if (looksLikeInvalidKey(errorBody)) throw appError('AI_KEY_INVALID', undefined, requestId);
      throw appError('AI_UNAVAILABLE', 'Gemini 요청을 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.', requestId);
    }
    if (res.status === 404) {
      throw appError('AI_UNAVAILABLE', 'Gemini 모델을 찾을 수 없어요. 운영 담당자에게 알려 주세요.', requestId);
    }
    if (res.status >= 500 && attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      continue;
    }
    if (!res.ok) throw appError('AI_UNAVAILABLE', undefined, requestId);

    const json = (await res.json()) as GeminiResponse;

    if (usageContext) {
      try {
        await recordAiUsage({
          ...usageContext,
          usage: usageFromResponse(json.usageMetadata),
          model: GEMINI_MODEL,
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

    const content = responseText(json);
    if (content.trim() === '') {
      throw appError('AI_EMPTY', undefined, requestId);
    }
    return { text: content, usage: json.usageMetadata };
  }

  throw appError('AI_BUSY', undefined, requestId);
}

/** 교사가 입력한 Gemini 키로 아주 작은 요청을 보내 키와 모델 사용 가능 여부를 확인한다. */
export async function verifyGeminiKey(apiKey: string, requestId: string): Promise<string> {
  if (isMockMode()) return GEMINI_MODEL;
  await callGemini({
    apiKey,
    messages: [{ role: 'user', content: 'Reply with exactly OK.' }],
    sessionId: 'gemini-key-check',
    requestId,
    maxTokens: 128,
    jsonMode: false,
    timeoutMs: 20_000,
  });
  return GEMINI_MODEL;
}
