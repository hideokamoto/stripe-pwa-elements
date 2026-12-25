import type { StripeCheckoutElementsSdk, StripeCurrencySelectorElement } from '@stripe/stripe-js';
import type { ICurrencySelectorElementManager, IStripeService, CurrencySelectorElementState } from './interfaces';
import { createStore } from '@stencil/store';
import { findElement } from '../utils/element-finder';
import { onCheckoutReplaced } from './on-checkout-replaced';
import { requireStripeCheckout } from './stripe-init-guards';

/**
 * Currency Selector Element Manager
 * Manages Stripe Currency Selector Element
 * with dependency injection of StripeService
 */
export class CurrencySelectorElementManager implements ICurrencySelectorElementManager {
  private currencySelectorElement?: StripeCurrencySelectorElement;

  private checkout?: StripeCheckoutElementsSdk;
  private mountedOnCheckout?: Promise<StripeCurrencySelectorElement>;
  private stopFollowingCheckout?: () => void;

  private store = createStore<CurrencySelectorElementState>({
    errorMessage: '',
    selectedCurrency: undefined,
  });

  /**
   * Constructor with dependency injection
   * @param stripeService - Injected Stripe service instance
   */
  constructor(private stripeService: IStripeService) {}

  /**
   * Get current currency selector element state (reactive)
   */
  getState(): CurrencySelectorElementState {
    return this.store.state;
  }

  /**
   * Initialize and mount currency selector element to DOM.
   * The element moves along when a peer replaces the Checkout instance.
   * @param containerElement - Parent element containing mount point
   * @param onCurrencyChange - Optional callback when the currency of the session changes to another one
   * @returns Promise resolving to currency selector element instance
   */
  async initialize(containerElement: HTMLElement, onCurrencyChange?: (currency: string) => void): Promise<StripeCurrencySelectorElement> {
    const checkout = requireStripeCheckout(this.stripeService);

    // Stripe.js creates one currency selector per Checkout instance
    if (this.checkout !== checkout) {
      this.unmount();
      this.checkout = checkout;
      this.stopFollowingCheckout = onCheckoutReplaced(this.stripeService, checkout, () => this.initialize(containerElement, onCurrencyChange));
      this.mountedOnCheckout = this.mountOnCheckout(checkout, containerElement, onCurrencyChange);
    }

    return this.mountedOnCheckout;
  }

  private async mountOnCheckout(
    checkout: StripeCheckoutElementsSdk,
    containerElement: HTMLElement,
    onCurrencyChange?: (currency: string) => void,
  ): Promise<StripeCurrencySelectorElement> {
    const currencySelectorElement = checkout.createCurrencySelectorElement();

    this.currencySelectorElement = currencySelectorElement;
    this.followCurrency(checkout, currencySelectorElement, onCurrencyChange);

    const currencySelectorElementContainer = await findElement(containerElement, '#currency-selector');

    if (this.currencySelectorElement === currencySelectorElement) {
      currencySelectorElement.mount(currencySelectorElementContainer);
    }

    return currencySelectorElement;
  }

  /** Stripe.js documents no change event on the element itself */
  private followCurrency(checkout: StripeCheckoutElementsSdk, element: StripeCurrencySelectorElement, onCurrencyChange?: (currency: string) => void): void {
    const update = ({ currency }: { currency: string }) => {
      const previous = this.store.state.selectedCurrency;

      // Stripe.js cannot remove a change listener, so an old Checkout keeps calling it
      if (this.currencySelectorElement !== element || currency === previous) {
        return;
      }

      this.store.set('selectedCurrency', currency);

      if (previous != null) {
        this.store.set('errorMessage', '');
        onCurrencyChange?.(currency);
      }
    };

    this.store.set('selectedCurrency', undefined);
    checkout.on('change', update);
    void checkout.loadActions().then(result => {
      if (result.type === 'success') {
        update(result.actions.getSession());
      }
    });
  }

  /**
   * Get mounted currency selector element instance
   */
  getElement(): StripeCurrencySelectorElement | undefined {
    return this.currencySelectorElement;
  }

  /**
   * Set error message (triggers reactivity)
   */
  setError(message: string): void {
    this.store.set('errorMessage', message);
  }

  /**
   * Unmount currency selector element
   */
  unmount(): void {
    this.stopFollowingCheckout?.();
    this.stopFollowingCheckout = undefined;
    this.checkout = undefined;

    // Not unmount(): Stripe.js refuses another currency selector on the same Checkout until this one is destroyed
    this.currencySelectorElement?.destroy();
    this.currencySelectorElement = undefined;
  }
}
