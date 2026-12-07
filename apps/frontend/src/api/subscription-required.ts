import axios from 'axios';
import { SUBSCRIPTION_REQUIRED_CODE } from '@sofiapp/shared';

type Handler = () => void;

let handler: Handler | null = null;

/** True for a 402 whose body carries the SUBSCRIPTION_REQUIRED code (ADR 0025). */
export function isSubscriptionRequiredError(error: unknown): boolean {
  if (!axios.isAxiosError(error) || error.response?.status !== 402) return false;
  const data = error.response.data as { code?: unknown } | undefined;
  return data?.code === SUBSCRIPTION_REQUIRED_CODE;
}

/** Registers who reacts to a 402 (the layout). The HTTP client never knows query keys. */
export function setSubscriptionRequiredHandler(next: Handler | null): void {
  handler = next;
}

export function notifySubscriptionRequired(): void {
  handler?.();
}
