import type { StripeCheckoutElementsSdk } from '@stripe/stripe-js';
import type { IStripeService } from './interfaces';

/**
 * Follow the Checkout instance of a service that peers share. A peer that initializes the session again
 * replaces the instance, and Stripe.js only confirms with the elements that were created from the current one.
 * @param stripeService - Service that holds the Checkout
 * @param checkout - Checkout instance the element of the caller came from, if any
 * @param onReplaced - Called once another Checkout instance is ready
 * @param options.followRemoval - Also call it once the group has no Checkout any more, for an element that a plain Elements group can hold
 * @returns Function that stops following
 */
export function onCheckoutReplaced(
  stripeService: IStripeService,
  checkout: StripeCheckoutElementsSdk | undefined,
  onReplaced: () => Promise<unknown>,
  { followRemoval = false }: { followRemoval?: boolean } = {},
): () => void {
  let stopped = false;
  const unsubscribe = stripeService.onChange('loadStripeStatus', status => {
    const current = stripeService.getCheckout();

    if (stopped || status !== 'success' || current === checkout || (current == null && !followRemoval)) {
      return;
    }

    onReplaced().catch(error => console.error(error));
  });

  return () => {
    stopped = true;
    // The store skips a listener when another one is removed while it notifies them, so remove this one afterwards
    queueMicrotask(unsubscribe);
  };
}
