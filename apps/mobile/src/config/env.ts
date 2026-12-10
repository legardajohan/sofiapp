// The only place that reads the environment of the mobile app (MOB-04 plan, MOB-05).
// Expo inlines `EXPO_PUBLIC_*` at build time: never a secret here.

/** API base with the `/api` prefix. Fails loudly instead of calling a wrong host. */
export function getApiUrl(): string {
  const url = process.env.EXPO_PUBLIC_API_URL;
  if (!url) {
    throw new Error('EXPO_PUBLIC_API_URL is not set. Copy apps/mobile/.env.example to apps/mobile/.env.');
  }
  return url;
}
