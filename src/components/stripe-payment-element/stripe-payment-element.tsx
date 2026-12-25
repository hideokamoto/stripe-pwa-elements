import { Component, Prop, h, State, Method, EventEmitter, Event, Element, Watch } from '@stencil/core';
import { checkPlatform } from '../../utils/utils';
import { StripeDidLoadedHandler, StripeLoadedEvent, ProgressStatus, IntentType, DefaultFormSubmitResult, InitStripeOptions, PaymentElementInitStripeOptions, type Appearance } from '../../interfaces';
import { errorMessageFromUnknown } from '../../utils/error';
import { i18n } from '../../utils/i18n';
import { serviceFactory } from '../../services/factory';
import type { IStripeService, IPaymentElementManager, CheckoutSessionOptions } from '../../services/interfaces';
import { emitStripeLoadFailedIfNeeded } from '../../utils/emit-stripe-load-failed';
import { shouldRetryStripeInit } from '../../utils/stripe-init-retry';
import { whenStripeLoaded } from '../../utils/when-stripe-loaded';
import { LEGACY_PAYMENT_SHEET_WRAP_CLASS } from '../../constants/legacy-stripe-class-names';
import { confirmCheckoutActions } from '../../utils/checkout-confirm';
import { confirmPaymentOrSetup, isSubmitButtonDisabled, buildSubmitEventProps } from './stripe-payment-element.helpers';

import type { Stripe, StripeElements, StripeCheckoutElementsSdk } from '@stripe/stripe-js';
import type { StripeCheckoutConfirmResult } from '../../interfaces';

/**
 * Payment Element submit event
 */
export type PaymentElementSubmitEvent = {
  stripe: Stripe;
  elements?: StripeElements;
  intentClientSecret?: string;
  checkout?: StripeCheckoutElementsSdk;
  checkoutSessionClientSecret?: string;
};

/**
 * Checkout Session submit event result
 */
export type CheckoutSessionFormSubmitResult = StripeCheckoutConfirmResult | Error;

/**
 * Payment Element submit handler
 */
export type PaymentElementSubmitHandler = (event: Event, props: PaymentElementSubmitEvent) => Promise<void>;

/**
 * Checkout Session initialization options
 */
export type InitCheckoutSessionOptions = InitStripeOptions & CheckoutSessionOptions;

@Component({
  tag: 'stripe-payment-element',
  styleUrl: 'stripe-payment-element.scss',
  shadow: false,
})
export class StripePaymentElement {
  @Element() el: HTMLStripePaymentElementElement;

  // Injected dependencies
  private stripeService!: IStripeService;
  private paymentElementManager!: IPaymentElementManager;

  // Form submit handler (bound to this instance)
  private _submitHandler: (e: Event) => Promise<void>;

  // Incremented on every initStripe call so that a superseded call stops after its awaits
  private initGeneration = 0;

  /** Whether the element was shown when the component left the page */
  private wasShown = false;

  /** `unwatchedOptions` of the latest init call */
  private startedOptions?: string;

  /** initStripe called before the service exists (custom-elements build, before componentWillLoad) */
  private pendingStripeInit?:
    | { kind: 'payment'; publishableKey: string; options?: PaymentElementInitStripeOptions }
    | { kind: 'checkout'; publishableKey: string; checkoutSessionClientSecret: string; options?: InitCheckoutSessionOptions };

  /**
   * Default submit handle type.
   * If you want to use `setupIntent`, should update this attribute.
   */
  @Prop() readonly intentType: IntentType = 'payment';

  /**
   * Payment sheet title
   * By default we recommended to use these string
   * - 'Add your payment information' -> PaymentSheet / PaymentFlow(Android)
   * - 'Add a card' -> PaymentFlow(iOS)
   * These strings will translated automatically by this library.
   */
  @Prop() readonly sheetTitle: string = 'Add your payment information';

  /**
   * Submit button label
   * By default we recommended to use these string
   * - 'Pay' -> PaymentSheet
   * - 'Add' -> PaymentFlow(Android)
   * - 'Add card' -> PaymentFlow(iOS)
   * - 'Add a card' -> PaymentFlow(iOS)
   * These strings will translated automatically by this library.
   */
  @Prop() readonly buttonLabel: string = 'Pay';

  /**
   * Get Stripe.js, and initialize elements
   * @param publishableKey
   * @param options
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-payment-element');
   * customElements
   *  .whenDefined('stripe-payment-element')
   *  .then(() => {
   *    stripeElement.initStripe('pk_test_XXXXXXXXX')
   *  })
   * ```
   */
  @Method()
  public async initStripe(publishableKey: string, options?: PaymentElementInitStripeOptions) {
    if (this.stripeService == null) {
      this.pendingStripeInit = { kind: 'payment', publishableKey, options };
      return;
    }

    const generation = ++this.initGeneration;

    this.startedOptions = this.unwatchedOptions();

    await this.stripeService.initialize(publishableKey, {
      stripeAccount: options?.stripeAccount,
      applicationName: this.applicationName,
      // Payment Element needs the client secret when the Elements group is created
      clientSecret: this.intentClientSecret,
      appearance: options?.appearance ?? this.appearance,
      customerSessionClientSecret: options?.customerSessionClientSecret ?? this.customerSessionClientSecret,
    });

    await this.mountWhenLoaded(generation);
  }

  /**
   * Get Stripe.js and initialize with Checkout Session mode
   * Use this method when you have a Checkout Session client secret instead of Payment/Setup Intent
   * @param publishableKey - Your Stripe publishable API key
   * @param checkoutSessionClientSecret - The client secret from Checkout Session
   * @param options - Optional configuration
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-payment-element');
   * customElements
   *  .whenDefined('stripe-payment-element')
   *  .then(() => {
   *    stripeElement.initStripeWithCheckoutSession(
   *      'pk_test_XXXXXXXXX',
   *      'cs_xxx_secret_xxx'
   *    )
   *  })
   * ```
   */
  @Method()
  public async initStripeWithCheckoutSession(publishableKey: string, checkoutSessionClientSecret: string, options?: InitCheckoutSessionOptions) {
    if (this.stripeService == null) {
      this.pendingStripeInit = { kind: 'checkout', publishableKey, checkoutSessionClientSecret, options };
      return;
    }

    const generation = ++this.initGeneration;

    this.startedOptions = this.unwatchedOptions();

    await this.stripeService.initializeWithCheckoutSession(publishableKey, checkoutSessionClientSecret, {
      stripeAccount: options?.stripeAccount,
      applicationName: this.applicationName,
      elementsOptions: options?.elementsOptions,
      defaultValues: options?.defaultValues,
    });

    await this.mountWhenLoaded(generation);
  }

  /**
   * The progress status of the checkout process
   */
  @State() progress: ProgressStatus = '';

  /**
   * Update the form submit progress
   * @param progress
   * @returns
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-payment-element');
   * customElements
   *  .whenDefined('stripe-payment-element')
   *  .then(() => {
   *    stripeElement.updateProgress('success')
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
   * const stripeElement = document.createElement('stripe-payment-element');
   * customElements
   *  .whenDefined('stripe-payment-element')
   *  .then(() => {
   *    stripeElement.setErrorMessage('Payment failed')
   *  })
   * ```
   */
  @Method()
  public async setErrorMessage(errorMessage: string) {
    this.paymentElementManager.setError(errorMessage);
    return this;
  }

  /**
   * Your Stripe publishable API key.
   */
  @Prop() readonly publishableKey: string;

  @Watch('publishableKey')
  updatePublishableKey(publishableKey: string) {
    const options: InitStripeOptions = {};

    options.stripeAccount = this.stripeService?.state.stripeAccount ?? this.stripeAccount;
    const hasOptionValue = Object.values(options).filter(value => value != null && value !== '').length > 0;

    if (this.hasCheckoutSessionClientSecret()) {
      this.initStripeWithCheckoutSession(publishableKey, this.checkoutSessionClientSecret, {
        stripeAccount: options.stripeAccount,
        defaultValues: this.checkoutSessionDefaultValues,
      });

      return;
    }

    this.initStripe(publishableKey, hasOptionValue ? options : undefined);
  }

  /**
   * Optional. Making API calls for connected accounts
   * @info https://stripe.com/docs/connect/authentication
   */
  @Prop() readonly stripeAccount: string;

  @Watch('stripeAccount')
  updateStripeAccountId(stripeAccount: string) {
    const publishableKey = this.stripeService?.state.publishableKey || this.publishableKey;

    if (publishableKey == null || publishableKey === '') {
      return;
    }

    if (this.hasCheckoutSessionClientSecret()) {
      this.initStripeWithCheckoutSession(publishableKey, this.checkoutSessionClientSecret, {
        stripeAccount: stripeAccount,
        defaultValues: this.checkoutSessionDefaultValues,
      });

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
  @Prop() readonly applicationName: string = 'stripe-pwa-elements';

  /**
   * Optional id shared with other Stripe-backed components on the page so they use one Elements group
   */
  @Prop() readonly elementsGroup?: string;

  /** Passed to `stripe.elements({ clientSecret })` as `appearance`. */
  @Prop() readonly appearance?: Appearance;

  /** Passed to `stripe.elements({ clientSecret })` as `customerSessionClientSecret`. */
  @Prop() readonly customerSessionClientSecret?: string;

  /**
   * The client secret from paymentIntent.create or setupIntent.create response
   * Use this for Payment Intent / Setup Intent mode
   *
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-payment-element');
   * customElements
   *  .whenDefined('stripe-payment-element')
   *  .then(() => {
   *     stripeElement.setAttribute('intent-client-secret', 'pi_xxx_secret_xxx')
   *   })
   * ```
   *
   * @example
   * ```
   * <stripe-payment-element intent-client-secret="pi_xxx_secret_xxx" />
   * ```
   */
  @Prop() readonly intentClientSecret?: string;

  @Watch('intentClientSecret')
  async updateIntentClientSecret() {
    if (this.bothClientSecretsSet()) {
      this.paymentElementManager.setError('Set either intent-client-secret or checkout-session-client-secret, not both.');
      return;
    }

    // Checkout Session mode takes precedence (same rule as startStripe); an intent secret must not switch the mode
    if (this.checkoutSessionClientSecret != null && this.checkoutSessionClientSecret !== '') {
      return;
    }

    // The Elements group is bound to its client secret, so it has to be recreated when the secret changes
    const { publishableKey, stripeAccount } = this.stripeService.state;

    if (publishableKey == null || publishableKey === '') {
      return;
    }

    await this.initStripe(publishableKey, { stripeAccount });

    // A new secret starts a fresh payment, so re-enable the submit button after a previous success
    if (this.progress === 'success') {
      this.progress = '';
    }
  }

  /**
   * The client secret from checkout session response
   * Use this for Checkout Session mode instead of intentClientSecret
   * When this prop is set, the component will use Checkout Session API
   *
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-payment-element');
   * customElements
   *  .whenDefined('stripe-payment-element')
   *  .then(() => {
   *     stripeElement.initStripeWithCheckoutSession('pk_test_xxx', 'cs_xxx_secret_xxx')
   *   })
   * ```
   */
  @Prop() readonly checkoutSessionClientSecret?: string;

  @Watch('checkoutSessionClientSecret')
  async updateCheckoutSessionClientSecret(newValue: string) {
    if (this.bothClientSecretsSet()) {
      this.paymentElementManager.setError('Set either intent-client-secret or checkout-session-client-secret, not both.');
      return;
    }

    // Re-initialize with checkout session when client secret changes
    if (this.publishableKey != null && this.publishableKey !== '' && newValue != null && newValue !== '') {
      await this.initStripeWithCheckoutSession(this.publishableKey, newValue, {
        stripeAccount: this.stripeAccount,
        defaultValues: this.checkoutSessionDefaultValues,
      });

      // A new secret starts a fresh payment, so re-enable the submit button after a previous success
      if (this.progress === 'success') {
        this.progress = '';
      }
    }
  }

  /**
   * The component will provide a function to call the `stripe.confirmPayment` API.
   * If you want to customize the behavior, should set false.
   * And listen the 'formSubmit' event on the element
   */
  @Prop() readonly shouldUseDefaultFormSubmitAction: boolean = true;

  /**
   * URL Stripe redirects to after a redirect-based payment method (Checkout Session mode only).
   * Used when the Checkout Session was created WITHOUT `return_url`. Defaults to the current page URL.
   * A session created with `return_url` ignores this value: Stripe redirects there automatically.
   * @example
   * ```
   * <stripe-payment-element checkout-session-client-secret="cs_xxx_secret_xxx" checkout-session-return-url="https://example.com/return" />
   * ```
   */
  @Prop() readonly checkoutSessionReturnUrl?: string;

  /**
   * Return URL for PaymentIntent / SetupIntent default confirm when Stripe redirects the buyer
   */
  @Prop() readonly returnUrl?: string;

  /**
   * Customer email passed to `confirm()` (Checkout Session mode only).
   * Required when the Checkout Session was created without `customer_email` or `customer`,
   * because confirming such a session fails with "An email address is required".
   * @example
   * ```
   * <stripe-payment-element checkout-session-client-secret="cs_xxx_secret_xxx" checkout-session-email="customer@example.com" />
   * ```
   */
  @Prop() readonly checkoutSessionEmail?: string;

  /**
   * Prefilled values of the Checkout Elements (Checkout Session mode only): `email`, `phoneNumber`,
   * `billingAddress` and `shippingAddress` as supported by `initCheckoutElementsSdk`.
   * JavaScript property only: it cannot be set through an HTML attribute.
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-payment-element');
   * customElements.whenDefined('stripe-payment-element').then(() => {
   *   stripeElement.checkoutSessionDefaultValues = { email: 'customer@example.com' };
   * });
   * ```
   */
  @Prop() readonly checkoutSessionDefaultValues?: CheckoutSessionOptions['defaultValues'];

  /**
   * Form submit event handler
   */
  @Prop({
    mutable: true,
  })
  handleSubmit: PaymentElementSubmitHandler;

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
   * const stripeElement = document.createElement('stripe-payment-element');
   * customElements
   *  .whenDefined('stripe-payment-element')
   *  .then(() => {
   *     stripeElement
   *      .addEventListener('stripeLoaded', async ({ detail: {stripe} }) => {
   *        console.log('Stripe loaded:', stripe);
   *       });
   *   })
   * ```
   */
  @Event() stripeLoaded: EventEmitter<StripeLoadedEvent>;

  /**
   * Fires when Stripe.js fails to load (`loadStripeStatus` is `failure`).
   */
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
   * Form submit event
   *
   * Note: this event fires after the submit handling completes, not when the form is
   * submitted. With the default submit action it is emitted only after the payment
   * succeeds; a declined payment shows an error inside the form and this event does
   * not fire. Listen to `defaultFormSubmitResult` for the outcome of the default action.
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-payment-element');
   * customElements
   *  .whenDefined('stripe-payment-element')
   *  .then(() => {
   *     stripeElement
   *       .addEventListener('formSubmit', async props => {
   *         const { detail: { stripe, elements } } = props;
   *         console.log('Form submitted', stripe, elements);
   *       })
   *   })
   * ```
   */
  @Event() formSubmit: EventEmitter<PaymentElementSubmitEvent>;

  private async formSubmitEventHandler() {
    const stripe = this.stripeService.getStripe();
    const isCheckoutSession = this.stripeService.state.isCheckoutSession === true;

    if (stripe == null) {
      console.error('Stripe not properly initialized');
      return;
    }

    const result = buildSubmitEventProps({
      stripe,
      isCheckoutSession,
      checkout: this.stripeService.getCheckout(),
      checkoutSessionClientSecret: this.checkoutSessionClientSecret,
      elements: this.stripeService.getElements(),
      intentClientSecret: this.intentClientSecret,
    });

    if ('error' in result) {
      console.error(result.error);
      return;
    }

    this.formSubmit.emit(result.props);
  }

  /**
   * Receive the result of defaultFormSubmit event
   * This event is emitted when using Payment Intent / Setup Intent mode
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-payment-element');
   * customElements
   *  .whenDefined('stripe-payment-element')
   *  .then(() => {
   *     stripeElement.addEventListener('defaultFormSubmitResult', async ({detail}) => {
   *       if (detail instanceof Error) {
   *         console.error(detail)
   *       } else {
   *         console.log(detail)
   *       }
   *     })
   *   })
   * ```
   */
  @Event() defaultFormSubmitResult: EventEmitter<DefaultFormSubmitResult>;

  private async defaultFormSubmitResultHandler(result: DefaultFormSubmitResult) {
    this.defaultFormSubmitResult.emit(result);
  }

  /**
   * Receive the result of checkout session confirm
   * This event is emitted when using Checkout Session mode
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-payment-element');
   * customElements
   *  .whenDefined('stripe-payment-element')
   *  .then(() => {
   *     stripeElement.addEventListener('checkoutSessionConfirmResult', async ({detail}) => {
   *       if (detail instanceof Error) {
   *         console.error(detail)
   *       } else if (detail.type === 'success') {
   *         console.log('Payment successful:', detail.session)
   *       } else {
   *         console.error('Payment failed:', detail.error)
   *       }
   *     })
   *   })
   * ```
   */
  @Event() checkoutSessionConfirmResult: EventEmitter<CheckoutSessionFormSubmitResult>;

  private async checkoutSessionConfirmResultHandler(result: CheckoutSessionFormSubmitResult) {
    this.checkoutSessionConfirmResult.emit(result);
  }

  /** The props that Stripe.js can reject and that have no watcher to start again */
  private unwatchedOptions(): string {
    return JSON.stringify([this.appearance, this.customerSessionClientSecret, this.checkoutSessionDefaultValues]);
  }

  componentWillRender() {
    const { publishableKey } = this.stripeService.state;

    if (publishableKey == null || publishableKey === '') {
      return;
    }

    if (!shouldRetryStripeInit(this.stripeService.state, this.unwatchedOptions() !== this.startedOptions)) {
      return;
    }

    // Retry in the same mode as the initial start
    if (this.checkoutSessionClientSecret != null && this.checkoutSessionClientSecret !== '') {
      this.initStripeWithCheckoutSession(this.stripeService.state.publishableKey, this.checkoutSessionClientSecret, {
        stripeAccount: this.stripeService.state.stripeAccount,
        defaultValues: this.checkoutSessionDefaultValues,
      });

      return;
    }

    this.initStripe(this.stripeService.state.publishableKey, {
      stripeAccount: this.stripeService.state.stripeAccount,
    });
  }

  /**
   * Default form submit action for Payment Intent / Setup Intent mode
   * Calls confirmPayment or confirmSetup based on intentType
   * If you don't want use it, please set `should-use-default-form-submit-action="false"`
   * @param event
   * @param param1
   */
  private async defaultFormSubmitAction(event: Event, { stripe, elements }: PaymentElementSubmitEvent) {
    event.preventDefault();
    try {
      // Get current page URL for return_url
      const returnUrl = this.returnUrl ?? window.location.href;
      const result = await confirmPaymentOrSetup(stripe, elements, this.intentType, returnUrl);

      this.defaultFormSubmitResultHandler(result);
    } catch (e) {
      console.error(e);
      this.defaultFormSubmitResultHandler(e);
      throw e;
    }
  }

  /**
   * Checkout Session form submit action
   * Uses checkout.loadActions().confirm() to confirm the payment
   * @param event
   * @param checkout - The Stripe Checkout instance
   */
  private async checkoutSessionFormSubmitAction(event: Event, checkout: StripeCheckoutElementsSdk) {
    event.preventDefault();
    try {
      // returnUrl defaults to the current page; confirmCheckoutActions retries without it when the
      // session was created with `return_url` (which rejects the argument before processing)
      const result = await confirmCheckoutActions(checkout, this.checkoutSessionReturnUrl ?? window.location.href, this.checkoutSessionEmail);

      this.checkoutSessionConfirmResultHandler(result);
    } catch (e) {
      console.error(e);
      this.checkoutSessionConfirmResultHandler(e instanceof Error ? e : new Error(String(e)));
      throw e;
    }
  }

  /** Show the element again when the component moved to another place in the page */
  connectedCallback() {
    if (!this.wasShown) {
      return;
    }

    const generation = this.initGeneration;

    void whenStripeLoaded(
      this.stripeService,
      async () => {
        await this.initElement();
        this.stripeLoadedEventHandler();
      },
      () => generation === this.initGeneration,
    );
  }

  /**
   * Props are not yet populated inside the constructor when the component is registered via
   * the custom-elements build (`dist/components/*`), so initialization that depends on them
   * must run in `componentWillLoad`, where both the lazy and custom-elements builds have them set.
   */
  componentWillLoad() {
    if (this.stripeService == null) {
      this.stripeService = serviceFactory.createStripeService(this.elementsGroup);
      this.paymentElementManager = serviceFactory.createPaymentElementManager(this.stripeService);
    }

    const pending = this.pendingStripeInit;

    this.pendingStripeInit = undefined;

    if (pending?.kind === 'checkout') {
      void this.initStripeWithCheckoutSession(pending.publishableKey, pending.checkoutSessionClientSecret, pending.options);
    } else if (pending?.kind === 'payment') {
      void this.initStripe(pending.publishableKey, pending.options);
    } else {
      this.startStripe();
    }
  }

  /**
   * Mount the element once Stripe.js has loaded, unless a newer init call (of either mode) has superseded this one.
   * @param generation - The value of `initGeneration` taken when the init call started
   */
  private async mountWhenLoaded(generation: number) {
    // A newer init call supersedes this one
    if (generation !== this.initGeneration) {
      return;
    }

    emitStripeLoadFailedIfNeeded(this.stripeService, error => this.stripeLoadFailed.emit(error));

    // If already successfully loaded, initialize elements immediately
    if (this.stripeService.state.loadStripeStatus === 'success') {
      await this.initElement();

      if (generation !== this.initGeneration) {
        return;
      }

      this.stripeLoadedEventHandler();

      return;
    }

    // Otherwise, wait for successful load
    const unsubscribe = this.stripeService.onChange('loadStripeStatus', async newState => {
      if (generation !== this.initGeneration) {
        unsubscribe();

        return;
      }

      if (newState === 'failure') {
        emitStripeLoadFailedIfNeeded(this.stripeService, error => this.stripeLoadFailed.emit(error));

        return;
      }

      if (newState !== 'success') {
        return;
      }

      await this.initElement();

      if (generation !== this.initGeneration) {
        unsubscribe();

        return;
      }

      this.stripeLoadedEventHandler();
      unsubscribe(); // Clean up listener after first success
    });
  }

  private hasCheckoutSessionClientSecret(): boolean {
    return this.checkoutSessionClientSecret != null && this.checkoutSessionClientSecret !== '';
  }

  private bothClientSecretsSet(): boolean {
    const hasIntentSecret = this.intentClientSecret != null && this.intentClientSecret !== '';
    const hasCheckoutSecret = this.checkoutSessionClientSecret != null && this.checkoutSessionClientSecret !== '';

    return hasIntentSecret && hasCheckoutSecret;
  }

  /**
   * Start Stripe.js in the mode that matches the given props.
   * Checkout Session mode when `checkoutSessionClientSecret` is set, PaymentIntent / SetupIntent mode otherwise.
   */
  private startStripe() {
    if (this.publishableKey == null || this.publishableKey === '') {
      return;
    }

    if (this.bothClientSecretsSet()) {
      this.paymentElementManager.setError('Set either intent-client-secret or checkout-session-client-secret, not both.');
      return;
    }

    if (this.checkoutSessionClientSecret != null && this.checkoutSessionClientSecret !== '') {
      this.initStripeWithCheckoutSession(this.publishableKey, this.checkoutSessionClientSecret, {
        stripeAccount: this.stripeAccount,
        defaultValues: this.checkoutSessionDefaultValues,
      });

      return;
    }

    this.initStripe(this.publishableKey, {
      stripeAccount: this.stripeAccount,
    });
  }

  /**
   * Initialize Component using Stripe Element
   */
  private async initElement() {
    // Initialize payment element
    await this.paymentElementManager.initialize(this.el);

    // Add form submit listener scoped to this component instance
    const formElement = this.el.querySelector('#stripe-payment-element');

    if (formElement == null) {
      console.error('Form element #stripe-payment-element not found');
      return;
    }

    // Remove existing listener if present to prevent duplicates
    if (this._submitHandler != null) {
      formElement.removeEventListener('submit', this._submitHandler);
    }

    // Create and store the submit handler
    this._submitHandler = async (e: Event) => {
      const stripe = this.stripeService.getStripe();
      const isCheckoutSession = this.stripeService.state.isCheckoutSession === true;

      if (stripe == null) {
        console.error('Stripe not properly initialized');
        return;
      }

      // Build submit event props based on mode (shared with formSubmitEventHandler)
      const result = buildSubmitEventProps({
        stripe,
        isCheckoutSession,
        checkout: this.stripeService.getCheckout(),
        checkoutSessionClientSecret: this.checkoutSessionClientSecret,
        elements: this.stripeService.getElements(),
        intentClientSecret: this.intentClientSecret,
      });

      if ('error' in result) {
        console.error(result.error);
        return;
      }

      const submitEventProps = result.props;

      this.progress = 'loading';
      try {
        if (this.handleSubmit != null) {
          await this.handleSubmit(e, submitEventProps);
        } else if (this.shouldUseDefaultFormSubmitAction === true) {
          if (isCheckoutSession && submitEventProps.checkout != null) {
            // Use Checkout Session confirmation
            await this.checkoutSessionFormSubmitAction(e, submitEventProps.checkout);
          } else if (this.intentClientSecret != null && this.intentClientSecret !== '') {
            // Use Payment Intent / Setup Intent confirmation
            await this.defaultFormSubmitAction(e, submitEventProps);
          } else {
            e.preventDefault();
          }
        } else {
          e.preventDefault();
        }

        await this.formSubmitEventHandler();
        if (this.handleSubmit != null || this.shouldUseDefaultFormSubmitAction === true) {
          this.progress = 'success';
        }
      } catch (err) {
        this.paymentElementManager.setError(errorMessageFromUnknown(err));
        this.progress = 'failure';
      }
    };

    formElement.addEventListener('submit', this._submitHandler);
  }

  componentDidLoad() {
    this.el.classList.add(checkPlatform());
  }

  disconnectedCallback() {
    this.wasShown = this.paymentElementManager?.getElement() != null;
    this.paymentElementManager?.unmount();

    // Remove event listener to prevent memory leaks
    if (this._submitHandler != null) {
      const formElement = this.el.querySelector('#stripe-payment-element');

      if (formElement != null) {
        formElement.removeEventListener('submit', this._submitHandler);
      }
    }
  }

  render() {
    const { loadStripeStatus, isCheckoutSession } = this.stripeService.state;
    const { errorMessage } = this.paymentElementManager.getState();

    if (loadStripeStatus === 'failure') {
      return <p>{i18n.t('Failed to load Stripe')}</p>;
    }

    // Determine if button should be disabled (see isSubmitButtonDisabled helper for mode-specific rules)
    const disabled = isSubmitButtonDisabled({
      progress: this.progress,
      isCheckoutSession: isCheckoutSession === true,
      loadStripeStatus,
      intentClientSecret: this.intentClientSecret,
    });

    return (
      <div class={LEGACY_PAYMENT_SHEET_WRAP_CLASS}>
        <form id="stripe-payment-element">
          <div class="stripe-heading">{i18n.t(this.sheetTitle)}</div>
          <div>
            <div class="stripe-section-title">{i18n.t('Payment information')}</div>
          </div>
          <div class="payment-info visible">
            <div id="payment-element" />
          </div>
          <div id="payment-errors" class="stripe-element-errors">
            {errorMessage}
          </div>
          <div style={{ marginTop: '32px' }}>
            <button type="submit" disabled={disabled}>
              {this.progress === 'loading' ? i18n.t('Loading') : i18n.t(this.buttonLabel)}
            </button>
          </div>
        </form>
      </div>
    );
  }
}
