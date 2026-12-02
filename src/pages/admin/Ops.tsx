import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { SiteShell } from '../../components/layout/SiteShell';
import { AdminNav } from '../../components/admin/AdminNav';
import { Alert } from '../../components/ui/Alert';
import { Icon } from '../../components/ui/Icon';
import { LoadingScreen } from '../../components/ui/Loading';
import { PaperCard } from '../../components/ui/PaperCard';
import { Tag } from '../../components/ui/Tag';
import { useAuth } from '../../app/providers';
import { db } from '../../lib/firebase';
import { AppError, toAppError } from '../../lib/errors';
import { timeLabel } from '../../lib/profile';
import type {
  OpsAlertRecord,
  OpsDailySummary,
  OpsWeeklySummary,
} from '../../../shared/contracts/ops';

const DASHBOARD_URL =
  'https://console.cloud.google.com/monitoring/dashboards/custom/8add42ed-e82f-4155-8dfe-706fea63ee7c?project=teaching-lab-wbmaker2';
const LOGS_URL =
  'https://console.cloud.google.com/logs/query;query=resource.type%3D%22cloud_run_revision%22%20AND%20jsonPayload.fn%3D~%22fcd%22?project=teaching-lab-wbmaker2';
const RUNBOOK_URL =
  'https://github.com/WBmaker2/fact-check-detective/blob/main/docs/OPERATIONS.md';

function percent(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${value}%` : '-';
}

function usd(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `$${value.toFixed(2)}` : '-';
}

function number(value: number | null | undefined, digits = 0): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '-';
}

function budgetPercent(ratio: number | null | undefined): number {
  return typeof ratio === 'number' && Number.isFinite(ratio) ? Math.round(ratio * 100) : 0;
}

function dailyDateLabel(date: string): string {
  const parsed = new Date(`${date}T00:00:00+09:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  }).format(parsed);
}

function weekLabel(week: OpsWeeklySummary): string {
  return `${week.weekStart} ~ ${week.weekEnd}`;
}

function alertLevelTone(level: string): 'stamp' | 'sun' | 'paper' {
  if (level === 'P1') return 'stamp';
  if (level === 'P2') return 'sun';
  return 'paper';
}

export function AdminOps() {
  const { profile, signOutUser } = useAuth();
  const [daily, setDaily] = useState<OpsDailySummary[]>([]);
  const [weekly, setWeekly] = useState<OpsWeeklySummary[]>([]);
  const [alerts, setAlerts] = useState<OpsAlertRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [loadedAt, setLoadedAt] = useState<string>('');

  async function load() {
    setRefreshing(true);
    try {
      const [dailySnap, weeklySnap, alertSnap] = await Promise.all([
        getDocs(query(collection(db, 'fcOpsDaily'), orderBy('date', 'desc'), limit(7))),
        getDocs(query(collection(db, 'fcOpsWeekly'), orderBy('weekStart', 'desc'), limit(4))),
        getDocs(query(collection(db, 'fcOpsAlerts'), orderBy('lastSentAt', 'desc'), limit(20))),
      ]);
      setDaily(dailySnap.docs.map((doc) => ({ ...(doc.data() as OpsDailySummary), date: doc.id })));
      setWeekly(weeklySnap.docs.map((doc) => ({ ...(doc.data() as OpsWeeklySummary), weekStart: doc.id })));
      setAlerts(
        alertSnap.docs.map((doc) => ({
          ...(doc.data() as OpsAlertRecord),
          id: doc.id,
          key: typeof doc.data().key === 'string' ? doc.data().key : doc.id,
        })),
      );
      setLoadedAt(new Date().toISOString());
      setError(null);
    } catch (caught) {
      setError(toAppError(caught));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const latest = daily[0] ?? null;
  const latestWeek = weekly[0] ?? null;
  const summary = latest
    ? {
        started: latest.sessions?.started ?? 0,
        completed: latest.sessions?.completed ?? 0,
        completionRate: latest.sessions?.completionRate ?? 0,
        fallbackRate: latest.ai?.fallbackRate ?? 0,
        clientErrors: latest.clientErrors?.total ?? 0,
        p3: latest.clientErrors?.p3?.length ?? 0,
        budgetRatio: latest.budget?.ratio ?? 0,
        budgetCost: latest.budget?.costUsd ?? 0,
        cleanupStale: Boolean(latest.cleanup?.stale),
      }
    : null;

  const needsAttention = Boolean(
    summary &&
      (summary.fallbackRate >= 10 ||
        summary.budgetRatio >= 0.8 ||
        summary.cleanupStale ||
        summary.p3 > 0),
  );

  const p3Rows = useMemo(
    () =>
      daily.flatMap((day) =>
        (day.clientErrors?.p3 ?? []).map((item) => ({ ...item, date: day.date })),
      ),
    [daily],
  );

  if (loading) {
    return (
      <SiteShell>
        <LoadingScreen label="운영 기록을 열고 있어요" />
      </SiteShell>
    );
  }

  if (profile?.role !== 'admin') {
    return (
      <SiteShell>
        <div className="center-screen">
          <div className="stack center-text" style={{ maxWidth: 460, alignItems: 'center' }}>
            <h1>관리자만 볼 수 있어요</h1>
            <p className="muted">운영 화면은 관리자 계정으로만 열 수 있습니다.</p>
            <Link to="/teacher" className="btn btn--primary">교사 화면으로</Link>
            <button type="button" className="btn btn--ghost" onClick={() => void signOutUser()}>
              로그아웃
            </button>
          </div>
        </div>
      </SiteShell>
    );
  }

  return (
    <SiteShell>
      <div className="container ops-room">
        <header className="page-head">
          <div>
            <span className="eyebrow">OPS ROOM · ADMIN</span>
            <h1>운영 상태</h1>
            <p className="muted">
              일일·주간 요약과 알림 이력을 봅니다. 학생 이름과 판정 원문은 표시하지 않아요.
            </p>
          </div>
          <div className="page-head__actions">
            <button type="button" className="btn btn--outline" onClick={() => void load()} disabled={refreshing}>
              <Icon name="refresh" width={17} height={17} /> {refreshing ? '새로 읽는 중…' : '새로고침'}
            </button>
            <a href={DASHBOARD_URL} className="btn btn--outline" target="_blank" rel="noreferrer">
              <Icon name="chart" width={17} height={17} /> Cloud Monitoring
            </a>
            <a href={RUNBOOK_URL} className="btn btn--primary" target="_blank" rel="noreferrer">
              <Icon name="book" width={17} height={17} /> 운영 런북
            </a>
          </div>
        </header>

        <AdminNav />

        {error ? <Alert requestId={error.requestId}>{error.message}</Alert> : null}

        {!latest ? (
          <PaperCard tint="manila" className="ops-empty">
            <Tag tone="paper">첫 기록을 기다리는 중</Tag>
            <h2>아직 일일 운영 요약이 없어요</h2>
            <p className="muted">
              `fcdOpsDaily` 함수가 매일 04:10(KST)에 전날 기록을 만듭니다. 첫 요약이 생기면 이 화면에
              수업·AI·화면 오류·예산 상태가 나타납니다.
            </p>
            <a href={LOGS_URL} className="btn btn--sm btn--outline" target="_blank" rel="noreferrer">
              <Icon name="search" width={15} height={15} /> Cloud Logging에서 함수 로그 보기
            </a>
          </PaperCard>
        ) : (
          <>
            {needsAttention ? (
              <div className="ops-banner" role="status">
                <span className="ops-banner__icon"><Icon name="alert" width={20} height={20} /></span>
                <div>
                  <strong>확인이 필요한 항목이 있어요.</strong>
                  {summary && summary.fallbackRate >= 10 ? (
                    <p>AI 폴백·오류가 {percent(summary.fallbackRate)}예요. 모델·예산·게이트웨이를 확인하세요.</p>
                  ) : null}
                  {summary && summary.budgetRatio >= 0.8 ? (
                    <p>AI 월 예산이 {percent(budgetPercent(summary.budgetRatio))} 사용됐어요.</p>
                  ) : null}
                  {summary && summary.p3 > 0 ? (
                    <p>하루 50건을 넘은 화면 오류 fingerprint가 {summary.p3}개 있어요.</p>
                  ) : null}
                  {summary?.cleanupStale ? <p>데이터 정리 작업이 36시간 넘게 실행되지 않았어요.</p> : null}
                </div>
              </div>
            ) : null}

            <div className="stat-grid ops-stat-grid">
              <PaperCard className="stat-card">
                <span className="stat-card__icon"><Icon name="users" width={22} height={22} /></span>
                <span className="tiny muted">전날 시작 → 완료</span>
                <strong>{summary?.completed ?? 0}<small> / {summary?.started ?? 0}명</small></strong>
                <span className="tiny muted">완료율 {percent(summary?.completionRate)}</span>
              </PaperCard>
              <PaperCard className="stat-card">
                <span className="stat-card__icon"><Icon name="sparkle" width={22} height={22} /></span>
                <span className="tiny muted">AI 폴백·오류</span>
                <strong>{percent(summary?.fallbackRate)}</strong>
                <span className="tiny muted">목표 10% 이하</span>
              </PaperCard>
              <PaperCard className="stat-card">
                <span className="stat-card__icon"><Icon name="alert" width={22} height={22} /></span>
                <span className="tiny muted">화면 오류</span>
                <strong>{summary?.clientErrors ?? 0}<small>건</small></strong>
                <span className="tiny muted">P3 fingerprint {summary?.p3 ?? 0}개</span>
              </PaperCard>
              <PaperCard className="stat-card">
                <span className="stat-card__icon"><Icon name="hash" width={22} height={22} /></span>
                <span className="tiny muted">AI 월 예산</span>
                <strong>{usd(summary?.budgetCost)}</strong>
                <span className="tiny muted">{percent(budgetPercent(summary?.budgetRatio))} 사용</span>
              </PaperCard>
            </div>

            <div className="ops-room__meta">
              <span className="tiny muted">
                마지막 일일 요약: <strong>{dailyDateLabel(latest.date)}</strong> · {timeLabel(latest.generatedAt)}
              </span>
              <span className="tiny muted">
                불러온 시각: {loadedAt ? timeLabel(loadedAt) : '-'} · 최근 {daily.length}일
              </span>
            </div>

            <div className="ops-layout">
              <div className="ops-main">
                <PaperCard className="ops-panel">
                  <div className="row row--between">
                    <div>
                      <span className="eyebrow">DAILY LOG</span>
                      <h2>일일 운영 요약</h2>
                    </div>
                    <Tag tone="paper">관리자만</Tag>
                  </div>
                  <div className="ops-day-list">
                    {daily.length === 0 ? (
                      <p className="empty-note">아직 일일 요약이 없어요.</p>
                    ) : (
                      daily.map((day) => (
                        <article key={day.date} className={`ops-day${day.cleanup?.stale ? ' is-warning' : ''}`}>
                          <header className="ops-day__head">
                            <div>
                              <strong>{dailyDateLabel(day.date)}</strong>
                              <span className="tiny muted mono">{day.date}</span>
                            </div>
                            <div className="ops-day__tags">
                              {day.cleanup?.stale ? <Tag tone="stamp">정리 지연</Tag> : <Tag tone="teal">정리 정상</Tag>}
                              {(day.clientErrors?.p3?.length ?? 0) > 0 ? <Tag tone="sun">P3 {(day.clientErrors?.p3 ?? []).length}</Tag> : null}
                            </div>
                          </header>
                          <div className="ops-day__grid">
                            <div>
                              <span className="tiny muted">수업</span>
                              <strong>{day.sessions?.completed ?? 0} / {day.sessions?.started ?? 0}명</strong>
                              <small>완료율 {percent(day.sessions?.completionRate)} · 평균 {number(day.sessions?.averageDurationMinutes, 1)}분</small>
                            </div>
                            <div>
                              <span className="tiny muted">점수 평균</span>
                              <strong>recall {percent(day.sessions?.averages?.recall)} · precision {percent(day.sessions?.averages?.precision)}</strong>
                              <small>evidence {percent(day.sessions?.averages?.evidence)}</small>
                            </div>
                            <div>
                              <span className="tiny muted">AI</span>
                              <strong>폴백·오류 {percent(day.ai?.fallbackRate)}</strong>
                              <small>호출 {day.ai?.total ?? 0} · 성공 {day.ai?.success ?? 0} · 오류 {day.ai?.error ?? 0}</small>
                            </div>
                            <div>
                              <span className="tiny muted">예산</span>
                              <strong>{usd(day.budget?.costUsd)} / {usd(day.budget?.limitUsd)}</strong>
                              <small>{percent(budgetPercent(day.budget?.ratio))}</small>
                            </div>
                          </div>
                          {(day.clientErrors?.top?.length ?? 0) > 0 ? (
                            <div className="ops-day__errors">
                              <span className="tiny muted">상위 화면 오류</span>
                              <ul>
                                {(day.clientErrors?.top ?? []).slice(0, 3).map((item) => (
                                  <li key={item.fingerprint}>
                                    <span className="mono">{item.fingerprint}</span> · {item.count}건 · {item.route || '경로 없음'}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                          <footer className="ops-day__foot">
                            <span className="tiny muted">
                              정리: {day.cleanup?.lastRunAt ? timeLabel(day.cleanup.lastRunAt) : '기록 없음'}
                            </span>
                          </footer>
                        </article>
                      ))
                    )}
                  </div>
                </PaperCard>
              </div>

              <aside className="ops-side">
                <PaperCard className="ops-panel">
                  <span className="eyebrow">WEEKLY</span>
                  <h2>주간 요약</h2>
                  {latestWeek ? (
                    <div className="ops-week">
                      <p className="tiny muted">{weekLabel(latestWeek)}</p>
                      <div className="ops-week__grid">
                        <div><span className="tiny muted">수업</span><strong>{latestWeek.sessions?.completed ?? 0} / {latestWeek.sessions?.started ?? 0}명</strong></div>
                        <div><span className="tiny muted">AI 폴백</span><strong>{percent(latestWeek.ai?.fallbackRate)}</strong></div>
                        <div><span className="tiny muted">화면 오류</span><strong>{latestWeek.clientErrors?.total ?? 0}건</strong></div>
                        <div><span className="tiny muted">예산</span><strong>{percent(budgetPercent(latestWeek.budget?.ratio))}</strong></div>
                      </div>
                      {(latestWeek.clientErrors?.p3?.length ?? 0) > 0 ? (
                        <p className="tiny budget-warning">P3 fingerprint {latestWeek.clientErrors?.p3?.length}개가 주간 요약에 포함됐어요.</p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="empty-note">첫 주간 요약은 다음 월요일 04:20(KST)에 만들어져요.</p>
                  )}
                  {weekly.length > 1 ? (
                    <ul className="ops-week-list">
                      {weekly.slice(1).map((week) => (
                        <li key={week.weekStart}>
                          <span className="mono tiny">{week.weekStart}</span>
                          <span className="tiny muted">완료 {week.sessions?.completed ?? 0} · AI {percent(week.ai?.fallbackRate)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </PaperCard>

                <PaperCard className="ops-panel">
                  <span className="eyebrow">ALERTS</span>
                  <h2>최근 알림</h2>
                  {alerts.length === 0 ? (
                    <p className="empty-note">아직 보낸 알림이 없어요.</p>
                  ) : (
                    <ul className="ops-alert-list">
                      {alerts.map((alert) => (
                        <li key={alert.id ?? alert.key}>
                          <Tag tone={alertLevelTone(alert.level)}>{alert.level}</Tag>
                          <div>
                            <strong>{alert.title}</strong>
                            <p className="tiny muted">{timeLabel(alert.lastSentAt)}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <a href={LOGS_URL} className="btn btn--sm btn--outline" target="_blank" rel="noreferrer">
                    <Icon name="search" width={15} height={15} /> 로그에서 알림 찾기
                  </a>
                </PaperCard>

                <PaperCard tint="sun" className="ops-panel ops-runbook">
                  <span className="eyebrow">RUNBOOK</span>
                  <h2>장애 때 먼저 볼 것</h2>
                  <ol className="check-list check-list--tight">
                    <li>AI 폴백·오류 → 모델·예산·게이트웨이 확인</li>
                    <li>App Check 실패 → 도메인·reCAPTCHA 키 확인</li>
                    <li>제출 실패 → 함수 로그·규칙 채점 폴백 확인</li>
                    <li>개인정보 의심 → 사건 즉시 비공개·교사 알림</li>
                  </ol>
                  <a href={RUNBOOK_URL} className="btn btn--sm btn--outline" target="_blank" rel="noreferrer">
                    <Icon name="book" width={15} height={15} /> 전체 런북 보기
                  </a>
                </PaperCard>
              </aside>
            </div>

            {p3Rows.length > 0 ? (
              <PaperCard className="ops-panel ops-p3">
                <span className="eyebrow">P3 FINGERPRINTS</span>
                <h2>하루 50건을 넘은 화면 오류</h2>
                <p className="tiny muted">학생 이름·판정 원문은 없습니다. 재현 경로와 최근 배포를 확인하세요.</p>
                <div className="ops-table-wrap">
                  <table className="ops-table">
                    <thead>
                      <tr>
                        <th scope="col">날짜</th>
                        <th scope="col">fingerprint</th>
                        <th scope="col">건수</th>
                        <th scope="col">경로</th>
                      </tr>
                    </thead>
                    <tbody>
                      {p3Rows.map((row) => (
                        <tr key={`${row.date}-${row.fingerprint}`}>
                          <td className="mono">{row.date}</td>
                          <td className="mono">{row.fingerprint}</td>
                          <td>{row.count}건</td>
                          <td>{row.route || '경로 없음'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </PaperCard>
            ) : null}
          </>
        )}

        <div className="rank-note">
          <Icon name="info" width={19} height={19} />
          <p>
            <strong>이 화면은 운영자용입니다.</strong> 교사에게는 학급 단위 요약만 보여 주고, 학생 이름·판정 원문·개별 점수는
            표시하지 않습니다. P1 알림은 Cloud Monitoring에서, P2/P3는 앱 로그와 이 화면에서 확인해요.
          </p>
        </div>
      </div>
    </SiteShell>
  );
}
