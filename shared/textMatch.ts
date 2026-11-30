/** 공백·줄바꿈만 정규화한다. 글자 자체는 바꾸지 않는다. */
export function normalizeText(value: string): string {
  return value
    .replace(/\u200b/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 자료 본문에 인용문이 실제로 있는지 확인한다. MVP는 정확한 인용만 인정한다. */
export function containsQuote(body: string, quote: string): boolean {
  const normalizedBody = normalizeText(body);
  const normalizedQuote = normalizeText(quote);
  if (normalizedQuote.length < 2) return false;
  return normalizedBody.includes(normalizedQuote);
}

/**
 * 자료 본문을 문장 단위로 나눈다.
 * 학생이 문장을 눌러 인용할 수 있게 하는 UI와 서버 검증에 함께 쓴다.
 */
export function splitSentences(body: string): string[] {
  const normalized = body.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const parts = normalized
    .split(/(?<=[.!?。？！])\s+|\n+/g)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [normalized];
}

/** 인용 후보를 10~200자로 제한한다. */
export function isValidQuoteLength(quote: string): boolean {
  const length = normalizeText(quote).length;
  return length >= 10 && length <= 200;
}

export function truncate(value: string, max: number): string {
  const normalized = normalizeText(value);
  if (normalized.length <= max) return normalized;
  return `${normalized.slice(0, max - 1)}…`;
}
