# 팩트체크 수사대

가상의 신문 기사와 자료 더미를 뒤져, 기사에 심어진 오류를 찾아 근거를 붙여 판정하는 초등 미디어 리터러시 웹앱입니다.

**운영 배포:** https://teaching-lab-factcheck.web.app/
**dev 배포:** https://teaching-lab-factcheck-dev.web.app/
**운영 대시보드:** https://console.cloud.google.com/monitoring/dashboards/custom/8add42ed-e82f-4155-8dfe-706fea63ee7c?project=teaching-lab-wbmaker2

- 대상: 초등 4~6학년
- 수업: 40분, 사건 1개
- 스택: React 19 + TypeScript + Vite, Firebase Auth·Firestore·Hosting·Functions v2, Gemini 3.5 Flash-Lite (교사 BYOK)
- 기준 문서: [`DESIGN.md`](./DESIGN.md)
- 구현 계획: [`docs/IMPLEMENTATION-PLAN.md`](./docs/IMPLEMENTATION-PLAN.md)
- Phase 2 계획: [`docs/PHASE-2-PLAN.md`](./docs/PHASE-2-PLAN.md)
- Phase 3 계획: [`docs/PHASE-3-PLAN.md`](./docs/PHASE-3-PLAN.md)
- Phase 4 계획(파일럿 우선): [`docs/PHASE-4-PLAN.md`](./docs/PHASE-4-PLAN.md)
- 다음 구현 단계: [`docs/NEXT-STEPS.md`](./docs/NEXT-STEPS.md)
- 운영 모니터링: [`docs/OPERATIONS.md`](./docs/OPERATIONS.md)
- 학급 파일럿 키트: [`docs/PILOT-KIT.md`](./docs/PILOT-KIT.md)
- 업데이트 내역: [`docs/UPDATELOG.md`](./docs/UPDATELOG.md)

## 주요 기능

- 학생: 학급 코드 입장, 이어하기 코드, 기사·자료 읽기, 글자 크기·읽어주기·낱말 도우미, 의심 표시, 근거 인용, 힌트, 제출, 수사 보고서
- 교사: 학급 생성·수정·삭제, 기본 사건 4개, 내 Gemini API 키(BYOK) 연결, AI 사건 생성(주제/내 자료), PDF·DOCX·HWP·HWPX 텍스트 추출, 수정 에디터, 품질 검사, 공개, 대시보드, 파일럿 CSV, 교사 가이드, AI 사용량(호출·토큰), 자료 라이브러리, 파일 나누기
- 운영: 최고 관리자(마스터) 계정, 교사 Google 계정 허용 목록 등록·수정·삭제(`/admin/teachers`), 일일 운영 요약(`fcdOpsDaily`), 주간 운영 요약(`fcdOpsWeekly`), 15분 알림 점검(`fcdOpsAlertScan`), 관리자 운영 화면(`/admin/ops`), 학급 파일럿 리포트(`npm run pilot:report`), 교사 화면 AI 안정성·토큰 사용량·화면 오류·정리 상태

## 핵심 원칙

- 정답은 AI가 아니라 교사가 승인한 답안 키에 있습니다.
- AI 힌트는 정답 문장이나 오류 유형을 직접 말하지 않습니다.
- 학생은 자료의 문장을 **그대로** 인용해야 합니다.
- 모든 사건은 수업용 가상 사건이며, 실제 인물·단체·정치·종교·의료·폭력 소재를 쓰지 않습니다.
- 학급 순위는 보여주지 않습니다. 학생은 개인 성장, 교사는 학급의 오류 유형 약점을 봅니다.

## 티칭 랩과 같은 Firebase 프로젝트를 쓰는 방법

같은 프로젝트를 사용하지만 기존 앱과 충돌하지 않도록 자원을 분리했습니다.

| 자원 | 설정 |
|---|---|
| Firebase 프로젝트 | `teaching-lab-wbmaker2` / dev: `teaching-lab-wbmaker2-dev` |
| Firestore | `factcheck` 전용 데이터베이스 |
| Functions | `factcheck` 코드베이스, 함수 이름 `fcd*` |
| Hosting | `teaching-lab-factcheck` / dev: `teaching-lab-factcheck-dev` |
| Auth | 같은 프로젝트의 Google·익명 인증 |
| 교사 허용 목록 | 기존 `teacherAllowlist` 재사용 + `fcTeacherAllowlist` 보조 |
| AI 키 | 교사가 설정에서 연결하는 Gemini API 키(BYOK). 브라우저에만 저장하고 서버 시크릿을 쓰지 않는다 |

`firebase.json`의 Firestore 대상은 `factcheck` 데이터베이스만 가리킵니다. 따라서 `firebase deploy --only firestore`를 실행해도 티칭 랩의 기본 데이터베이스 규칙은 바뀌지 않습니다.

### 최초 1회 설정 (dev)

```bash
firebase firestore:databases:create factcheck \
  --location asia-northeast3 \
  --project teaching-lab-wbmaker2-dev

firebase hosting:sites:create teaching-lab-factcheck-dev \
  --project teaching-lab-wbmaker2-dev
```

운영도 같은 방식으로 `teaching-lab-wbmaker2` 프로젝트에 만듭니다.

### 배포 (요청이 있을 때만)

```bash
# dev
npm run deploy:dev

# 운영
npm run deploy:prod
```

두 배포 명령은 먼저 단위 테스트·타입 검사·Functions typecheck·빌드·파일 업로드 E2E를 실행합니다. 검증이 실패하면 배포가 멈춥니다. 빠르게 배포만 확인해야 할 때는 `firebase deploy`를 직접 실행하세요.

배포 전에 새 Hosting 도메인을 두 곳에 추가해야 합니다.

1. Firebase Authentication → Settings → Authorized domains (Google 로그인)
2. reCAPTCHA Enterprise 키의 허용 도메인 (App Check)

App Check가 켜진 운영 환경에서 도메인이 없으면 Functions 호출이 거절됩니다.

## 로컬 실행

```bash
npm install
npm --prefix functions install
```

에뮬레이터를 실행합니다.

```bash
# Java 21 필요
JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home \
  firebase emulators:start --only auth,firestore,functions \
  --project teaching-lab-wbmaker2-dev
```

다른 터미널에서 데모 데이터를 넣고 앱을 실행합니다.

```bash
node scripts/seed-emulator.mjs
npm run dev
```

- 앱: http://localhost:5190
- 에뮬레이터 UI: http://127.0.0.1:4000
- 데모 학급 코드: `TEST01`
- 데모 교사: `teacher@example.com` / `factcheck1234`
- 데모 관리자: `admin@example.com` / `factcheck1234` (시드에 `role: admin` 프로필 포함)
- `.env.local`에 `VITE_USE_EMULATORS=1`이 있어야 에뮬레이터에 연결됩니다. 관리자 로그인 버튼을 보려면 `VITE_DEV_ADMIN_EMAIL`·`VITE_DEV_ADMIN_PASSWORD`도 넣으세요.
- 에뮬레이터에서는 실제 Gemini 키 없이 모의 AI로 동작합니다. 운영·dev 배포에서는 교사가 **설정 → 내 Gemini API 키**에서 본인 키를 연결해야 AI 사건 생성이 동작합니다.
- 운영 최고 관리자(마스터) 계정은 `ketarou85@gmail.com`입니다. 관리자로 로그인하면 `/admin/teachers`에서 교사 Google 계정을 등록·수정·삭제할 수 있습니다.
- 추가 관리자가 필요하면 Functions 환경 변수 `ADMIN_EMAILS`에 쉼표로 구분해 등록합니다. 예: `ADMIN_EMAILS=ops@school.kr`
- `build:dev`·`build:prod`·배포 스크립트는 `VITE_USE_EMULATORS=0`을 강제하므로, 실수로 에뮬레이터 빌드가 배포되지 않습니다. 그래도 `.env.local`은 커밋하지 마세요.
- 로그인 화면의 `개발용 교사 로그인 (에뮬레이터)` 버튼은 dev + 에뮬레이터일 때만 보입니다.

## 테스트

```bash
npm test
npx tsc --noEmit
npm --prefix functions run typecheck
npm run build:dev
```

- 점수 계산, 인용문 정규화, 기본 사건 4개의 근거 검증 테스트가 포함되어 있습니다.
- PDF·DOCX·HWP·HWPX 텍스트 추출, 파일 형식·크기 검증, 개인정보 패턴 경고, 2,000자 절단, 파일 나누기 테스트가 포함되어 있습니다.
- 에뮬레이터 수동 점검: 학생 입장 → 주장 표시 → 자료 인용 → 힌트 → 제출 → 보고서, 교사 로그인 → 사건 생성 → 공개 → 학생 기록.
- 파일 업로드·학생 흐름 E2E: `npm run test:e2e`가 에뮬레이터와 Vite를 자동으로 띄우고, DOCX·PDF·HWPX·HWP 추출, 미리보기, Esc 닫기, 암호 PDF 오류, 2,000자 절단, 파일 나누기, 자료 라이브러리, 교사 Gemini 키 연결·확인·해제, 5명 학생 입장→인용→제출→보고서를 확인합니다. 마지막에는 5명 리허설 세션으로 `pilot-report.md`도 자동 생성합니다. 처음 한 번은 `npx playwright install chromium`으로 브라우저를 설치하세요. CI는 `.github/workflows/verify.yml`에서 실행됩니다.
- 배포 전 전체 검증: `npm run verify:release` (단위 테스트·타입 검사·Functions typecheck·build:dev·E2E).
- Firestore 규칙 확인: 학생은 `fcCaseAnswers`를 읽을 수 없고, `fcCaseSessions` 쓰기는 Functions만 가능합니다.
- 보존: 매일 03:00(KST)에 30일 지난 수사 기록과 90일 지난 AI 사용량을 자동 삭제합니다. 교사는 학생 기록 화면에서 개별 기록을 즉시 삭제할 수 있습니다.
- 운영 리포트: `npm run ops:report -- --project teaching-lab-wbmaker2 --days 7` (`gcloud auth application-default login` 필요)
- 파일럿 리포트: `npm run pilot:report -- --code <학급코드> --days 14 --out pilot-report.md` — 완료율, 소요 시간, recall·precision·evidence, quoteFound, AI 폴백을 성공 기준과 비교합니다.
- P1 알림 발화 테스트: `npm run ops:p1-test` — 일부러 실패하는 테스트용 업타임 체크와 임시 정책을 만들고 incident 발생을 확인한 뒤 자동 삭제합니다. Firebase CLI 로그인 계정 권한이 필요합니다.
- 관리자 교사 계정: 최고 관리자(마스터)와 추가 관리자만 `/admin/teachers`에서 교사 Google 계정 허용 목록을 조회·등록·수정·삭제합니다. 사용을 중지하거나 삭제해도 기존 학급·사건·수사 기록은 남습니다.
- 관리자 운영 화면: 관리자만 `/admin/ops`에서 최근 7일 일일 요약, 주간 요약, P3 fingerprint, 알림 이력을 봅니다.
- 파일 원본은 Firebase Storage에 저장하지 않습니다. PDF·DOCX·HWP·HWPX는 브라우저에서 텍스트만 추출하고, 교사 확인 뒤 `teacherSources`로 전송합니다. 자료 라이브러리에는 본문 텍스트만 저장됩니다.

## 폴더 구조

```
src/                 React 앱
  pages/             랜딩·입장·학생·교사·관리자 화면
  components/        사건 파일 UI, 교사 자료 파일 UI, 공통 UI
  lib/               Firebase, Functions, 오류, 포맷, PDF·DOCX·HWP·HWPX 텍스트 추출, 자료 나누기
shared/              클라이언트·서버 공용 계약, 채점, 기본 사건, 프롬프트
functions/           Firebase Functions v2
  src/case/          사건 시작·힌트·제출·생성·검수·공개
  src/classroom/     입장·교사 로그인·학급 생성
  src/ops/           일일·주간 운영 요약, 알림 점검
  src/maintenance/   보존 기간 정리
e2e/                 Playwright 파일 업로드 E2E
scripts/             에뮬레이터 시드, E2E 실행, 운영·파일럿 리포트
docs/                구현·운영·파일럿 계획, 업데이트 내역
```

## 결정 사항

- **4학년 포함:** 정식 모드. 자료 3개, 거짓 주장 2개, 쉬운 오류 유형 4가지.
- **교사 자료 업로드:** B 모드(교사 자료 → AI 기사)를 지원한다. PDF·DOCX·HWP·HWPX는 브라우저에서 텍스트만 추출하고 원본은 서버에 저장하지 않는다. 교사 확인 뒤 2,000자까지 `teacherSources`로 전송한다. HWPX는 ZIP+XML, HWP 5.0은 CFB 바이너리를 브라우저에서 읽는다.
- **자료 라이브러리:** 교사가 저장한 자료 카드는 본문 텍스트만 `fcTeacherSources`에 보관하며 본인만 읽고 쓸 수 있다. 학급을 삭제하면 함께 지운다.
- **스캔 PDF OCR:** 아직 넣지 않는다. 파일럿에서 스캔 PDF 수요가 확인되면 브라우저 OCR부터 검토한다. 지금은 텍스트가 없으면 직접 붙여넣기로 안내한다.
- **학급 순위:** 넣지 않는다. 개인 성장과 학급 오류 유형 약점을 보여준다.
- **AI 폴백:** 교사 Gemini 키가 없거나 실패하면 AI 사건 생성은 키 연결을 안내하고, 품질 검사는 규칙 검사로 진행합니다. 학생 제출 보고서는 항상 규칙 채점으로 끝까지 만들어진다.
- **BYOK:** Gemini API 키는 교사 브라우저에만 저장하고 AI 요청 때마다 서버로 전달한다. 서버·Firestore에 저장하지 않으며, 학생 기기에서는 키를 쓸 수 없어 학생 제출은 규칙 채점으로 처리한다.
- **운영 모니터링:** 앱 지표는 `fcAiEvents`·`fcAiUsage`·`fcClientErrors`·`fcOpsDaily`·`fcOpsWeekly`로 모은다. 관리자 운영 화면은 `/admin/ops`이고, 교사 계정 관리는 `/admin/teachers`이다. Cloud Monitoring 대시보드와 P1 알림은 콘솔에서 별도 설정한다. P3 fingerprint는 일일 요약과 관리자 화면에 표시한다.
