import { Link } from 'react-router-dom';
import { SiteShell } from '../../components/layout/SiteShell';
import { Icon } from '../../components/ui/Icon';
import { PaperCard } from '../../components/ui/PaperCard';
import { Tag } from '../../components/ui/Tag';

const FLOW = [
  ['5분', '사건 브리핑', '오늘의 사건과 오류 유형을 함께 읽어요.'],
  ['10분', '기사 읽기', '학생이 의심 가는 주장을 클릭해 표시해요.'],
  ['15분', '자료 대조', '자료의 문장을 그대로 인용하고 판정 노트를 써요.'],
  ['5분', '제출·보고서', '등급과 잡은·놓친·헛짚은 주장을 확인해요.'],
  ['5분', '함께 풀기', '많이 놓친 오류 유형을 함께 찾아봐요.'],
];

export function TeacherGuide() {
  return (
    <SiteShell>
      <div className="container guide-page">
        <header className="page-head">
          <div>
            <span className="eyebrow">TEACHER GUIDE</span>
            <h1>팩트체크 수사대 교사 가이드</h1>
            <p className="muted">처음 수업을 준비하는 선생님을 위한 1페이지 안내입니다.</p>
          </div>
          <div className="page-head__actions">
            <button type="button" className="btn btn--outline" onClick={() => window.print()}>
              <Icon name="file" width={17} height={17} /> 인쇄
            </button>
            <Link to="/teacher" className="btn btn--outline">
              <Icon name="arrow-left" width={17} height={17} /> 대시보드
            </Link>
          </div>
        </header>

        <PaperCard tint="manila" className="guide-hero">
          <Tag tone="stamp">40분 수업</Tag>
          <h2>정답을 알려주는 수업이 아니라, 근거를 찾는 수업입니다.</h2>
          <p>
            학생은 기사에서 의심 문장을 표시하고, 자료에서 정확한 문장을 인용해 판정합니다.
            AI는 답을 말하지 않고 읽기 전략만 힌트로 알려 줍니다.
          </p>
        </PaperCard>

        <section className="guide-section">
          <h2>1. 수업 전 준비</h2>
          <div className="guide-grid">
            <PaperCard className="guide-card">
              <span className="guide-num">01</span>
              <h3>학급 만들기</h3>
              <p>학년을 고르면 기본 사건 4개가 자동으로 배정됩니다. 학급 코드는 학생에게 칠판에 적어 주세요.</p>
            </PaperCard>
            <PaperCard className="guide-card">
              <span className="guide-num">02</span>
              <h3>사건 공개 확인</h3>
              <p>사건 파일에서 공개 상태를 확인합니다. AI가 만든 사건은 반드시 교사가 검토한 뒤 공개하세요.</p>
            </PaperCard>
            <PaperCard className="guide-card">
              <span className="guide-num">03</span>
              <h3>기기 준비</h3>
              <p>태블릿·PC·크롬북에서 접속할 수 있습니다. 공용 기기를 쓰면 학생의 이어하기 코드를 저장해 두세요.</p>
            </PaperCard>
          </div>
        </section>

        <section className="guide-section">
          <h2>2. 40분 수업 흐름</h2>
          <div className="guide-flow">
            {FLOW.map(([time, title, description]) => (
              <div key={title} className="guide-flow__row">
                <span className="guide-flow__time">{time}</span>
                <strong>{title}</strong>
                <p>{description}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="guide-section">
          <h2>3. 학생 입장</h2>
          <div className="guide-grid">
            <PaperCard className="guide-card">
              <h3>학급 코드 + 별명</h3>
              <p>학생은 구글 계정 없이 입장합니다. 별명은 같은 학급에서 중복될 수 없습니다.</p>
            </PaperCard>
            <PaperCard className="guide-card">
              <h3>이어하기 코드</h3>
              <p>입장 후 학생 홈에 8자리 코드가 보입니다. 기기를 바꾸거나 기록이 지워지면 이 코드로 복구합니다.</p>
            </PaperCard>
            <PaperCard className="guide-card">
              <h3>수사 수첩</h3>
              <p>표시한 주장은 서버에 자동 저장됩니다. 새로고침해도 이어서 할 수 있어요.</p>
            </PaperCard>
          </div>
        </section>

        <section className="guide-section">
          <h2>4. 교사 화면에서 보는 것</h2>
          <div className="guide-checklist">
            <p><Icon name="check" width={18} height={18} /> 완료율과 평균 점수</p>
            <p><Icon name="check" width={18} height={18} /> 우리 반이 자주 놓친 오류 유형</p>
            <p><Icon name="check" width={18} height={18} /> 도움이 필요할 수 있는 학생</p>
            <p><Icon name="check" width={18} height={18} /> 학생별 인용문·판정 노트·AI 평가</p>
          </div>
          <div className="rank-note">
            <Icon name="info" width={19} height={19} />
            <p><strong>학급 순위는 제공하지 않습니다.</strong> 등수 대신 개인 성장과 학급의 오류 유형 약점을 봅니다.</p>
          </div>
        </section>

        <section className="guide-section">
          <h2>5. AI 사건 만들기</h2>
          <ol className="guide-ordered">
            <li>사건 파일 → 사건 만들기에서 주제·학년·오류 유형을 고릅니다.</li>
            <li>AI 초안이 만들어지면 기사·자료·답안 키·품질 검사를 확인합니다.</li>
            <li>문장이나 답안이 어색하면 수정 에디터에서 고칩니다.</li>
            <li>검증과 품질 검사를 통과하면 승인하고 공개합니다.</li>
          </ol>
          <p className="tiny muted">AI가 만든 사건은 자동 공개되지 않습니다. 실제 인물·단체·민감 소재가 없는지 반드시 확인하세요.</p>
          <div className="guide-grid" style={{ marginTop: 14 }}>
            <PaperCard className="guide-card">
              <h3>PDF·DOCX·HWP·HWPX 자료로 만들기</h3>
              <p>
                내 자료로 만들기에서 PDF·DOCX·HWP·HWPX 파일을 고르면 브라우저가 텍스트만 추출합니다. 파일당 5MB, 최대 5개까지
                넣을 수 있어요.
              </p>
            </PaperCard>
            <PaperCard className="guide-card">
              <h3>추출한 텍스트 확인</h3>
              <p>
                미리보기에서 제목·발행처·날짜·본문을 고치고, 개인정보로 보이는 부분은 지운 뒤 자료 카드로 추가하세요.
                원본 파일은 서버에 저장되지 않습니다.
              </p>
            </PaperCard>
            <PaperCard className="guide-card">
              <h3>추출이 안 될 때</h3>
              <p>
                암호 PDF·스캔 PDF·손상된 DOCX는 읽지 못할 수 있어요. 이때는 “직접 붙여넣기”로 자료 본문을 넣으면
                그대로 수업을 만들 수 있습니다.
              </p>
            </PaperCard>
          </div>
        </section>

        <section className="guide-section">
          <h2>6. 개인정보와 문제 해결</h2>
          <div className="guide-grid">
            <PaperCard className="guide-card">
              <h3>저장하는 정보</h3>
              <p>별명, 익명 UID, 학급, 수사 기록만 저장합니다. 이메일·실명·전화번호는 받지 않습니다.</p>
            </PaperCard>
            <PaperCard className="guide-card">
              <h3>기록 삭제</h3>
              <p>학생 수사 기록은 개별 삭제할 수 있고, 30일이 지나면 자동 삭제됩니다. 학급 삭제는 설정에서 코드를 확인한 뒤 진행하세요.</p>
            </PaperCard>
            <PaperCard className="guide-card">
              <h3>입장이 안 될 때</h3>
              <p>학급 코드, 별명 중복, 네트워크를 확인합니다. 계속되면 학급 코드를 다시 발급하거나 새 학급을 만들어 주세요.</p>
            </PaperCard>
          </div>
        </section>

        <div className="guide-actions">
          <Link to="/teacher/cases" className="btn btn--primary btn-pulse">
            사건 파일 열기
            <Icon name="arrow-right" width={18} height={18} />
          </Link>
          <Link to="/teacher/settings" className="btn btn--outline">학급 설정</Link>
        </div>
      </div>
    </SiteShell>
  );
}
