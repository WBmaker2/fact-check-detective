import { ExtractionError } from './extractionError';

export interface DocxExtractionResult {
  text: string;
  title: string;
  warnings: string[];
}

interface MammothResult {
  value: string;
  messages?: Array<{ type?: string; message?: string }>;
}

interface MammothBrowser {
  extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<MammothResult>;
}

function firstParagraph(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .find((line) => line.length >= 2)
    ?.slice(0, 100) ?? '';
}

/** Mammoth 브라우저 빌드로 DOCX의 본문 텍스트만 추출한다. */
export async function extractDocx(
  file: File,
  options: { timeoutMs: number },
): Promise<DocxExtractionResult> {
  const imported = await import('mammoth/mammoth.browser');
  const mammoth = ((imported as { default?: MammothBrowser }).default ?? imported) as MammothBrowser;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new ExtractionError('TIMEOUT', '파일이 커서 읽는 데 오래 걸려요. 다시 시도하거나 직접 붙여넣어 주세요.'));
    }, options.timeoutMs);
  });

  let result: MammothResult;
  try {
    result = await Promise.race([
      mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() }),
      timeout,
    ]);
  } catch (error) {
    if (error instanceof ExtractionError) throw error;
    throw new ExtractionError('BROKEN_FILE', 'DOCX 파일을 읽지 못했어요. 직접 붙여넣어 주세요.');
  } finally {
    if (timer) clearTimeout(timer);
  }

  const text = typeof result.value === 'string' ? result.value : '';
  const warnings =
    result.messages && result.messages.length > 0
      ? ['문서 안의 일부 표·이미지·스타일은 글자로 읽지 못할 수 있어요.']
      : [];

  return {
    text,
    title: firstParagraph(text),
    warnings,
  };
}
