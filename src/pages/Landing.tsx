import { Link } from 'react-router-dom';
import { SiteShell } from '../components/layout/SiteShell';
import { Icon } from '../components/ui/Icon';
import { PaperCard } from '../components/ui/PaperCard';
import { Stamp, Tag } from '../components/ui/Tag';

// 랜딩에는 공개해도 되는 예시 문장만 둔다. 기본 사건의 답안 키는 클라이언트 번들에 넣지 않는다.
const sample = {
  title: '푸른솔초, 채식 급식 전면 폐지 논란',
  subtitle: '학생 80%가 만족한다는 조사 결과도',
  outlet: '푸른솔뉴스',
  date: '2026-11-18',
  difficulty: '정식 수사관',
  sourceCount: 4,
  errorCount: 3,
  claim: '채식 급식을 전면 폐지했다.',
  source: '“채식 선택식은 기존 주 1회에서 월 1회로 축소한다. 채식 메뉴는 계속 운영한다.”',
};

export function Landing() {
  return (
    <SiteShell className="landing">
      <section className="hero">
        <div className="container hero__grid">
          <div className="hero__copy">
            <div className="hero__kicker">
              <Tag tone="stamp">수업용 가상 사건</Tag>
              <Tag tone="paper">4~6학년</Tag>
              <Tag tone="paper">40분 수업</Tag>
            </div>
            <h1>
              기사 속
              <br />
              <span className="hero__underline">거짓말</span>을 찾아라.
            </h1>
            <p className="hero__lead">
              가상의 신문 기사와 자료 더미를 뒤져, 기사에 심어진 오류를 찾아내는
              <br className="desktop-only" /> 초등 미디어 리터러시 수사 게임.
            </p>
            <div className="hero__actions">
              <Link to="/login" className="btn btn--primary btn--lg btn-pulse">
                우리 반 수사대 만들기
                <Icon name="arrow-right" width={19} height={19} />
              </Link>
              <Link to="/join" className="btn btn--outline btn--lg">
                학급 코드로 입장
              </Link>
            </div>
            <div className="hero__trust">
              <Icon name="lock" width={16} height={16} />
              <span>Gemini API 키는 창을 닫으면 자동 삭제 · 모든 사건은 교사가 검토한 가상 사건</span>
            </div>
          </div>

          <div className="hero__case" aria-label="사건 파일 예시">
            <div className="case-folder case-folder--hero">
              <span className="case-folder__tab">CASE FILE</span>
              <div className="case-folder__paper">
                <div className="case-file__top">
                  <span className="mono">CASE #003</span>
                  <Stamp>CONFIDENTIAL</Stamp>
                </div>
                <p className="case-file__outlet">
                  {sample.outlet} · {sample.date}
                </p>
                <h2>{sample.title}</h2>
                <p className="muted">{sample.subtitle}</p>
                <div className="case-file__claim">
                  <span className="claim-badge">주장</span>
                  <span className="claim-text">{sample.claim}</span>
                </div>
                <div className="case-file__source">
                  <span className="source-label">자료 1 · 공지문</span>
                  <p>{sample.source}</p>
                  <span className="source-stamp">근거 발견</span>
                </div>
                <div className="case-file__footer">
                  <Tag tone="teal">{sample.difficulty}</Tag>
                  <span className="tiny muted">자료 {sample.sourceCount}개 · 오류 {sample.errorCount}개</span>
                </div>
                <span className="paper-clip" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="fact-strip" aria-label="앱 구성">
        <div className="container fact-strip__inner">
          <div><strong>4개</strong><span>기본 사건</span></div>
          <div><strong>3~5개</strong><span>사건마다 자료</span></div>
          <div><strong>2~4개</strong><span>심어진 오류</span></div>
          <div><strong>3단계</strong><span>정답 없는 힌트</span></div>
        </div>
      </section>

      <section className="section container" id="how">
        <div className="section__head">
          <span className="eyebrow">HOW IT WORKS</span>
          <h2>탐정처럼 읽고, 근거로 말한다</h2>
          <p className="muted">정답을 외우는 활동이 아니라, 자료를 대조하고 판단하는 연습입니다.</p>
        </div>
        <div className="step-grid">
          <PaperCard className="step-card">
            <span className="step-card__num">01</span>
            <Icon name="search" width={30} height={30} />
            <h3>의심 문장 표시</h3>
            <p>기사에서 이상하다고 느낀 주장을 클릭하고, 오류 유형을 고릅니다.</p>
            <div className="mini-claim">
              <span>응답자의 80%가 만족했다.</span>
              <span className="mini-claim__mark">의심</span>
            </div>
          </PaperCard>
          <PaperCard className="step-card">
            <span className="step-card__num">02</span>
            <Icon name="quote" width={30} height={30} />
            <h3>자료에서 근거 찾기</h3>
            <p>자료의 문장을 그대로 골라 인용합니다. “자료에 따르면”이 시작입니다.</p>
            <div className="mini-source">
              <span className="source-label">자료 2 · 설문</span>
              <p>“만족도 문항은 없었다.”</p>
            </div>
          </PaperCard>
          <PaperCard className="step-card">
            <span className="step-card__num">03</span>
            <Icon name="stamp" width={30} height={30} />
            <h3>판정 보고서</h3>
            <p>잡은 오류, 놓친 오류, 헛짚은 주장을 확인하고 다음 사건을 고릅니다.</p>
            <div className="mini-report">
              <span className="stamp stamp--teal">수석 수사관</span>
              <span className="tiny muted">자료 비교 능력이 좋아요</span>
            </div>
          </PaperCard>
        </div>
      </section>

      <section className="section section--ink">
        <div className="container split">
          <div>
            <span className="eyebrow">NOT AN ANSWER MACHINE</span>
            <h2>AI는 정답을 말하지 않습니다</h2>
            <p>
              부엉 탐정은 “자료 1의 날짜를 확인해 봐”처럼 읽기 전략만 알려 줍니다.
              정답 문장과 오류 유형은 학생이 직접 찾습니다.
            </p>
            <ul className="check-list">
              <li><Icon name="check" width={18} height={18} /> 힌트는 3단계, 답은 숨김</li>
              <li><Icon name="check" width={18} height={18} /> 인용문이 자료에 실제로 있는지 서버가 확인</li>
              <li><Icon name="check" width={18} height={18} /> AI가 만든 사건은 교사 검토 후 공개</li>
            </ul>
          </div>
          <PaperCard tint="sun" className="owl-note">
            <div className="owl-note__bubble">
              <span className="eyebrow">부엉 탐정의 힌트</span>
              <p>“기사에 나온 숫자와 날짜를 자료와 하나씩 비교해 봐.”</p>
            </div>
            <div className="owl-note__foot">
              <Icon name="search" width={20} height={20} />
              <span>정답이 아니라, 찾는 방법을 알려 줘요.</span>
            </div>
          </PaperCard>
        </div>
      </section>

      <section className="section container">
        <div className="section__head">
          <span className="eyebrow">FOR TEACHERS</span>
          <h2>사건은 AI가 만들고, 공개는 교사가 합니다</h2>
          <p className="muted">
            주제만 고르면 기사·자료·답안 키 초안이 만들어집니다. 교사는 근거와 안전을 확인한 뒤 공개합니다.
          </p>
        </div>
        <div className="teacher-grid">
          <PaperCard className="teacher-feature">
            <div className="row row--between">
              <Tag tone="teal">사건 만들기</Tag>
              <Icon name="sparkle" width={22} height={22} />
            </div>
            <h3>주제 → AI 초안 → 교사 승인</h3>
            <p>급식, 축제, 환경처럼 교실 가까운 주제로 3분 안에 초안을 만듭니다.</p>
          </PaperCard>
          <PaperCard className="teacher-feature">
            <div className="row row--between">
              <Tag tone="teal">품질 검수</Tag>
              <Icon name="check-circle" width={22} height={22} />
            </div>
            <h3>근거가 자료에 있는지 먼저 확인</h3>
            <p>거짓 주장의 인용문이 자료 본문에 그대로 있는지 서버가 검사합니다.</p>
          </PaperCard>
          <PaperCard className="teacher-feature">
            <div className="row row--between">
              <Tag tone="teal">학급 리포트</Tag>
              <Icon name="chart" width={22} height={22} />
            </div>
            <h3>순위 대신 약점을 봅니다</h3>
            <p>우리 반이 자주 놓친 오류 유형과 도움이 필요한 학생을 보여 줍니다.</p>
          </PaperCard>
        </div>
        <div className="rank-note">
          <Icon name="info" width={19} height={19} />
          <p>
            <strong>학급 순위는 보여주지 않습니다.</strong> 등수 대신 내 성장과 우리 반의 오류 유형 약점을 봅니다.
            점수 경쟁보다 정확한 근거 찾기를 연습하기 위해서입니다.
          </p>
        </div>
      </section>

      <section className="section container">
        <PaperCard tint="manila" className="final-cta">
          <div>
            <span className="eyebrow">CASE FILE READY</span>
            <h2>오늘의 사건 파일이 도착했습니다.</h2>
            <p>학급 코드만 있으면 학생은 바로 입장할 수 있어요. 구글 계정은 필요 없습니다.</p>
          </div>
          <div className="final-cta__actions">
            <Link to="/join" className="btn btn--primary btn--lg btn-pulse">
              학생으로 입장
              <Icon name="arrow-right" width={19} height={19} />
            </Link>
            <Link to="/login" className="btn btn--outline btn--lg">
              교사로 시작
            </Link>
          </div>
        </PaperCard>
      </section>
    </SiteShell>
  );
}
