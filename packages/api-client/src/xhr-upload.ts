import type { FetchInit, ResponseLike, UploadLike } from './transport.js';

/**
 * The part of `XMLHttpRequest` an upload needs. The browser and React Native both provide it, and
 * both report `upload.onprogress`, which `fetch` cannot (MOB-07).
 */
export interface XhrLike {
  open(method: string, url: string): void;
  setRequestHeader(name: string, value: string): void;
  send(body?: unknown): void;
  timeout: number;
  withCredentials: boolean;
  readonly status: number;
  readonly responseText: string;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  ontimeout: (() => void) | null;
  readonly upload: { onprogress: ((event: { loaded: number; total: number; lengthComputable: boolean }) => void) | null };
}

/** Builds the transport's `upload` from the platform's `XMLHttpRequest`. */
export function createXhrUpload(createXhr: () => XhrLike): UploadLike {
  return (url: string, init: FetchInit, { onProgress, timeoutMs }) =>
    new Promise<ResponseLike>((resolve, reject) => {
      const xhr = createXhr();
      xhr.open(init.method, url);
      for (const [name, value] of Object.entries(init.headers)) xhr.setRequestHeader(name, value);
      xhr.withCredentials = init.credentials === 'include';
      xhr.timeout = timeoutMs;
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) onProgress(Math.round((event.loaded * 100) / event.total));
      };
      xhr.onload = () => {
        const text = xhr.responseText;
        resolve({ status: xhr.status, text: () => Promise.resolve(text) });
      };
      xhr.onerror = () => reject(new Error('network'));
      xhr.ontimeout = () => reject({ timeout: true });
      xhr.send(init.body);
    });
}
