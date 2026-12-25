import type { StripeServiceState } from '../services/interfaces';

/**
 * Whether a component should start Stripe.js when it renders.
 * After a failed network request the service goes back to the "not started" state (`''`) by itself, after a pause.
 * A setup that Stripe.js rejected stays a `failure` until the component has other options to start with.
 * @param state - Current state of the Stripe service
 * @param optionsChanged - Whether the caller would start with other options than in its last attempt
 */
export const shouldRetryStripeInit = ({ loadStripeStatus }: Pick<StripeServiceState, 'loadStripeStatus'>, optionsChanged = false): boolean =>
  loadStripeStatus === '' || (loadStripeStatus === 'failure' && optionsChanged);
