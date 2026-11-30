export interface OpsAiMetrics {
  total: number;
  success: number;
  fallback: number;
  error: number;
  fallbackRate: number;
  byFeature?: Record<string, { total: number; success: number; fallback: number; error: number }>;
}

export interface OpsTopClientError {
  fingerprint: string;
  count: number;
  route: string;
  message: string;
}

export interface OpsClientErrorMetrics {
  total: number;
  top: OpsTopClientError[];
  p3?: OpsTopClientError[];
}

export interface OpsSessionMetrics {
  started: number;
  completed: number;
  completionRate: number;
  submitted: number;
  activeStudents: number;
  averageDurationMinutes: number | null;
  averages: {
    total: number | null;
    recall: number | null;
    precision: number | null;
    evidence: number | null;
    classification: number | null;
    reasoning: number | null;
  };
}

export interface OpsCleanupInfo {
  lastRunAt: string | null;
  hoursSince: number | null;
  stale: boolean;
}

export interface OpsBudgetInfo {
  month: string | null;
  costUsd: number;
  limitUsd: number;
  ratio: number;
}

export interface OpsDailySummary {
  date: string;
  sessions: OpsSessionMetrics;
  ai: OpsAiMetrics;
  clientErrors: OpsClientErrorMetrics;
  budget: OpsBudgetInfo;
  cleanup: OpsCleanupInfo;
  generatedAt?: unknown;
}

export interface OpsWeeklyDailyRow {
  date: string;
  sessions: Pick<OpsSessionMetrics, 'started' | 'completed' | 'completionRate' | 'submitted'>;
  ai: Pick<OpsAiMetrics, 'total' | 'fallback' | 'error' | 'fallbackRate'>;
  clientErrors: { total: number };
  budget: Pick<OpsBudgetInfo, 'costUsd' | 'ratio'>;
}

export interface OpsWeeklySummary {
  weekStart: string;
  weekEnd: string;
  days: number;
  sessions: OpsSessionMetrics;
  ai: OpsAiMetrics;
  clientErrors: OpsClientErrorMetrics;
  budget: OpsBudgetInfo;
  cleanup: OpsCleanupInfo;
  daily: OpsWeeklyDailyRow[];
  generatedAt?: unknown;
}

export type OpsAlertLevel = 'P1' | 'P2' | 'P3';

export interface OpsAlertRecord {
  id?: string;
  level: OpsAlertLevel;
  key: string;
  title: string;
  message: string;
  lastSentAt?: unknown;
}

/** 관리자 운영 화면에서 쓰는 하루 묶음. */
export interface OpsDashboardData {
  daily: OpsDailySummary[];
  weekly: OpsWeeklySummary[];
  alerts: OpsAlertRecord[];
  loadedAt: string;
}
