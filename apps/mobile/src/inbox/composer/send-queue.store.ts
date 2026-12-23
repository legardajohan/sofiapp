import type { UploadFile } from '@sofiapp/api-client';
import { create } from 'zustand';

// MOB-07 (decision 4): sends waiting for the network or for the API, in memory. Each one keeps its
// `Idempotency-Key` from the first try, so a retry never sends a second WhatsApp. They are lost
// when the app closes: the thread warns while any is pending.

export type PendingPayload =
  | { kind: 'text'; text: string }
  | { kind: 'media'; file: UploadFile & { uri: string; name: string }; caption: string; mediaKind: 'image' | 'video' | 'document' }
  | { kind: 'audio'; file: UploadFile & { uri: string; name: string }; durationSeconds: number }
  | { kind: 'template'; templateId: string; templateName: string; params: string[]; preview: string };

/**
 * - `sending`: on its way (uploads report `progress`).
 * - `queued`: no network; leaves on its own when the connection comes back.
 * - `failed`: the API refused it (closed window, quota, Meta); the advisor retries or discards it.
 */
export type PendingStatus = 'sending' | 'queued' | 'failed';

export interface PendingSend {
  localId: string;
  conversationId: string;
  idempotencyKey: string;
  payload: PendingPayload;
  status: PendingStatus;
  /** Upload progress, 0–100, while an attachment is sending. */
  progress: number | null;
  /** Why it failed, ready to show. */
  error: string | null;
  createdAt: string;
}

interface SendQueueState {
  items: PendingSend[];
  add(item: PendingSend): void;
  update(localId: string, patch: Partial<Pick<PendingSend, 'status' | 'progress' | 'error'>>): void;
  remove(localId: string): void;
}

export const useSendQueue = create<SendQueueState>((set) => ({
  items: [],
  add: (item) => set((state) => ({ items: [...state.items, item] })),
  update: (localId, patch) =>
    set((state) => ({ items: state.items.map((i) => (i.localId === localId ? { ...i, ...patch } : i)) })),
  remove: (localId) => set((state) => ({ items: state.items.filter((i) => i.localId !== localId) })),
}));

/** The pending sends of one conversation, oldest first. */
export function usePendingSends(conversationId: string): PendingSend[] {
  const items = useSendQueue((state) => state.items);
  return items.filter((i) => i.conversationId === conversationId);
}

/** How many sends would be lost if the app closed now. */
export function usePendingCount(): number {
  return useSendQueue((state) => state.items.filter((i) => i.status !== 'failed').length);
}
