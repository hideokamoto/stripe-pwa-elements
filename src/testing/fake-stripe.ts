import type { StripeCheckoutElementsSdkOptions } from '@stripe/stripe-js';
import type { IStripeService } from '../services/interfaces';
import type { ProgressStatus } from '../interfaces';

/** The error that Stripe.js throws for a setup mistake. It repeats until the integration is corrected */
export const integrationError = (message: string): Error => Object.assign(new Error(message), { name: 'IntegrationError' });

export class FakeElement {
  container?: Element;
  destroyed = false;
  private listeners: Array<{ type: string; handler: (event: unknown) => void }> = [];

  constructor(
    readonly type: string,
    readonly options?: unknown,
  ) {}

  mount(container: Element) {
    if (this.destroyed) {
      throw integrationError('This Element has already been destroyed.');
    }

    this.container = container;
  }

  unmount() {
    this.container = undefined;
  }

  destroy() {
    this.unmount();
    this.destroyed = true;
  }

  on(type: string, handler: (event: unknown) => void) {
    this.listeners.push({ type, handler });

    return this;
  }

  emit(type: string, event: unknown) {
    this.listeners.filter(listener => listener.type === type).forEach(({ handler }) => handler(event));
  }
}

class FakeElementRegistry {
  readonly elements: FakeElement[] = [];

  protected add(type: string, options?: unknown) {
    const element = new FakeElement(type, options);

    this.elements.push(element);

    return element;
  }

  get shown() {
    return this.elements.filter(({ container }) => container != null).map(({ type }) => type);
  }
}

export class FakeElementsGroup extends FakeElementRegistry {
  constructor(readonly options?: { clientSecret?: string; mode?: string; currency?: string; appearance?: unknown }) {
    super();
  }

  /** A group allows one element of each type, and one address per mode, until it is destroyed; `unmount()` is not enough */
  create(type: string, options?: { mode?: string }) {
    if (type === 'linkAuthentication' && this.options?.clientSecret == null && this.options?.mode == null) {
      throw integrationError('A clientSecret or mode is required.');
    }

    if (this.elements.some(element => element.type === type && (element.options as typeof options)?.mode === options?.mode && !element.destroyed)) {
      throw integrationError(`Can only create one Element of type ${type}.`);
    }

    return this.add(type, options);
  }
}

export class FakeCheckout extends FakeElementRegistry {
  currency = 'usd';
  private changeHandlers: Array<(session: { currency: string }) => void> = [];

  constructor(readonly options: { clientSecret: string } & Pick<StripeCheckoutElementsSdkOptions, 'adaptivePricing' | 'elementsOptions' | 'defaultValues'>) {
    super();
  }

  /** A Checkout allows one element of each type until it is destroyed; `unmount()` is not enough */
  protected add(type: string, options?: unknown) {
    if (this.elements.some(element => element.type === type && !element.destroyed)) {
      throw integrationError(`You cannot create multiple instances of ${type}.`);
    }

    return super.add(type, options);
  }

  createPaymentElement(options?: unknown) {
    return this.add('payment', options);
  }

  createBillingAddressElement(options?: object) {
    return this.addAddress('billingAddress', options);
  }

  createShippingAddressElement(options?: object) {
    return this.addAddress('shippingAddress', options);
  }

  private addAddress(type: string, options: object = {}) {
    const rejected = Object.keys(options).find(key => !['contacts', 'display', 'fields'].includes(key));

    if (rejected != null) {
      throw integrationError(`options.${rejected} is not an accepted parameter.`);
    }

    return this.add(type, options);
  }

  createCurrencySelectorElement() {
    if (this.options.adaptivePricing?.allowed !== true) {
      throw integrationError('adaptivePricing.allowed must be true.');
    }

    return this.add('currencySelector');
  }

  on(_type: 'change', handler: (session: { currency: string }) => void) {
    this.changeHandlers.push(handler);
  }

  changeSession(session: { currency: string }) {
    this.currency = session.currency;
    this.changeHandlers.forEach(handler => handler(session));
  }

  async loadActions() {
    return {
      type: 'success',
      actions: {
        getSession: () => ({ currency: this.currency, status: { type: 'open' } }),
        confirm: async () => {
          if (!this.shown.includes('payment')) {
            throw integrationError('confirm() needs a mounted Payment Element.');
          }

          return { type: 'success', session: { currency: this.currency } };
        },
      },
    };
  }
}

/** Stripe.js as far as the services use it, with the errors that real Stripe.js throws for setup mistakes */
export const createFakeStripe = () => {
  const groups: FakeElementsGroup[] = [];
  const checkouts: FakeCheckout[] = [];

  return {
    groups,
    checkouts,
    stripe: {
      registerAppInfo: () => undefined,
      elements: (options?: ConstructorParameters<typeof FakeElementsGroup>[0]) => {
        if (options?.clientSecret != null && !/^(pi|seti)_\w+_secret_\w+$/.test(options.clientSecret)) {
          throw integrationError('Invalid value for elements(): clientSecret should be a client secret of a PaymentIntent or SetupIntent.');
        }

        if (options?.currency != null && !/^[a-z]{3}$/.test(options.currency)) {
          throw integrationError('Invalid value for elements(): currency.');
        }

        if (options?.appearance != null && typeof options.appearance !== 'object') {
          throw integrationError('Invalid value for elements(): appearance should be an object.');
        }

        const group = new FakeElementsGroup(options);

        groups.push(group);

        return group;
      },
      initCheckoutElementsSdk: (options: ConstructorParameters<typeof FakeCheckout>[0]) => {
        if (!/^cs_\w+_secret_\w+$/.test(options.clientSecret)) {
          throw integrationError('Invalid value for initCheckoutElementsSdk(): clientSecret.');
        }

        if (options.defaultValues != null && typeof options.defaultValues !== 'object') {
          throw integrationError('Invalid value for initCheckoutElementsSdk(): options.defaultValues should be an object.');
        }

        const checkout = new FakeCheckout(options);

        checkouts.push(checkout);

        return checkout;
      },
    },
  };
};

/** `replaceCheckout` does what a peer in the same group does when it initializes the session again */
export const createFakeCheckoutService = (initialCheckout: FakeCheckout) => {
  let checkout = initialCheckout;
  let listeners: Array<(status: ProgressStatus) => void> = [];

  return {
    service: {
      state: { loadStripeStatus: 'success', applicationName: 'stripe-pwa-elements', isCheckoutSession: true },
      getCheckout: () => checkout,
      onChange: (_key: 'loadStripeStatus', listener: (status: ProgressStatus) => void) => {
        listeners = [...listeners, listener];

        return () => {
          listeners = listeners.filter(other => other !== listener);
        };
      },
    } as unknown as IStripeService,
    replaceCheckout: (next: FakeCheckout) => {
      checkout = next;
      listeners.forEach(listener => listener('success'));
    },
  };
};
