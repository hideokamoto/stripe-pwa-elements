import { Component, Prop, h, State, Method, EventEmitter, Event, Element, Watch } from '@stencil/core';
import { checkPlatform } from '../../utils/utils';
import {
  StripeDidLoadedHandler,
  StripeLoadedEvent,
  FormSubmitEvent,
  FormSubmitHandler,
  ProgressStatus,
  IntentType,
  DefaultFormSubmitResult,
  InitStripeOptions,
} from '../../interfaces';
import { i18n } from '../../utils/i18n';
import { serviceFactory } from '../../services/factory';
import type { IStripeService, ICardElementManager } from '../../services/interfaces';
import { StripeAPIError, errorMessageFromUnknown } from '../../utils/error';
import { LEGACY_PAYMENT_SHEET_WRAP_CLASS } from '../../constants/legacy-stripe-class-names';
import { buildInitStripeOptionsFromAccount, confirmCardIntent } from './stripe-card-element.helpers';
import { emitStripeLoadFailedIfNeeded } from '../../utils/emit-stripe-load-failed';
import { shouldRetryStripeInit } from '../../utils/stripe-init-retry';
import { whenStripeLoaded } from '../../utils/when-stripe-loaded';

@Component({
  tag: 'stripe-card-element',
  styleUrl: 'stripe-card-element.scss',
  shadow: false,
})
export class StripeCardElement {
  @Element() el: HTMLStripeCardElementElement;

  // Injected dependencies
  private stripeService!: IStripeService;

  /** Identifies the latest initStripe call */
  private initGeneration = 0;

  /** Whether the element was shown when the component left the page */
  private wasShown = false;

  /** initStripe called before the service exists (custom-elements build, before componentWillLoad) */
  private pendingStripeInit?: { publishableKey: string; options?: InitStripeOptions };

  private cardSubmitListener?: (e: Event) => void;

  /** setErrorMessage called before the manager exists */
  private pendingErrorMessage?: string;
  private cardElementManager!: ICardElementManager;

  /**
   * Default submit handle type.
   * If you want to use `setupIntent`, should update this attribute.
   */
  @Prop() intentType: IntentType = 'payment';

  /**
   * If true, show zip code field
   */
  @Prop() zip = true;
  /**
   * Payment sheet title
   * By default we recommended to use these string
   * - 'Add your payment information' -> PaymentSheet / PaymentFlow(Android)
   * - 'Add a card' -> PaymentFlow(iOS)
   * These strings will translated automatically by this library.
   */
  @Prop() sheetTitle = 'Add your payment information';

  /**
   * Submit button label
   * By default we recommended to use these string
   * - 'Pay' -> PaymentSheet
   * - 'Add' -> PaymentFlow(Android)
   * - 'Add card' -> PaymentFlow(iOS)
   * - 'Add a card' -> PaymentFlow(iOS)
   * These strings will translated automatically by this library.
   *
   */
  @Prop() buttonLabel = 'Pay';

  /**
   * Get Stripe.js, and initialize elements
   * @param publishableKey
   * @param options
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-card-element');
   * customElements
   *  .whenDefined('stripe-card-element')
   *  .then(() => {
   *    stripeElement.initStripe('pk_test_XXXXXXXXX')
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

    await this.stripeService.initialize(publishableKey, {
      stripeAccount: options?.stripeAccount,
      applicationName: this.applicationName,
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
   * The progress status of the checkout process
   */
  @State() progress: ProgressStatus = '';

  /**
   * Update the form submit progress
   * @param progress
   * @returns
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-card-element');
   * customElements
   *  .whenDefined('stripe-card-element')
   *  .then(() => {
   *    // You must set the attributes to stop running default form submit action when you want to listen the 'formSubmit' event.
   *    stripeElement.setAttribute('should-use-default-form-submit-action', false)
   *    stripeElement.addEventListener('formSubmit', async props => {
   *      const {
   *        detail: { stripe, cardNumber, event },
   *      } = props;
   *      const result = await stripe.createPaymentMethod({
   *        type: 'card',
   *        card: cardNumber,
   *      });
   *      console.log(result);
   *      stripeElement.updateProgress('success')
   *    });
   * })
   * ```
   */
  @Method()
  public async updateProgress(progress: ProgressStatus) {
    this.progress = progress;
    return this;
  }

  /**
   * zip code
   */
  @State() zipCode = '';

  /**
   * Set error message
   * @param errorMessage string
   * @returns
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-card-element');
   * customElements
   *  .whenDefined('stripe-card-element')
   *  .then(() => {
   *    // You must set the attributes to stop running default form submit action when you want to listen the 'formSubmit' event.
   *    stripeElement.setAttribute('should-use-default-form-submit-action', false)
   *    stripeElement.addEventListener('formSubmit', async props => {
   *      try {
   *        throw new Error('debug')
   *      } catch (e) {
   *        stripeElement.setErrorMessage(`Error: ${e.message}`)
   *        stripeElement.updateProgress('failure')
   *      }
   *   });
   * })
   * ```
   */
  @Method()
  public async setErrorMessage(errorMessage: string) {
    if (this.cardElementManager == null) {
      this.pendingErrorMessage = errorMessage;
      return this;
    }

    this.cardElementManager.setError(errorMessage);
    return this;
  }

  /**
   * Your Stripe publishable API key.
   */
  @Prop() publishableKey: string;
  @Watch('publishableKey')
  updatePublishableKey(publishableKey: string) {
    if (publishableKey == null || publishableKey === '') {
      return;
    }

    this.initStripe(publishableKey, buildInitStripeOptionsFromAccount(this.stripeAccount));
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
   * Show the form label
   */
  @Prop() showLabel = false;

  /**
   * The client secret from paymentIntent.create response
   *
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-card-element');
   * customElements
   *  .whenDefined('stripe-card-element')
   *  .then(() => {
   *     stripeElement.setAttribute('intent-client-secret', 'dummy')
   *   })
   * ```
   *
   * @example
   * ```
   * <stripe-card-element intent-client-secret="dummy" />
   * ```
   */
  @Prop() intentClientSecret?: string;

  @Watch('intentClientSecret')
  updateIntentClientSecret() {
    // Card Elements are not bound to the client secret, so a new secret starts a fresh payment
    if (this.progress === 'success') {
      this.progress = '';
    }
  }

  /**
   * The component will confirm the intent for you: `stripe.confirmCardPayment` when `intentType` is `'payment'`,
   * `stripe.confirmCardSetup` when it is `'setup'`.
   * If you want to customize the behavior, should set false.
   * And listen the 'formSubmit' event on the element
   */
  @Prop() shouldUseDefaultFormSubmitAction = true;

  /**
   * Form submit event handler
   */
  @Prop({
    mutable: true,
  })
  handleSubmit: FormSubmitHandler;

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
   * const stripeElement = document.createElement('stripe-card-element');
   * customElements
   *  .whenDefined('stripe-card-element')
   *  .then(() => {
   *     stripeElement.addEventListener('stripeLoaded', ({ detail: { stripe } }) => {
   *       console.log('Stripe.js ready', stripe);
   *     });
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
   * const stripeElement = document.createElement('stripe-card-element');
   * customElements
   *  .whenDefined('stripe-card-element')
   *  .then(() => {
   *     stripeElement
   *       .addEventListener('formSubmit', async props => {
   *         const {
   *           detail: { stripe, cardNumber, event },
   *         } = props;
   *         const result = await stripe.createPaymentMethod({
   *           type: 'card',
   *           card: cardNumber,
   *         });
   *         console.log(result);
   *       })
   *   })
   * ```
   */
  @Event() formSubmit: EventEmitter<FormSubmitEvent>;
  private formSubmitEventHandler(props: FormSubmitEvent) {
    this.formSubmit.emit(props);
  }

  /**
   * Recieve the result of defaultFormSubmit event
   * @example
   * ```
   * const stripeElement = document.createElement('stripe-card-element');
   * customElements
   *  .whenDefined('stripe-card-element')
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

  componentWillRender() {
    const { publishableKey } = this.stripeService.state;

    if (publishableKey == null || publishableKey === '') {
      return;
    }

    if (!shouldRetryStripeInit(this.stripeService.state)) {
      return;
    }

    this.initStripe(publishableKey, buildInitStripeOptionsFromAccount(this.stripeService.state.stripeAccount));
  }

  /**
   * Default form submit action (just call a confirmCardPayment).
   * If you don't want use it, please set `should-use-default-form-submit-action="false"`
   * @param event
   * @param param1
   */
  private async defaultFormSubmitAction(event: Event, { stripe, cardNumberElement, intentClientSecret, zipCode }: FormSubmitEvent) {
    event.preventDefault();
    try {
      const result = await confirmCardIntent(stripe, this.intentType, intentClientSecret, cardNumberElement, this.zip ? zipCode : undefined);

      if (result.error != null) {
        throw new StripeAPIError(result.error);
      }

      this.defaultFormSubmitResultHandler(result);
    } catch (e) {
      console.error(e);
      this.defaultFormSubmitResultHandler(e);
      throw e;
    }
  }

  /**
   * Props are not yet populated inside the constructor when the component is registered via
   * the custom-elements build (`dist/components/*`), so initialization that depends on them
   * must run in `componentWillLoad`, where both the lazy and custom-elements builds have them set.
   */
  componentWillLoad() {
    if (this.stripeService == null) {
      this.stripeService = serviceFactory.createStripeService(this.elementsGroup);
      this.cardElementManager = serviceFactory.createCardElementManager(this.stripeService);
    }

    if (this.pendingErrorMessage != null) {
      this.cardElementManager.setError(this.pendingErrorMessage);
      this.pendingErrorMessage = undefined;
    }

    const pending = this.pendingStripeInit;

    this.pendingStripeInit = undefined;

    if (pending != null) {
      void this.initStripe(pending.publishableKey, pending.options);
    } else if (this.publishableKey != null && this.publishableKey !== '') {
      void this.initStripe(this.publishableKey, buildInitStripeOptionsFromAccount(this.stripeAccount));
    }
  }

  /**
   * Initialize Component using Stripe Element
   */
  private async initElement() {
    // Initialize card elements
    await this.cardElementManager.initialize(this.el);

    // Add form submit listener scoped to this component instance
    const formElement = this.el.querySelector('#stripe-card-element');

    if (formElement == null) {
      console.error('Form element #stripe-card-element not found');
      return;
    }

    if (this.cardSubmitListener != null) {
      formElement.removeEventListener('submit', this.cardSubmitListener);
    }

    this.cardSubmitListener = async e => {
      const cardElements = this.cardElementManager.getElements();
      const stripe = this.stripeService.getStripe();
      const { intentClientSecret } = this;

      if (cardElements == null || stripe == null) {
        console.error('Stripe not properly initialized');
        return;
      }

      const submitEventProps: FormSubmitEvent = {
        cardCVCElement: cardElements.cardCVC,
        cardExpiryElement: cardElements.cardExpiry,
        cardNumberElement: cardElements.cardNumber,
        stripe,
        intentClientSecret,
        zipCode: this.zipCode,
      };

      const willRunDefaultSubmit = this.handleSubmit == null && this.shouldUseDefaultFormSubmitAction === true && intentClientSecret != null && intentClientSecret !== '';
      const willUseFormSubmitEvent = this.handleSubmit == null && this.shouldUseDefaultFormSubmitAction === false;
      const willCompleteSubmit = this.handleSubmit != null || willRunDefaultSubmit || willUseFormSubmitEvent;

      if (!willCompleteSubmit) {
        e.preventDefault();
        return;
      }

      this.progress = 'loading';
      try {
        if (this.handleSubmit != null) {
          await this.handleSubmit(e, submitEventProps);
        } else if (willRunDefaultSubmit) {
          await this.defaultFormSubmitAction(e, submitEventProps);
        }

        this.formSubmitEventHandler(submitEventProps);

        if (this.handleSubmit != null || willRunDefaultSubmit) {
          this.progress = 'success';
        }
      } catch (err) {
        this.cardElementManager.setError(errorMessageFromUnknown(err));
        this.progress = 'failure';
      }
    };

    formElement.addEventListener('submit', this.cardSubmitListener);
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
    const formElement = this.el.querySelector('#stripe-card-element');

    if (formElement != null && this.cardSubmitListener != null) {
      formElement.removeEventListener('submit', this.cardSubmitListener);
      this.cardSubmitListener = undefined;
    }

    this.wasShown = this.cardElementManager?.getElements() != null;
    this.cardElementManager?.unmount();
  }

  render() {
    const { loadStripeStatus } = this.stripeService.state;
    const { errorMessage } = this.cardElementManager.getState();

    if (loadStripeStatus === 'failure') {
      return <p>{i18n.t('Failed to load Stripe')}</p>;
    }

    // A succeeded intent cannot be confirmed again, so the form must not accept a second submit
    const disabled = this.progress === 'loading' || this.progress === 'success';

    return (
      <div class={LEGACY_PAYMENT_SHEET_WRAP_CLASS}>
        <form id="stripe-card-element">
          <div class="stripe-heading">{i18n.t(this.sheetTitle)}</div>
          <div>
            <div class="stripe-section-title">{i18n.t('Card information')}</div>
          </div>
          <div class="payment-info card visible">
            <fieldset class="stripe-input-box">
              <div>
                <label>
                  {this.showLabel ? <legend>{i18n.t('Card Number')}</legend> : null}
                  <div id="card-number" />
                </label>
              </div>
              <div class="stripe-input-column" style={{ display: 'flex' }}>
                <label style={{ width: '50%' }}>
                  {this.showLabel ? <legend>{i18n.t('MM / YY')}</legend> : null}
                  <div id="card-expiry" />
                </label>
                <label style={{ width: '50%' }}>
                  {this.showLabel ? <legend>{i18n.t('CVC')}</legend> : null}
                  <div id="card-cvc" />
                </label>
              </div>
            </fieldset>
          </div>
          <div id="card-errors" class="stripe-element-errors">
            {errorMessage}
          </div>
          {this.zip ? (
            <div style={{ marginTop: '1.5rem' }}>
              <div class="stripe-section-title">{i18n.t('Postal Code')}</div>
            </div>
          ) : null}
          {this.zip ? (
            <div class="payment-info card visible">
              <fieldset class="stripe-input-box">
                <div>
                  <label>
                    {this.showLabel ? <legend>{i18n.t('Postal Code')}</legend> : null}
                    <input
                      id="zip"
                      name="zip"
                      type="text"
                      inputmode="numeric"
                      class="StripeElement"
                      style={{ width: '100%' }}
                      placeholder={i18n.t('Postal Code')}
                      value={this.zipCode}
                      onInput={e => {
                        this.zipCode = (e.currentTarget as HTMLInputElement).value;
                      }}
                    />
                  </label>
                </div>
              </fieldset>
            </div>
          ) : null}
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
