import type { IStripeService } from '../services/interfaces';

export const emitStripeLoadFailedIfNeeded = (service: IStripeService, emit?: (error: unknown) => void): void => {
  if (service.state.loadStripeStatus === 'failure') {
    emit?.(service.state.loadError);
  }
};
