import { SiteShell } from '../components/layout/SiteShell';
import { Icon } from '../components/ui/Icon';
import { PaperCard } from '../components/ui/PaperCard';

export function Privacy() {
  return (
    <SiteShell>
      <div className="container narrow">
        <PaperCard className="prose-card">
          <span className="eyebrow">PRIVACY & SAFETY</span>
          <h1>개인정보 수집·이용 안내</h1>
          <p className="muted">최종 업데이트: 2026-12-20</p>

          <h2>1. 학생</h2>
          <ul>
            <li>저장하는 정보: 별명, 익명 Firebase UID, 학급 ID, 수사 기록(표시한 주장·인용문·판정 노트·점수)</li>
            <li>저장하지 않는 정보: 실명, 이메일, 전화번호, 주민등록번호, 사진</li>
            <li>이용 목적: 수사 세션 복구, 수사 보고서 생성, 교사의 학급 지도</li>
            <li>보존 기간: 기본 30일 뒤 자동 삭제. 선생님은 학생 기록 화면에서 바로 삭제할 수 있습니다.</li>
          </ul>

          <h2>2. 교사</h2>
          <ul>
            <li>Google 계정 없이 Gemini API 키로 교사 계정을 만들고 학급을 운영합니다.</li>
            <li>교사 계정 연결을 위해 Gemini API 키의 단방향 해시만 저장하며, 키 원문은 서버에 저장하지 않습니다.</li>
            <li>같은 Gemini API 키로 다시 로그인하면 기존 학급과 사건을 이어갈 수 있습니다.</li>
          </ul>

          <h2>3. AI 처리</h2>
          <ul>
            <li>AI 요청은 Firebase Functions 서버를 거쳐 교사가 연결한 Gemini API 키로 전송됩니다.</li>
            <li>Gemini API 키는 교사의 현재 창에만 보관되고 창을 닫으면 지워지며, 서버나 데이터베이스에 보관하지 않습니다.</li>
            <li>학생 제출 보고서는 서버 규칙 기반 채점으로 만들고, AI는 교사의 사건 초안 생성·품질 검수에 사용합니다.</li>
            <li>학생 판정문에 실명·연락처를 쓰지 않도록 안내합니다.</li>
            <li>최종 공개와 판단은 교사가 하며, AI 사용량은 각 교사의 Google 계정에 청구됩니다.</li>
          </ul>

          <h2>4. 로그</h2>
          <p>
            Cloud Logging에는 요청 ID, 함수명, 소요 시간, 토큰 수, 오류 코드만 남깁니다.
            학생 판정 원문은 로그에 남기지 않습니다.
          </p>

          <h2>5. 문의</h2>
          <p>개인정보 삭제나 오류 신고는 학급을 만든 선생님께 문의해 주세요.</p>

          <div className="alert alert--sun" style={{ marginTop: 24 }}>
            <Icon name="info" width={19} height={19} />
            <div>이 앱의 모든 기사와 자료는 수업용 가상 사건입니다. 실제 인물·단체·정치·종교·의료 정보와 관련이 없습니다.</div>
          </div>
        </PaperCard>
      </div>
    </SiteShell>
  );
}
