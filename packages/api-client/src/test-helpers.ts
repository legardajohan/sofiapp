import type { FetchInit, FetchLike, ResponseLike } from './transport.js';

/** One recorded call to the fake `fetch`. */
export interface FetchCall {
  url: string;
  init: FetchInit;
}

export type Responder = (call: FetchCall) => { status: number; body?: unknown } | Promise<{ status: number; body?: unknown }>;

function response(status: number, body: unknown): ResponseLike {
  return { status, text: async () => (body === undefined ? '' : JSON.stringify(body)) };
}

/** A fake `fetch` that records every call and answers with `responder`. Test-only. */
export function fakeFetch(responder: Responder): { fetch: FetchLike; calls: FetchCall[] } {
  const calls: FetchCall[] = [];
  const fetch: FetchLike = async (url, init) => {
    const call = { url, init };
    calls.push(call);
    const { status, body } = await responder(call);
    return response(status, body);
  };
  return { fetch, calls };
}
