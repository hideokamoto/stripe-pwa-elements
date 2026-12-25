import {
  loadStripe,
  Stripe,
  StripeElements,
  StripeElementsOptionsClientSecret,
  StripeElementsOptionsMode,
  StripeCheckoutElementsSdk,
  StripeCheckoutElementsSdkOptions,
  type Appearance,
} from '@stripe/stripe-js';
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

  private checkoutOptions?: StripeCheckoutElementsSdkOptions;

  private elementsAppearance?: Appearance;

  private customerSessionClientSecret?: string;

  /** Serialized `elementsOptions` of the last init, used to detect real changes */
  private elementsOptionsKey?: string;

  /** Serialized appearance / customer session passed with a client-secret-bound Elements group */
  private boundElementsOptionsKey?: string;

  /** Incremented on every init so that a slower, older call cannot overwrite newer state */
  private initGeneration = 0;

  private changeListeners = new Set<() => void>();

  private retryTimer?: ReturnType<typeof setTimeout>;

  /** Failed loads since the last success */
  private failedLoads = 0;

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

    // A shared service outlives its components, so it must not hold on to a listener that is gone
    const unsubscribe = () => {
      dispose();
      this.changeListeners.delete(unsubscribe);
    };

    this.changeListeners.add(unsubscribe);

    return unsubscribe;
  }

  /**
   * Initialize Stripe.js client with Payment Intent mode
   * @param publishableKey - Your Stripe publishable API key
   * @param options - Optional configuration. `clientSecret` is the PaymentIntent / SetupIntent client secret;
   * `elementsOptions` (mode / amount / currency) is used to create Elements when there is no client secret.
   * `clientSecret` takes priority when both are given.
   * An active Checkout Session owns the service: a call without `clientSecret`, or with the one of that session, changes nothing.
   * Passing a different client secret leaves Checkout Session mode.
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
    const clientSecretProvided = options != null && 'clientSecret' in options;
    const checkoutClientSecret = this.checkoutOptions?.clientSecret;
    const checkoutActive = this.store.state.isCheckoutSession === true && checkoutClientSecret != null && checkoutClientSecret !== '';

    if (checkoutActive && (!clientSecretProvided || options.clientSecret === checkoutClientSecret)) {
      return;
    }

    const clientSecretForMatch = clientSecretProvided ? options.clientSecret : this.intentClientSecret;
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

    // Capture the previous config before overwriting it, so we can detect real changes.
    const configMatches =
      this.store.state.stripe != null &&
      !this.store.state.isCheckoutSession &&
      this.store.state.publishableKey === publishableKey &&
      this.store.state.stripeAccount === options?.stripeAccount &&
      this.intentClientSecret === clientSecretForMatch &&
      this.elementsOptionsKey === elementsOptionsKey &&
      this.boundElementsOptionsKey === boundElementsOptionsKey;

    this.store.state.publishableKey = publishableKey;
    this.store.state.isCheckoutSession = false;
    this.checkoutOptions = undefined;

    if (clientSecretProvided) {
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
      if (hasClientSecret) {
        this.store.state.elements = stripe.elements(this.clientSecretElementsOptions(clientSecretForMatch));
        this.store.state.elementsBoundToClientSecret = true;
        this.store.state.elementsHavePaymentDetails = true;
      } else if (options?.elementsOptions != null) {
        this.store.state.elements = stripe.elements(options.elementsOptions);
        this.store.state.elementsBoundToClientSecret = false;
        this.store.state.elementsHavePaymentDetails = true;
      } else {
        this.store.state.elements = stripe.elements();
        this.store.state.elementsBoundToClientSecret = false;
        this.store.state.elementsHavePaymentDetails = false;
      }

      this.store.state.checkout = undefined;
    });
  }

  /**
   * Initialize Stripe.js client with Checkout Session mode
   * @param publishableKey - Your Stripe publishable API key
   * @param checkoutSessionClientSecret - The client secret from Checkout Session
   * @param options - Optional configuration. For the same session, an option that is left out keeps the value a peer gave, and `undefined` clears it
   */
  async initializeWithCheckoutSession(
    publishableKey: string,
    checkoutSessionClientSecret: string,
    options?: { stripeAccount?: string; applicationName?: string; adaptivePricing?: StripeCheckoutElementsSdkOptions['adaptivePricing'] } & CheckoutSessionOptions,
  ): Promise<void> {
    const generation = ++this.initGeneration;
    const { stripeAccount, applicationName: _applicationName, ...sessionOptions } = options ?? {};
    const peerOptions = this.checkoutOptions?.clientSecret === checkoutSessionClientSecret ? this.checkoutOptions : undefined;
    const checkoutOptions: StripeCheckoutElementsSdkOptions = { ...peerOptions, ...sessionOptions, clientSecret: checkoutSessionClientSecret };

    this.store.state.publishableKey = publishableKey;
    this.store.state.isCheckoutSession = true;
    this.checkoutOptions = checkoutOptions;
    this.assignAccountAndApplicationName(options);

    await this.loadAndMountStripe(publishableKey, stripeAccount, generation, 'Failed to initialize Stripe Checkout:', stripe => {
      this.store.state.checkout = stripe.initCheckoutElementsSdk(checkoutOptions);
      this.store.state.elements = undefined;
      this.store.state.elementsBoundToClientSecret = false;
      this.store.state.elementsHavePaymentDetails = false;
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
    clearTimeout(this.retryTimer);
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
      this.failedLoads = 0;
      this.store.state.loadStripeStatus = 'success';
    } catch (e) {
      if (generation !== this.initGeneration) {
        return;
      }

      console.error(failureMessage, e);
      this.store.state.loadError = e;
      this.store.state.loadStripeStatus = 'failure';

      // The same call fails again until the integration is corrected
      if ((e as Error | undefined)?.name !== 'IntegrationError') {
        this.allowRetryLater();
      }
    }
  }

  /** Go back to "not started" after 1s, 2s, 4s, up to 30s. The components start again when they render that state */
  private allowRetryLater(): void {
    const delay = Math.min(1000 * 2 ** this.failedLoads, 30_000);

    this.failedLoads++;
    this.retryTimer = setTimeout(() => {
      this.store.state.loadError = undefined;
      this.store.state.loadStripeStatus = '';
    }, delay);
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
    clearTimeout(this.retryTimer);
    this.failedLoads = 0;
    this.store.reset();
    this.intentClientSecret = undefined;
    this.checkoutOptions = undefined;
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
    clearTimeout(this.retryTimer);

    // Dispose all onChange listeners
    this.changeListeners.forEach(unsubscribe => unsubscribe());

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
