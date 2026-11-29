import type { IStripeService } from '../services/interfaces';

/**
 * Emits once when {@link IStripeService} finished loading Stripe.js with a failure status.
 */
export const emitStripeLoadFailedIfNeeded = (service: IStripeService, emit?: () => void): void => {
  if (service.state.loadStripeStatus === 'failure') {
    emit?.();
  }
};