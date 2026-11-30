import { MAX_TEXT_LENGTH, MIN_TEXT_LENGTH } from './extractDocument';

export interface SourceTextPart {
  title: string;
  body: string;
}

export interface SplitSourceOptions {
  /** 한 파일에서 만들 수 있는 최대 자료 수. 사건당 5개 제한과 맞춘다. */
  maxParts?: number;
  maxLength?: number;
  minLength?: number;
}

function cleanBlock(value: string): string {
  return value.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').trim();
}

function titleFromBody(body: string, fallback: string): string {
  const firstLine = body
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .find(Boolean);
  if (firstLine && firstLine.length >= 2 && firstLine.length <= 60) return firstLine.slice(0, 100);
  return fallback.slice(0, 100);
}

/** 빈 줄·구분선으로 문단을 나누고, 너무 짧은 문단은 앞뒤와 합친다. */
function splitBlocks(text: string): string[] {
  const normalized = text.replace(/\r\n?/g, '\n');
  return normalized
    .split(/\n[ \t]*(?:-{3,}|\*{3,}|={3,})[ \t]*\n|\n[ \t]*\n+/)
    .map(cleanBlock)
    .filter(Boolean);
}

function chunkBlocks(blocks: string[], maxParts: number): string[] {
  if (blocks.length <= maxParts) return blocks;
  const groups: string[][] = Array.from({ length: maxParts }, () => []);
  const target = Math.ceil(blocks.reduce((sum, block) => sum + block.length, 0) / maxParts);
  let groupIndex = 0;
  let currentLength = 0;

  for (const block of blocks) {
    if (groupIndex < maxParts - 1 && currentLength > 0 && currentLength + block.length > target) {
      groupIndex += 1;
      currentLength = 0;
    }
    groups[groupIndex].push(block);
    currentLength += block.length;
  }
  return groups.map((group) => group.join('\n\n')).filter(Boolean);
}

function mergeShortBlocks(blocks: string[], minLength: number): string[] {
  const merged: string[] = [];
  for (let index = 0; index < blocks.length; index += 1) {
    let block = blocks[index];
    // 짧은 줄은 보통 다음 문단의 제목이다. 다음 문단과 먼저 합친다.
    if (block.length < minLength && index + 1 < blocks.length) {
      block = `${block}\n\n${blocks[index + 1]}`;
      index += 1;
    }
    // 그래도 짧으면(마지막 조각 등) 앞 문단에 붙인다.
    if (block.length < minLength && merged.length > 0) {
      merged[merged.length - 1] = `${merged[merged.length - 1]}\n\n${block}`;
    } else {
      merged.push(block);
    }
  }
  return merged;
}

/**
 * 파일 하나의 본문을 여러 자료 카드로 나눈다.
 * 교사가 빈 줄이나 `---`로 구분한 경우 그 경계를 우선 사용하고,
 * 구분이 없으면 문장 단위로 나눈다. 각 조각은 2,000자를 넘지 않는다.
 */
export function splitSourceText(
  text: string,
  baseTitle: string,
  options: SplitSourceOptions = {},
): SourceTextPart[] {
  const maxParts = Math.max(1, Math.min(5, options.maxParts ?? 5));
  const maxLength = options.maxLength ?? MAX_TEXT_LENGTH;
  const minLength = options.minLength ?? MIN_TEXT_LENGTH;
  const normalized = cleanBlock(text);
  if (!normalized) return [];

  let blocks = splitBlocks(normalized);
  blocks = mergeShortBlocks(blocks, minLength);
  blocks = chunkBlocks(blocks, maxParts);

  const parts: SourceTextPart[] = [];
  for (const block of blocks) {
    const body = block.length > maxLength ? block.slice(0, maxLength).trimEnd() : block;
    if (body.length < minLength) continue;
    parts.push({
      title: titleFromBody(body, parts.length === 0 ? baseTitle : `${baseTitle} ${parts.length + 1}`),
      body,
    });
  }

  // 나눈 조각이 하나뿐이면 교사가 기존처럼 한 자료로 추가할 수 있게 그대로 돌려준다.
  return parts.length > 0 ? parts : [{ title: baseTitle, body: normalized.slice(0, maxLength) }];
}
