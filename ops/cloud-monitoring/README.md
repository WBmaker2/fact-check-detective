# FactCheck Ops — Cloud Monitoring 설정

2026-11-30 운영 프로젝트(`teaching-lab-wbmaker2`)에 적용한 설정입니다.

## 적용된 자산

| 자산 | 값 |
|---|---|
| 커스텀 대시보드 | `FactCheck Ops` · `projects/511057971921/dashboards/8add42ed-e82f-4155-8dfe-706fea63ee7c` |
| 이메일 채널 | `FactCheck Ops Email` · `projects/teaching-lab-wbmaker2/notificationChannels/5974788083805517314` |
| P1 Functions 5xx | `projects/teaching-lab-wbmaker2/alertPolicies/12481896454270900120` |
| P1 Hosting 업타임 | `projects/teaching-lab-wbmaker2/alertPolicies/15966073588705755265` |
| P1 App Check | `projects/teaching-lab-wbmaker2/alertPolicies/15966073588705759036` |
| 업타임 체크 | `FactCheck Hosting prod` · `factcheck-hosting-prod-7oVp3AeDwAw` |

## 다시 적용하기

Cloud Shell 또는 프로젝트 권한이 있는 gcloud 환경에서 실행합니다.

```bash
# 대시보드
gcloud monitoring dashboards create \
  --config-from-file=ops/cloud-monitoring/dashboard.json \
  --project=teaching-lab-wbmaker2

# P1 정책 (notificationChannels 값은 프로젝트에 맞게 확인)
gcloud monitoring policies create \
  --policy-from-file=ops/cloud-monitoring/policies/functions-5xx.json \
  --project=teaching-lab-wbmaker2

gcloud monitoring policies create \
  --policy-from-file=ops/cloud-monitoring/policies/hosting-uptime.json \
  --project=teaching-lab-wbmaker2

gcloud monitoring policies create \
  --policy-from-file=ops/cloud-monitoring/policies/appcheck-invalid.json \
  --project=teaching-lab-wbmaker2
```

- `policies/*.json`의 `notificationChannels`에는 위 이메일 채널 리소스 이름이 들어 있습니다.
- `hosting-uptime.json`은 별도로 만든 `FactCheck Hosting prod` 업타임 체크(`check_id`)를 참조합니다.
- Firebase Hosting은 Cloud Monitoring에 5xx 비율 지표가 없어, Hosting P1은 업타임 체크로 대체했습니다.
- 대시보드의 App Check·5xx 차트는 트래픽이 생기기 전까지 비어 있을 수 있습니다.

## 변경 이력

- 2026-11-30: 최초 적용. 실제 P1 발화·이메일 수신 테스트는 미실시.
