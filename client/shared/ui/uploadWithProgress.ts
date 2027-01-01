export interface UploadWithProgressOptions {
  url: string;
  file: Blob;
  fieldName?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxRetries?: number;
  onProgress?: (percent: number) => void;
}

export interface UploadController {
  promise: Promise<{ status: number; responseText: string }>;
  cancel: () => void;
}

export function uploadWithProgress(options: UploadWithProgressOptions): UploadController {
  const {
    url,
    file,
    fieldName = 'file',
    headers = {},
    timeoutMs = 30_000,
    maxRetries = 2,
    onProgress,
  } = options;

  let cancelled = false;
  let activeXhr: XMLHttpRequest | null = null;

  const cancel = () => {
    cancelled = true;
    activeXhr?.abort();
  };

  const attemptUpload = (attempt: number): Promise<{ status: number; responseText: string }> =>
    new Promise((resolve, reject) => {
      if (cancelled) {
        reject(new Error('Upload cancelled'));
        return;
      }

      const xhr = new XMLHttpRequest();
      activeXhr = xhr;
      xhr.open('POST', url, true);
      xhr.timeout = timeoutMs;

      for (const [key, value] of Object.entries(headers)) {
        xhr.setRequestHeader(key, value);
      }

      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable || !onProgress) return;
        const pct = Math.min(100, Math.max(0, Math.round((event.loaded / event.total) * 100)));
        onProgress(pct);
      };

      const retryOrReject = (reason: Error) => {
        activeXhr = null;
        if (cancelled) {
          reject(new Error('Upload cancelled'));
          return;
        }
        if (attempt < maxRetries) {
          const delayMs = 400 * (attempt + 1);
          setTimeout(() => {
            attemptUpload(attempt + 1).then(resolve, reject);
          }, delayMs);
          return;
        }
        reject(reason);
      };

      xhr.onload = () => {
        activeXhr = null;
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100);
          resolve({ status: xhr.status, responseText: xhr.responseText });
          return;
        }
        if (xhr.status >= 500 || xhr.status === 429) {
          retryOrReject(new Error(`Upload failed with HTTP ${xhr.status}`));
          return;
        }
        reject(new Error(`Upload rejected with HTTP ${xhr.status}`));
      };

      xhr.onerror = () => retryOrReject(new Error('Network error during upload'));
      xhr.ontimeout = () => retryOrReject(new Error('Upload timed out'));
      xhr.onabort = () => {
        activeXhr = null;
        reject(new Error('Upload cancelled'));
      };

      const form = new FormData();
      form.append(fieldName, file);
      xhr.send(form);
    });

  return {
    promise: attemptUpload(0),
    cancel,
  };
}
