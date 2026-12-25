import type { IStripeService } from '../services/interfaces';

/**
 * Run `onReady` once Stripe.js is loaded, also when a peer in the group loads it after this attempt failed.
 * @param isCurrent - False once the component started a newer attempt, which then runs its own `onReady`
 */
export const whenStripeLoaded = async (service: Pick<IStripeService, 'state' | 'onChange'>, onReady: () => Promise<void> | void, isCurrent: () => boolean): Promise<void> => {
  if (!isCurrent()) {
    return;
  }

  if (service.state.loadStripeStatus === 'success') {
    await onReady();

    return;
  }

  const unsubscribe = service.onChange('loadStripeStatus', async status => {
    if (isCurrent() && status !== 'success') {
      return;
    }

    // The await also keeps the store from skipping a listener, which it does when one is removed while it notifies them
    await (isCurrent() ? onReady() : undefined);
    unsubscribe();
  });
};
