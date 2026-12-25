import type { StripeAddressElement, StripeAddressElementOptions, StripeCheckoutElementsSdk } from '@stripe/stripe-js';
import type { IAddressElementManager, IStripeService, AddressElementState } from './interfaces';
import { createStore } from '@stencil/store';
import { findElement } from '../utils/element-finder';
import { onCheckoutReplaced } from './on-checkout-replaced';
import { requireStripeElements } from './stripe-init-guards';

/**
 * Address Element Manager
 * Manages Stripe Address Element
 * with dependency injection of StripeService
 */
export class AddressElementManager implements IAddressElementManager {
  private addressElement?: StripeAddressElement;
  private stopFollowingCheckout?: () => void;
  private store = createStore<AddressElementState>({
    errorMessage: '',
    isComplete: false,
  });

  /**
   * Constructor with dependency injection
   * @param stripeService - Injected Stripe service instance
   */
  constructor(private stripeService: IStripeService) {}

  /**
   * Get current address element state (reactive)
   */
  getState(): AddressElementState {
    return this.store.state;
  }

  /**
   * Initialize and mount address element to DOM.
   * When a peer in the group starts a Checkout Session, the element moves to it, so that the session receives the address.
   * It moves back when the group leaves the session.
   * @param containerElement - Parent element containing mount point
   * @param options - Address element options
   * @returns Promise resolving to address element instance
   */
  async initialize(containerElement: HTMLElement, options?: StripeAddressElementOptions): Promise<StripeAddressElement> {
    const checkout = this.stripeService.getCheckout();
    const elementOptions = options || { mode: 'billing' };

    this.unmount();

    const addressElement = checkout != null ? this.createOnCheckout(checkout, elementOptions) : requireStripeElements(this.stripeService).create('address', elementOptions);

    this.addressElement = addressElement;
    this.stopFollowingCheckout = onCheckoutReplaced(this.stripeService, checkout, () => this.initialize(containerElement, options), { followRemoval: true });

    // Listen for changes
    addressElement.on('change', event => {
      // StripeAddressElementChangeEvent doesn't have an error property
      // Errors are handled through the complete property and validation
      this.store.set('errorMessage', '');
      this.store.set('isComplete', event.complete);
    });

    const addressElementContainer = await findElement(containerElement, '#shipping-address-element, #billing-address-element, #address-element');

    if (this.addressElement === addressElement) {
      addressElement.mount(addressElementContainer);
    }

    return addressElement;
  }

  /** The Checkout Session decides the countries and default values, and Stripe.js rejects those options here */
  private createOnCheckout(checkout: StripeCheckoutElementsSdk, { mode, contacts, display, fields }: StripeAddressElementOptions): StripeAddressElement {
    const options = {
      ...(contacts != null ? { contacts } : {}),
      ...(display != null ? { display } : {}),
      ...(fields != null ? { fields } : {}),
    };

    return mode === 'shipping' ? checkout.createShippingAddressElement(options) : checkout.createBillingAddressElement(options);
  }

  /**
   * Get mounted address element instance
   */
  getElement(): StripeAddressElement | undefined {
    return this.addressElement;
  }

  /**
   * Set error message (triggers reactivity)
   */
  setError(message: string): void {
    this.store.set('errorMessage', message);
  }

  /**
   * Unmount address element
   */
  unmount(): void {
    this.stopFollowingCheckout?.();
    this.stopFollowingCheckout = undefined;

    // Not unmount(): Stripe.js refuses another element of this type until this one is destroyed
    this.addressElement?.destroy();
    this.addressElement = undefined;
  }
}
