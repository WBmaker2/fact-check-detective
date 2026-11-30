import { z } from 'zod';
import { appError } from './errors';

export const nicknameSchema = z
  .string()
  .trim()
  .min(2, '별명은 2글자 이상이어야 해요.')
  .max(10, '별명은 10글자까지 쓸 수 있어요.')
  .regex(/^[가-힣a-zA-Z0-9 ]+$/, '별명에는 한글, 영문, 숫자만 쓸 수 있어요.');

export const joinClassSchema = z.object({
  code: z.string().trim().min(4).max(12),
  nickname: nicknameSchema,
  consent: z.boolean(),
});

export const classroomCreateSchema = z.object({
  name: z.string().trim().min(2, '학급 이름은 2글자 이상이어야 해요.').max(30),
  grade: z.union([z.literal(4), z.literal(5), z.literal(6)]),
});

export const gradeSchema = z.union([z.literal(4), z.literal(5), z.literal(6)]);

export const errorTypeSchema = z.enum([
  'factual_error',
  'source_distortion',
  'missing_context',
  'false_causation',
  'fabricated_quote',
  'outdated_info',
  'selection_bias',
  'ai_hallucination',
]);

export const studentFlagSchema = z.object({
  claimId: z.string().trim().min(1).max(40),
  errorType: errorTypeSchema,
  sourceId: z.string().trim().min(1).max(40),
  quote: z.string().trim().min(1).max(260),
  verdict: z.string().trim().max(400),
});

export const caseStartSchema = z.object({
  caseId: z.string().trim().min(1).max(128),
});

export const caseSaveFlagsSchema = z.object({
  sessionId: z.string().trim().min(1).max(200),
  flags: z.array(studentFlagSchema).max(12),
});

export const caseHintSchema = z.object({
  sessionId: z.string().trim().min(1).max(200),
});

export const sessionIdSchema = z.object({
  sessionId: z.string().trim().min(1).max(200).regex(/^[A-Za-z0-9_-]+$/, '수사 기록 번호가 올바르지 않아요.'),
});

export const caseSubmitSchema = z.object({
  sessionId: z.string().trim().min(1).max(200),
  flags: z.array(studentFlagSchema).min(1, '의심 문장을 하나 이상 표시해 주세요.').max(12),
});

export const caseGenerateSchema = z.object({
  topic: z.string().trim().min(2, '주제를 2글자 이상 적어 주세요.').max(80),
  grade: gradeSchema,
  difficulty: z.enum(['trainee', 'investigator', 'ace']),
  errorTypes: z.array(errorTypeSchema).min(2, '오류 유형을 2가지 이상 골라 주세요.').max(4),
  sourceCount: z.union([z.literal(3), z.literal(4), z.literal(5)]),
});

export const caseIdSchema = z.object({
  caseId: z.string().trim().min(1).max(128),
});

export const casePublishSchema = z.object({
  caseId: z.string().trim().min(1).max(128),
  publish: z.boolean(),
});

export const caseCloneSchema = z.object({
  sourceCaseId: z.string().trim().min(1).max(128),
});

export function parseInput<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    throw appError('INVALID_INPUT', first?.message || undefined);
  }
  return result.data;
}
