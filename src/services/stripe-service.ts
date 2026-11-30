import { loadStripe, Stripe, StripeElements, StripeElementsOptionsClientSecret, StripeElementsOptionsMode, StripeCheckoutElementsSdk, type Appearance } from '@stripe/stripe-js';
import { createStore } from '@stencil/store';
import type { IStripeService, StripeServiceState, CheckoutSessionOptions } from './interfaces';

/**
 * Core Stripe Service
 * Manages Stripe.js initialization and Elements instance only
 * Does NOT manage specific element types (Card, Payment, etc.)
 */
class StripeServiceClass implements IStripeService {
  private store = createStore<StripeServiceState>({
    loadStripeStatus: '',
    applicationName: 'stripe-pwa-elements',
    isCheckoutSession: false,
  });

  private intentClientSecret?: string;

  /** Checkout Session client secret of the active checkout instance, when one exists */
  private checkoutClientSecret?: string;

  /** Client secret that the current Elements instance was actually created with */
  private elementsBoundSecret?: string;

  private elementsAppearance?: Appearance;

  private customerSessionClientSecret?: string;

  /** Serialized `elementsOptions` of the last init, used to detect real changes */
  private elementsOptionsKey?: string;

  /** Serialized appearance / customer session passed with a client-secret-bound Elements group */
  private boundElementsOptionsKey?: string;

  /** Incremented on every init so that a slower, older call cannot overwrite newer state */
  private initGeneration = 0;

  private changeListeners: Map<string, Array<() => void>> = new Map();

  /**
   * Get the reactive state object
   * Components can use this directly in render() for automatic reactivity
   */
  get state(): StripeServiceState {
    return this.store.state;
  }

  /**
   * Register a callback for when a specific state property changes
   * @param key - The state property to watch
   * @param callback - Function to call when the property changes
   * @returns Unsubscribe function
   */
  onChange<K extends keyof StripeServiceState>(key: K, callback: (newValue: StripeServiceState[K]) => void): () => void {
    const dispose = this.store.onChange(key, callback);

    // Track listeners for cleanup
    if (!this.changeListeners.has(key as string)) {
      this.changeListeners.set(key as string, []);
    }

    this.changeListeners.get(key as string).push(dispose);

    return dispose;
  }

  /**
   * Initialize Stripe.js client with Payment Intent mode
   * @param publishableKey - Your Stripe publishable API key
   * @param options - Optional configuration. `clientSecret` is the PaymentIntent / SetupIntent client secret;
   * `elementsOptions` (mode / amount / currency) is used to create Elements when there is no client secret.
   * `clientSecret` takes priority when both are given.
   * Omitting `clientSecret` does not leave an active Checkout Session on this service.
   * Passing a different client secret does.
   */
  async initialize(
    publishableKey: string,
    options?: {
      stripeAccount?: string;
      applicationName?: string;
      clientSecret?: string;
      elementsOptions?: StripeElementsOptionsMode;
      appearance?: Appearance;
      customerSessionClientSecret?: string;
    },
  ): Promise<void> {
    const clientSecretForMatch = options != null && 'clientSecret' in options ? options.clientSecret : this.intentClientSecret;
    const hasClientSecret = clientSecretForMatch != null && clientSecretForMatch !== '';
    // A client secret owns the Elements instance. mode / amount / currency are not applied, so they must not force a rebuild.
    const elementsOptionsKey = !hasClientSecret && options?.elementsOptions != null ? JSON.stringify(options.elementsOptions) : undefined;

    if (options != null && 'appearance' in options) {
      this.elementsAppearance = options.appearance;
    }

    if (options != null && 'customerSessionClientSecret' in options) {
      this.customerSessionClientSecret = options.customerSessionClientSecret;
    }

    const boundElementsOptionsKey = hasClientSecret
      ? JSON.stringify({
          appearance: this.elementsAppearance,
          customerSessionClientSecret: this.customerSessionClientSecret,
        })
      : undefined;

    const clientSecretProvided = options != null && 'clientSecret' in options;
    const incomingClientSecret = clientSecretProvided ? options.clientSecret : undefined;
    const checkoutActive = this.store.state.isCheckoutSession === true && this.checkoutClientSecret != null && this.checkoutClientSecret !== '';
    const preserveCheckout = checkoutActive && (!clientSecretProvided || incomingClientSecret === this.checkoutClientSecret);
    const elementsAlreadyBoundToCheckout =
      preserveCheckout && this.store.state.elements != null && this.elementsBoundSecret != null && this.elementsBoundSecret === this.checkoutClientSecret;

    // Capture the previous config before overwriting it, so we can detect real changes.
    // Checkout mode still reuses Elements that were created for that Checkout secret.
    const configMatches =
      this.store.state.stripe != null &&
      (elementsAlreadyBoundToCheckout || !this.store.state.isCheckoutSession) &&
      this.store.state.publishableKey === publishableKey &&
      this.store.state.stripeAccount === options?.stripeAccount &&
      (preserveCheckout || this.intentClientSecret === clientSecretForMatch) &&
      this.elementsOptionsKey === elementsOptionsKey &&
      this.boundElementsOptionsKey === boundElementsOptionsKey;

    this.store.state.publishableKey = publishableKey;

    if (!preserveCheckout) {
      this.store.state.isCheckoutSession = false;
      this.checkoutClientSecret = undefined;
    }

    if (options != null && 'clientSecret' in options) {
      this.intentClientSecret = options.clientSecret;
    }

    this.elementsOptionsKey = elementsOptionsKey;
    this.boundElementsOptionsKey = boundElementsOptionsKey;
    this.assignAccountAndApplicationName(options);

    if (configMatches && this.store.state.loadStripeStatus === 'loading') {
      return;
    }

    const isUpToDate = configMatches && this.store.state.loadStripeStatus === 'success';

    if (isUpToDate) {
      return;
    }

    const generation = ++this.initGeneration;

    await this.loadAndMountStripe(publishableKey, options?.stripeAccount, generation, 'Failed to load Stripe.js:', stripe => {
      const boundSecret = preserveCheckout && !clientSecretProvided ? this.checkoutClientSecret : this.intentClientSecret;

      if (boundSecret != null && boundSecret !== '') {
        this.store.state.elements = stripe.elements(this.clientSecretElementsOptions(boundSecret));
        this.store.state.elementsBoundToClientSecret = true;
        this.elementsBoundSecret = boundSecret;
      } else if (options?.elementsOptions != null) {
        this.store.state.elements = stripe.elements(options.elementsOptions);
        this.store.state.elementsBoundToClientSecret = false;
        this.elementsBoundSecret = undefined;
      } else {
        this.store.state.elements = stripe.elements();
        this.store.state.elementsBoundToClientSecret = false;
        this.elementsBoundSecret = undefined;
      }

      if (!preserveCheckout) {
        this.store.state.checkout = undefined;
      }
    });
  }

  /**
   * Initialize Stripe.js client with Checkout Session mode
   * @param publishableKey - Your Stripe publishable API key
   * @param checkoutSessionClientSecret - The client secret from Checkout Session
   * @param options - Optional configuration (`clientSecret` is the PaymentIntent / SetupIntent client secret)
   */
  async initializeWithCheckoutSession(
    publishableKey: string,
    checkoutSessionClientSecret: string,
    options?: { stripeAccount?: string; applicationName?: string } & CheckoutSessionOptions,
  ): Promise<void> {
    const generation = ++this.initGeneration;
    const keepElements = this.elementsBoundSecret != null && this.elementsBoundSecret === checkoutSessionClientSecret && this.store.state.elements != null;

    this.store.state.publishableKey = publishableKey;
    this.store.state.isCheckoutSession = true;
    this.checkoutClientSecret = checkoutSessionClientSecret;
    this.assignAccountAndApplicationName(options);

    await this.loadAndMountStripe(publishableKey, options?.stripeAccount, generation, 'Failed to initialize Stripe Checkout:', stripe => {
      this.store.state.checkout = stripe.initCheckoutElementsSdk({
        clientSecret: checkoutSessionClientSecret,
        elementsOptions: options?.elementsOptions,
        defaultValues: options?.defaultValues,
      });

      if (!keepElements) {
        this.store.state.elements = undefined;
        this.store.state.elementsBoundToClientSecret = false;
        this.elementsBoundSecret = undefined;
      }
    });
  }

  private clientSecretElementsOptions(clientSecret: string): StripeElementsOptionsClientSecret {
    const clientOptions: StripeElementsOptionsClientSecret = { clientSecret };

    if (this.elementsAppearance != null) {
      clientOptions.appearance = this.elementsAppearance;
    }

    if (this.customerSessionClientSecret != null && this.customerSessionClientSecret !== '') {
      clientOptions.customerSessionClientSecret = this.customerSessionClientSecret;
    }

    return clientOptions;
  }

  private assignAccountAndApplicationName(options?: { stripeAccount?: string; applicationName?: string }): void {
    if (options != null && 'stripeAccount' in options) {
      const account = options.stripeAccount;

      this.store.state.stripeAccount = account != null && account !== '' ? account : undefined;
    }

    if (options?.applicationName != null && options.applicationName !== '') {
      this.store.state.applicationName = options.applicationName;
    }
  }

  private async loadAndMountStripe(
    publishableKey: string,
    stripeAccount: string | undefined,
    generation: number,
    failureMessage: string,
    useStripe: (stripe: Stripe) => void,
  ): Promise<void> {
    this.store.state.loadError = undefined;
    this.store.state.loadStripeStatus = 'loading';

    try {
      const stripe = await loadStripe(publishableKey, {
        stripeAccount,
      });

      if (generation !== this.initGeneration) {
        return;
      }

      stripe.registerAppInfo({
        name: this.store.state.applicationName,
      });

      this.store.state.stripe = stripe;
      useStripe(stripe);
      this.store.state.loadStripeStatus = 'success';
    } catch (e) {
      if (generation !== this.initGeneration) {
        return;
      }

      console.error(failureMessage, e);
      this.store.state.loadError = e;
      this.store.state.loadStripeStatus = 'failure';
    }
  }

  /**
   * Get the current Stripe instance
   */
  getStripe(): Stripe | undefined {
    return this.store.state.stripe;
  }

  /**
   * Get the current Elements instance
   */
  getElements(): StripeElements | undefined {
    return this.store.state.elements;
  }

  /**
   * Get the current Checkout instance (for Checkout Session mode)
   */
  getCheckout(): StripeCheckoutElementsSdk | undefined {
    return this.store.state.checkout;
  }

  /**
   * Reset the service to initial state
   * Useful for testing and cleanup
   */
  reset(): void {
    this.store.reset();
    this.intentClientSecret = undefined;
    this.checkoutClientSecret = undefined;
    this.elementsBoundSecret = undefined;
    this.elementsAppearance = undefined;
    this.customerSessionClientSecret = undefined;
    this.elementsOptionsKey = undefined;
    this.boundElementsOptionsKey = undefined;
    this.initGeneration = 0;
  }

  /**
   * Dispose of all listeners and reset state
   * Should be called in test cleanup
   */
  dispose(): void {
    // Dispose all onChange listeners
    this.changeListeners.forEach(listeners => {
      listeners.forEach(dispose => dispose());
    });
    this.changeListeners.clear();

    // Dispose the store
    this.store.dispose();
  }
}

/**
 * Singleton instance of StripeService (for backward compatibility)
 * New code should use ServiceFactory for better testability
 *
 * @deprecated Use ServiceFactory.createStripeService() for better DI support
 */
export const StripeService = new StripeServiceClass();

/**
 * Export class for DI usage
 */
export { StripeServiceClass };
