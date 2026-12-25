import type { ILinkAuthenticationElementManager, IStripeService, LinkAuthenticationElementState } from './interfaces';
import type { StripeElements, StripeLinkAuthenticationElement, StripeLinkAuthenticationElementOptions } from '@stripe/stripe-js';
import { createStore } from '@stencil/store';
import { findElement } from '../utils/element-finder';
import { STRIPE_ELEMENTS_NOT_INITIALIZED_MESSAGE, requireStripeElements } from './stripe-init-guards';

/**
 * Link Authentication Element Manager
 * Manages Stripe Link Authentication Element for email collection and Link authentication
 * with dependency injection of StripeService
 */
export class LinkAuthenticationElementManager implements ILinkAuthenticationElementManager {
  private linkAuthenticationElement?: StripeLinkAuthenticationElement;
  private store = createStore<LinkAuthenticationElementState>({
    errorMessage: '',
    email: undefined,
    complete: undefined,
  });

  /**
   * Constructor with dependency injection
   * @param stripeService - Injected Stripe service instance
   */
  constructor(private stripeService: IStripeService) {}

  /**
   * Get current link authentication element state (reactive)
   */
  getState(): LinkAuthenticationElementState {
    return this.store.state;
  }

  /**
   * Register state change listener
   * @param key - State property to watch
   * @param callback - Callback function invoked when property changes
   * @returns Unsubscribe function
   */
  onChange<K extends keyof LinkAuthenticationElementState>(key: K, callback: (newValue: LinkAuthenticationElementState[K]) => void): () => void {
    return this.store.onChange(key, callback);
  }

  /**
   * Initialize and mount link authentication element to DOM
   * @param containerElement - Parent element containing mount point
   * @param options - Optional configuration for Link Authentication Element
   * @returns Promise resolving to link authentication element instance
   */
  async initialize(containerElement: HTMLElement, options?: StripeLinkAuthenticationElementOptions): Promise<StripeLinkAuthenticationElement> {
    const elements = this.requireElementsWithPaymentDetails();

    // Unmount if already initialized
    if (this.linkAuthenticationElement != null) {
      this.unmount();
    }

    // The values of a previous element do not apply to the new one
    this.store.set('email', undefined);
    this.store.set('complete', undefined);

    // Create link authentication element
    const linkAuthentication = elements.create('linkAuthentication', options);

    this.linkAuthenticationElement = linkAuthentication;

    // Listen for change events
    linkAuthentication.on('change', event => {
      // Unconditionally set email from event.value.email
      // This handles all cases: valid email, empty string, or undefined
      this.store.set('email', event.value?.email);
      this.store.set('complete', event.complete);
    });

    const linkAuthenticationElementDiv = await findElement(containerElement, '#link-authentication-element');

    if (this.linkAuthenticationElement === linkAuthentication) {
      linkAuthentication.mount(linkAuthenticationElementDiv);
    }

    return linkAuthentication;
  }

  /** Stripe.js creates this element only from an Elements group with a client secret or a mode */
  private requireElementsWithPaymentDetails(): StripeElements {
    if (this.stripeService.state.elementsHavePaymentDetails === true) {
      return requireStripeElements(this.stripeService);
    }

    const stripe = this.stripeService.getStripe();

    if (stripe == null) {
      throw new Error(STRIPE_ELEMENTS_NOT_INITIALIZED_MESSAGE);
    }

    // Placeholder details: no payment is made with this group
    return stripe.elements({ mode: 'setup', currency: 'usd' });
  }

  /**
   * Get mounted link authentication element instance
   */
  getElement(): StripeLinkAuthenticationElement | undefined {
    return this.linkAuthenticationElement;
  }

  /**
   * Set error message (triggers reactivity)
   */
  setError(message: string): void {
    this.store.set('errorMessage', message);
  }

  /**
   * Unmount link authentication element
   */
  unmount(): void {
    // Not unmount(): Stripe.js refuses another element of this type until this one is destroyed
    this.linkAuthenticationElement?.destroy();
    this.linkAuthenticationElement = undefined;
  }
}
