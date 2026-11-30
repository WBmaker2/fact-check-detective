import { Icon } from '../ui/Icon';

const TERMS: { term: string; meaning: string }[] = [
  { term: '주장', meaning: '사실이라고 내세우는 문장이에요. 기사에서 밑줄 친 부분을 말해요.' },
  { term: '근거', meaning: '주장이 맞는지 확인할 수 있는 자료의 문장이나 숫자예요.' },
  { term: '인용', meaning: '자료에 있는 문장을 그대로 가져와 보여 주는 일이에요.' },
  { term: '출처', meaning: '자료를 만든 곳이에요. 신문, 학교, 조사 기관 등이 있어요.' },
  { term: '설문', meaning: '여러 사람에게 같은 질문을 해서 답을 모은 자료예요.' },
  { term: '표본', meaning: '전체 중에서 조사에 참여한 일부 사람들이에요.' },
  { term: '인과', meaning: '원인과 결과의 관계예요. 함께 일어났다고 모두 원인은 아니에요.' },
  { term: '과장', meaning: '작은 일을 크게 부풀려 말하는 것이에요.' },
  { term: '1차 자료', meaning: '사건을 직접 겪은 사람이나 기관이 만든 자료예요.' },
  { term: '2차 자료', meaning: '1차 자료를 다른 사람이 정리하거나 다시 쓴 자료예요.' },
  { term: '만족도', meaning: '사람들이 얼마나 만족하는지를 숫자로 나타낸 것이에요.' },
  { term: '신뢰도', meaning: '그 자료를 얼마나 믿을 수 있는지 나타내는 말이에요.' },
];

export function GlossaryHelper() {
  return (
    <details className="glossary">
      <summary>
        <Icon name="book" width={17} height={17} />
        낱말 도우미
        <span className="tiny muted">어려운 말을 눌러 확인해요</span>
      </summary>
      <div className="glossary__grid">
        {TERMS.map((item) => (
          <div key={item.term} className="glossary__item">
            <strong>{item.term}</strong>
            <p>{item.meaning}</p>
          </div>
        ))}
      </div>
    </details>
  );
}
