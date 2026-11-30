export type ExtractionErrorCode =
  | 'UNSUPPORTED_TYPE'
  | 'TOO_LARGE'
  | 'EMPTY_FILE'
  | 'ENCRYPTED_PDF'
  | 'SCANNED_PDF'
  | 'EMPTY_DOCX'
  | 'ENCRYPTED_HWP'
  | 'UNSUPPORTED_HWP'
  | 'BROKEN_FILE'
  | 'TIMEOUT'
  | 'TOO_SHORT'
  | 'UNKNOWN';

export class ExtractionError extends Error {
  readonly code: ExtractionErrorCode;

  constructor(code: ExtractionErrorCode, message: string) {
    super(message);
    this.name = 'ExtractionError';
    this.code = code;
  }
}
