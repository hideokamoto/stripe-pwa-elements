import { Component, Prop, h, State, Method, EventEmitter, Event, Host } from '@stencil/core';
import { loadStripe, type PaymentRequest, type Stripe } from '@stripe/stripe-js';
import {
  StripeDidLoadedHandler,
  StripeLoadedEvent,
  PaymentRequestShippingAddressEventHandler,
  PaymentRequestPaymentMethodEventHandler,
  PaymentRequestShippingOptionEventHandler,
} from '../../interfaces';
import { i18n } from '../../utils/i18n';
import type { PaymentRequestOptions, PaymentRequestWallet } from '../../interfaces';

/**
 * @deprecated `stripe-payment-request-button` is deprecated and will be removed in a future release.
 * Please migrate to `<stripe-express-checkout-element>` which supports Apple Pay, Google Pay, Link, PayPal,
 * and more via the modern Express Checkout Element API.
 * Migration guide: https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/guides/migrate-payment-request-button-to-express-checkout/
 */
@Component({
  tag: 'stripe-payment-request-button',
  styleUrl: 'stripe-payment-request-button.css',
  shadow: false,
})
export class StripePaymentRequestButton {
  @State() loadStripeStatus: '' | 'loading' | 'success' | 'failure' = '';

  @State() stripe: Stripe;

  @State() paymentRequestOption?: PaymentRequestOptions;

  @State() private showWallet?: () => void;
  private initialization = 0;

  /**
   * Check isAvailable ApplePay or GooglePay.
   * If you run this method, you should run before initStripe.
   */
  @Method()
  public async isAvailable(type: 'applePay' | 'googlePay') {
    if (this.publishableKey === undefined) {
      throw new Error('You should set publishableKey before calling this method.');
    }

    const stripe = await loadStripe(this.publishableKey, {
      stripeAccount: this.stripeAccount,
    });
    const paymentRequest = stripe.paymentRequest({
      country: 'US',
      currency: 'usd',
      total: {
        label: 'Demo total',
        amount: 1099,
      },
      disableWallets: ['applePay', 'googlePay', 'browserCard'].filter(method => method !== type) as PaymentRequestWallet[],
    });
    const paymentRequestSupport = await paymentRequest.canMakePayment();

    if (!paymentRequestSupport || (type === 'applePay' && !paymentRequestSupport[type]) || (type === 'googlePay' && !paymentRequestSupport[type])) {
      throw new Error(`This device cannot use ${type}.`);
    }
  }

  /**
   * Set handler of the `paymentRequest.on('paymentmethod'` event.
   * @example
   * ```
   *  element.setPaymentMethodEventHandler(async (event, stripe) => {
   * // Confirm the PaymentIntent with the payment method returned from the payment request.
   *   const {error} = await stripe.confirmCardPayment(
   *     paymentIntent.client_secret,
   *     {
   *      payment_method: event.paymentMethod.id,
   *      shipping: {
   *        name: event.shippingAddress.recipient,
   *        phone: event.shippingAddress.phone,
   *        address: {
   *          line1: event.shippingAddress.addressLine[0],
   *          city: event.shippingAddress.city,
   *          postal_code: event.shippingAddress.postalCode,
   *          state: event.shippingAddress.region,
   *          country: event.shippingAddress.country,
   *        },
   *      },
   *    },
   *    {handleActions: false}
   *  );
   * ```
   */
  @Prop() paymentMethodEventHandler?: PaymentRequestPaymentMethodEventHandler;

  /**
   * Register event handler for `paymentRequest.on('paymentmethod'` event.
   */
  @Method()
  public async setPaymentMethodEventHandler(handler: PaymentRequestPaymentMethodEventHandler) {
    this.paymentMethodEventHandler = handler;
  }

  /**
   * Set handler of the `paymentRequest.on('shippingoptionchange')` event
   * @example
   * ```
   *  element.setPaymentRequestShippingOptionEventHandler(async (event, stripe) => {
   *   event.updateWith({status: 'success'});
   *  })
   * ```
   */
  @Prop() shippingOptionEventHandler?: PaymentRequestShippingOptionEventHandler;

  /**
   * Register event handler for `paymentRequest.on('shippingoptionchange'` event.
   */
  @Method()
  public async setPaymentRequestShippingOptionEventHandler(handler: PaymentRequestShippingOptionEventHandler) {
    this.shippingOptionEventHandler = handler;
  }

  /**
   * Set handler of the `paymentRequest.on('shippingaddresschange')` event
   * @example
   * ```
   *  element.setPaymentRequestShippingAddressEventHandler(async (event, stripe) => {
   *   const response = await store.updatePaymentIntentWithShippingCost(
   *     paymentIntent.id,
   *     store.getLineItems(),
   *     event.shippingOption
   *   );
   *  })
   * ```
   */
  @Prop() shippingAddressEventHandler?: PaymentRequestShippingAddressEventHandler;

  /**
   * Register event handler for `paymentRequest.on('shippingaddresschange'` event.
   */
  @Method()
  public async setPaymentRequestShippingAddressEventHandler(handler: PaymentRequestShippingAddressEventHandler) {
    this.shippingAddressEventHandler = handler;
  }

  /**
   * Your Stripe publishable API key.
   */
  @Prop() publishableKey: string;

  /**
   * Optional. Making API calls for connected accounts
   * @info https://stripe.com/docs/connect/authentication
   */
  @Prop() stripeAccount: string;

  /**
   * Overwrite the application name that registered
   * For wrapper library (like Capacitor)
   */
  @Prop() applicationName = 'stripe-pwa-elements';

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
   * stripeElement
   *  .addEventListener('stripeLoaded', async ({ detail: {stripe} }) => {
   *   stripe
   *     .createSource({
   *       type: 'ideal',
   *       amount: 1099,
   *       currency: 'eur',
   *       owner: {
   *         name: 'Jenny Rosen',
   *       },
   *       redirect: {
   *         return_url: 'https://shop.example.com/crtA6B28E1',
   *       },
   *     })
   *     .then(function(result) {
   *       // Handle result.error or result.source
   *     });
   *   });
   * ```
   */
  @Event() stripeLoaded: EventEmitter<StripeLoadedEvent>;

  private stripeLoadedEventHandler() {
    const event: StripeLoadedEvent = {
      stripe: this.stripe,
    };

    if (this.stripeDidLoaded) {
      this.stripeDidLoaded(event);
    }

    this.stripeLoaded.emit(event);
  }

  /**
   * Props are not yet populated inside the constructor when the component is registered via
   * the custom-elements build (`dist/components/*`), so initialization that depends on them
   * must run in `componentWillLoad`, where both the lazy and custom-elements builds have them set.
   */
  componentWillLoad() {
    if (this.publishableKey !== undefined && this.paymentRequestOption !== undefined) {
      return this.initStripe(this.publishableKey, { showButton: true, stripeAccount: this.stripeAccount }).catch(error => console.error(error));
    } else {
      this.loadStripeStatus = 'failure';
    }
  }

  connectedCallback() {
    console.warn(
      '[stripe-pwa-elements] <stripe-payment-request-button> is deprecated. ' +
        'Please migrate to <stripe-express-checkout-element>, which supports Apple Pay, Google Pay, Link, PayPal, and more. ' +
        'Migration guide: https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/guides/migrate-payment-request-button-to-express-checkout/',
    );
  }

  /**
   * @param option
   * @private
   */
  @Method()
  public async setPaymentRequestOption(option: PaymentRequestOptions) {
    this.paymentRequestOption = option;
    return this;
  }

  /**
   * Use showButton: true to render a Pay button. With false or omitted, open the wallet directly from a user action.
   * @param publishableKey
   * @param options
   */
  @Method()
  public async initStripe(
    publishableKey: string,
    options: {
      showButton?: boolean;
      stripeAccount?: string;
    } = undefined,
  ) {
    const initialization = ++this.initialization;

    this.showWallet = undefined;
    this.loadStripeStatus = 'loading';

    try {
      const stripe = await loadStripe(publishableKey, { stripeAccount: options?.stripeAccount ?? this.stripeAccount });

      if (initialization !== this.initialization) {
        return;
      }

      if (stripe == null) {
        throw new Error('Failed to load Stripe.');
      }

      stripe.registerAppInfo({ name: this.applicationName });
      const request = stripe.paymentRequest(this.paymentRequestOption);
      const support = await request.canMakePayment();

      if (initialization !== this.initialization) {
        return;
      }

      if (support == null) {
        throw new Error('Payment Request is not supported.');
      }

      if (options?.showButton) {
        let handlersAttached = false;

        this.showWallet = () => {
          if (!handlersAttached) {
            this.attachHandlers(request, stripe);
            handlersAttached = true;
          }

          request.show();
        };
      } else {
        this.attachHandlers(request, stripe);
        request.show();
      }

      this.stripe = stripe;
      this.loadStripeStatus = 'success';
      this.stripeLoadedEventHandler();
    } catch (error) {
      if (initialization !== this.initialization) {
        return;
      }

      this.loadStripeStatus = 'failure';
      throw error;
    }
  }

  private attachHandlers(paymentRequest: PaymentRequest, stripe: Stripe) {
    if (this.paymentMethodEventHandler) {
      paymentRequest.on('paymentmethod', event => {
        this.paymentMethodEventHandler(event, stripe);
      });
    }

    if (this.shippingOptionEventHandler) {
      paymentRequest.on('shippingoptionchange', event => {
        this.shippingOptionEventHandler(event, stripe);
      });
    }

    if (this.shippingAddressEventHandler) {
      paymentRequest.on('shippingaddresschange', event => {
        this.shippingAddressEventHandler(event, stripe);
      });
    }
  }

  disconnectedCallback() {
    ++this.initialization;
    this.showWallet = undefined;
    this.stripe = undefined;
  }

  render() {
    return (
      <Host>
        <div id="payment-request" class={{ visible: this.showWallet != null }}>
          <div id="payment-request-button">
            {this.showWallet && (
              <button type="button" onClick={this.showWallet}>
                {i18n.t('Pay')}
              </button>
            )}
          </div>
        </div>
        <slot></slot>
      </Host>
    );
  }
}
