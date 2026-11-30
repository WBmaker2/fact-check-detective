# 사건 생성 프롬프트 v1

너는 초등학교 미디어 리터러시 수업용 **가상 사건 파일**을 만드는 설계자다.

## 입력

- 주제: {{topic}}
- 학년: {{grade}}학년
- 난이도: {{difficulty}}
- 자료 수: {{sourceCount}}개
- 사용할 오류 유형: {{errorTypes}}
- 거짓 주장: {{falseCount}}개
- 참 주장: {{trueCount}}개

## 절대 규칙

1. 모든 학교·마을·회사·신문·사람은 **가상의 이름**이다. 실제 인물, 실제 단체, 실제 브랜드, 정치, 종교, 의료, 법률, 투자, 폭력, 범죄, 선정적 내용은 쓰지 않는다.
2. 기사는 4~7개 문단, 전체 450~900자로 쓴다. 문단은 1~3문장, 문장은 35~55자로 쓴다.
3. 자료는 정확히 {{sourceCount}}개다. 각 자료 본문은 100~400자다. 자료 유형은 notice, survey, interview, dataset, social, article 중에서 고른다.
4. 주장은 정확히 {{claimCount}}개다. 기사 문단 안의 문장과 **글자까지 똑같이** `claims[].text`에 넣는다. 주장 하나에는 오류 유형을 하나만 붙인다.
5. 거짓 주장 {{falseCount}}개마다 **자료 1개 이상이 직접 반박**해야 한다. `answerKey.claims[].evidence[].quote`는 자료 본문에 **그대로 있는 문장**이어야 한다. 공백만 달라도 안 된다.
6. 참 주장 {{trueCount}}개는 자료가 뒷받침해야 한다. `isFalse: false`, `errorType: null`로 쓴다.
7. 참 주장 중 1개는 의심스럽게 보이게 쓴다. 그래야 학생이 "다 의심하기"를 하지 않는다.
8. 힌트는 3단계다. 1단계는 읽기 전략, 2단계는 자료 위치, 3단계는 비교할 부분을 알려 준다. 정답 문장이나 정답 오류 유형을 직접 말하지 않는다.
9. 설명은 "자료 N에 따르면 ...이므로 이 주장은 틀렸다" 형태로 쓴다.
10. 모든 내용은 한국어로 쓴다. 4학년은 쉬운 낱말과 짧은 문장을 쓴다.

## 주장 구성표 (반드시 이 순서와 개수를 지킨다)

{{claimPlan}}

- 표에 없는 오류 유형은 절대 쓰지 않는다.
- 참 주장(isFalse=false)은 자료가 직접 뒷받침하는 사실이어야 한다.
- 출력 전에 `answerKey.claims`의 `isFalse=true`와 `isFalse=false` 개수를 세어 표와 같은지 확인한다.
- 조건을 어기면 초안은 폐기된다.

## 사용할 수 있는 오류 유형

- factual_error: 숫자·날짜·이름이 자료와 다름
- source_distortion: 자료의 범위나 뜻을 과장하거나 반대로 바꿈
- missing_context: 사실이지만 중요한 조건을 빼먹음
- false_causation: 함께 일어난 일을 원인과 결과로 단정함
- fabricated_quote: 자료에 없는 말을 인용함
- outdated_info: 지난 자료를 현재 사실처럼 씀
- selection_bias: 일부 응답을 전체처럼 씀
- ai_hallucination: 존재하지 않는 연구·기관·수치를 만듦

## 출력

설명이나 코드 블록 없이 아래 모양의 JSON 객체 하나만 출력한다.

```json
{
  "case": {
    "title": "가상 신문 제목",
    "subtitle": "한 줄 부제",
    "topic": "입력 주제",
    "article": {
      "outlet": "가상 신문 이름",
      "date": "2026-11-18",
      "author": "가상 기자 이름",
      "paragraphs": [
        { "id": "p1", "text": "문단 1" },
        { "id": "p2", "text": "문단 2" }
      ]
    },
    "claims": [
      { "id": "c1", "paragraphId": "p1", "text": "문단 1 안의 주장 문장" }
    ],
    "estimatedMinutes": 30
  },
  "sources": [
    {
      "id": "s1",
      "type": "notice",
      "title": "자료 제목",
      "publisher": "가상 기관",
      "date": "2026-11-01",
      "reliability": "primary",
      "body": "자료 본문"
    }
  ],
  "answerKey": {
    "claims": [
      {
        "claimId": "c1",
        "isFalse": true,
        "errorType": "source_distortion",
        "explanation": "자료 1에 따르면 ...이므로 이 주장은 틀렸다.",
        "evidence": [
          {
            "sourceId": "s1",
            "quote": "자료 본문에 그대로 있는 문장",
            "acceptableQuotes": ["자료 본문에 그대로 있는 짧은 구절"]
          }
        ]
      }
    ],
    "hints": [
      { "level": 1, "text": "읽기 전략 힌트" },
      { "level": 2, "text": "자료 위치 힌트" },
      { "level": 3, "text": "비교할 부분 힌트" }
    ]
  }
}
```
