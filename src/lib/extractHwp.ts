import { ExtractionError } from './extractionError';

export type HwpFileType = 'hwp' | 'hwpx';

export interface HwpExtractionResult {
  text: string;
  title: string;
  warnings: string[];
}

function firstParagraph(text: string): string {
  return (
    text
      .split(/\r?\n/)
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .find((line) => line.length >= 2)
      ?.slice(0, 100) ?? ''
  );
}

function isNamedError(error: unknown, name: string): boolean {
  return (error as { name?: string } | null)?.name === name;
}

/**
 * HWP 5.0(바이너리)과 HWPX(ZIP+XML)의 본문 텍스트만 브라우저에서 추출한다.
 * hwp-convert의 브라우저 ESM 번들은 동적으로 불러와 초기 번들에 포함하지 않는다.
 * 원본 파일은 서버로 보내지 않는다.
 */
export async function extractHwp(
  file: File,
  options: { timeoutMs: number },
): Promise<HwpExtractionResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const work = async (): Promise<HwpExtractionResult> => {
    const lib = await import('hwp-convert');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const format = lib.detectFormat(bytes);

    if (format === 'hwp3') {
      throw new ExtractionError(
        'UNSUPPORTED_HWP',
        'HWP 3.0 이전 문서는 읽을 수 없어요. 한글에서 새 문서로 저장하거나 직접 붙여넣어 주세요.',
      );
    }
    if (format === 'unknown') {
      throw new ExtractionError(
        'BROKEN_FILE',
        'HWP 파일을 읽지 못했어요. 직접 붙여넣어 주세요.',
      );
    }

    try {
      if (format === 'hwpx') {
        const reader = new lib.HwpxReader();
        await reader.loadFromArrayBuffer(
          bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
        );
        const info = await reader.getDocumentInfo().catch(() => null);
        const text = await reader.extractText();
        const metadataTitle =
          typeof info?.metadata?.title === 'string' ? info.metadata.title.trim() : '';
        return {
          text,
          title: metadataTitle || firstParagraph(text),
          warnings: [],
        };
      }

      const text = await lib.hwpToText(bytes);
      return {
        text,
        title: firstParagraph(text),
        warnings: [],
      };
    } catch (error) {
      if (error instanceof ExtractionError) throw error;
      if (
        error instanceof lib.HwpEncryptedError ||
        error instanceof lib.HwpxEncryptedDocumentError ||
        isNamedError(error, 'HwpEncryptedError') ||
        isNamedError(error, 'HwpxEncryptedDocumentError')
      ) {
        throw new ExtractionError(
          'ENCRYPTED_HWP',
          '암호가 걸린 HWP/HWPX 문서는 읽을 수 없어요. 암호를 풀거나 직접 붙여넣어 주세요.',
        );
      }
      if (
        error instanceof lib.HwpUnsupportedError ||
        isNamedError(error, 'HwpUnsupportedError')
      ) {
        throw new ExtractionError(
          'UNSUPPORTED_HWP',
          '이 HWP 문서는 지원하지 않는 형식이에요. 한글에서 새 문서로 저장하거나 직접 붙여넣어 주세요.',
        );
      }
      if (
        error instanceof lib.HwpInvalidFormatError ||
        error instanceof lib.InvalidHwpxFormatError ||
        isNamedError(error, 'HwpInvalidFormatError') ||
        isNamedError(error, 'InvalidHwpxFormatError')
      ) {
        throw new ExtractionError(
          'BROKEN_FILE',
          'HWP 파일을 읽지 못했어요. 직접 붙여넣어 주세요.',
        );
      }
      throw new ExtractionError(
        'BROKEN_FILE',
        'HWP 파일을 읽지 못했어요. 직접 붙여넣어 주세요.',
      );
    }
  };

  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(
        new ExtractionError(
          'TIMEOUT',
          '파일이 커서 읽는 데 오래 걸려요. 다시 시도하거나 직접 붙여넣어 주세요.',
        ),
      );
    }, options.timeoutMs);
  });

  try {
    return await Promise.race([work(), timeout]);
  } catch (error) {
    if (error instanceof ExtractionError) throw error;
    throw new ExtractionError(
      'BROKEN_FILE',
      'HWP 파일을 읽지 못했어요. 직접 붙여넣어 주세요.',
    );
  } finally {
    if (timer) clearTimeout(timer);
  }
}
