import type { StripeServiceState } from '../services/interfaces';

/**
 * Whether a Stripe.js load should be started or retried.
 * A load that is already in progress or finished successfully is left alone.
 * So is a setup that Stripe.js rejected (`IntegrationError`): the same call fails again until the integration is corrected.
 * @param state - Current state of the Stripe service
 * @param optionsChanged - Whether the caller would start with other options than in its last attempt
 */
export const shouldRetryStripeInit = ({ loadStripeStatus, loadError }: Pick<StripeServiceState, 'loadStripeStatus' | 'loadError'>, optionsChanged = false): boolean => {
  if (loadStripeStatus === 'failure') {
    return optionsChanged || (loadError as Error | undefined)?.name !== 'IntegrationError';
  }

  return loadStripeStatus === '';
};
