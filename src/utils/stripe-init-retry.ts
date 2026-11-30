import type { ProgressStatus } from '../interfaces';

/**
 * Whether a Stripe.js load should be started or retried.
 * A load that is already in progress or finished successfully is left alone.
 * @param status - Current `loadStripeStatus`
 * @returns `false` for `success` and `loading`; `true` otherwise
 */
export const shouldRetryStripeInit = (status: ProgressStatus): boolean => status !== 'success' && status !== 'loading';
