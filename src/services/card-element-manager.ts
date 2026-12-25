import type { ICardElementManager, IStripeService, CardElementInstances, CardElementState } from './interfaces';
import { i18n } from '../utils/i18n';
import { createStore } from '@stencil/store';
import { findElement } from '../utils/element-finder';
import { requireStripeElements } from './stripe-init-guards';

/**
 * Card Element Manager
 * Manages Stripe Card Elements (cardNumber, cardExpiry, cardCvc)
 * with dependency injection of StripeService
 */
export class CardElementManager implements ICardElementManager {
  private cardElements?: CardElementInstances;
  private store = createStore<CardElementState>({
    errorMessage: '',
    errorSource: undefined,
  });

  /**
   * Constructor with dependency injection
   * @param stripeService - Injected Stripe service instance
   */
  constructor(private stripeService: IStripeService) {}

  /**
   * Get current card element state (reactive)
   */
  getState(): CardElementState {
    return this.store.state;
  }

  /**
   * Initialize and mount card elements to DOM
   * @param containerElement - Parent element containing mount points
   * @returns Promise resolving to card element instances
   */
  async initialize(containerElement: HTMLElement): Promise<CardElementInstances> {
    const elements = requireStripeElements(this.stripeService);

    // Unmount if already initialized
    if (this.cardElements != null) {
      this.unmount();
    }

    const cardNumber = elements.create('cardNumber', {
      placeholder: i18n.t('Card Number'),
    });
    const cardExpiry = elements.create('cardExpiry');
    const cardCVC = elements.create('cardCvc');
    const cardElements: CardElementInstances = { cardNumber, cardExpiry, cardCVC };

    this.cardElements = cardElements;

    cardNumber.on('change', this.handleCardError('cardNumber'));
    cardExpiry.on('change', this.handleCardError('cardExpiry'));
    cardCVC.on('change', this.handleCardError('cardCvc'));

    const [cardNumberElement, cardExpiryElement, cardCVCElement] = await Promise.all(
      ['#card-number', '#card-expiry', '#card-cvc'].map(selector => findElement(containerElement, selector)),
    );

    if (this.cardElements === cardElements) {
      cardNumber.mount(cardNumberElement);
      cardExpiry.mount(cardExpiryElement);
      cardCVC.mount(cardCVCElement);
    }

    return cardElements;
  }

  /**
   * Get mounted card element instances
   */
  getElements(): CardElementInstances | undefined {
    return this.cardElements;
  }

  /**
   * Set error message (triggers reactivity)
   */
  setError(message: string): void {
    this.store.set('errorMessage', message);
  }

  /**
   * Unmount all card elements
   */
  unmount(): void {
    if (this.cardElements == null) {
      return;
    }

    // Not unmount(): Stripe.js refuses other elements of these types until these are destroyed
    this.cardElements.cardNumber?.destroy();
    this.cardElements.cardExpiry?.destroy();
    this.cardElements.cardCVC?.destroy();

    this.cardElements = undefined;
  }

  /**
   * Handle card element errors
   * Only clears error if it's from the same element type
   * Uses store.set() to trigger reactivity
   */
  private handleCardError(elementType: 'cardNumber' | 'cardExpiry' | 'cardCvc') {
    return ({ error }) => {
      if (error) {
        this.store.set('errorMessage', error.message);
        this.store.set('errorSource', elementType);
        return;
      }

      // Only clear error if it originated from the same element
      if (this.store.state.errorSource === elementType) {
        this.store.set('errorMessage', '');
        this.store.set('errorSource', undefined);
      }
    };
  }
}
