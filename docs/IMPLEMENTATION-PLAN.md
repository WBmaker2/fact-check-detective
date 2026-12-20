# 팩트체크 수사대 구현 계획

> 2026-12-20 전환 메모: AI는 OpenCode DeepSeek 대신 교사가 브라우저에 연결하는 BYOK Gemini 3.5 Flash-Lite를 사용한다. 아래 OpenCode·Secret Manager·서버 예산 설명은 초기 구현 당시 기록이다. 현재 구조는 `README.md`와 `DESIGN.md`를 따른다.

| 항목 | 내용 |
|---|---|
| 문서 버전 | 1.0 |
| 작성일 | 2026-11-30 |
| 기준 문서 | `DESIGN.md` |
| 구현 범위 | MVP + 4학년 정식 모드 |
| Firebase | 티칭 랩과 같은 프로젝트 (`teaching-lab-wbmaker2`, dev: `teaching-lab-wbmaker2-dev`) |

---

## 1. 먼저 확정한 네 가지

### 1.1 4학년까지 포함한다

4학년을 "읽기 도우미만 있는 확장"이 아니라 **정식 플레이 모드**로 포함한다.

| 항목 | 4학년 | 5학년 | 6학년 |
|---|---|---|---|
| 자료 수 | 3개 | 4개 | 5개 |
| 거짓 주장 | 2개 | 3개 | 3~4개 |
| 참 주장 | 2~3개 | 2~3개 | 3개 |
| 사용 오류 유형 | 사실 오류, 맥락 누락, 인용 조작, 인과 오류 | + 출처 왜곡 | + 표본 편향, 오래된 정보, AI 환각 |
| 문장 길이 | 35자 안팎 | 40자 안팎 | 45자 안팎 |
| 화면 | 큰 글씨, 짧은 안내, 읽기 도우미 자리 | 기본 | 기본 |

- 학급을 만들 때 4·5·6학년 중 하나를 고른다.
- 기본 사건은 학년별로 넣는다. 4학년 사건 2개, 5학년 1개, 6학년 1개.
- 4학년에게 어려운 오류 유형을 섞지 않도록 서버가 학년별 허용 유형을 검사한다.
- TTS(읽어주기)는 Phase 2로 미룬다. 대신 4학년 화면에는 글자 크기 조절과 짧은 문장 카드를 먼저 넣는다.

### 1.2 티칭 랩과 같은 Firebase 프로젝트를 쓴다

같은 프로젝트를 쓰되, **데이터·함수·호스팅은 충돌하지 않게 분리**한다.

| 자원 | 선택 | 이유 |
|---|---|---|
| Firebase 프로젝트 | `teaching-lab-wbmaker2` (dev: `-dev`) | 요청 사항. Auth·Secret Manager·교사 허용 목록 재사용 |
| Hosting | 별도 사이트 `teaching-lab-factcheck` (dev: `-dev`) | 티칭 랩 도메인과 독립 배포 |
| Firestore | 별도 데이터베이스 `factcheck` | 규칙·인덱스 배포가 티칭 랩 기본 DB를 건드리지 않음 |
| Functions | 코드베이스 `factcheck`, 함수 이름 `fcd*` | 기존 `joinClass` 등과 이름 충돌 방지 |
| 교사 허용 목록 | 기존 `teacherAllowlist` 재사용 + `fcTeacherAllowlist` 보조 | 이미 승인된 교사가 바로 사용 |
| AI 키 | 기존 `OPENCODE_API_KEY` 시크릿 재사용 | 같은 프로젝트의 Secret Manager |
| App Check | 같은 프로젝트의 reCAPTCHA Enterprise 키 | 새 호스팅 도메인을 키에 추가해야 함 |

**중요:** 기본 Firestore 데이터베이스에 규칙을 배포하지 않는다. `firebase.json`의 Firestore 대상은 `factcheck` 데이터베이스만 가리킨다. 이렇게 해야 `firebase deploy --only firestore`가 티칭 랩 규칙을 덮어쓰지 않는다.

**배포 명령**

```bash
# 최초 1회: 전용 데이터베이스와 호스팅 사이트 만들기
firebase firestore:databases:create factcheck --location asia-northeast3 --project teaching-lab-wbmaker2-dev
firebase hosting:sites:create teaching-lab-factcheck-dev --project teaching-lab-wbmaker2-dev

# dev 배포 (functions 코드베이스만)
firebase deploy --only hosting,firestore,functions:factcheck --project teaching-lab-wbmaker2-dev
```

- `functions:factcheck`처럼 코드베이스를 지정해 기존 티칭 랩 함수를 건드리지 않는다.
- 운영 배포 전에는 dev에서 학생·교사 플로우를 모두 확인한다.
- 새 호스팅 도메인(`teaching-lab-factcheck-dev.web.app`)을 Firebase Authentication의 승인된 도메인과 reCAPTCHA Enterprise 키의 허용 도메인에 추가한다.

### 1.3 교사 자료 업로드 모드는 Phase 2에 넣는다

**추천: MVP 이후, 파일럿 1~2회를 마친 뒤 Phase 2에서 "B 모드"부터 넣는다.**

| 단계 | 모드 | 내용 | 넣는 시점 |
|---|---|---|---|
| MVP | A. 주제로 생성 | AI가 기사·자료·답안 키 초안 생성 → 교사 승인 | 지금 |
| Phase 2 | B. 교사 자료 + 기사 생성 | 교사가 자료 2~4개를 올리면 AI가 오류 기사를 만든다 | 파일럿 후 |
| Phase 3 | C. 교사 기사 + 답안 키 | 교사가 기사·자료를 올리면 AI가 오류와 답안 키를 찾는다 | B 모드 안정화 후 |

**이유**

1. 업로드 모드는 "자료에 없는 오류"가 생길 위험이 가장 큰 구간이다. 먼저 A 모드로 근거 검증·품질 검수 파이프라인을 안정화해야 한다.
2. 교사가 올린 자료에는 실제 인물·기관·민감 정보가 섞일 수 있다. 파일럿에서 교사가 어떤 자료를 올리는지 관찰한 뒤 안전 규칙을 구체화하는 편이 낫다.
3. B 모드가 C 모드보다 쉽다. 자료를 고정해 두고 기사만 생성하므로 근거 대조가 단순하다.
4. MVP에 업로드를 넣으면 파일 업로드·텍스트 추출·저작권·개인정보 안내까지 같이 만들어야 해서 핵심 수사 루프 검증이 늦어진다.

**MVP 준비만 해 둘 것**

- `caseGenerate` 요청 타입에 `mode: 'topic' | 'sources'`를 미리 넣어 둔다.
- 교사 화면에는 "자료 업로드 모드는 다음 단계에서 열려요" 안내만 넣는다.
- `caseSource`에 `origin: 'ai' | 'teacher'` 필드를 미리 둔다.

### 1.4 학급 순위는 보여주지 않는다

**추천: 학급 전체 등수·이름이 보이는 순위표는 만들지 않는다.**

대신 다음을 보여준다.

| 대상 | 보여주는 것 | 보여주지 않는 것 |
|---|---|---|
| 학생 | 내 등급, 잡은/놓친/헛짚은 주장, 지난 사건 대비 성장, 다음에 연습할 오류 유형 | 친구 이름, 등수, 반 평균과의 비교 |
| 교사 | 완료율, 평균 recall/precision, 자주 놓친 오류 유형, 도움 필요 학생(교사만) | 학생 이름이 붙은 순위표 |

**이유**

1. 순위는 "다 의심하기"나 찍기 같은 점수 전략을 부추긴다. 이 앱의 핵심은 정밀도와 근거 인용이다.
2. 30명 학급에서는 익명 순위도 사실상 특정된다. 이름을 숨겨도 관계가 상한다.
3. 순위 대신 "내 성장"과 "우리 반이 약한 오류 유형"을 보여주는 편이 다음 수업에 더 쓸모 있다.
4. 교사가 꼭 분포를 보고 싶다면, 10명 이상 제출 후 **이름 없는 점수 구간 분포**만 선택적으로 제공한다. (Phase 2 선택 기능)

---

## 2. MVP 기능 범위

### 2.1 학생

- 학급 코드 + 별명 + 동의로 입장 (익명 인증)
- 학급 학년에 맞는 공개 사건 목록
- 사건 브리핑 → 기사 읽기 → 의심 문장 표시 → 오류 유형 선택 → 자료 문장 인용 → 판정 노트
- 중간 저장(새로고침해도 이어서 하기)
- 힌트 3단계 (정답을 직접 말하지 않음)
- 제출 → 서버 채점 → 수사 보고서
- 사건 보관함, 개인 성장 표시

### 2.2 교사

- Google 로그인 (기존 교사 허용 목록 재사용)
- 학급 만들기 (학년 선택, 코드 발급)
- 기본 사건 4개 자동 배정
- AI로 새 사건 만들기 (A 모드)
- 사건 검토: 기사·자료·답안 키·품질 확인 → 공개/보관
- 학급 대시보드: 완료율, 오류 유형 약점, 최근 제출
- 학생 수사 기록 보기
- AI 사용량·설정

### 2.3 MVP에서 하지 않는 것

- 교사 자료 업로드 (Phase 2)
- 학급 순위표 (하지 않기로 결정)
- 학생 간 실시간 대결
- TTS
- 사건 공유 마켓
- 교사용 답안 키 전체 수정 에디터 (검토 화면에서 공개/보관/재생성만)

> 답안 키 전체 수정 에디터는 Phase 2다. MVP에서는 AI 초안을 검토하고 공개 여부를 정한다. 수정이 꼭 필요한 사건은 "다시 생성"으로 다시 만든다.

---

## 3. 화면과 라우트

```
/                       랜딩
/login                  교사 Google 로그인
/join                   학생 학급 코드 입장
/privacy                개인정보 안내

/student                학생 홈 (사건 목록)
/student/case/:caseId    수사 데스크
/student/report/:sessionId  수사 보고서
/student/archive        사건 보관함

/teacher                교사 대시보드 (학급 없으면 만들기)
/teacher/cases          사건 라이브러리
/teacher/cases/new      사건 만들기
/teacher/cases/:caseId  사건 검토
/teacher/sessions/:sessionId  학생 수사 기록
/teacher/settings       학급·AI 설정
```

### 3.1 수사 데스크 레이아웃

- 데스크톱: 기사(왼쪽) + 자료/수첩(오른쪽)
- 모바일: `기사 / 자료 / 수첩` 탭, 하단 고정 제출 버튼
- 주장은 클릭 가능한 밑줄 + `주장` 배지
- 자료 문장은 클릭하면 인용 후보로 추가
- 오류 유형은 색 + 아이콘 + 이름을 함께 표시

### 3.2 다음 단계 버튼

`수사대 입장`, `사건 열기`, `수사 시작`, `증거 제출`, `최종 제출`, `다음 사건`, `사건 만들기`, `승인하고 공개`에 `btn-pulse`를 적용한다.

---

## 4. 데이터 모델

### 4.1 Firestore `factcheck` 데이터베이스

```
fcUsers/{uid}
fcClassrooms/{classroomId}
fcClassrooms/{classroomId}/members/{uid}
fcCases/{caseId}
fcCases/{caseId}/sources/{sourceId}
fcCaseAnswers/{caseId}               ← Functions만
fcCaseSessions/{sessionId}           ← Functions만 생성·수정
fcAiUsage/{uid}_{YYYY-MM-DD}
fcAuditLogs/{logId}
fcTeacherAllowlist/{email}           ← 보조 허용 목록 (선택)
```

- 세션 ID는 `${uid}_${caseId}`로 고정해 중복 생성을 막는다.
- 기본 사건은 학급을 만들 때 `fcCases`·`fcCaseAnswers`에 복사한다.
- 학생은 `fcCases`와 `sources`만 직접 읽고, 세션은 Functions를 통해서만 만든다.

### 4.2 학년별 기본 사건

| 사건 | 학년 | 오류 유형 | 자료 |
|---|---|---|---|
| 도서관 대출 중단 소동 | 4 | 사실 오류, 인용 조작 | 3 |
| 별빛구 여름 축제 취소? | 4 | 사실 오류, 인용 조작 | 3 |
| 채식 급식 전면 폐지 논란 | 5 | 출처 왜곡, 사실 오류, 인과 오류 | 4 |
| 해오름시 재활용률 전국 1위 | 6 | 출처 왜곡, 오래된 정보, 인과 오류, 표본 편향 | 5 |

---

## 5. 서버 함수

| 함수 | 호출자 | 역할 |
|---|---|---|
| `fcdJoinClass` | 학생 | 학급 코드 확인, 프로필·멤버 생성 |
| `fcdTeacherSignIn` | 교사 | 허용 목록 확인, `fcUsers` 프로필 생성 |
| `fcdClassroomCreate` | 교사 | 학급 생성, 기본 사건 4개 배정 |
| `fcdCaseStart` | 학생 | 세션 생성/재개, 기사·자료 반환 |
| `fcdCaseSaveFlags` | 학생 | 수사 중 표시 중간 저장 |
| `fcdCaseHint` | 학생 | 저장된 3단계 힌트 반환 |
| `fcdCaseSubmit` | 학생 | 근거 검증, 채점, 리포트 생성 |
| `fcdCaseGenerate` | 교사 | A 모드 사건 생성 + 서버 근거 검증 |
| `fcdCaseQuality` | 교사 | 품질·안전 검수 |
| `fcdCaseReviewGet` | 교사 | 기사·자료·답안 키·품질 조회 |
| `fcdCasePublish` | 교사 | 공개/보관 |
| `fcdCaseClone` | 교사 | 내 학급으로 복제 |
| `fcdUsageSummary` | 교사 | AI 사용량 요약 |

- 모든 함수는 `asia-northeast3`.
- 함수 이름 앞에 `fcd`를 붙여 기존 프로젝트 함수와 충돌하지 않게 한다.
- AI 함수만 `OPENCODE_API_KEY` 시크릿을 선언한다.

### 5.1 채점 원칙

```
recall = 맞게 찾은 거짓 주장 / 전체 거짓 주장
precision = 맞게 찾은 거짓 주장 / 내가 표시한 주장
evidence = 맞게 찾은 주장의 인용 점수 평균
classification = 오류 유형을 맞힌 비율
reasoning = 판정 노트 루브릭
total = 0.35 recall + 0.20 precision + 0.20 evidence + 0.15 reasoning + 0.10 classification
```

- 인용은 자료 본문에 실제로 있는 문장이어야 한다. 공백·줄바꿈만 정규화한다.
- AI가 없거나 실패하면 규칙 기반 채점으로 폴백한다. 기본 사건은 AI 없이도 끝까지 플레이할 수 있다.
- 등급은 총점과 recall·precision 하한을 함께 본다. 오류를 절반만 찾거나 아무 주장이나 다 의심해도 최고 등급이 되지 않도록 `명탐정`은 recall 80·precision 70 이상, `수석 수사관`은 recall 50·precision 50 이상일 때만 준다.
- AI는 답안 키를 바꾸지 않는다. 관련성·설명 점수와 코치 문장만 보조한다.

---

## 6. AI 계층

```
브라우저 → Firebase Functions → OpenCode API → DeepSeek V4.1 Flash
```

- `OPENCODE_API_KEY`는 Secret Manager에만 둔다.
- `OPENCODE_MOCK=1`이거나 키가 없으면 목 AI가 기본 사건을 돌려준다.
- `caseGenerate`: 기사·자료·답안 키 초안 → 서버가 모든 인용문이 자료에 있는지 검사 → 저장.
- `caseQuality`: 근거 충실성·모호성·안전·학년 수준을 검사. 승인은 교사가 한다.
- `caseSubmit`: AI 관련성·설명 평가를 시도하고, 실패하면 규칙 채점으로 폴백.
- 실제 게이트웨이에서 추론 토큰이 출력 토큰을 모두 잠식하는 문제를 확인해, 생성·품질·평가는 `reasoning_effort: none`으로 호출한다. 근거 검증과 규칙 채점을 항상 함께 사용한다.
- 프롬프트는 `shared/prompts/*.md`에 두고 버전을 파일명에 남긴다.

---

## 7. 디자인

- 사건 파일·마닐라 폴더·돋보기·빨간 스탬프·수사 수첩.
- 색: `--manila #F2E3C6`, `--paper #FBF7EC`, `--ink #23201B`, `--teal #2C7A7B`, `--stamp #C94C4C`, `--sun #F6D365`.
- Jua + Pretendard + JetBrains Mono.
- 초등 교실에서 밝고 놀이처럼. 누아르·총기·범죄 연출 금지.
- WCAG AA, 44px 터치, 키보드 포커스, 색+아이콘+텍스트.
- `prefers-reduced-motion`에서 스탬프·돋보기 애니메이션 끔.
- 랜딩·교사 설정에 `업데이트 내역` 모달.

---

## 8. 구현 순서

### Phase 0 — 기반 (이번 작업)

- Vite + React 19 + TypeScript 프로젝트
- Firebase 연결 (같은 프로젝트, `factcheck` DB)
- 디자인 토큰, 공통 레이아웃, 라우터, 인증 가드
- 공유 계약·채점·텍스트 매칭·기본 사건 데이터
- Firestore 규칙·인덱스·Functions 코드베이스 설정

### Phase 1 — 코어 수사 (이번 작업)

- 학생 입장·홈·수사 데스크·보고서·보관함
- 주장 표시, 오류 유형, 자료 인용, 판정 노트
- 중간 저장, 힌트, 제출, 규칙 기반 채점
- 기본 사건 4개

### Phase 2 — 교사 운영 (이번 작업)

- 교사 로그인, 학급 만들기, 기본 사건 배정
- 사건 목록·검토·공개
- AI 사건 생성 + 품질 검수 + 목 AI 폴백
- 대시보드·학생 기록·사용량

### Phase 3 — 파일럿 준비 (다음 작업)

- 교사 자료 업로드 B 모드
- TTS, 글자 크기, 접근성 정밀 점검
- 프롬프트 회귀 테스트 확대
- 파일럿 관찰 지표

---

## 9. 테스트

### 단위 테스트

- 점수 계산 (recall, precision, evidence, classification, reasoning)
- 인용문 정규화·부분 문자열 검사
- 학년별 오류 유형 제한
- 답안 키 근거 검증
- 기본 사건 데이터 무결성

### 에뮬레이터 테스트

- `joinClass → caseStart → caseSaveFlags → caseHint × 3 → caseSubmit`
- `teacherSignIn → classroomCreate → caseGenerate → caseReviewGet → casePublish`
- 학생이 `fcCaseAnswers`를 읽지 못하는지
- 학생이 남의 세션을 읽지 못하는지

### 화면 테스트

- 360px / 768px / 1280px
- 키보드만으로 주장 표시 → 인용 → 제출
- 200% 확대
- `prefers-reduced-motion`

---

## 10. 배포·운영 체크리스트

- [ ] dev Firebase에 `factcheck` 데이터베이스 생성
- [ ] dev Hosting 사이트 생성
- [ ] `OPENCODE_API_KEY` 시크릿 확인 (기존 프로젝트 시크릿 재사용)
- [ ] 새 호스팅 도메인을 Firebase Auth 승인 도메인과 reCAPTCHA Enterprise 키에 추가
- [ ] Firestore 규칙·인덱스 배포 (factcheck DB만)
- [ ] Functions 코드베이스 `factcheck` 배포
- [ ] Hosting 배포
- [ ] 교사 허용 목록 확인
- [ ] 기본 사건 4개 공개 확인
- [ ] 학생 1명으로 전체 플로우 확인
- [ ] `docs/UPDATELOG.md`와 랜딩 업데이트 내역 갱신

> 배포는 사용자가 요청할 때 한다. 이번 작업은 로컬 구현·빌드·테스트까지다.
