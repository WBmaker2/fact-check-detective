export type GradeBand = 4 | 5 | 6;
export type Difficulty = 'trainee' | 'investigator' | 'ace';
export type CaseStatus = 'draft' | 'review' | 'published' | 'archived';
export type SessionStatus = 'investigating' | 'report';
export type SourceType = 'notice' | 'survey' | 'interview' | 'dataset' | 'social' | 'article';
export type Reliability = 'primary' | 'secondary' | 'opinion';

export type ErrorType =
  | 'factual_error'
  | 'source_distortion'
  | 'missing_context'
  | 'false_causation'
  | 'fabricated_quote'
  | 'outdated_info'
  | 'selection_bias'
  | 'ai_hallucination';

export interface ErrorTypeMeta {
  code: ErrorType;
  label: string;
  short: string;
  icon: string;
  description: string;
}

export const ERROR_TYPES: ErrorTypeMeta[] = [
  {
    code: 'factual_error',
    label: '사실 오류',
    short: '숫자·날짜·이름이 달라요',
    icon: 'hash',
    description: '자료의 숫자, 날짜, 이름과 기사가 다르게 쓰였어요.',
  },
  {
    code: 'source_distortion',
    label: '출처 왜곡',
    short: '자료의 뜻을 비틀었어요',
    icon: 'quote',
    description: '자료가 말한 범위를 넓히거나 반대로 바꿔 썼어요.',
  },
  {
    code: 'missing_context',
    label: '맥락 누락',
    short: '중요한 조건을 빼먹었어요',
    icon: 'scissors',
    description: '사실이지만, 꼭 필요한 조건이나 예외를 빼먹었어요.',
  },
  {
    code: 'false_causation',
    label: '인과 오류',
    short: '함께 일어난 일을 원인이라 했어요',
    icon: 'link',
    description: '두 일이 함께 일어났다는 이유만으로 하나가 원인이라고 단정했어요.',
  },
  {
    code: 'fabricated_quote',
    label: '인용 조작',
    short: '하지 않은 말을 인용했어요',
    icon: 'megaphone',
    description: '자료에 없는 말을 인터뷰나 발언으로 인용했어요.',
  },
  {
    code: 'outdated_info',
    label: '오래된 정보',
    short: '지난 자료를 현재처럼 썼어요',
    icon: 'clock',
    description: '예전 조사 결과를 지금 일어난 일처럼 썼어요.',
  },
  {
    code: 'selection_bias',
    label: '표본 편향',
    short: '일부 의견을 전체처럼 썼어요',
    icon: 'chart',
    description: '적은 수의 응답만 골라 전체 의견인 것처럼 썼어요.',
  },
  {
    code: 'ai_hallucination',
    label: 'AI 환각',
    short: '없는 연구·기관을 만들었어요',
    icon: 'sparkle',
    description: '존재하지 않는 연구, 기관, 수치를 사실처럼 썼어요.',
  },
];

export const ERROR_TYPE_LABEL: Record<ErrorType, string> = Object.fromEntries(
  ERROR_TYPES.map((item) => [item.code, item.label]),
) as Record<ErrorType, string>;

export const GRADE_ERROR_TYPES: Record<GradeBand, ErrorType[]> = {
  4: ['factual_error', 'missing_context', 'fabricated_quote', 'false_causation'],
  5: ['factual_error', 'source_distortion', 'missing_context', 'false_causation', 'fabricated_quote'],
  6: [
    'factual_error',
    'source_distortion',
    'missing_context',
    'false_causation',
    'fabricated_quote',
    'outdated_info',
    'selection_bias',
    'ai_hallucination',
  ],
};

export function errorTypesForGrade(grade: GradeBand): ErrorTypeMeta[] {
  return ERROR_TYPES.filter((item) => GRADE_ERROR_TYPES[grade].includes(item.code));
}

export interface ArticleParagraph {
  id: string;
  text: string;
}

export interface Article {
  outlet: string;
  date: string;
  author: string;
  paragraphs: ArticleParagraph[];
}

export interface Claim {
  id: string;
  paragraphId: string;
  text: string;
}

export interface CaseSource {
  id: string;
  type: SourceType;
  title: string;
  publisher: string;
  date: string;
  reliability: Reliability;
  body: string;
  origin?: 'ai' | 'teacher';
}

export interface FactCase {
  id: string;
  caseNumber: string;
  classroomId: string;
  teacherId: string;
  title: string;
  subtitle: string;
  topic: string;
  gradeBand: GradeBand;
  difficulty: Difficulty;
  article: Article;
  claims: Claim[];
  sourceCount: number;
  /** 학생에게 공개되는 오류 개수. 정답 유형·문장은 공개하지 않는다. */
  errorCount?: number;
  estimatedMinutes: number;
  status: CaseStatus;
  fictional: true;
  promptVersion: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  publishedAt?: unknown;
}

export interface Evidence {
  sourceId: string;
  quote: string;
  acceptableQuotes: string[];
}

export interface AnswerClaim {
  claimId: string;
  isFalse: boolean;
  errorType: ErrorType | null;
  explanation: string;
  evidence: Evidence[];
}

export interface Hint {
  level: 1 | 2 | 3;
  text: string;
}

export interface CaseAnswerKey {
  caseId: string;
  claims: AnswerClaim[];
  hints: Hint[];
  quality: CaseQuality;
  promptVersion: string;
  approvedBy?: string | null;
  approvedAt?: unknown;
}

export interface QualityFlag {
  code: string;
  severity: 'fatal' | 'high' | 'medium' | 'low';
  message: string;
}

export interface CaseQuality {
  overall: number;
  scores: {
    grounding: number;
    clarity: number;
    curriculumFit: number;
    safety: number;
    readingLevel: number;
  };
  flags: QualityFlag[];
  suggestedEdits: string[];
  verdict: 'approve' | 'review' | 'reject';
  checkedAt?: string;
}

export interface StudentFlag {
  claimId: string;
  errorType: ErrorType;
  sourceId: string;
  quote: string;
  verdict: string;
}

export interface EvidenceCheck {
  quoteFound: boolean;
  relevance: number;
  evidenceScore: number;
  sourceCorrect: boolean;
}

export interface FlagEvaluation extends EvidenceCheck {
  claimId: string;
  isFalse: boolean;
  errorTypeCorrect: boolean;
  verdictScore: number;
  strengths: string[];
  improvements: string[];
}

export interface CaseEvaluation {
  flags: FlagEvaluation[];
  missedClaimIds: string[];
  falsePositiveClaimIds: string[];
  coachNote: string;
  engine: 'ai' | 'rules';
}

export interface CaseScores {
  recall: number;
  precision: number;
  evidence: number;
  classification: number;
  reasoning: number;
  total: number;
  rank: '견습 수사관' | '수사관' | '수석 수사관' | '명탐정';
}

export interface ReportCaught {
  claimId: string;
  claim: string;
  errorType: ErrorType;
  answerErrorType: ErrorType | null;
  studentVerdict: string;
  sourceQuote: string;
  explanation: string;
  evidenceScore: number;
}

export interface ReportMissed {
  claimId: string;
  claim: string;
  errorType: ErrorType | null;
  sourceId: string;
  whereToLook: string;
}

export interface ReportFalseAlarm {
  claimId: string;
  claim: string;
  whyItIsTrue: string;
}

export interface CaseReport {
  caseNumber: string;
  rank: CaseScores['rank'];
  total: number;
  caught: ReportCaught[];
  missed: ReportMissed[];
  falseAlarms: ReportFalseAlarm[];
  nextCase: {
    recommendedErrorType: ErrorType | null;
    reason: string;
  } | null;
  coachNote: string;
}

export interface CaseSession {
  id: string;
  caseId: string;
  classroomId: string;
  studentUid: string;
  studentLabel: string;
  status: SessionStatus;
  startedAt?: unknown;
  updatedAt?: unknown;
  submittedAt?: unknown;
  flags: StudentFlag[];
  hintsUsed: number;
  evaluation?: CaseEvaluation;
  scores?: CaseScores;
  report?: CaseReport;
  promptVersion: string;
}

export interface CaseMission {
  errorCount: number;
  claimCount: number;
  sourceCount: number;
  estimatedMinutes: number;
}

// ----- API contracts -----

export interface JoinClassRequest {
  code: string;
  nickname: string;
  consent: boolean;
}

export interface ClassroomInfo {
  id: string;
  name: string;
  code: string;
  grade: GradeBand;
  studentLabel?: string;
  memberCount?: number;
}

export interface JoinClassResponse {
  classroom: ClassroomInfo;
  studentLabel: string;
  alreadyJoined: boolean;
  rejoinCode?: string;
}

export interface IssueRejoinCodeResponse {
  code: string;
}

export interface RejoinWithCodeRequest {
  code: string;
}

export interface RejoinWithCodeResponse {
  token: string;
  studentLabel: string;
  classroom: ClassroomInfo;
}

export interface TeacherSignInResponse {
  profile: {
    uid: string;
    email: string;
    displayName: string;
    role: 'teacher' | 'admin';
    classroomId: string | null;
    classroomName: string | null;
  };
}

export interface ClassroomCreateRequest {
  name: string;
  grade: GradeBand;
}

export interface ClassroomCreateResponse {
  classroom: ClassroomInfo;
  created: boolean;
}

export interface ClassroomUpdateRequest {
  name: string;
  grade: GradeBand;
}

export interface ClassroomUpdateResponse {
  classroom: ClassroomInfo;
}

export interface DeleteClassroomRequest {
  confirmCode: string;
}

export interface DeleteClassroomResponse {
  deleted: boolean;
}

export interface CaseStartRequest {
  caseId: string;
}

export interface CaseStartResponse {
  sessionId: string;
  case: FactCase;
  sources: CaseSource[];
  mission: CaseMission;
  flags: StudentFlag[];
  hintsUsed: number;
  hintsRemaining: number;
  status: SessionStatus;
  alreadySubmitted: boolean;
}

export interface CaseSaveFlagsRequest {
  sessionId: string;
  flags: StudentFlag[];
}

export interface CaseSaveFlagsResponse {
  flags: StudentFlag[];
  savedAt: string;
}

export interface CaseHintRequest {
  sessionId: string;
}

export interface CaseHintResponse {
  hint: Hint;
  hintsRemaining: number;
}

export interface CaseSubmitRequest {
  sessionId: string;
  flags: StudentFlag[];
}

export interface CaseSubmitResponse {
  report: CaseReport;
  scores: CaseScores;
  evaluation: CaseEvaluation;
}

export interface TeacherSourceInput {
  type: SourceType;
  title: string;
  publisher: string;
  date: string;
  reliability: Reliability;
  body: string;
}

export interface CaseGenerateRequest {
  mode?: 'topic' | 'sources';
  topic: string;
  grade: GradeBand;
  difficulty: Difficulty;
  errorTypes: ErrorType[];
  sourceCount: 2 | 3 | 4 | 5;
  teacherSources?: TeacherSourceInput[];
  /** 교사 브라우저에만 저장된 Gemini API 키. 서버에 저장하지 않는다. */
  geminiApiKey?: string;
}

export interface CaseGenerateResponse {
  caseId: string;
  title: string;
  quality: CaseQuality;
}

export interface CaseQualityRequest {
  caseId: string;
  /** 교사 브라우저에만 저장된 Gemini API 키. 서버에 저장하지 않는다. */
  geminiApiKey?: string;
}

export interface CaseQualityResponse {
  quality: CaseQuality;
  /** 실제 Gemini 검수를 사용했는지. 키가 없거나 실패하면 false(규칙 검수). */
  aiUsed?: boolean;
}

export interface GeminiKeyCheckRequest {
  apiKey: string;
}

export interface GeminiKeyCheckResponse {
  ok: boolean;
  model: string;
}

export interface CaseReviewGetRequest {
  caseId: string;
}

export interface CaseReviewGetResponse {
  case: FactCase;
  sources: CaseSource[];
  answerKey: CaseAnswerKey;
}

export interface CaseUpdateRequest {
  caseId: string;
  case: {
    title: string;
    subtitle: string;
    topic: string;
    estimatedMinutes: number;
    article: Article;
    claims: Claim[];
  };
  sources: CaseSource[];
  answerKey: {
    claims: AnswerClaim[];
    hints: Hint[];
  };
}

export interface CaseUpdateResponse {
  case: FactCase;
  sources: CaseSource[];
  answerKey: CaseAnswerKey;
}

export interface CasePublishRequest {
  caseId: string;
  publish: boolean;
}

export interface CasePublishResponse {
  caseId: string;
  status: CaseStatus;
}

export interface CaseCloneRequest {
  sourceCaseId: string;
}

export interface CaseCloneResponse {
  caseId: string;
}

export interface DeleteSessionRequest {
  sessionId: string;
}

export interface DeleteSessionResponse {
  deleted: boolean;
}

export interface ClientErrorReportRequest {
  message: string;
  stack?: string;
  route: string;
  userAgent?: string;
  appVersion?: string;
}

export interface ClientErrorReportResponse {
  logged: boolean;
}

export interface AiHealthSummary {
  total: number;
  success: number;
  fallback: number;
  error: number;
  fallbackRate: number;
}

export interface UsageTokens {
  calls: number;
  promptTokens: number;
  completionTokens: number;
  reasoningTokens: number;
}

export interface UsageSummaryResponse {
  today: UsageTokens;
  month: UsageTokens;
  dailyLimit: number;
  aiHealth: AiHealthSummary;
  ops: {
    clientErrors7d: number;
    lastCleanupAt: string | null;
    cleanupStale: boolean;
  };
}
