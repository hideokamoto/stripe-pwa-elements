import { Component, Prop, h, Method, EventEmitter, Element, Watch, Event } from '@stencil/core';
import { checkPlatform } from '../../utils/utils';
import { StripeDidLoadedHandler, StripeLoadedEvent, InitStripeOptions, CurrencySelectorChangeEvent, CurrencySelectorChangeHandler } from '../../interfaces';
import { i18n } from '../../utils/i18n';
import { serviceFactory } from '../../services/factory';
import type { IStripeService, ICurrencySelectorElementManager } from '../../services/interfaces';
import { emitStripeLoadFailedIfNeeded } from '../../utils/emit-stripe-load-failed';
import { shouldRetryStripeInit } from '../../utils/stripe-init-retry';
import { whenStripeLoaded } from '../../utils/when-stripe-loaded';

/**
 * Stripe Currency Selector Element
 * Allows customers to select their preferred currency for Adaptive Pricing
 * @info https://docs.stripe.com/elements/currency-selector-element
 */
@Component({
  tag: 'stripe-currency-selector',
  styleUrl: 'stripe-currency-selector.scss',
  shadow: false,
})
export class StripeCurrencySelector {
  @Element() el: HTMLStripeCurrencySelectorElement;

  // Injected dependencies
  private stripeService!: IStripeService;

  /** initStripe called before the service exists (custom-elements build, before componentWillLoad) */
  private pendingStripeInit?: { publishableKey: string; options?: InitStripeOptions };

  /** setErrorMessage called before the manager exists */
  private pendingErrorMessage?: string;
  private currencySelectorElementManager!: ICurrencySelectorElementManager;

  /**
   * Your Stripe publishable API key.
   */
  @Prop() publishableKey: string;

  @Watch('publishableKey')
  updatePublishableKey(publishableKey: string) {
    this.initStripe(publishableKey, {
      stripeAccount: this.stripeAccount,
    });
  }

  /**
   * Optional. Making API calls for connected accounts
   * @info https://stripe.com/docs/connect/authentication
   */
  @Prop() stripeAccount: string;

  @Watch('stripeAccount')
  updateStripeAccountId(stripeAccount: string) {
    const publishableKey = this.stripeService?.state.publishableKey || this.publishableKey;

    if (!publishableKey) {
      return;
    }

    this.initStripe(publishableKey, {
      stripeAccount,
    });
  }

  /**
   * Overwrite the application name that registered
   * For wrapper library (like Capacitor)
   */
  @Prop() applicationName = 'stripe-pwa-elements';

  /**
   * Optional id shared with other Stripe-backed components on the page so they use one Elements group
   */
  @Prop() elementsGroup?: string;

  /**
   * The client secret from Checkout Session
   * Required for Currency Selector Element
   * @info https://docs.stripe.com/elements/currency-selector-element
   */
  @Prop({ mutable: true }) clientSecret?: string;

  @Watch('clientSecret')
  updateClientSecret() {
    const publishableKey = this.stripeService?.state.publishableKey || this.publishableKey;

    if (!publishableKey) {
      return;
    }

    this.initStripe(publishableKey, {
      stripeAccount: this.stripeAccount || this.stripeService?.state.stripeAccount,
    });
  }

  /**
   * Alias of `clientSecret`. The Checkout Session client secret.
   */
  @Prop({ mutable: true, attribute: 'checkout-session-client-secret' })
  get checkoutSessionClientSecret(): string | undefined {
    return this.clientSecret;
  }

  set checkoutSessionClientSecret(value: string | undefined) {
    this.clientSecret = value;
  }

  /**
   * Currency change event handler
   */
  @Prop({
    mutable: true,
  })
  handleCurrencyChange?: CurrencySelectorChangeHandler;

  /**
   * Stripe.js class loaded handler
   */
  @Prop({
    mutable: true,
  })
  stripeDidLoaded?: StripeDidLoadedHandler;

  /**
   * Get Stripe.js, and initialize elements
   * @param publishableKey - Your Stripe publishable API key
   * @param options - Optional initialization options (e.g., stripeAccount)
   * @example
   * ```
   * const stripeCurrencySelector = document.createElement('stripe-currency-selector');
   * customElements
   *  .whenDefined('stripe-currency-selector')
   *  .then(() => {
   *    stripeCurrencySelector.initStripe('pk_test_XXXXXXXXX')
   *  })
   * ```
   */
  @Method()
  public async initStripe(publishableKey: string, options?: InitStripeOptions) {
    if (this.stripeService == null) {
      this.pendingStripeInit = { publishableKey, options };
      return;
    }

    const initOptions: { stripeAccount?: string; applicationName: string; clientSecret?: string } = {
      stripeAccount: options?.stripeAccount,
      applicationName: this.applicationName,
    };

    if (this.clientSecret != null && this.clientSecret !== '') {
      initOptions.clientSecret = this.clientSecret;
    }

    await this.stripeService.initialize(publishableKey, initOptions);

    emitStripeLoadFailedIfNeeded(this.stripeService, error => this.stripeLoadFailed.emit(error));

    await whenStripeLoaded(this.stripeService, async () => {
      await this.initElement();
      this.stripeLoadedEventHandler();
    });
  }

  /**
   * Set error message
   * @param errorMessage - The error message to display
   * @returns Promise resolving to this instance for method chaining
   * @example
   * ```
   * const stripeCurrencySelector = document.createElement('stripe-currency-selector');
   * customElements
   *  .whenDefined('stripe-currency-selector')
   *  .then(() => {
   *    stripeCurrencySelector.setErrorMessage('Invalid currency selected');
   *   });
   * ```
   */
  @Method()
  public async setErrorMessage(errorMessage: string) {
    if (this.currencySelectorElementManager == null) {
      this.pendingErrorMessage = errorMessage;
      return this;
    }

    this.currencySelectorElementManager.setError(errorMessage);
    return this;
  }

  /**
   * Get the selected currency
   * @returns Promise resolving to the selected currency code (e.g., 'USD', 'EUR')
   * @example
   * ```
   * const stripeCurrencySelector = document.querySelector('stripe-currency-selector');
   * const currency = await stripeCurrencySelector.getSelectedCurrency();
   * console.log('Selected currency:', currency);
   * ```
   */
  @Method()
  public async getSelectedCurrency(): Promise<string | undefined> {
    return this.currencySelectorElementManager.getState().selectedCurrency;
  }

  /**
   * Stripe Client loaded event
   * @example
   * ```
   * const stripeCurrencySelector = document.createElement('stripe-currency-selector');
   * customElements
   *  .whenDefined('stripe-currency-selector')
   *  .then(() => {
   *     stripeCurrencySelector
   *      .addEventListener('stripeLoaded', async ({ detail: {stripe} }) => {
   *        console.log('Stripe loaded:', stripe);
   *       });
   *   })
   * ```
   */
  @Event() stripeLoaded: EventEmitter<StripeLoadedEvent>;

  /** Fires when Stripe.js fails to load (`loadStripeStatus` is `failure`). */
  @Event() stripeLoadFailed: EventEmitter<unknown>;

  private stripeLoadedEventHandler() {
    const event: StripeLoadedEvent = {
      stripe: this.stripeService.getStripe(),
    };

    if (this.stripeDidLoaded) {
      this.stripeDidLoaded(event);
    }

    this.stripeLoaded.emit(event);
  }

  /**
   * Currency change event
   * @example
   * ```
   * const stripeCurrencySelector = document.createElement('stripe-currency-selector');
   * customElements
   *  .whenDefined('stripe-currency-selector')
   *  .then(() => {
   *     stripeCurrencySelector
   *       .addEventListener('currencyChange', async props => {
   *         const { detail: { currency } } = props;
   *         console.log('Currency changed:', currency);
   *       })
   *   })
   * ```
   */
  @Event() currencyChange: EventEmitter<CurrencySelectorChangeEvent>;

  private async currencyChangeEventHandler(currency: string) {
    const changeEvent: CurrencySelectorChangeEvent = {
      currency,
    };

    this.currencyChange.emit(changeEvent);

    if (this.handleCurrencyChange) {
      await this.handleCurrencyChange(changeEvent);
    }
  }

  componentWillRender() {
    if (!this.stripeService.state.publishableKey) {
      return;
    }

    if (!shouldRetryStripeInit(this.stripeService.state.loadStripeStatus)) {
      return;
    }

    this.initStripe(this.stripeService.state.publishableKey, {
      stripeAccount: this.stripeService.state.stripeAccount,
    });
  }

  /**
   * Props are not yet populated inside the constructor when the component is registered via
   * the custom-elements build (`dist/components/*`), so initialization that depends on them
   * must run in `componentWillLoad`, where both the lazy and custom-elements builds have them set.
   */
  componentWillLoad() {
    if (this.stripeService == null) {
      this.stripeService = serviceFactory.createStripeService(this.elementsGroup);
      this.currencySelectorElementManager = serviceFactory.createCurrencySelectorElementManager(this.stripeService);
    }

    if (this.pendingErrorMessage != null) {
      this.currencySelectorElementManager.setError(this.pendingErrorMessage);
      this.pendingErrorMessage = undefined;
    }

    const pending = this.pendingStripeInit;

    this.pendingStripeInit = undefined;

    if (pending != null) {
      void this.initStripe(pending.publishableKey, pending.options);
    } else if (this.publishableKey) {
      void this.initStripe(this.publishableKey, {
        stripeAccount: this.stripeAccount,
      });
    }
  }

  /**
   * Initialize Component using Stripe Currency Selector Element
   */
  private async initElement() {
    await this.currencySelectorElementManager.initialize(this.el, undefined, currency => this.currencyChangeEventHandler(currency));
  }

  componentDidLoad() {
    const platform = checkPlatform();

    if (platform) {
      this.el.classList.add(platform);
    }
  }

  disconnectedCallback() {
    this.currencySelectorElementManager.unmount();
  }

  render() {
    const { loadStripeStatus } = this.stripeService.state;
    const { errorMessage } = this.currencySelectorElementManager.getState();

    if (loadStripeStatus === 'failure') {
      return <p>{i18n.t('Failed to load Stripe')}</p>;
    }

    return (
      <div class="stripe-currency-selector-wrap">
        <div id="currency-selector" />
        {errorMessage ? (
          <div id="currency-selector-errors" class="stripe-element-errors">
            {errorMessage}
          </div>
        ) : null}
      </div>
    );
  }
}
