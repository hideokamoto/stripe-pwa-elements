import type { IStripeService } from '../services/interfaces';

export const emitStripeLoadFailedIfNeeded = (service: IStripeService, emit?: () => void): void => {
  if (service.state.loadStripeStatus === 'failure') {
    emit?.();
  }
};
