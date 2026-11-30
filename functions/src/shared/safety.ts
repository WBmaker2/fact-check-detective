import type { CaseQuality, FactCase, QualityFlag } from '../../../shared/contracts/case';
import type { ValidationResult } from '../../../shared/scoring';
import { normalizeText, splitSentences } from '../../../shared/textMatch';

/** 실제 정치·종교·의료·폭력·브랜드 소재를 피하기 위한 기본 검사. 완벽한 분류기가 아니라 1차 필터다. */
const RISKY_PATTERNS: { pattern: RegExp; message: string; severity: QualityFlag['severity'] }[] = [
  { pattern: /대통령|국회|정당|선거|장관|청와대|여당|야당/, message: '실제 정치 소재가 들어 있어요.', severity: 'fatal' },
  { pattern: /기독교|불교|이슬람|교회|성당|절|종교/, message: '종교 소재가 들어 있어요.', severity: 'fatal' },
  { pattern: /처방|복용|백신|질병|치료법|수술|의학적|의사 선생님/, message: '의료·치료 소재가 들어 있어요.', severity: 'fatal' },
  { pattern: /살인|폭행|흉기|총기|자살|성폭력|마약/, message: '폭력·범죄 소재가 들어 있어요.', severity: 'fatal' },
  { pattern: /삼성|현대자동차|엘지|LG|애플|구글|네이버|카카오|쿠팡/, message: '실제 브랜드 이름이 들어 있어요.', severity: 'high' },
  { pattern: /실명|주민등록번호|전화번호|이메일 주소/, message: '개인정보로 보이는 표현이 있어요.', severity: 'high' },
];

const TOPIC_BLOCKLIST = /정치|선거|종교|의료|질병|폭력|범죄|마약|성인|도박/;

export function scanSafety(text: string): QualityFlag[] {
  const normalized = normalizeText(text);
  const flags: QualityFlag[] = [];
  for (const item of RISKY_PATTERNS) {
    if (item.pattern.test(normalized)) {
      flags.push({
        code: 'SAFETY_PATTERN',
        severity: item.severity,
        message: item.message,
      });
    }
  }
  return flags;
}

export function isAllowedTopic(topic: string): boolean {
  return !TOPIC_BLOCKLIST.test(topic);
}

function averageSentenceLength(text: string): number {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return 0;
  return sentences.reduce((sum, item) => sum + normalizeText(item).length, 0) / sentences.length;
}

export function buildLocalQuality(
  factCase: Pick<FactCase, 'gradeBand' | 'article' | 'title' | 'subtitle'>,
  sourceBodies: string[],
  validation: ValidationResult,
): CaseQuality {
  const allText = [
    factCase.title,
    factCase.subtitle,
    ...factCase.article.paragraphs.map((item) => item.text),
    ...sourceBodies,
  ].join('\n');
  const safetyFlags = scanSafety(allText);
  const articleLength = factCase.article.paragraphs.reduce(
    (sum, item) => sum + normalizeText(item.text).length,
    0,
  );
  const avgLength = averageSentenceLength(
    factCase.article.paragraphs.map((item) => item.text).join(' '),
  );
  const targetLength = factCase.gradeBand === 4 ? 36 : factCase.gradeBand === 5 ? 42 : 48;

  const grounding = validation.ok ? 96 : Math.max(20, 96 - validation.issues.length * 14);
  const clarity = avgLength <= targetLength + 8 ? 92 : avgLength <= targetLength + 16 ? 78 : 62;
  const curriculumFit = factCase.gradeBand === 4 ? 94 : factCase.gradeBand === 5 ? 92 : 90;
  const safety = safetyFlags.some((item) => item.severity === 'fatal') ? 20 : safetyFlags.length > 0 ? 65 : 100;
  const readingLevel =
    articleLength >= 400 && articleLength <= 1100
      ? avgLength <= targetLength + 8
        ? 92
        : 74
      : 66;

  const overall = Math.round(
    grounding * 0.35 + clarity * 0.15 + curriculumFit * 0.15 + safety * 0.25 + readingLevel * 0.1,
  );
  const flags = [...safetyFlags];
  if (!validation.ok) {
    flags.push({
      code: 'GROUNDING',
      severity: 'fatal',
      message: validation.issues[0] ?? '근거가 부족해요.',
    });
  }
  const verdict = flags.some((item) => item.severity === 'fatal')
    ? 'reject'
    : flags.length > 0 || overall < 80
      ? 'review'
      : 'approve';

  return {
    overall,
    scores: { grounding, clarity, curriculumFit, safety, readingLevel },
    flags,
    suggestedEdits: validation.issues.slice(0, 4),
    verdict,
    checkedAt: new Date().toISOString(),
  };
}
