import type { Stripe, StripeCardNumberElement, PaymentIntentResult, SetupIntentResult } from '@stripe/stripe-js';
import { IntentType, InitStripeOptions } from '../../interfaces';

/**
 * Build the `InitStripeOptions` object from an optional connected-account id.
 * Returns `undefined` when no account is provided, mirroring the behavior
 * expected by `initStripe` (so the second argument can be omitted entirely).
 * @param stripeAccount Optional connected-account id
 * @returns InitStripeOptions when an account id exists, otherwise undefined
 */
export const buildInitStripeOptionsFromAccount = (stripeAccount?: string): InitStripeOptions | undefined => {
  if (stripeAccount != null && stripeAccount !== '') {
    return { stripeAccount };
  }

  return undefined;
};

/**
 * Confirm a Stripe card intent, dispatching to `confirmCardPayment` or
 * `confirmCardSetup` based on the configured intent type.
 * @param stripe The loaded Stripe.js instance
 * @param intentType Whether this is a payment or setup intent
 * @param intentClientSecret The client secret of the intent to confirm
 * @param cardNumberElement The Stripe card number element to confirm with
 * @param zipCode Postal code from the component's zip field, sent as `billing_details.address.postal_code`
 * @returns The PaymentIntent or SetupIntent confirmation result
 */
export const confirmCardIntent = (
  stripe: Stripe,
  intentType: IntentType,
  intentClientSecret: string,
  cardNumberElement: StripeCardNumberElement,
  zipCode?: string,
): Promise<PaymentIntentResult | SetupIntentResult> => {
  const data = {
    payment_method: {
      card: cardNumberElement,
      ...(zipCode ? { billing_details: { address: { postal_code: zipCode } } } : {}),
    },
  };

  return intentType === 'payment' ? stripe.confirmCardPayment(intentClientSecret, data) : stripe.confirmCardSetup(intentClientSecret, data);
};
