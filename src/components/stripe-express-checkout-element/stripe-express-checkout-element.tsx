import { Component, Prop, h, State, Method, EventEmitter, Event, Element, Watch } from '@stencil/core';
import { checkPlatform } from '../../utils/utils';
import { StripeDidLoadedHandler, StripeLoadedEvent, ProgressStatus, IntentType, DefaultFormSubmitResult, InitStripeOptions } from '../../interfaces';
import { i18n } from '../../utils/i18n';
import { serviceFactory } from '../../services/factory';
import type { IStripeService, IExpressCheckoutElementManager, ExpressCheckoutElementOptions } from '../../services/interfaces';
import { StripeAPIError, errorMessageFromUnknown } from '../../utils/error';
import { emitStripeLoadFailedIfNeeded } from '../../utils/emit-stripe-load-failed';
import { shouldRetryStripeInit } from '../../utils/stripe-init-retry';
import { whenStripeLoaded } from '../../utils/when-stripe-loaded';
import type { StripeExpressCheckoutElementConfirmEvent, StripeExpressCheckoutElementClickEvent, PaymentIntentResult, SetupIntentResult } from '../../interfaces';
import { StripeElementsOptionsMode } from '@stripe/stripe-js';

/**
 * Express Checkout Element Component
 * Provides one-click payment methods (Apple Pay, Google Pay, Link, PayPal, etc.)
 *
 * @example
 * ```html
 * <stripe-express-checkout-element
 *   publishable-key="pk_test_..."
 *   client-secret="pi_..."
 *   amount="1099"
 *   currency="usd"
 * />
 * ```
 */
@Component({
  tag: 'stripe-express-checkout-element',
  styleUrl: 'stripe-express-checkout-element.scss',
  shadow: false,
})
export class StripeExpressCheckoutElement {
  @Element() el: HTMLStripeExpressCheckoutElementElement;

  // Injected dependencies
  private stripeService!: IStripeService;

  /** `elementsOptions` of the latest initStripe call */
  private startedElementsOptions?: string;

  /** Identifies the latest initStripe call */
  private initGeneration = 0;

  /** Whether the element was shown when the component left the page */
  private wasShown = false;

  /** initStripe called before the service exists (custom-elements build, before componentWillLoad) */
  private pendingStripeInit?: { publishableKey: string; options?: InitStripeOptions };

  /** setErrorMessage called before the manager exists */
  private pendingErrorMessage?: string;
  private expressCheckoutManager!: IExpressCheckoutElementManager;

  /**
   * Default submit handle type.
   * If you want to use `setupIntent`, should update this attribute.
   */
  @Prop() intentType: IntentType = 'payment';

  /**
   * Your Stripe publishable API key.
   */
  @Prop() publishableKey: string;
  @Watch('publishableKey')
  updatePublishableKey(publishableKey: string) {
    const options: InitStripeOptions = {};

    options.stripeAccount = this.stripeService?.state.stripeAccount ?? this.stripeAccount;
    const hasOptionValue = Object.values(options).filter(Boolean).length > 0;

    this.initStripe(publishableKey, hasOptionValue ? options : undefined);
  }

  /**
   * Optional. Making API calls for connected accounts
   * @info https://stripe.com/docs/connect/authentication
   */
  @Prop() stripeAccount: string;
  @Watch('stripeAccount')
  updateStripeAccountId(stripeAccount: string) {
    const publishableKey = this.stripeService?.state.publishableKey || this.publishableKey;

    if (publishableKey == null || publishableKey === '') {
      return;
    }

    this.initStripe(publishableKey, {
      stripeAccount: stripeAccount,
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
   * The client secret from paymentIntent.create or setupIntent.create response
   *
   * @example
   * ```
   * const element = document.createElement('stripe-express-checkout-element');
   * customElements
   *  .whenDefined('stripe-express-checkout-element')
   *  .then(() => {
   *     element.setAttribute('client-secret', 'pi_xxx_secret_xxx')
   *   })
   * ```
   */
  @Prop({ mutable: true }) clientSecret?: string;

  /**
   * Alias of `clientSecret` for callers that already pass `intent-client-secret`.
   */
  @Prop({ mutable: true, attribute: 'intent-client-secret' })
  get intentClientSecret(): string | undefined {
    return this.clientSecret;
  }

  set intentClientSecret(value: string | undefined) {
    this.clientSecret = value;
  }

  @Watch('clientSecret')
  updateClientSecret() {
    const publishableKey = this.stripeService?.state.publishableKey || this.publishableKey;

    if (publishableKey == null || publishableKey === '') {
      return;
    }

    void this.initStripe(publishableKey, {
      stripeAccount: this.stripeAccount || this.stripeService?.state.stripeAccount,
    });
  }

  /**
   * Payment amount in cents (e.g., 1099 for $10.99)
   */
  @Prop() amount?: number;

  /**
   * Three-letter ISO currency code (e.g., 'usd', 'eur')
   */
  @Prop() currency?: string;

  /**
   * Button height in pixels (e.g., '48px')
   */
  @Prop() buttonHeight?: string;

  /**
   * The component will provide a function to call the confirmation API.
   * If you want to customize the behavior, should set false.
   * And listen the 'confirm' event on the element
   */
  @Prop() shouldUseDefaultConfirmAction = true;

  /**
   * Return URL for the default confirm action when Stripe redirects the buyer. Defaults to the current page
   */
  @Prop() readonly returnUrl?: string;

  /**
   * The progress status of the checkout process
   */
  @State() progress: ProgressStatus = '';

  /**
   * Update the progress status
   * @param progress
   * @returns
   * @example
   * ```
   * const element = document.createElement('stripe-express-checkout-element');
   * customElements
   *  .whenDefined('stripe-express-checkout-element')
   *  .then(() => {
   *    element.updateProgress('success')
   *  })
   * ```
   */
  @Method()
  public async updateProgress(progress: ProgressStatus) {
    this.progress = progress;
    return this;
  }

  /**
   * Set error message
   * @param errorMessage string
   * @returns
   * @example
   * ```
   * const element = document.createElement('stripe-express-checkout-element');
   * customElements
   *  .whenDefined('stripe-express-checkout-element')
   *  .then(() => {
   *    element.setErrorMessage('Payment failed')
   *  })
   * ```
   */
  @Method()
  public async setErrorMessage(errorMessage: string) {
    if (this.expressCheckoutManager == null) {
      this.pendingErrorMessage = errorMessage;
      return this;
    }

    this.expressCheckoutManager.setError(errorMessage);
    return this;
  }

  /**
   * Get Stripe.js, and initialize elements
   * @param publishableKey
   * @param options
   * @example
   * ```
   * const element = document.createElement('stripe-express-checkout-element');
   * customElements
   *  .whenDefined('stripe-express-checkout-element')
   *  .then(() => {
   *    element.initStripe('pk_test_XXXXXXXXX')
   *  })
   * ```
   */
  @Method()
  public async initStripe(publishableKey: string, options?: InitStripeOptions) {
    if (this.stripeService == null) {
      this.pendingStripeInit = { publishableKey, options };
      return;
    }

    const generation = ++this.initGeneration;
    const elementsOptions = this.buildElementsOptions();

    this.startedElementsOptions = JSON.stringify(elementsOptions);

    await this.stripeService.initialize(publishableKey, {
      stripeAccount: options?.stripeAccount,
      applicationName: this.applicationName,
      clientSecret: this.clientSecret,
      elementsOptions,
    });

    emitStripeLoadFailedIfNeeded(this.stripeService, error => this.stripeLoadFailed.emit(error));

    await whenStripeLoaded(
      this.stripeService,
      async () => {
        await this.initElement();
        this.stripeLoadedEventHandler();
      },
      () => generation === this.initGeneration,
    );
  }

  /**
   * Options for `stripe.elements()` when there is no client secret.
   * Stripe.js reads mode / amount / currency from the Elements group, not from the element itself.
   */
  private buildElementsOptions(): StripeElementsOptionsMode | undefined {
    if (this.currency == null || this.currency === '') {
      return undefined;
    }

    if (this.intentType === 'setup') {
      return { mode: 'setup', currency: this.currency };
    }

    if (this.amount === undefined) {
      return undefined;
    }

    return { mode: 'payment', amount: this.amount, currency: this.currency };
  }

  /**
   * Update element options dynamically
   * @param options - Partial options to update
   * @example
   * ```
   * const element = document.createElement('stripe-express-checkout-element');
   * customElements
   *  .whenDefined('stripe-express-checkout-element')
   *  .then(async () => {
   *    await element.initStripe('pk_test_xxx')
   *    element.updateElementOptions({ amount: 2000 })
   *  })
   * ```
   */
  @Method()
  public async updateElementOptions(options: Partial<ExpressCheckoutElementOptions>) {
    this.expressCheckoutManager.update(options);
    return this;
  }

  /**
   * Stripe.js class loaded handler
   */
  @Prop({
    mutable: true,
  })
  stripeDidLoaded?: StripeDidLoadedHandler;

  /**
   * Stripe Client loaded event
   * @example
   * ```
   * const element = document.createElement('stripe-express-checkout-element');
   * customElements
   *  .whenDefined('stripe-express-checkout-element')
   *  .then(() => {
   *     element.addEventListener('stripeLoaded', async ({ detail: {stripe} }) => {
   *       console.log('Stripe loaded', stripe)
   *     });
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

    if (this.stripeDidLoaded != null) {
      this.stripeDidLoaded(event);
    }

    this.stripeLoaded.emit(event);
  }

  /**
   * Express Checkout confirm event for manual handling.
   * Emitted only when `should-use-default-confirm-action` is false; the default confirm path does
   * not emit this event. Listen to `defaultConfirmResult` for the built-in confirm outcome.
   * @example
   * ```
   * const element = document.createElement('stripe-express-checkout-element');
   * element.shouldUseDefaultConfirmAction = false;
   * customElements
   *  .whenDefined('stripe-express-checkout-element')
   *  .then(() => {
   *     element.addEventListener('confirm', async ({ detail }) => {
   *       console.log('Payment confirmed', detail)
   *     })
   *   })
   * ```
   */
  @Event() confirm: EventEmitter<StripeExpressCheckoutElementConfirmEvent>;

  /**
   * Express Checkout click event
   * Fired when user clicks on an express checkout button.
   * The component calls `detail.resolve()` so the wallet sheet opens. To pass options such as `lineItems`,
   * call `event.preventDefault()` and then `detail.resolve(options)` yourself within 1 second.
   * @example
   * ```
   * const element = document.createElement('stripe-express-checkout-element');
   * customElements
   *  .whenDefined('stripe-express-checkout-element')
   *  .then(() => {
   *     element.addEventListener('expressCheckoutClick', async ({ detail }) => {
   *       console.log('Button clicked', detail)
   *     })
   *   })
   * ```
   */
  @Event() expressCheckoutClick: EventEmitter<StripeExpressCheckoutElementClickEvent>;

  /**
   * Express Checkout cancel event
   * Fired when user cancels the express checkout flow
   */
  @Event() cancel: EventEmitter<void>;

  /**
   * Receive the result of default confirm action
   * @example
   * ```
   * const element = document.createElement('stripe-express-checkout-element');
   * customElements
   *  .whenDefined('stripe-express-checkout-element')
   *  .then(() => {
   *     element.addEventListener('defaultConfirmResult', async ({detail}) => {
   *       if (detail instanceof Error) {
   *         console.error(detail)
   *       } else {
   *         console.log(detail)
   *       }
   *     })
   *   })
   * ```
   */
  @Event() defaultConfirmResult: EventEmitter<DefaultFormSubmitResult>;
  private async defaultConfirmResultHandler(result: DefaultFormSubmitResult) {
    this.defaultConfirmResult.emit(result);
  }

  /**
   * Props are not yet populated inside the constructor when the component is registered via
   * the custom-elements build (`dist/components/*`), so initialization that depends on them
   * must run in `componentWillLoad`, where both the lazy and custom-elements builds have them set.
   */
  componentWillLoad() {
    if (this.stripeService == null) {
      this.stripeService = serviceFactory.createStripeService(this.elementsGroup);
      this.expressCheckoutManager = serviceFactory.createExpressCheckoutElementManager(this.stripeService);
    }

    if (this.pendingErrorMessage != null) {
      this.expressCheckoutManager.setError(this.pendingErrorMessage);
      this.pendingErrorMessage = undefined;
    }

    const pending = this.pendingStripeInit;

    this.pendingStripeInit = undefined;

    if (pending != null) {
      void this.initStripe(pending.publishableKey, pending.options);
    } else if (this.publishableKey != null && this.publishableKey !== '') {
      void this.initStripe(this.publishableKey, {
        stripeAccount: this.stripeAccount,
      });
    }
  }

  componentWillUpdate() {
    if (this.stripeService.state.publishableKey == null || this.stripeService.state.publishableKey === '') {
      return;
    }

    if (!shouldRetryStripeInit(this.stripeService.state, JSON.stringify(this.buildElementsOptions()) !== this.startedElementsOptions)) {
      return;
    }

    this.initStripe(this.stripeService.state.publishableKey, {
      stripeAccount: this.stripeService.state.stripeAccount,
    });
  }

  /**
   * Default confirm action
   * Confirms the payment or setup intent based on intentType
   * @param event
   */
  private async defaultConfirmAction(event: StripeExpressCheckoutElementConfirmEvent) {
    try {
      this.progress = 'loading';
      const stripe = this.stripeService.getStripe();
      const { intentType, clientSecret } = this;
      const returnUrl = this.returnUrl ?? window.location.href;

      if (stripe == null) {
        throw new Error('Stripe not initialized');
      }

      if (clientSecret == null || clientSecret === '') {
        throw new Error('Client secret is required');
      }

      const result: PaymentIntentResult | SetupIntentResult = await (() => {
        if (intentType === 'payment') {
          return stripe.confirmPayment({
            elements: this.stripeService.getElements(),
            clientSecret,
            confirmParams: {
              return_url: returnUrl,
            },
            redirect: 'if_required',
          });
        }

        return stripe.confirmSetup({
          elements: this.stripeService.getElements(),
          clientSecret,
          confirmParams: {
            return_url: returnUrl,
          },
          redirect: 'if_required',
        });
      })();

      if (result.error != null) {
        throw new StripeAPIError(result.error);
      }

      this.progress = 'success';
      this.defaultConfirmResultHandler(result);
    } catch (e) {
      console.error(e);

      const message = errorMessageFromUnknown(e);

      event.paymentFailed({ reason: 'fail', message });
      this.expressCheckoutManager.setError(message);
      this.progress = 'failure';
      this.defaultConfirmResultHandler(e);
    }
  }

  /**
   * Initialize Component using Express Checkout Element
   */
  private async initElement() {
    const elementOptions: ExpressCheckoutElementOptions = {
      mode: this.intentType === 'payment' ? 'payment' : 'setup',
    };

    if (this.amount !== undefined) {
      elementOptions.amount = this.amount;
    }

    if (this.currency != null && this.currency !== '') {
      elementOptions.currency = this.currency;
    }

    if (this.buttonHeight != null && this.buttonHeight !== '') {
      // Convert string like "48px" to number for Stripe API
      if (typeof this.buttonHeight === 'string') {
        const height = parseInt(this.buttonHeight.replace('px', ''), 10);

        if (!isNaN(height)) {
          elementOptions.buttonHeight = height;
        }
      } else {
        elementOptions.buttonHeight = this.buttonHeight;
      }
    }

    // Initialize express checkout element with event handlers
    await this.expressCheckoutManager.initialize(this.el, elementOptions, {
      onConfirm: async event => {
        if (this.shouldUseDefaultConfirmAction && this.clientSecret != null && this.clientSecret !== '') {
          await this.defaultConfirmAction(event);
          return;
        }

        this.confirm.emit(event);
      },
      onClick: event => {
        // Stripe opens the wallet sheet only after resolve(). A listener that calls preventDefault() resolves it itself.
        if (this.expressCheckoutClick.emit(event)?.defaultPrevented !== true) {
          event.resolve();
        }
      },
      onCancel: () => {
        this.cancel.emit();
        this.progress = '';
      },
    });
  }

  componentDidLoad() {
    this.el.classList.add(checkPlatform());
  }

  /** Show the element again when the component moved to another place in the page */
  connectedCallback() {
    if (!this.wasShown) {
      return;
    }

    const generation = this.initGeneration;

    void whenStripeLoaded(
      this.stripeService,
      () => this.initElement(),
      () => generation === this.initGeneration,
    );
  }

  disconnectedCallback() {
    this.wasShown = this.expressCheckoutManager?.getElement() != null;
    this.expressCheckoutManager?.unmount();
  }

  render() {
    const { loadStripeStatus } = this.stripeService.state;
    const { errorMessage, isReady } = this.expressCheckoutManager.getState();

    if (loadStripeStatus === 'failure') {
      return <p>{i18n.t('Failed to load Stripe')}</p>;
    }

    if (loadStripeStatus === 'loading') {
      return <p>{i18n.t('Loading')}</p>;
    }

    return (
      <div class="stripe-express-checkout-wrap" aria-busy={this.progress === 'loading' ? 'true' : undefined} data-progress={this.progress || undefined}>
        <div id="express-checkout-element" />
        {errorMessage && (
          <div id="express-checkout-errors" class="stripe-element-errors">
            {errorMessage}
          </div>
        )}
        {!isReady && loadStripeStatus === 'success' && <div class="stripe-express-checkout-loading">{i18n.t('Loading')}</div>}
      </div>
    );
  }
}
