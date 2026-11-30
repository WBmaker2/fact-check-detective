import { describe, expect, it } from 'vitest';
import { MAX_TEXT_LENGTH } from './extractDocument';
import { splitSourceText } from './splitSourceText';

const long = (label: string, length = 120) => `${label} ${'가'.repeat(length)}`;

describe('파일 하나를 여러 자료로 나누기', () => {
  it('빈 줄로 나눈 문단을 각각 자료로 만든다', () => {
    const text = [
      '도서관 대출 규칙 안내',
      '다음 주부터 한 번에 두 권까지 빌릴 수 있습니다. 반납 날짜를 꼭 확인해 주세요.',
      '',
      '여름 축제 안내',
      '축제는 7월 18일 오후 2시에 시작합니다. 비가 오면 체육관에서 열립니다.',
    ].join('\n');
    const parts = splitSourceText(text, '학교 안내문');
    expect(parts).toHaveLength(2);
    expect(parts[0].title).toBe('도서관 대출 규칙 안내');
    expect(parts[1].body).toContain('여름 축제');
  });

  it('구분선으로 나눈 자료도 처리한다', () => {
    const text = `${long('첫 자료')}\n\n---\n\n${long('둘째 자료')}\n\n---\n\n${long('셋째 자료')}`;
    const parts = splitSourceText(text, '파일 자료');
    expect(parts).toHaveLength(3);
  });

  it('짧은 제목 줄은 다음 문단과 합친다', () => {
    const text = `${long('본문')}\n\n짧은 제목\n\n${long('다른 본문')}`;
    const parts = splitSourceText(text, '파일 자료');
    expect(parts).toHaveLength(2);
    expect(parts[1].body).toContain('짧은 제목');
    expect(parts[1].title).toBe('짧은 제목');
  });

  it('최대 5개로 묶고 2,000자를 넘기지 않는다', () => {
    const text = Array.from({ length: 9 }, (_item, index) => long(`자료 ${index + 1}`)).join('\n\n');
    const parts = splitSourceText(text, '파일 자료', { maxParts: 5 });
    expect(parts.length).toBeLessThanOrEqual(5);
    for (const part of parts) {
      expect(part.body.length).toBeLessThanOrEqual(MAX_TEXT_LENGTH);
    }
  });

  it('나눌 구분이 없으면 한 자료로 돌려준다', () => {
    const text = '한 문단으로만 작성된 아주 긴 안내문입니다. '.repeat(10).trim();
    const parts = splitSourceText(text, '한 자료');
    expect(parts).toHaveLength(1);
    expect(parts[0].title).toBe('한 자료');
  });
});
