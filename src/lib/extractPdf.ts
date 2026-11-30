import { ExtractionError } from './extractionError';

export interface PdfExtractionImage {
  text: string;
  title: string;
  pageCount: number;
  warnings: string[];
}

interface PdfTextItem {
  str?: unknown;
  hasEOL?: unknown;
}

function joinTextItems(items: PdfTextItem[]): string {
  let text = '';
  for (const item of items) {
    const value = typeof item.str === 'string' ? item.str : '';
    if (!value) {
      if (item.hasEOL) text += '\n';
      continue;
    }
    // PDF에 따라 띄어쓰기가 별도 텍스트 조각으로 오지 않는 경우가 있다.
    // 영문·숫자 사이만 보정하고, 한글은 조각을 그대로 붙여 단어가 벌어지지 않게 한다.
    if (
      text.length > 0 &&
      !/\s$/.test(text) &&
      !/^\s/.test(value) &&
      /[A-Za-z0-9]$/.test(text) &&
      /^[A-Za-z0-9]/.test(value)
    ) {
      text += ' ';
    }
    text += value;
    if (item.hasEOL) text += '\n';
  }
  return text;
}

function pdfErrorName(error: unknown): string {
  return (error as { name?: string } | null)?.name ?? '';
}

/**
 * PDF.js를 동적으로 불러와 텍스트만 추출한다.
 * 원본 파일은 서버로 보내지 않고, 브라우저 메모리 안에서만 읽는다.
 */
export async function extractPdf(
  file: File,
  options: { maxPages: number; timeoutMs: number },
): Promise<PdfExtractionImage> {
  const pdfjs = await import('pdfjs-dist');

  if (typeof window !== 'undefined') {
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  }

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    useSystemFonts: true,
    disableFontFace: true,
  });

  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const work = async (): Promise<PdfExtractionImage> => {
    const pdf = await loadingTask.promise;
    const pageCount = pdf.numPages;
    const warningSet = new Set<string>();
    if (pageCount > options.maxPages) {
      warningSet.add(`${options.maxPages}페이지까지만 읽었어요. 뒷부분이 필요하면 직접 붙여넣어 주세요.`);
    }

    let title = '';
    try {
      const metadata = await pdf.getMetadata();
      const info = metadata.info as { Title?: unknown } | undefined;
      if (typeof info?.Title === 'string') title = info.Title.trim();
    } catch {
      // 메타데이터가 없거나 손상되어도 본문 추출은 계속한다.
    }

    const pages: string[] = [];
    const pagesToRead = Math.min(pageCount, options.maxPages);
    for (let pageNumber = 1; pageNumber <= pagesToRead; pageNumber += 1) {
      try {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const pageText = joinTextItems(content.items as PdfTextItem[]).trim();
        if (pageText) pages.push(pageText);
        page.cleanup();
      } catch {
        warningSet.add(`${pageNumber}쪽을 읽지 못했어요. 그 부분은 직접 확인해 주세요.`);
      }
    }

    return {
      text: pages.join('\n\n'),
      title,
      pageCount,
      warnings: [...warningSet],
    };
  };

  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      void loadingTask.destroy().catch(() => undefined);
      reject(new ExtractionError('TIMEOUT', '파일이 커서 읽는 데 오래 걸려요. 다시 시도하거나 직접 붙여넣어 주세요.'));
    }, options.timeoutMs);
  });

  try {
    return await Promise.race([work(), timeout]);
  } catch (error) {
    if (error instanceof ExtractionError) throw error;
    if (timedOut) {
      throw new ExtractionError('TIMEOUT', '파일이 커서 읽는 데 오래 걸려요. 다시 시도하거나 직접 붙여넣어 주세요.');
    }
    const name = pdfErrorName(error);
    if (name === 'PasswordException') {
      throw new ExtractionError('ENCRYPTED_PDF', '암호가 걸린 PDF는 읽을 수 없어요. 직접 붙여넣어 주세요.');
    }
    throw new ExtractionError('BROKEN_FILE', 'PDF 파일을 읽지 못했어요. 직접 붙여넣어 주세요.');
  } finally {
    if (timer) clearTimeout(timer);
    void loadingTask.destroy().catch(() => undefined);
  }
}
