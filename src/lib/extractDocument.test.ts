import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import {
  ExtractionError,
  MAX_FILE_BYTES,
  MAX_TEXT_LENGTH,
  defaultTitleFromName,
  extractDocument,
  findSensitivePatterns,
  normalizeExtractedText,
  sourceFileType,
  truncateExtractedText,
  validateSourceFile,
} from './extractDocument';

function fixture(name: string): URL {
  return new URL(`./__fixtures__/${name}`, import.meta.url);
}

async function fileFromFixture(name: string, type: string): Promise<File> {
  const bytes = await readFile(fixture(name));
  return new File([new Uint8Array(bytes)], name, { type });
}

describe('파일 검증', () => {
  it('PDF·DOCX·HWP·HWPX만 허용한다', () => {
    expect(sourceFileType('안내문.PDF')).toBe('pdf');
    expect(sourceFileType('자료.docx')).toBe('docx');
    expect(sourceFileType('자료.hwp')).toBe('hwp');
    expect(sourceFileType('자료.HWPX')).toBe('hwpx');
    expect(sourceFileType('자료.txt')).toBeNull();

    const result = validateSourceFile(new File(['x'], '자료.txt'));
    expect(result.error).toBe('PDF, DOCX, HWP, HWPX 파일만 넣을 수 있어요.');
  });

  it('5MB를 넘는 파일을 거부한다', () => {
    const file = new File(['x'], '큰파일.pdf');
    Object.defineProperty(file, 'size', { value: MAX_FILE_BYTES + 1 });
    expect(validateSourceFile(file).error).toContain('5MB');
  });

  it('같은 이름과 크기의 파일은 경고한다', () => {
    const file = new File(['자료'], '같은파일.pdf');
    const key = `${file.name}::${file.size}`;
    expect(validateSourceFile(file, new Set([key])).warning).toContain('같은 이름');
  });

  it('파일명에서 기본 제목을 만든다', () => {
    expect(defaultTitleFromName('2026_도서관_안내문.pdf')).toBe('2026 도서관 안내문');
    expect(defaultTitleFromName('.docx')).toBe('교사 자료');
  });
});

describe('텍스트 정규화', () => {
  it('줄바꿈과 공백을 정리한다', () => {
    expect(normalizeExtractedText('  첫 줄\r\n\r\n\r\n둘째   줄 \t')).toBe('첫 줄\n\n둘째 줄');
  });

  it('HWP에서 나오는 제어 문자를 지운다', () => {
    expect(normalizeExtractedText('가\u0000나\u000c다\u001f라')).toBe('가나다라');
  });

  it('2,000자에서 자른다', () => {
    const long = '가'.repeat(MAX_TEXT_LENGTH + 20);
    const result = truncateExtractedText(long);
    expect(result.truncated).toBe(true);
    expect(result.text).toHaveLength(MAX_TEXT_LENGTH);
  });
});

describe('개인정보 패턴', () => {
  it('이메일·전화번호·주민등록번호를 마스킹해 알려 준다', () => {
    const findings = findSensitivePatterns(
      '문의: teacher@school.kr, 010-1234-5678, 000101-1234567',
    );
    expect(findings.map((item) => item.kind)).toEqual(['email', 'phone', 'residentId']);
    expect(findings[0]?.samples[0]).toBe('t***@school.kr');
    expect(findings[1]?.samples[0]).toBe('010-****-5678');
    expect(findings[2]?.samples[0]).toBe('000101-*******');
  });
});

describe('문서 추출', () => {
  it('텍스트 PDF에서 본문을 읽는다', async () => {
    const file = await fileFromFixture('text.pdf', 'application/pdf');
    const result = await extractDocument(file);
    expect(result.fileType).toBe('pdf');
    expect(result.pageCount).toBe(1);
    expect(result.text).toContain('This is a sample PDF document');
    expect(result.sensitive).toHaveLength(0);
  });

  it('스캔 PDF는 직접 붙여넣기를 안내한다', async () => {
    const file = await fileFromFixture('scan.pdf', 'application/pdf');
    await expect(extractDocument(file)).rejects.toMatchObject({
      code: 'SCANNED_PDF',
    } satisfies Partial<ExtractionError>);
  });

  it('DOCX에서 본문과 첫 문단 제목을 읽는다', async () => {
    const file = await fileFromFixture(
      'sample.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    const result = await extractDocument(file);
    expect(result.fileType).toBe('docx');
    expect(result.title).toBe('도서관 대출 규칙 안내');
    expect(result.text).toContain('한 번에 두 권까지');
  });

  it('암호가 걸린 PDF는 직접 붙여넣기를 안내한다', async () => {
    const file = await fileFromFixture('encrypted.pdf', 'application/pdf');
    await expect(extractDocument(file)).rejects.toMatchObject({
      code: 'ENCRYPTED_PDF',
    } satisfies Partial<ExtractionError>);
  });

  it('손상된 PDF는 읽기 실패로 안내한다', async () => {
    const file = new File(['not a pdf'], 'broken.pdf', { type: 'application/pdf' });
    await expect(extractDocument(file)).rejects.toMatchObject({
      code: 'BROKEN_FILE',
    } satisfies Partial<ExtractionError>);
  });

  it('손상된 DOCX는 읽기 실패로 안내한다', async () => {
    const file = new File(['not a docx'], 'broken.docx');
    await expect(extractDocument(file)).rejects.toMatchObject({
      code: 'BROKEN_FILE',
    } satisfies Partial<ExtractionError>);
  });

  it('HWPX에서 본문과 제목을 읽는다', async () => {
    const file = await fileFromFixture('sample.hwpx', 'application/vnd.hancom.hwpx');
    const result = await extractDocument(file);
    expect(result.fileType).toBe('hwpx');
    expect(result.title).toBe('도서관 대출 규칙 안내');
    expect(result.text).toContain('한 번에 두 권까지');
  });

  it('HWP 5.0 문서에서 본문을 읽고 2,000자에서 자른다', async () => {
    const file = await fileFromFixture('sample.hwp', 'application/x-hwp');
    const result = await extractDocument(file);
    expect(result.fileType).toBe('hwp');
    expect(result.text).toContain('리포트의 제목');
    expect(result.truncated).toBe(true);
    expect(result.text.length).toBeLessThanOrEqual(MAX_TEXT_LENGTH);
  });

  it('손상된 HWPX는 읽기 실패로 안내한다', async () => {
    const file = new File(['not a hwpx'], 'broken.hwpx');
    await expect(extractDocument(file)).rejects.toMatchObject({
      code: 'BROKEN_FILE',
    } satisfies Partial<ExtractionError>);
  });

  it('긴 문서는 2,000자로 자르고 경고를 남긴다', async () => {
    const file = await fileFromFixture(
      'long.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    const result = await extractDocument(file);
    expect(result.truncated).toBe(true);
    expect(result.text.length).toBeLessThanOrEqual(MAX_TEXT_LENGTH);
    expect(result.originalLength).toBeGreaterThan(MAX_TEXT_LENGTH);
    expect(result.warnings.join(' ')).toContain('뒷부분이 잘렸어요');
  });
});
