declare module 'mammoth/mammoth.browser' {
  export interface MammothResult {
    value: string;
    messages?: Array<{ type?: string; message?: string }>;
  }

  export interface MammothBrowser {
    extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<MammothResult>;
  }

  export function extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<MammothResult>;

  const mammoth: MammothBrowser;
  export default mammoth;
}
