// The few globals that both the browser and React Native provide (MOB-03). Declared here, and only
// for this package's own compilation, so it builds with `lib: ["ES2022"]` and without DOM or Node
// types. Not part of the public API: `fetch` itself is injected (see `FetchLike`).

interface PlatformAbortSignal {
  readonly aborted: boolean;
}

declare const AbortController: {
  new (): { readonly signal: PlatformAbortSignal; abort(): void };
};

declare function setTimeout(callback: () => void, ms: number): unknown;
declare function clearTimeout(handle: unknown): void;

/** `FormData` exists in the browser and in React Native; only built and passed along (MOB-07). */
declare const FormData: {
  new (): { append(name: string, value: unknown, fileName?: string): void };
};
