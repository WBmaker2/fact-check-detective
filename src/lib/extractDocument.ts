import { extractDocx } from './extractDocx';
import { extractHwp } from './extractHwp';
import { extractPdf } from './extractPdf';
import { ExtractionError, type ExtractionErrorCode } from './extractionError';

export { ExtractionError, type ExtractionErrorCode } from './extractionError';

export const MAX_SOURCE_FILES = 5;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_TEXT_LENGTH = 2000;
export const MIN_TEXT_LENGTH = 40;
export const MAX_PDF_PAGES = 30;
export const EXTRACT_TIMEOUT_MS = 20_000;

export type SourceFileType = 'pdf' | 'docx' | 'hwp' | 'hwpx';

export interface ExtractedDocument {
  fileName: string;
  fileType: SourceFileType;
  fileSize: number;
  title: string;
  text: string;
  pageCount?: number;
  warnings: string[];
  originalLength: number;
  truncated: boolean;
  sensitive: SensitiveFinding[];
}

export type SensitiveKind = 'email' | 'phone' | 'residentId';

export interface SensitiveFinding {
  kind: SensitiveKind;
  label: string;
  count: number;
  samples: string[];
}

interface ExtractionResult {
  text: string;
  title: string;
  pageCount?: number;
  warnings: string[];
}

export function sourceFileType(fileName: string): SourceFileType | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.hwpx')) return 'hwpx';
  if (lower.endsWith('.hwp')) return 'hwp';
  return null;
}

export function sourceFileKey(file: Pick<File, 'name' | 'size'>): string {
  return `${file.name.trim().toLowerCase()}::${file.size}`;
}

/**
 * 파일을 읽기 전에 형식·크기·중복을 확인한다.
 * 형식·크기 문제는 파일 카드에서 바로 안내하고, 중복은 경고만 보여 준다.
 */
export function validateSourceFile(
  file: File,
  existingKeys: ReadonlySet<string> = new Set(),
): { error?: string; code?: ExtractionErrorCode; warning?: string } {
  if (!sourceFileType(file.name)) {
    return { error: 'PDF, DOCX, HWP, HWPX 파일만 넣을 수 있어요.', code: 'UNSUPPORTED_TYPE' };
  }
  if (file.size === 0) {
    return { error: '비어 있는 파일이에요. 다른 파일을 골라 주세요.', code: 'EMPTY_FILE' };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { error: '파일이 너무 커요. 5MB 이하로 줄여 주세요.', code: 'TOO_LARGE' };
  }
  if (existingKeys.has(sourceFileKey(file))) {
    return { warning: '같은 이름과 크기의 파일을 이미 넣었어요. 중복되지 않는지 확인해 주세요.' };
  }
  return {};
}

export function normalizeExtractedText(input: string): string {
  return input
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function truncateExtractedText(text: string, max = MAX_TEXT_LENGTH): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false };
  return { text: text.slice(0, max).trimEnd(), truncated: true };
}

export function defaultTitleFromName(fileName: string): string {
  const withoutExtension = fileName.replace(/\.(pdf|docx|hwpx|hwp)$/i, '').trim();
  const cleaned = withoutExtension.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || '교사 자료').slice(0, 100);
}

export function sanitizeSourceTitle(value: string | undefined | null): string {
  if (!value) return '';
  const cleaned = value.replace(/\s+/g, ' ').trim();
  return cleaned.length >= 2 ? cleaned.slice(0, 100) : '';
}

export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${bytes}B`;
}

function maskEmail(value: string): string {
  const [name, domain] = value.split('@');
  if (!domain) return '[이메일]';
  return `${name.slice(0, 1)}***@${domain}`;
}

function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length < 7) return '[전화번호]';
  return `${digits.slice(0, 3)}-****-${digits.slice(-4)}`;
}

function maskResidentId(value: string): string {
  return value.length >= 8 ? `${value.slice(0, 6)}-*******` : '[주민등록번호]';
}

/**
 * 개인정보로 보일 수 있는 패턴을 찾는다. 자동 삭제하지 않고 교사가 확인하도록 경고만 한다.
 * 화면에는 원문 대신 마스킹한 예시만 보여 준다.
 */
export function findSensitivePatterns(text: string): SensitiveFinding[] {
  const patterns: Array<{
    kind: SensitiveKind;
    label: string;
    regex: RegExp;
    mask: (value: string) => string;
  }> = [
    {
      kind: 'email',
      label: '이메일 주소',
      regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
      mask: maskEmail,
    },
    {
      kind: 'phone',
      label: '휴대전화 번호',
      regex: /\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b/g,
      mask: maskPhone,
    },
    {
      kind: 'residentId',
      label: '주민등록번호 형태',
      regex: /\b\d{6}[-\s]?[1-4]\d{6}\b/g,
      mask: maskResidentId,
    },
  ];

  const findings: SensitiveFinding[] = [];
  for (const pattern of patterns) {
    const matches = text.match(pattern.regex) ?? [];
    if (matches.length === 0) continue;
    findings.push({
      kind: pattern.kind,
      label: pattern.label,
      count: matches.length,
      samples: [...new Set(matches.slice(0, 3).map(pattern.mask))],
    });
  }
  return findings;
}

export function todaySourceDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export async function extractDocument(file: File): Promise<ExtractedDocument> {
  const validation = validateSourceFile(file);
  if (validation.error) throw new ExtractionError(validation.code ?? 'UNSUPPORTED_TYPE', validation.error);

  const fileType = sourceFileType(file.name);
  if (!fileType) throw new ExtractionError('UNSUPPORTED_TYPE', 'PDF, DOCX, HWP, HWPX 파일만 넣을 수 있어요.');

  let result: ExtractionResult;
  try {
    result =
      fileType === 'pdf'
        ? await extractPdf(file, { maxPages: MAX_PDF_PAGES, timeoutMs: EXTRACT_TIMEOUT_MS })
        : fileType === 'docx'
          ? await extractDocx(file, { timeoutMs: EXTRACT_TIMEOUT_MS })
          : await extractHwp(file, { timeoutMs: EXTRACT_TIMEOUT_MS });
  } catch (error) {
    if (error instanceof ExtractionError) throw error;
    throw new ExtractionError('UNKNOWN', '파일을 읽는 중 문제가 생겼어요. 직접 붙여넣어 주세요.');
  }

  const normalized = normalizeExtractedText(result.text);
  if (normalized.length < 10) {
    if (fileType === 'pdf') {
      throw new ExtractionError('SCANNED_PDF', '글자가 이미지로 되어 있어 텍스트를 찾지 못했어요. 직접 붙여넣어 주세요.');
    }
    if (fileType === 'docx') {
      throw new ExtractionError('EMPTY_DOCX', '문서에서 글자를 찾지 못했어요. 직접 붙여넣어 주세요.');
    }
    throw new ExtractionError('BROKEN_FILE', '문서에서 글자를 찾지 못했어요. 직접 붙여넣어 주세요.');
  }
  if (normalized.length < MIN_TEXT_LENGTH) {
    throw new ExtractionError('TOO_SHORT', '자료로 쓰기에는 내용이 너무 짧아요. 직접 입력해 주세요.');
  }

  const { text, truncated } = truncateExtractedText(normalized);
  const warnings = [...result.warnings];
  if (truncated) {
    warnings.push('2,000자를 넘어 뒷부분이 잘렸어요. 필요한 부분만 남겨 주세요.');
  }

  const title =
    sanitizeSourceTitle(result.title) ||
    sanitizeSourceTitle(defaultTitleFromName(file.name)) ||
    '교사 자료';

  return {
    fileName: file.name,
    fileType,
    fileSize: file.size,
    title,
    text,
    ...(result.pageCount ? { pageCount: result.pageCount } : {}),
    warnings,
    originalLength: normalized.length,
    truncated,
    sensitive: findSensitivePatterns(text),
  };
}
