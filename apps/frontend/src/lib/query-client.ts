import { QueryClient } from '@tanstack/react-query';
import { isSubscriptionRequiredError } from '../api/subscription-required.js';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,
      // One retry as always, except a 402 SUBSCRIPTION_REQUIRED: retrying will not change it.
      retry: (failureCount, error) => !isSubscriptionRequiredError(error) && failureCount < 1,
    },
  },
});
