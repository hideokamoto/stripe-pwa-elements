import type { IPaymentElementManager, IStripeService, PaymentElementState } from './interfaces';
import { createStore } from '@stencil/store';
import type { StripeCheckoutElementsSdk, StripePaymentElement, StripePaymentElementOptions, StripeCheckoutPaymentElementOptions } from '@stripe/stripe-js';
import { findElement } from '../utils/element-finder';
import { onCheckoutReplaced } from './on-checkout-replaced';
import { requireStripeCheckout, requireStripeElements } from './stripe-init-guards';

/**
 * Payment Element Manager
 * Manages Stripe Payment Element (unified payment form)
 * with dependency injection of StripeService
 * Supports both Payment Intent mode and Checkout Session mode
 */
export class PaymentElementManager implements IPaymentElementManager {
  private paymentElement?: StripePaymentElement;

  private checkout?: StripeCheckoutElementsSdk;
  private mountedOnCheckout?: Promise<StripePaymentElement>;
  private stopFollowingCheckout?: () => void;

  private store = createStore<PaymentElementState>({
    errorMessage: '',
  });

  /**
   * Constructor with dependency injection
   * @param stripeService - Injected Stripe service instance
   */
  constructor(private stripeService: IStripeService) {}

  /**
   * Get current payment element state (reactive)
   */
  getState(): PaymentElementState {
    return this.store.state;
  }

  /**
   * Initialize and mount payment element to DOM
   * Supports both Payment Intent mode and Checkout Session mode.
   * In Checkout Session mode the element moves along when a peer replaces the Checkout instance.
   * @param containerElement - Parent element containing mount point
   * @param options - Optional payment element options
   * @returns Promise resolving to payment element instance
   */
  async initialize(containerElement: HTMLElement, options?: StripePaymentElementOptions | StripeCheckoutPaymentElementOptions): Promise<StripePaymentElement> {
    if (this.stripeService.state.isCheckoutSession) {
      return this.initializeOnCheckout(containerElement, options as StripeCheckoutPaymentElementOptions);
    }

    // Unmount if already initialized
    if (this.paymentElement != null) {
      this.unmount();
    }

    const elements = requireStripeElements(this.stripeService);

    const elementOptions: StripePaymentElementOptions = (options as StripePaymentElementOptions) || {};

    return this.mount(elements.create('payment', elementOptions), containerElement);
  }

  private initializeOnCheckout(containerElement: HTMLElement, options?: StripeCheckoutPaymentElementOptions): Promise<StripePaymentElement> {
    const checkout = requireStripeCheckout(this.stripeService);

    // Stripe.js creates one payment element per Checkout instance
    if (this.checkout !== checkout) {
      this.unmount();
      this.checkout = checkout;
      this.stopFollowingCheckout = onCheckoutReplaced(this.stripeService, checkout, () => this.initialize(containerElement, options));
      this.mountedOnCheckout = this.mount(checkout.createPaymentElement(options), containerElement);
    }

    return this.mountedOnCheckout;
  }

  private async mount(paymentElement: StripePaymentElement, containerElement: HTMLElement): Promise<StripePaymentElement> {
    this.paymentElement = paymentElement;

    const paymentElementContainer = await findElement(containerElement, '#payment-element');

    if (this.paymentElement === paymentElement) {
      paymentElement.mount(paymentElementContainer);
    }

    return paymentElement;
  }

  /**
   * Get mounted payment element instance
   */
  getElement(): StripePaymentElement | undefined {
    return this.paymentElement;
  }

  /**
   * Set error message (triggers reactivity)
   */
  setError(message: string): void {
    this.store.set('errorMessage', message);
  }

  /**
   * Unmount payment element
   */
  unmount(): void {
    this.stopFollowingCheckout?.();
    this.stopFollowingCheckout = undefined;
    this.checkout = undefined;

    // Not unmount(): Stripe.js refuses another element of this type until this one is destroyed
    this.paymentElement?.destroy();
    this.paymentElement = undefined;
  }
}
