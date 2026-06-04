export interface FileUploadPipeOptions {
  mimeTypes: readonly string[];
  maxBytes: number;
  required?: boolean;
}
