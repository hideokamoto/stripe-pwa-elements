import type { Stripe, StripeElements, StripeCheckoutElementsSdk, ConfirmPaymentData, ConfirmSetupData } from '@stripe/stripe-js';
import type { IntentType, ProgressStatus } from '../../interfaces';
import { StripeAPIError } from '../../utils/error';
import type { PaymentElementSubmitEvent } from './stripe-payment-element';

/**
 * Determine whether the submit button should be disabled.
 * For Checkout Session mode: the checkout is ready once Stripe finished loading.
 * For Payment Intent / Setup Intent mode: an intent client secret must be present.
 * The button stays disabled after a successful payment as well: the intent or
 * checkout is already confirmed and cannot be submitted again.
 * @param params progress / loading state and the current mode information
 * @returns true when the submit button should be disabled
 */
export const isSubmitButtonDisabled = (params: {
  progress: ProgressStatus;
  isCheckoutSession: boolean;
  loadStripeStatus: ProgressStatus;
  intentClientSecret?: string;
}): boolean => {
  const { progress, isCheckoutSession, loadStripeStatus, intentClientSecret } = params;
  const hasValidSecret = isCheckoutSession ? loadStripeStatus === 'success' : intentClientSecret != null && intentClientSecret !== '';

  return progress === 'loading' || progress === 'success' || !hasValidSecret;
};

/**
 * Params accepted by both `confirmPayment` and `confirmSetup` on top of `return_url`
 */
export type ExtraConfirmParams = Pick<ConfirmPaymentData & ConfirmSetupData, 'payment_method_data' | 'shipping'>;

/**
 * Run the default Stripe confirmation flow for Payment Intent / Setup Intent mode.
 * Calls `confirmPayment` or `confirmSetup` depending on the intent type.
 * @param stripe the loaded Stripe.js instance
 * @param elements the Stripe Elements instance bound to the payment element
 * @param intentType the configured intent type
 * @param returnUrl the URL Stripe should redirect back to when required
 * @param extraConfirmParams optional params merged into `confirmParams` (for example `payment_method_data.billing_details`)
 * @returns the confirmation result
 * @throws StripeAPIError when Stripe returns an error
 */
export const confirmPaymentOrSetup = async (stripe: Stripe, elements: StripeElements, intentType: IntentType, returnUrl: string, extraConfirmParams?: ExtraConfirmParams) => {
  const result = await (() => {
    if (intentType === 'payment') {
      return stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: returnUrl,
          ...extraConfirmParams,
        },
        redirect: 'if_required',
      });
    }

    return stripe.confirmSetup({
      elements,
      confirmParams: {
        return_url: returnUrl,
        ...extraConfirmParams,
      },
      redirect: 'if_required',
    });
  })();

  if (result.error) {
    throw new StripeAPIError(result.error);
  }

  return result;
};

/**
 * Resolve the mode-specific properties for a submit event.
 * Picks the Checkout or Elements payload depending on the active mode and
 * reports a descriptive error string when the required instance is missing.
 * @param params the resolved Stripe instances and client secrets for the current mode
 * @returns the submit event props, or an error message when an instance is missing
 */
export const buildSubmitEventProps = (params: {
  stripe: Stripe;
  isCheckoutSession: boolean;
  checkout?: StripeCheckoutElementsSdk;
  checkoutSessionClientSecret?: string;
  elements?: StripeElements;
  intentClientSecret?: string;
}): { props: PaymentElementSubmitEvent } | { error: string } => {
  const { stripe, isCheckoutSession, checkout, checkoutSessionClientSecret, elements, intentClientSecret } = params;

  const props: PaymentElementSubmitEvent = {
    stripe,
  };

  if (isCheckoutSession) {
    // Checkout Session mode
    if (checkout == null) {
      return { error: 'Checkout not properly initialized' };
    }

    props.checkout = checkout;
    props.checkoutSessionClientSecret = checkoutSessionClientSecret;

    return { props };
  }

  // Payment Intent / Setup Intent mode
  if (elements == null) {
    return { error: 'Elements not properly initialized' };
  }

  props.elements = elements;
  props.intentClientSecret = intentClientSecret;

  return { props };
};
