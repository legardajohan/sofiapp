import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merges NativeWind classes, last one wins (same helper as the web). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
