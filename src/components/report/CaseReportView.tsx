import type { CaseReport } from '../../../shared/contracts/case';
import { Icon } from '../ui/Icon';
import { ErrorTypeBadge } from '../case/SourcePanel';
import { ScoreStamp } from './ScoreStamp';

export function CaseReportView({
  report,
  mode = 'student',
  coachNote,
}: {
  report: CaseReport;
  mode?: 'student' | 'teacher';
  coachNote?: string;
}) {
  return (
    <div className="report-view">
      <div className="report-hero">
        <ScoreStamp rank={report.rank} total={report.total} showScore={mode === 'teacher'} />
        <div className="report-hero__copy">
          <span className="eyebrow">{report.caseNumber} · INVESTIGATION REPORT</span>
          <h1>수사 보고서</h1>
          <p className="report-hero__summary">
            잡은 오류 <strong>{report.caught.length}</strong>개 · 놓친 오류 <strong>{report.missed.length}</strong>개 · 헛짚은 주장 <strong>{report.falseAlarms.length}</strong>개
          </p>
          <p className="muted">{coachNote ?? report.coachNote}</p>
        </div>
      </div>

      <section className="report-section">
        <div className="report-section__head">
          <h2><Icon name="check-circle" width={21} height={21} /> 잡은 오류</h2>
          <span className="tiny muted">근거를 붙여 판정한 주장</span>
        </div>
        {report.caught.length === 0 ? (
          <p className="empty-note">아직 잡은 오류가 없어요. 자료의 숫자와 날짜를 다시 비교해 보세요.</p>
        ) : (
          <div className="report-list">
            {report.caught.map((item) => (
              <article key={item.claimId} className="report-card report-card--caught">
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <ErrorTypeBadge type={item.errorType} />
                  {item.answerErrorType && item.answerErrorType !== item.errorType ? (
                    <span className="tiny muted">정답 유형: <ErrorTypeBadge type={item.answerErrorType} small /></span>
                  ) : null}
                  <span className="tag tag--teal">
                    {mode === 'teacher' ? `근거 ${item.evidenceScore}점` : '근거 확인'}
                  </span>
                </div>
                <h3>{item.claim}</h3>
                <blockquote>{item.sourceQuote}</blockquote>
                <div className="report-card__grid">
                  <div>
                    <span className="report-label">내 판정</span>
                    <p>{item.studentVerdict}</p>
                  </div>
                  <div>
                    <span className="report-label">자료가 말한 것</span>
                    <p>{item.explanation}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="report-section">
        <div className="report-section__head">
          <h2><Icon name="search" width={21} height={21} /> 놓친 오류</h2>
          <span className="tiny muted">정답 문장 대신 자료 위치를 알려 줘요</span>
        </div>
        {report.missed.length === 0 ? (
          <p className="empty-note">모든 거짓 주장을 찾았어요. 정말 꼼꼼한 수사관이네요!</p>
        ) : (
          <div className="report-list">
            {report.missed.map((item) => (
              <article key={item.claimId} className="report-card report-card--missed">
                <ErrorTypeBadge type={item.errorType ?? 'factual_error'} small />
                <h3>{item.claim}</h3>
                <p><Icon name="eye" width={16} height={16} /> {item.whereToLook}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="report-section">
        <div className="report-section__head">
          <h2><Icon name="flag" width={21} height={21} /> 헛짚은 주장</h2>
          <span className="tiny muted">사실이었던 주장</span>
        </div>
        {report.falseAlarms.length === 0 ? (
          <p className="empty-note">사실인 주장을 잘 구분했어요.</p>
        ) : (
          <div className="report-list">
            {report.falseAlarms.map((item) => (
              <article key={item.claimId} className="report-card report-card--alarm">
                <h3>{item.claim}</h3>
                <p>{item.whyItIsTrue}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      {report.nextCase ? (
        <section className="next-case-note">
          <Icon name="target" width={21} height={21} />
          <div>
            <strong>다음 수사 제안</strong>
            <p>{report.nextCase.reason}</p>
          </div>
          {report.nextCase.recommendedErrorType ? (
            <ErrorTypeBadge type={report.nextCase.recommendedErrorType} small />
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
