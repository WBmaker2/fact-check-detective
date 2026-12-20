# 팩트체크 수사대 운영 모니터링

| 항목 | 내용 |
|---|---|
| 문서 버전 | 1.0 |
| 작성일 | 2026-11-30 |
| 대상 | 운영 담당자·교사 지원 담당자 |
| 관련 계획 | `docs/PHASE-3-PLAN.md` 3장 |
| 배포 전제 | 티칭 랩과 같은 Firebase 프로젝트, `factcheck` DB·Hosting·Functions 코드베이스 |

이 문서는 파일럿과 운영 중 장애·AI 폴백·토큰 사용량·개인정보 위험을 빨리 발견하고 대응하기 위한 절차입니다.

---

## 1. 자동으로 수집되는 것

| 자산 | 위치 | 내용 |
|---|---|---|
| AI 이벤트 | `fcAiEvents` | 성공·폴백·오류, 기능, 소요 시간 |
| AI 사용량 | `fcAiUsage` | 교사별 일별 호출·토큰 (비용 미저장) |
| 클라이언트 오류 | `fcClientErrors` | 화면 오류 fingerprint·경로 (개인정보 마스킹) |
| 감사 로그 | `fcAuditLogs` | 학급 삭제, 정리 작업 등 |
| 일일 운영 요약 | `fcOpsDaily/{YYYY-MM-DD}` | 세션·AI·토큰·오류·정리 요약, P3 fingerprint |
| 주간 운영 요약 | `fcOpsWeekly/{weekStart}` | 최근 7일 세션·AI·토큰·오류·일별 추이 |
| 알림 중복 억제 | `fcOpsAlerts/{key}` | 마지막 알림 시각 |

새 Functions:

| 함수 | 실행 | 역할 |
|---|---|---|
| `fcdOpsDaily` | 매일 04:10 KST | 전날 00:00~24:00(KST) 지표를 `fcOpsDaily`에 저장하고 P3 fingerprint를 로그로 남김 |
| `fcdOpsWeekly` | 매주 월요일 04:20 KST | 최근 7일 지표를 `fcOpsWeekly`에 저장 |
| `fcdOpsAlertScan` | 15분마다 | AI 폴백·클라이언트 오류·정리 지연을 확인하고 로그/Slack 알림 |

> `fcdOpsDaily`는 자정 직후가 아니라 04:10에 전날 데이터를 정리합니다. 날짜 문서는 `Asia/Seoul` 기준입니다. 같은 날짜 문서를 다시 실행하면 최신 값으로 덮어씁니다.
> 계획 문서의 `fcSystem/opsDaily/{YYYY-MM-DD}` 표기는 Firestore 경로 규칙상 그대로 쓸 수 없어, 실제 구현은 최상위 `fcOpsDaily/{YYYY-MM-DD}`와 `fcOpsAlerts/{key}`를 사용합니다. 둘 다 관리자만 읽을 수 있습니다.

### 운영자 CLI

```bash
gcloud auth application-default login
npm run ops:report -- --project teaching-lab-wbmaker2 --days 7
```

- `--json`을 붙이면 일일·주간 원본 JSON을 함께 출력합니다.
- `GCLOUD_PROJECT` 대신 `--project`를 쓰는 것을 권장합니다.
- `factcheck` 데이터베이스를 읽습니다. 다른 DB를 쓰면 `FIRESTORE_DATABASE_ID`를 지정하세요.

### 관리자 화면

최고 관리자(마스터) 계정은 `ketarou85@gmail.com`입니다. 관리자로 로그인하면 상단 메뉴에 **교사 관리**와 **운영**이 생깁니다.

- `/admin/teachers`: 교사 Google 계정 허용 목록 조회·등록·수정·삭제
  - 이메일, 메모(이름·학교), 사용 상태를 관리합니다.
  - 사용 중지·삭제 시 해당 교사의 프로필도 비활성화되어 화면 접근이 막힙니다.
  - 기존 학급·사건·학생 수사 기록은 삭제되지 않습니다.
  - 최고 관리자·추가 관리자 계정은 이 화면에서 수정·삭제할 수 없습니다.
- `/admin/ops`: 최근 7일 `fcOpsDaily` 요약, 최근 4주 `fcOpsWeekly`, 최근 알림 `fcOpsAlerts`, 하루 50건을 넘은 P3 fingerprint, Cloud Monitoring·Cloud Logging·런북 링크

교사 허용 목록 변경은 서버 함수만 수행하고 `fcAuditLogs`에 감사 기록을 남깁니다. 화면에는 학생 이름·판정 원문·개별 점수를 표시하지 않습니다. Firestore 규칙상 관리자만 읽을 수 있고, 교사·학생은 접근할 수 없습니다. 교사 화면에는 학급 단위 요약만 보입니다.

---

## 1.1 이 프로젝트에 설정된 자산 (2026-11-30)

| 자산 | 이름·링크 | 상태 |
|---|---|---|
| 커스텀 대시보드 | [FactCheck Ops](https://console.cloud.google.com/monitoring/dashboards/custom/8add42ed-e82f-4155-8dfe-706fea63ee7c?project=teaching-lab-wbmaker2) | Functions·Firestore·App Check·Hosting 차트 8개 |
| P1 Functions 5xx | `projects/teaching-lab-wbmaker2/alertPolicies/12481896454270900120` | 10분 5xx 비율 > 10% |
| P1 Hosting 업타임 | `projects/teaching-lab-wbmaker2/alertPolicies/15966073588705755265` | `FactCheck Hosting prod` 업타임 실패 5분 |
| P1 App Check | `projects/teaching-lab-wbmaker2/alertPolicies/15966073588705759036` | 15분 INVALID 비율 > 20% |
| 업타임 체크 | `FactCheck Hosting prod` (`factcheck-hosting-prod-7oVp3AeDwAw`) | 5분 간격, 3개 리전 |
| 알림 채널 | `FactCheck Ops Email` → `ketarou85@gmail.com` | 세 P1 정책에 연결됨 |
| 관리자 화면 | `/admin/teachers` (교사 계정), `/admin/ops` (운영) | 교사 허용 목록 CRUD, 최근 7일 일일·주간 요약, P3, 알림 이력 |
| 설정 원본 | `ops/cloud-monitoring/dashboard.json`, `ops/cloud-monitoring/policies/*.json` | 재적용·검토용 |

- Firebase Hosting은 Cloud Monitoring에 5xx 비율 지표를 제공하지 않습니다. 그래서 계획의 “Hosting 5xx 2%” 대신 **운영 URL 업타임 체크**를 P1로 두었습니다. 대시보드의 Hosting 차트는 제공되는 전송량·저장공간 지표입니다.
- App Check·5xx 차트는 해당 트래픽이 발생하기 전까지 비어 있을 수 있습니다. 정책은 사용 설정된 상태입니다.
- 실제 P1 알림 발화·이메일 수신 테스트는 2026-12-01 완료했습니다. 테스트용 정책·업타임 체크는 삭제했습니다.

---

## 2. SLO

| SLO | 목표 | 측정 방법 |
|---|---|---|
| Hosting 가용성 | 99.5% | Cloud Monitoring Hosting/HTTPS 지표 |
| 학생 입장 성공률 | 99% | `fcdJoinClass` 성공/오류 로그 |
| 사건 시작 성공률 | 99% | `fcdCaseStart` 성공/오류 로그 |
| 제출 성공률 | 98% | `fcdCaseSubmit` 성공/오류 로그 |
| 제출 p95 지연 | 규칙 채점 5초 | 함수 로그의 `durationMs` |
| AI 폴백·오류 | 10% 이하 | `fcAiEvents` 최근 7일 |
| 치명 안전 사고 | 0건 | 교사 신고·품질 검수 |
| 정리 작업 | 매일 1회 | `fcAuditLogs`의 `cleanupExpired` |

앱 자체 알림은 AI 폴백 20%, 클라이언트 오류 5분 20건, 정리 36시간 지연을 기준으로 합니다. SLO의 10%는 교사 화면과 일일 리포트에서 추세를 보는 목표치입니다. AI 비용은 각 교사의 Gemini 계정에 청구되므로 서버 예산 알림은 없습니다.

---

## 3. Cloud Monitoring 대시보드

Firebase 배포만으로는 Cloud Monitoring 대시보드·P1 알림 정책이 자동 생성되지 않습니다. 아래를 콘솔에서 한 번 설정합니다.

### 3.1 대시보드에 넣을 지표

1. **Cloud Run / Functions (factcheck)**
   - 요청 수, 5xx 오류율, p50/p95/p99 지연
   - 필터: `service_name`이 `fcd`로 시작하는 Cloud Run 서비스
2. **Hosting**
   - 요청 수, 5xx 비율, 캐시 적중률
3. **Firestore**
   - 읽기/쓰기 수, 오류율, 지연
4. **Firebase Auth**
   - 로그인 성공/실패
5. **App Check**
   - 검증 실패 수 (`firebaseappcheck` 지표)
6. **Cloud Scheduler**
   - `fcdCleanupExpired`, `fcdOpsDaily`, `fcdOpsAlertScan` 실행 성공/실패

> Functions v2는 Cloud Run 서비스로 보입니다. `fcd` 접두사로 필터링하면 티칭 랩 함수와 섞이지 않습니다.

### 3.2 P1 알림 정책

| 조건 | 채널 | 첫 조치 |
|---|---|---|
| Functions 오류율 10분간 10% 초과 | 이메일/Slack | 함수 로그·최근 배포 확인 |
| Hosting 5xx 5분간 2% 초과 | 이메일/Slack | Hosting release·CDN 확인 |
| App Check 실패 15분간 20% 초과 | 이메일/Slack | 도메인·reCAPTCHA 키 확인 |

Cloud Monitoring → Alerting → Create policy에서 위 조건을 만듭니다. 알림 문서에는 학생 이름·판정 원문을 넣지 않습니다.

> 2026-11-30 실제 설정: Firebase Hosting은 Cloud Monitoring에 5xx 비율 지표가 없어, Hosting P1은 `FactCheck Hosting prod` 업타임 체크 실패로 대체했습니다. 적용 목록은 1.1절을 참고하세요.

### 3.3 앱 로그 기반 알림

`fcdOpsAlertScan`은 아래 모양의 구조화 로그를 남깁니다.

```json
{
  "severity": "WARNING",
  "fn": "fcdOpsAlertScan",
  "code": "OPS_ALERT",
  "opsAlert": {
    "level": "P2",
    "key": "ai-fallback",
    "title": "AI 폴백·오류가 1시간 20%를 넘었어요",
    "message": "..."
  }
}
```

Cloud Logging → Logs-based alerts에서 `jsonPayload.code="OPS_ALERT"` 조건으로 이메일 알림을 만들 수 있습니다.

### 3.4 Slack 웹훅

1. Slack에서 Incoming Webhook을 만들고 URL을 복사합니다.
2. `functions/.env.<project_id>`에 아래 값을 추가합니다. 이 파일은 저장소에 커밋하지 마세요.
   ```bash
   OPS_SLACK_WEBHOOK_URL=https://hooks.slack.com/services/...
   ```
3. `npm run deploy:dev` 또는 `npm run deploy:prod`로 Functions를 배포합니다.
   - 값이 없으면 알림은 구조화 로그로만 남습니다.
   - 이미 배포한 뒤라면 Google Cloud Console의 Cloud Run 서비스 환경 변수에 추가해도 됩니다.
4. `fcdOpsAlertScan`을 배포한 뒤 테스트 알림을 한 번 보냅니다.

---

## 4. 알림 대응

| 등급 | 조건 | 채널 | 처리 |
|---|---|---|---|
| P1 | Functions·Hosting·App Check 임계값 초과 | 이메일/Slack | 운영 담당자가 즉시 확인 |
| P2 | AI 폴백·오류 1시간 20% 초과 | Slack/로그 | 모델·교사 Gemini 키 연결·게이트웨이 확인, 수업은 폴백으로 지속 |
| P2 | 정리 작업 36시간 미실행 | 이메일/Slack | Scheduler·함수 로그 확인 |
| P2 | 클라이언트 오류 5분 20건 초과 | Slack/로그 | 상위 fingerprint·최근 배포 확인 |
| P3 | 특정 fingerprint 1일 50건 초과 | 일일 리포트 | 재현·다음 배포 반영 |

중복 억제: 같은 `key`는 cooldown 동안 다시 보내지 않습니다.
- AI 폴백: 1시간
- 클라이언트 오류: 30분
- 정리 지연: 24시간

### 4.1 P1 알림 발화 테스트 (릴리스 전 1회)

P1 정책은 코드가 아니라 Cloud Monitoring 콘솔 설정이므로, 실제 장애를 흉내 내는 테스트가 필요합니다. 운영 프로젝트 권한이 있는 담당자가 아래 순서로 한 번 확인합니다.

**방법 A — 테스트용 업타임 체크 + 임시 정책 (권장)**

1. Cloud Monitoring → Uptime checks → **Create uptime check**.
   - Host: `factcheck-p1-test.invalid` (일부러 실패하는 주소)
   - Path: `/`, Protocol: HTTPS, Check interval: 1분(테스트 중), Regions: 3개
2. Alerting → **Create policy**.
   - Metric: `Uptime check check passed`
   - Filter: 방금 만든 check ID
   - Condition: `check_passed < 1`, for 1분
   - Notification channel: `FactCheck Ops Email`
3. 5~10분 안에 `FactCheck Ops Email`로 알림이 오는지 확인합니다.
4. 알림이 오면 **정책과 업타임 체크를 즉시 삭제**합니다. 테스트용 리소스를 남기지 않습니다.
5. 아래 표에 기록합니다. 알림 문구에 학생 이름·판정 원문이 없는지도 확인합니다.

**방법 B — 기존 업타임 체크 잠시 실패시키기**

운영 URL을 잠시 내리는 방법은 실제 사용자에게 영향을 주므로 권장하지 않습니다. 꼭 필요하면 수업이 없는 시간에 하고, 되돌릴 시각을 먼저 정합니다.

**테스트 기록**

| 날짜 | 정책 이름 | 알림 발생 시각 | 이메일 수신 시각 | 담당 | 비고 |
|---|---|---|---|---|---|
| 2026-12-01 | P1 TEST · FactCheck P1 test 20261201074409 | 2026-12-01 16:49:07 KST | 2026-12-01 수신 확인 | 자동 테스트 | 테스트용 업타임 체크·정책 삭제 완료, incident CLOSED |

- `npm run ops:p1-test`로 같은 테스트를 다시 실행할 수 있습니다. Firebase CLI 로그인 계정의 권한을 사용하며, 테스트가 끝나면 임시 업타임 체크와 정책을 자동 삭제합니다.
- 2026-12-01 테스트는 `FactCheck Ops Email` 채널로 incident가 발생하고 이메일이 수신된 것까지 확인했습니다. 메일에는 정책 이름, 발생 시각, check_id, 프로젝트가 표시되며 학생 이름·판정 원문은 없습니다.
- Slack을 함께 쓴다면 `OPS_SLACK_WEBHOOK_URL`을 설정하고 `fcdOpsAlertScan`의 P2 테스트 알림도 한 번 확인합니다.

---

## 5. 런북

### 5.1 AI 429/타임아웃

1. `fcAiEvents`에서 `feature`, `code`, 발생 시각을 확인합니다.
2. 교사가 설정에서 Gemini API 키를 연결했는지, 키 한도·결제 상태를 확인합니다.
3. 일시적이면 규칙 채점 폴백으로 수업을 계속합니다.
4. 30분 이상 지속되면 교사에게 공지하고 AI 기능만 잠시 중지합니다.
5. 원인·복구 시각을 `fcAuditLogs`에 기록합니다.

### 5.2 App Check 실패

1. 새 Hosting 도메인이 Firebase Auth 승인 도메인과 reCAPTCHA Enterprise 키에 있는지 확인합니다.
2. reCAPTCHA 키 상태와 허용 도메인을 확인합니다.
3. 학생에게 새로고침을 안내합니다.
4. dev에서만 `ENFORCE_APP_CHECK=0`으로 원인을 분리합니다. 운영은 유지합니다.

### 5.3 Firestore 규칙·인덱스 오류

1. 최근 배포 커밋과 `firestore.rules`, `firestore.indexes.json` 변경을 확인합니다.
2. 문제가 되는 배포를 이전 커밋으로 되돌려 `firebase deploy --only firestore --project ...`를 실행합니다.
3. 인덱스 누락이면 `firestore.indexes.json`에 추가하고 dev에서 먼저 검증합니다.
4. 학생에게는 “잠시 뒤 다시 시도” 안내를 보냅니다.

### 5.4 제출 실패 급증

1. `fcdCaseSubmit` 오류 코드와 빈도를 확인합니다.
2. 세션이 이미 `report`인지 확인합니다(멱등).
3. AI 오류라면 규칙 채점 폴백이 동작하는지 확인합니다.
4. Firestore 쓰기 오류·쿼터를 확인합니다.
5. 필요하면 제출만 잠시 중지하고 수사 수첩 저장은 유지합니다.

### 5.5 개인정보·안전 사고

1. 해당 사건을 즉시 보관(비공개)합니다.
2. 세션·사건 데이터를 보존하고 접근 기록을 확인합니다.
3. 교사·학교에 알립니다.
4. `fcAuditLogs`와 관련 문서를 검토합니다.
5. 재발 방지 규칙·프롬프트를 수정한 뒤 재배포합니다.
6. 파일 원본이 관련됐다면 서버에 저장되지 않았는지 확인합니다. 이 앱은 PDF·DOCX·HWP·HWPX 원본을 Storage에 저장하지 않습니다.

### 5.6 일일 리포트가 없을 때

1. Cloud Scheduler에서 `fcdOpsDaily` 실행 기록을 확인합니다.
2. 함수 로그에서 `fcdOpsDaily` 오류를 확인합니다.
3. Firestore `fcOpsDaily` 쓰기 권한(함수 서비스 계정)을 확인합니다.
4. 수동으로 함수를 실행하거나 다음 날짜에 다시 확인합니다.
5. 3일 이상 비면 Cloud Monitoring 알림을 추가합니다.

---

## 6. AI 비용 (BYOK)

- AI는 교사가 각자 연결한 Gemini API 키로 호출합니다. 서버 키·월 예산·비용 차단은 없습니다.
- Gemini 사용료는 각 교사의 Google 계정에 청구됩니다.
- 앱은 `fcAiUsage`에 교사별 호출·토큰 수만 기록합니다.
- `fcOpsDaily`·`fcOpsWeekly`의 `usage`에 전체 호출·토큰 합계를 저장합니다.
- 교사 화면의 AI 사용량은 내 키로 발생한 호출·토큰만 표시합니다.
- Gemini 키가 없거나 실패하면 AI 사건 생성은 키 연결을 안내하고, 품질 검사는 규칙 검사로, 학생 제출은 규칙 채점으로 계속 진행합니다.

---

## 7. 백업과 롤백

### 백업

- Firestore 일일 export를 **별도 관리 버킷**에 보관합니다. 앱의 기본 Storage 버킷과 규칙을 덮어쓰지 않습니다.
- 보관: 일일 14일 + 월 1회 6개월
- 분기 1회 복구 리허설

예시(프로젝트·버킷은 운영 정책에 맞게 바꾸세요):

```bash
gcloud firestore export gs://YOUR-OPS-BACKUP-BUCKET/factcheck/$(date +%F) \
  --project teaching-lab-wbmaker2 \
  --database factcheck
```

### 2026-12-01 복구 리허설 기록

- 테스트 버킷: `gs://teaching-lab-wbmaker2-factcheck-backup-test-20261201` (리허설 후 삭제)
- export: `factcheck` DB → `gs://.../factcheck/2026-12-01` (2026-12-01 16:55 KST)
- 복구 DB: `factcheck-restore-test` (리허설 후 삭제)
- 복구 확인: `fcUsers` 1건, `fcOpsDaily` 1건, `fcAuditLogs` 1건, 컬렉션 3개
- 정리: 테스트 DB와 버킷을 모두 삭제해 운영 자원을 남기지 않음
- 남은 운영 작업: 상시 일일 export용 별도 버킷과 14일 보관·월 1회 6개월 보관 정책, 자동 실행 스케줄은 아직 설정하지 않았습니다.

### 롤백

1. Hosting: Firebase Console → Hosting → Release history에서 이전 release로 롤백
2. Functions: 이전 커밋 재배포 또는 Cloud Run revision 롤백
3. Firestore 규칙: Firebase Console 버전 기록 또는 이전 커밋 배포
4. 롤백 후 학생 세션·제출 데이터가 유지되는지 확인

---

## 8. 보안·감사

- 주 1회 `fcAuditLogs` 확인: 학급 삭제, 사건 수정, 교사 허용 목록 변경
- 교사 허용 목록 변경은 관리자만
- Gemini API 키는 교사 브라우저에만 저장하며 서버·Firestore·로그에 남기지 않습니다.
- `fcClientErrors`에 이메일·전화번호·주민등록번호가 들어가지 않았는지 월 1회 표본 확인
- AI 프롬프트 원문과 학생 판정 원문은 로그에 남기지 않습니다.
- PDF·DOCX·HWP·HWPX 원본은 서버에 저장하지 않습니다. 원본 보관 요구가 생기면 별도 버킷·별도 규칙·보존 정책을 먼저 설계합니다.

---

## 9. 파일럿 기간 일일 점검

매일 아래를 확인합니다.

- [ ] `/admin/ops`에서 전일 요약과 주간 요약 확인
- [ ] `npm run ops:report -- --days 2`로 전일 요약 확인
- [ ] `npm run pilot:report -- --code <학급코드> --days 2`로 파일럿 성공 기준 확인
- [ ] 완료율·평균 소요 시간이 40분 안에 있는지
- [ ] AI 폴백·오류율이 10%를 넘지 않는지
- [ ] 클라이언트 오류 상위 fingerprint와 P3 확인
- [ ] `fcAiUsage`·`fcOpsDaily`의 AI 토큰 사용량 확인
- [ ] 정리 작업 실행 시각 확인
- [ ] 교사가 보고한 기술 이슈를 관찰 기록에 추가
- [ ] P1/P2 알림이 실제로 도착했는지 테스트 1회

---

## 10. 운영 반영 체크리스트

코드 배포 후:

- [ ] `fcdOpsDaily`, `fcdOpsWeekly`, `fcdOpsAlertScan`이 배포 목록에 있는지
- [ ] `fcOpsDaily` 문서가 생성되는지 (다음 04:10 이후)
- [ ] `fcOpsWeekly` 문서가 생성되는지 (다음 월요일 04:20 이후)
- [ ] `/admin/teachers`에서 교사 계정 등록·수정·삭제가 되는지
- [ ] `/admin/teachers`와 `/admin/ops`에 관리자만 접근되고, 교사·학생은 차단되는지
- [ ] `fcdOpsAlertScan` 로그에 `OPS_ALERT` 테스트가 남는지
- [ ] P3 fingerprint가 하루 50건 초과 시 `fcdOpsDaily` 로그·관리자 화면에 표시되는지
- [ ] Slack 웹훅이 설정됐다면 테스트 메시지 도착
- [ ] Cloud Monitoring 대시보드에 Functions·Hosting·Firestore·App Check 지표
- [x] P1 알림 정책 테스트 알림 (2026-12-01 incident 발생·CLOSED)
- [x] P1 알림 이메일 수신함 확인 (2026-12-01)
- [ ] 교사 계정으로 Gemini 키 연결·확인·해제가 되는지 (BYOK)
- [ ] 정리 작업 누락 알림 테스트
- [x] 백업 export 1회와 복구 리허설 1회 (2026-12-01, 테스트 DB·버킷 삭제)
- [ ] 상시 일일 export 버킷·보관 정책·자동 스케줄 설정
- [ ] 교사 화면의 AI 안정성·화면 오류·마지막 정리 시각 확인

> Cloud Monitoring 대시보드와 P1 알림은 콘솔 설정이 필요합니다. 앱 코드만 배포했다고 자동 생성되지 않습니다.

### 배포 전 파일 업로드 E2E

```bash
npm run test:e2e
```

- Firebase 에뮬레이터(Auth·Firestore·Functions)와 Vite를 자동으로 띄웁니다. Java 21이 필요합니다.
- DOCX·PDF·HWPX·HWP 추출, 미리보기, Esc 닫기, 암호 PDF 오류, 2,000자 절단, 파일 나누기, 자료 라이브러리를 확인합니다.
- 테스트가 끝나면 에뮬레이터·Vite·브라우저 프로세스를 정리합니다.
- 전체 배포 전 검증은 `npm run verify:release`를 사용합니다. `npm run deploy:dev`·`npm run deploy:prod`도 배포 전에 같은 검증을 자동 실행하며, 실패하면 배포하지 않습니다.
- GitHub Actions(`.github/workflows/verify.yml`)에서도 같은 E2E를 실행합니다.
