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

export const rejoinCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(6)
    .max(16)
    .regex(/^[A-Za-z0-9 -]+$/, '이어하기 코드를 다시 확인해 주세요.'),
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

export const classroomUpdateSchema = z.object({
  name: z.string().trim().min(2, '학급 이름은 2글자 이상이어야 해요.').max(30),
  grade: z.union([z.literal(4), z.literal(5), z.literal(6)]),
});

export const deleteClassroomSchema = z.object({
  confirmCode: z.string().trim().min(4).max(12).regex(/^[A-Za-z0-9]+$/),
});

export const teacherSourceSchema = z.object({
  type: z.enum(['notice', 'survey', 'interview', 'dataset', 'social', 'article']),
  title: z.string().trim().min(1).max(100),
  publisher: z.string().trim().min(1).max(80),
  date: z.string().trim().min(4).max(20),
  reliability: z.enum(['primary', 'secondary', 'opinion']),
  body: z.string().trim().min(40, '자료 본문은 40자 이상 적어 주세요.').max(2000, '자료 본문은 2,000자까지 넣을 수 있어요.'),
});

export const geminiApiKeySchema = z
  .string()
  .trim()
  .min(10, 'Gemini API 키를 다시 확인해 주세요.')
  .max(512, 'Gemini API 키가 너무 길어요.')
  .regex(/^\S+$/, 'Gemini API 키에는 공백이 들어갈 수 없어요.');

export const caseGenerateSchema = z.object({
  mode: z.enum(['topic', 'sources']).optional(),
  topic: z.string().trim().min(2, '주제를 2글자 이상 적어 주세요.').max(80),
  grade: gradeSchema,
  difficulty: z.enum(['trainee', 'investigator', 'ace']),
  errorTypes: z.array(errorTypeSchema).min(2, '오류 유형을 2가지 이상 골라 주세요.').max(4),
  sourceCount: z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  teacherSources: z.array(teacherSourceSchema).min(2, '자료를 2개 이상 넣어 주세요.').max(5).optional(),
  geminiApiKey: geminiApiKeySchema.optional(),
});

export const caseIdSchema = z.object({
  caseId: z.string().trim().min(1).max(128),
});

export const caseQualitySchema = z.object({
  caseId: z.string().trim().min(1).max(128),
  geminiApiKey: geminiApiKeySchema.optional(),
});

export const geminiKeyCheckSchema = z.object({
  apiKey: geminiApiKeySchema,
});

export const clientErrorSchema = z.object({
  message: z.string().trim().min(1).max(500),
  stack: z.string().trim().max(1500).optional(),
  route: z.string().trim().max(200),
  userAgent: z.string().trim().max(300).optional(),
  appVersion: z.string().trim().max(40).optional(),
});

export const sourceSchema = z.object({
  id: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/),
  type: z.enum(['notice', 'survey', 'interview', 'dataset', 'social', 'article']),
  title: z.string().trim().min(1).max(100),
  publisher: z.string().trim().min(1).max(80),
  date: z.string().trim().min(4).max(20),
  reliability: z.enum(['primary', 'secondary', 'opinion']),
  body: z.string().trim().min(30).max(2000),
  origin: z.enum(['ai', 'teacher']).optional(),
});

export const answerClaimSchema = z.object({
  claimId: z.string().trim().min(1).max(40),
  isFalse: z.boolean(),
  errorType: errorTypeSchema.nullable(),
  explanation: z.string().trim().min(10).max(500),
  evidence: z
    .array(
      z.object({
        sourceId: z.string().trim().min(1).max(40),
        quote: z.string().trim().min(10).max(220),
        acceptableQuotes: z.array(z.string().trim().min(2).max(220)).max(4),
      }),
    )
    .max(4),
});

export const caseUpdateSchema = z.object({
  caseId: z.string().trim().min(1).max(128),
  case: z.object({
    title: z.string().trim().min(2).max(100),
    subtitle: z.string().trim().max(140),
    topic: z.string().trim().min(2).max(80),
    estimatedMinutes: z.number().int().min(15).max(60),
    article: z.object({
      outlet: z.string().trim().min(1).max(40),
      date: z.string().trim().min(4).max(20),
      author: z.string().trim().min(1).max(40),
      paragraphs: z
        .array(z.object({ id: z.string().trim().min(1).max(20), text: z.string().trim().min(10).max(500) }))
        .min(4)
        .max(12),
    }),
    claims: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(20),
          paragraphId: z.string().trim().min(1).max(20),
          text: z.string().trim().min(5).max(220),
        }),
      )
      .min(4)
      .max(12),
  }),
  sources: z.array(sourceSchema).min(2).max(5),
  answerKey: z.object({
    claims: z.array(answerClaimSchema).min(4).max(12),
    hints: z
      .array(z.object({ level: z.union([z.literal(1), z.literal(2), z.literal(3)]), text: z.string().trim().min(5).max(200) }))
      .length(3),
  }),
});

export const casePublishSchema = z.object({
  caseId: z.string().trim().min(1).max(128),
  publish: z.boolean(),
});

export const caseCloneSchema = z.object({
  sourceCaseId: z.string().trim().min(1).max(128),
});

const teacherEmailSchema = z
  .string()
  .trim()
  .min(5, '구글 계정 이메일을 다시 확인해 주세요.')
  .max(120, '이메일은 120자까지 쓸 수 있어요.')
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, '구글 계정 이메일을 다시 확인해 주세요.');

const teacherNoteSchema = z.string().trim().max(100, '메모는 100자까지 쓸 수 있어요.');

export const adminTeacherCreateSchema = z.object({
  email: teacherEmailSchema,
  note: teacherNoteSchema.optional(),
  active: z.boolean().optional(),
});

export const adminTeacherUpdateSchema = z.object({
  email: teacherEmailSchema,
  nextEmail: teacherEmailSchema.optional(),
  note: teacherNoteSchema.optional(),
  active: z.boolean().optional(),
});

export const adminTeacherDeleteSchema = z.object({
  email: teacherEmailSchema,
});

export function parseInput<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    throw appError('INVALID_INPUT', first?.message || undefined);
  }
  return result.data;
}
