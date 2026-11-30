import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebase';

export type AiEventOutcome = 'success' | 'fallback' | 'error';

export interface AiEventInput {
  uid: string;
  classroomId?: string;
  feature: string;
  outcome: AiEventOutcome;
  code?: string;
  durationMs?: number;
  model?: string;
}

/**
 * AI 기능의 성공·폴백·오류만 기록한다.
 * 프롬프트 원문, 학생 판정문, API 키는 절대 저장하지 않는다.
 */
export async function recordAiEvent(input: AiEventInput): Promise<void> {
  try {
    await db.collection('fcAiEvents').add({
      uid: input.uid,
      classroomId: input.classroomId ?? null,
      feature: input.feature,
      outcome: input.outcome,
      code: input.code ?? null,
      durationMs: input.durationMs ?? null,
      model: input.model ?? process.env.OPENCODE_MODEL ?? 'deepseek-v4.1-flash',
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    });
  } catch (error) {
    console.log(
      JSON.stringify({
        severity: 'WARNING',
        fn: 'recordAiEvent',
        code: 'AI_EVENT_WRITE_FAILED',
        message: error instanceof Error ? error.message : 'unknown',
      }),
    );
  }
}
