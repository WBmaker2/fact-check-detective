import { z } from 'zod';

export const generatedSourceSchema = z.object({
  id: z.string().min(1).max(20),
  type: z.enum(['notice', 'survey', 'interview', 'dataset', 'social', 'article']),
  title: z.string().min(1).max(80),
  publisher: z.string().min(1).max(60),
  date: z.string().min(4).max(20),
  reliability: z.enum(['primary', 'secondary', 'opinion']),
  body: z.string().min(40).max(900),
});

export const generatedAnswerClaimSchema = z.object({
  claimId: z.string().min(1).max(20),
  isFalse: z.boolean(),
  errorType: z
    .enum([
      'factual_error',
      'source_distortion',
      'missing_context',
      'false_causation',
      'fabricated_quote',
      'outdated_info',
      'selection_bias',
      'ai_hallucination',
    ])
    .nullable(),
  explanation: z.string().min(10).max(400),
  evidence: z
    .array(
      z.object({
        sourceId: z.string().min(1).max(20),
        quote: z.string().min(10).max(220),
        acceptableQuotes: z.array(z.string().min(2).max(220)).max(4),
      }),
    )
    .max(3),
});

export const generatedDraftSchema = z.object({
  case: z.object({
    title: z.string().min(2).max(100),
    subtitle: z.string().max(120),
    topic: z.string().min(2).max(80),
    article: z.object({
      outlet: z.string().min(1).max(40),
      date: z.string().min(4).max(20),
      author: z.string().min(1).max(40),
      paragraphs: z
        .array(z.object({ id: z.string().min(1).max(20), text: z.string().min(10).max(400) }))
        .min(4)
        .max(12),
    }),
    claims: z
      .array(
        z.object({
          id: z.string().min(1).max(20),
          paragraphId: z.string().min(1).max(20),
          text: z.string().min(5).max(200),
        }),
      )
      .min(4)
      .max(10),
    estimatedMinutes: z.number().int().min(15).max(50),
  }),
  sources: z.array(generatedSourceSchema).min(2).max(5),
  answerKey: z.object({
    claims: z.array(generatedAnswerClaimSchema).min(4).max(10),
    hints: z.array(z.object({ level: z.union([z.literal(1), z.literal(2), z.literal(3)]), text: z.string().min(5).max(160) })).length(3),
  }),
});

export type GeneratedDraft = z.infer<typeof generatedDraftSchema>;

/** 내 자료 모드에서는 교사 자료를 서버에 이미 저장하므로 AI가 자료를 다시 출력하지 않는다. */
export const generatedSourcesDraftSchema = generatedDraftSchema.omit({ sources: true });
export type GeneratedSourcesDraft = z.infer<typeof generatedSourcesDraftSchema>;

const qualityScoresSchema = z.object({
  grounding: z.number().min(0).max(100),
  clarity: z.number().min(0).max(100),
  curriculumFit: z.number().min(0).max(100),
  safety: z.number().min(0).max(100),
  readingLevel: z.number().min(0).max(100),
});

export const aiQualitySchema = z.object({
  overall: z.number().min(0).max(100),
  scores: qualityScoresSchema,
  flags: z
    .array(
      z.object({
        code: z.string().min(1).max(40),
        severity: z.enum(['fatal', 'high', 'medium', 'low']),
        message: z.string().min(2).max(200),
      }),
    )
    .max(10),
  suggestedEdits: z.array(z.string().min(2).max(200)).max(6),
  verdict: z.enum(['approve', 'review', 'reject']),
});

export const aiEvaluationSchema = z.object({
  flags: z
    .array(
      z.object({
        claimId: z.string().min(1).max(20),
        relevance: z.number().min(0).max(100),
        verdictScore: z.number().min(0).max(100),
        strengths: z.array(z.string().max(160)).max(2),
        improvements: z.array(z.string().max(160)).max(2),
      }),
    )
    .max(12),
  coachNote: z.string().min(5).max(240),
});

export type AiQuality = z.infer<typeof aiQualitySchema>;
export type AiEvaluation = z.infer<typeof aiEvaluationSchema>;
