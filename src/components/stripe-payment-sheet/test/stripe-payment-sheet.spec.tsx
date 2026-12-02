import { newSpecPage, SpecPage } from '@stencil/core/testing';
import { StripePaymentSheet } from '../stripe-payment-sheet';
import { StripeModal } from '../../stripe-modal/stripe-modal';
import type { IStripeService, IPaymentElementManager, IAddressElementManager, ILinkAuthenticationElementManager } from '../../../services/interfaces';
import * as factoryModule from '../../../services/factory';
import { i18n } from '../../../utils/i18n';
import type { Mock, Mocked } from 'vitest';

vi.mock('@stripe/stripe-js', () => ({
  loadStripe: vi.fn(),
}));

vi.mock('../../../utils/i18n', () => ({
  i18n: {
    t: (key: string) => key,
  },
}));

const PI_SECRET = 'pi_3Mtw_secret_abc';
const SETI_SECRET = 'seti_1Mm8_secret_xyz';

/** mock-doc hosts are not instances of the wrapped HTMLElement constructor. */
const anyHostElement = expect.toSatisfy(
  (value: unknown) => value != null && typeof value === 'object' && (value as Node).nodeType === 1 && typeof (value as Element).tagName === 'string',
);

const flush = async (page: SpecPage) => {
  for (let i = 0; i < 5; i++) {
    await new Promise(resolve => setTimeout(resolve, 0));
    await page.waitForChanges();
  }
};

describe('stripe-payment-sheet', () => {
  let mockStripeService: Mocked<IStripeService>;
  let mockPaymentElementManager: Mocked<IPaymentElementManager>;
  let stripe: { confirmPayment: Mock; confirmSetup: Mock };
  let elements: { update: Mock; submit: Mock };
  let addressManagers: Mocked<IAddressElementManager>[];
  let addressValue: { complete: boolean; isNewAddress: boolean; value: object };
  let mockLinkAuthenticationManager: Mocked<ILinkAuthenticationElementManager>;

  /** The Address Element manager that was initialized with the given mode */
  const addressManager = (mode: 'billing' | 'shipping') => addressManagers.find(m => m.initialize.mock.calls.some(([, options]) => options?.mode === mode));

  beforeEach(() => {
    vi.spyOn(i18n, 't');
    addressValue = {
      complete: true,
      isNewAddress: true,
      value: {
        name: 'Jenny Rosen',
        phone: '+15555555555',
        address: { line1: '1 Main St', line2: null, city: 'San Francisco', state: 'CA', postal_code: '94111', country: 'US' },
      },
    };
    addressManagers = [];
    vi.spyOn(factoryModule.serviceFactory, 'createAddressElementManager').mockImplementation(() => {
      const manager = {
        getState: vi.fn().mockReturnValue({ errorMessage: '', isComplete: false }),
        initialize: vi.fn().mockResolvedValue({}),
        getElement: vi.fn(() => ({ getValue: vi.fn().mockResolvedValue(addressValue) })),
        setError: vi.fn(),
        clearError: vi.fn(),
        unmount: vi.fn(),
      } as any;

      addressManagers.push(manager);

      return manager;
    });
    mockLinkAuthenticationManager = {
      getState: vi.fn().mockReturnValue({ errorMessage: '', email: 'jenny@example.com' }),
      onChange: vi.fn().mockReturnValue(vi.fn()),
      initialize: vi.fn().mockResolvedValue({}),
      getElement: vi.fn(),
      setError: vi.fn(),
      clearError: vi.fn(),
      unmount: vi.fn(),
    } as any;
    vi.spyOn(factoryModule.serviceFactory, 'createLinkAuthenticationElementManager').mockReturnValue(mockLinkAuthenticationManager);

    stripe = {
      confirmPayment: vi.fn().mockResolvedValue({ paymentIntent: { id: 'pi_3Mtw', status: 'succeeded' } }),
      confirmSetup: vi.fn().mockResolvedValue({ setupIntent: { id: 'seti_1Mm8', status: 'succeeded' } }),
    };
    elements = { update: vi.fn().mockResolvedValue(undefined), submit: vi.fn().mockResolvedValue({ selectedPaymentMethod: 'card' }) };
    mockStripeService = {
      state: { loadStripeStatus: '', applicationName: 'stripe-pwa-elements' },
      initialize: vi.fn().mockImplementation(async () => {
        mockStripeService.state.loadStripeStatus = 'success';
      }),
      initializeWithCheckoutSession: vi.fn(),
      onChange: vi.fn().mockReturnValue(vi.fn()),
      getStripe: vi.fn(() => stripe),
      getElements: vi.fn(() => elements),
      getCheckout: vi.fn(),
      reset: vi.fn(),
      dispose: vi.fn(),
    } as any;
    mockPaymentElementManager = {
      getState: vi.fn().mockReturnValue({ errorMessage: '' }),
      initialize: vi.fn().mockResolvedValue({}),
      getElement: vi.fn(),
      setError: vi.fn(),
      clearError: vi.fn(),
      unmount: vi.fn(),
    } as any;

    vi.spyOn(factoryModule.serviceFactory, 'createStripeService').mockReturnValue(mockStripeService);
    vi.spyOn(factoryModule.serviceFactory, 'createPaymentElementManager').mockReturnValue(mockPaymentElementManager);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /**
   * Render the sheet, record its events, then set the attributes so that loading starts after the listeners are attached.
   */
  const setup = async (attributes: { secret?: string; open?: boolean } = {}, options?: object) => {
    const page = await newSpecPage({ components: [StripePaymentSheet, StripeModal], html: '<stripe-payment-sheet></stripe-payment-sheet>' });
    const sheet = page.root as HTMLStripePaymentSheetElement;
    const events: { type: string; detail: unknown }[] = [];

    ['paymentSheetLoaded', 'paymentSheetFailedToLoad', 'paymentSheetCompleted', 'paymentSheetCanceled', 'paymentSheetFailed'].forEach(type => {
      sheet.addEventListener(type, (e: CustomEvent) => events.push({ type, detail: e.detail }));
    });

    if (options != null) {
      sheet.options = options;
    }

    sheet.publishableKey = 'pk_test_123';
    sheet.intentClientSecret = attributes.secret ?? PI_SECRET;
    if (attributes.open) {
      sheet.open = true;
    }

    await flush(page);

    const modal = () => sheet.querySelector('stripe-modal') as HTMLStripeModalElement;
    const submit = async () => {
      sheet.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
      await flush(page);
    };

    return { page, sheet, events, modal, submit, eventTypes: () => events.map(e => e.type) };
  };

  describe('loading', () => {
    it('loads Stripe.js with the client secret and mounts the Payment Element with the mapped options', async () => {
      const { sheet, eventTypes } = await setup({}, { merchantDisplayName: 'Example Inc.', paymentMethodLayout: 'vertical' });

      expect(mockStripeService.initialize).toHaveBeenCalledWith('pk_test_123', expect.objectContaining({ clientSecret: PI_SECRET }));
      expect(mockPaymentElementManager.initialize).toHaveBeenCalledWith(sheet, { business: { name: 'Example Inc.' }, layout: 'accordion' });
      expect(eventTypes()).toEqual(['paymentSheetLoaded']);
    });

    it('applies the style option to the Elements appearance', async () => {
      await setup({}, { style: 'alwaysDark' });

      expect(elements.update).toHaveBeenCalledWith({ appearance: { theme: 'night' } });
    });

    it('fails to load without calling Stripe.js when the secret format is unknown', async () => {
      const { sheet, eventTypes } = await setup({ secret: 'cs_test_a1_secret_zzz' });

      expect(mockStripeService.initialize).not.toHaveBeenCalled();
      expect(eventTypes()).toEqual(['paymentSheetFailedToLoad']);
      await expect(sheet.present()).resolves.toEqual({ paymentResult: 'paymentSheetFailed' });
    });

    it('emits paymentSheetFailedToLoad when Stripe.js fails to load', async () => {
      mockStripeService.initialize.mockImplementation(async () => {
        mockStripeService.state.loadStripeStatus = 'failure';
      });
      const { eventTypes } = await setup();

      expect(eventTypes()).toEqual(['paymentSheetFailedToLoad']);
    });

    it('mounts and emits only for the latest load when the inputs change while an earlier load is in flight', async () => {
      let finishFirstUpdate: () => void;

      elements.update.mockReturnValueOnce(new Promise<void>(resolve => (finishFirstUpdate = resolve)));
      const { page, sheet, eventTypes } = await setup({}, { style: 'alwaysDark', billingDetailsCollectionConfiguration: { email: 'always' } });

      // The first load waits on elements.update; a new secret starts a second load that finishes first
      sheet.intentClientSecret = SETI_SECRET;
      await flush(page);

      expect(mockPaymentElementManager.initialize).toHaveBeenCalledTimes(1);
      expect(mockLinkAuthenticationManager.initialize).toHaveBeenCalledTimes(1);
      expect(eventTypes()).toEqual(['paymentSheetLoaded']);

      finishFirstUpdate();
      await flush(page);

      expect(mockPaymentElementManager.initialize).toHaveBeenCalledTimes(1);
      expect(mockLinkAuthenticationManager.initialize).toHaveBeenCalledTimes(1);
      expect(eventTypes()).toEqual(['paymentSheetLoaded']);
    });

    it('warns once about options that have no effect on the web', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      await setup({}, { merchantDisplayName: 'Example', enableApplePay: true, customerId: 'cus_123', withZipCode: true });

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toContain('customerId, withZipCode');
      expect(warn.mock.calls[0][0]).not.toContain('enableApplePay');
    });
  });

  describe('billing details collection', () => {
    /** Present the sheet and submit it */
    const presentAndSubmit = async (attributes: { secret?: string } = {}, options?: object) => {
      const context = await setup(attributes, options);
      const result = context.sheet.present();

      await flush(context.page);
      await context.submit();

      return { ...context, result };
    };

    it('passes the Apple Pay and Google Pay flags to the Payment Element wallets', async () => {
      const { sheet } = await setup({}, { enableApplePay: false, enableGooglePay: true });

      expect(mockPaymentElementManager.initialize).toHaveBeenCalledWith(sheet, { wallets: { applePay: 'never', googlePay: 'auto' } });
    });

    it('passes the defaultBillingDetails value of a never field at confirm, for a PaymentIntent and a SetupIntent', async () => {
      const options = { billingDetailsCollectionConfiguration: { email: 'never' }, defaultBillingDetails: { email: 'jenny@example.com' } };
      const payment = await presentAndSubmit({}, options);

      expect(mockPaymentElementManager.initialize).toHaveBeenCalledWith(payment.sheet, expect.objectContaining({ fields: { billingDetails: { email: 'never' } } }));
      expect(stripe.confirmPayment).toHaveBeenCalledWith(
        expect.objectContaining({ confirmParams: expect.objectContaining({ payment_method_data: { billing_details: { email: 'jenny@example.com' } } }) }),
      );
      await expect(payment.result).resolves.toEqual({ paymentResult: 'paymentSheetCompleted' });

      await presentAndSubmit({ secret: SETI_SECRET }, options);

      expect(stripe.confirmSetup).toHaveBeenCalledWith(
        expect.objectContaining({ confirmParams: expect.objectContaining({ payment_method_data: { billing_details: { email: 'jenny@example.com' } } }) }),
      );
    });

    it('does not pass payment_method_data when nothing has to be passed', async () => {
      await presentAndSubmit({}, { merchantDisplayName: 'Example' });

      expect(stripe.confirmPayment).toHaveBeenCalledWith(expect.objectContaining({ confirmParams: { return_url: expect.any(String) } }));
    });

    it('fails to load with a clear error when a never field has no default value', async () => {
      const { sheet, events, eventTypes } = await setup({}, { billingDetailsCollectionConfiguration: { phone: 'never' } });

      expect(eventTypes()).toEqual(['paymentSheetFailedToLoad']);
      expect(events[0].detail).toBeInstanceOf(Error);
      expect((events[0].detail as Error).message).toContain('billingDetailsCollectionConfiguration.phone');
      expect(mockPaymentElementManager.initialize).not.toHaveBeenCalled();
      await expect(sheet.present()).resolves.toEqual({ paymentResult: 'paymentSheetFailed' });
    });

    it('shows a billing Address Element for address full and passes its value at confirm', async () => {
      const { sheet, result } = await presentAndSubmit({}, { billingDetailsCollectionConfiguration: { address: 'full' } });
      const billing = addressManager('billing');

      expect(billing).toBeDefined();
      expect(billing.initialize).toHaveBeenCalledWith(anyHostElement, { mode: 'billing', defaultValues: {} });
      expect(billing.initialize.mock.calls[0][0].querySelector('#billing-address-element')).not.toBeNull();
      expect(mockPaymentElementManager.initialize).toHaveBeenCalledWith(sheet, expect.objectContaining({ fields: { billingDetails: { address: 'never' } } }));
      expect(stripe.confirmPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          confirmParams: expect.objectContaining({
            payment_method_data: {
              billing_details: {
                name: 'Jenny Rosen',
                address: { line1: '1 Main St', line2: null, city: 'San Francisco', state: 'CA', postal_code: '94111', country: 'US' },
              },
            },
          }),
        }),
      );
      await expect(result).resolves.toEqual({ paymentResult: 'paymentSheetCompleted' });
    });

    it('passes the Address Element phone for phone always with address full', async () => {
      await presentAndSubmit({}, { billingDetailsCollectionConfiguration: { address: 'full', phone: 'always' } });

      expect(stripe.confirmPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          confirmParams: expect.objectContaining({ payment_method_data: { billing_details: expect.objectContaining({ phone: '+15555555555' }) } }),
        }),
      );
    });

    it('keeps the sheet open without confirming while the billing address is incomplete', async () => {
      addressValue.complete = false;
      const { sheet, modal, eventTypes } = await presentAndSubmit({}, { billingDetailsCollectionConfiguration: { address: 'full' } });

      expect(stripe.confirmPayment).not.toHaveBeenCalled();
      expect(modal().open).toBe(true);
      expect(sheet.querySelector('.stripe-element-errors').textContent).not.toBe('');
      expect(eventTypes()).toEqual(['paymentSheetLoaded']);
    });

    it('shows the email element for email always and passes the collected email at confirm', async () => {
      const { sheet } = await presentAndSubmit({}, { billingDetailsCollectionConfiguration: { email: 'always' } });

      expect(mockLinkAuthenticationManager.initialize).toHaveBeenCalledWith(anyHostElement, {});
      expect(mockLinkAuthenticationManager.initialize.mock.calls[0][0].querySelector('#link-authentication-element')).not.toBeNull();
      expect(mockPaymentElementManager.initialize).toHaveBeenCalledWith(sheet, expect.objectContaining({ fields: { billingDetails: { email: 'never' } } }));
      expect(stripe.confirmPayment).toHaveBeenCalledWith(
        expect.objectContaining({ confirmParams: expect.objectContaining({ payment_method_data: { billing_details: { email: 'jenny@example.com' } } }) }),
      );
    });

    it('keeps the sheet open without confirming when the email is not valid', async () => {
      mockLinkAuthenticationManager.getState.mockReturnValue({ errorMessage: '', email: 'foo', complete: false });
      const { sheet, modal, eventTypes } = await presentAndSubmit({}, { billingDetailsCollectionConfiguration: { email: 'always' } });

      expect(stripe.confirmPayment).not.toHaveBeenCalled();
      expect(modal().open).toBe(true);
      expect(sheet.querySelector('.stripe-element-errors').textContent).toBe('Please enter a valid email address.');
      expect(i18n.t).toHaveBeenCalledWith('Please enter a valid email address.');
      expect(eventTypes()).toEqual(['paymentSheetLoaded']);
    });

    it('passes the prefilled email at confirm when the customer does not edit it', async () => {
      mockLinkAuthenticationManager.getState.mockReturnValue({ errorMessage: '', email: undefined });
      await presentAndSubmit({}, { billingDetailsCollectionConfiguration: { email: 'always' }, defaultBillingDetails: { email: 'jenny@example.com' } });

      expect(mockLinkAuthenticationManager.initialize).toHaveBeenCalledWith(anyHostElement, { defaultValues: { email: 'jenny@example.com' } });
      expect(stripe.confirmPayment).toHaveBeenCalledWith(
        expect.objectContaining({ confirmParams: expect.objectContaining({ payment_method_data: { billing_details: { email: 'jenny@example.com' } } }) }),
      );
    });

    it('calls elements.submit() synchronously in the submit handler, before reading the extra elements and confirming', async () => {
      const context = await setup({}, { billingDetailsCollectionConfiguration: { address: 'full' } });

      context.sheet.present();
      await flush(context.page);

      const getValue = vi.fn().mockResolvedValue(addressValue);

      addressManager('billing').getElement.mockReturnValue({ getValue } as any);

      // Nothing is awaited before elements.submit(), so the customer's click still counts as a user activation for wallets
      context.sheet.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
      expect(elements.submit).toHaveBeenCalledTimes(1);
      expect(getValue).not.toHaveBeenCalled();

      await flush(context.page);

      expect(stripe.confirmPayment).toHaveBeenCalledTimes(1);
      expect(elements.submit.mock.invocationCallOrder[0]).toBeLessThan(getValue.mock.invocationCallOrder[0]);
      expect(getValue.mock.invocationCallOrder[0]).toBeLessThan(stripe.confirmPayment.mock.invocationCallOrder[0]);
    });

    it('keeps the sheet open without confirming when elements.submit() reports a validation error', async () => {
      elements.submit.mockResolvedValueOnce({ error: { type: 'validation_error', message: 'Your card number is incomplete.' } });
      const { sheet, modal, eventTypes } = await presentAndSubmit();

      expect(stripe.confirmPayment).not.toHaveBeenCalled();
      expect(modal().open).toBe(true);
      expect(sheet.querySelector('.stripe-element-errors').textContent).toBe('Your card number is incomplete.');
      // Stripe's messages are already localized
      expect(i18n.t).not.toHaveBeenCalledWith('Your card number is incomplete.');
      expect(eventTypes()).toEqual(['paymentSheetLoaded']);
    });

    it('passes shipping from the shipping Address Element at confirm', async () => {
      const shippingAddressValue = {
        complete: true,
        isNewAddress: true,
        value: {
          name: 'Ship Only',
          phone: '+16666666666',
          address: { line1: '99 Ship St', line2: null, city: 'Portland', state: 'OR', postal_code: '97201', country: 'US' },
        },
      };
      const context = await setup({}, { shippingDetails: { name: 'Ship To', address: { country: 'US' } } });
      const shipping = addressManager('shipping');

      expect(shipping).toBeDefined();
      shipping!.getElement.mockReturnValue({ getValue: vi.fn().mockResolvedValue(shippingAddressValue) } as any);

      context.sheet.present();
      await flush(context.page);
      await context.submit();

      expect(stripe.confirmPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          confirmParams: expect.objectContaining({
            shipping: expect.objectContaining({
              name: 'Ship Only',
              phone: '+16666666666',
            }),
          }),
        }),
      );
    });

    it('shows a shipping Address Element prefilled from shippingDetails for a PaymentIntent, in its own container', async () => {
      await setup({}, { billingDetailsCollectionConfiguration: { address: 'full' }, shippingDetails: { name: 'Jenny Rosen', address: { country: 'JP' } } });
      const billing = addressManager('billing');
      const shipping = addressManager('shipping');

      expect(shipping.initialize).toHaveBeenCalledWith(anyHostElement, { mode: 'shipping', defaultValues: { name: 'Jenny Rosen', address: { country: 'JP' } } });
      expect(shipping.initialize.mock.calls[0][0].querySelector('#shipping-address-element')).not.toBeNull();
      expect(shipping.initialize.mock.calls[0][0]).not.toBe(billing.initialize.mock.calls[0][0]);
    });

    it('does not show a shipping Address Element for a SetupIntent', async () => {
      const { eventTypes } = await setup({ secret: SETI_SECRET }, { shippingDetails: { name: 'Jenny Rosen' } });

      expect(addressManager('shipping')).toBeUndefined();
      expect(eventTypes()).toEqual(['paymentSheetLoaded']);
    });

    it('unmounts the extra elements when removed', async () => {
      const { page } = await setup({}, { billingDetailsCollectionConfiguration: { address: 'full', email: 'always' } });

      page.root.remove();
      await page.waitForChanges();

      expect(addressManager('billing').unmount).toHaveBeenCalled();
      expect(mockLinkAuthenticationManager.unmount).toHaveBeenCalled();
    });
  });

  describe('present()', () => {
    it('opens the sheet and resolves with paymentSheetCompleted after a successful payment', async () => {
      const { page, sheet, modal, submit, events, eventTypes } = await setup();
      const result = sheet.present();

      await flush(page);
      expect(modal().open).toBe(true);
      expect(sheet.open).toBe(true);

      await submit();

      await expect(result).resolves.toEqual({ paymentResult: 'paymentSheetCompleted' });
      expect(stripe.confirmPayment).toHaveBeenCalledWith(expect.objectContaining({ elements, redirect: 'if_required' }));
      expect(eventTypes()).toEqual(['paymentSheetLoaded', 'paymentSheetCompleted']);
      expect(events[1].detail).toEqual({ paymentIntent: { id: 'pi_3Mtw', status: 'succeeded' } });
      expect(modal().open).toBe(false);
      expect(sheet.open).toBe(false);
    });

    it('confirms a SetupIntent with confirmSetup', async () => {
      const { page, sheet, submit } = await setup({ secret: SETI_SECRET });
      const result = sheet.present();

      await flush(page);
      await submit();

      await expect(result).resolves.toEqual({ paymentResult: 'paymentSheetCompleted' });
      expect(stripe.confirmSetup).toHaveBeenCalled();
      expect(stripe.confirmPayment).not.toHaveBeenCalled();
    });

    it('uses returnURL for redirect-based payment methods', async () => {
      const { page, sheet, submit } = await setup({}, { returnURL: 'https://example.com/return' });

      sheet.present();
      await flush(page);
      await submit();

      expect(stripe.confirmPayment).toHaveBeenCalledWith(expect.objectContaining({ confirmParams: { return_url: 'https://example.com/return' } }));
    });

    it('keeps the sheet open and shows the message on a recoverable error', async () => {
      stripe.confirmPayment.mockResolvedValueOnce({ error: { type: 'card_error', message: 'Your card was declined.' } });
      const { page, sheet, modal, submit, eventTypes } = await setup();
      const result = sheet.present();
      let settled = false;

      result.then(() => (settled = true));
      await flush(page);
      await submit();

      expect(settled).toBe(false);
      expect(modal().open).toBe(true);
      expect(sheet.querySelector('.stripe-element-errors').textContent).toBe('Your card was declined.');

      await submit();

      await expect(result).resolves.toEqual({ paymentResult: 'paymentSheetCompleted' });
      expect(eventTypes()).toEqual(['paymentSheetLoaded', 'paymentSheetCompleted']);
    });

    it('resolves with paymentSheetFailed on an unrecoverable error', async () => {
      stripe.confirmPayment.mockResolvedValueOnce({ error: { type: 'invalid_request_error', message: 'This PaymentIntent has already succeeded.' } });
      const { page, sheet, modal, submit, eventTypes } = await setup();
      const result = sheet.present();

      await flush(page);
      await submit();

      await expect(result).resolves.toEqual({ paymentResult: 'paymentSheetFailed' });
      expect(eventTypes()).toEqual(['paymentSheetLoaded', 'paymentSheetFailed']);
      expect(modal().open).toBe(false);
    });

    it('resolves with paymentSheetCanceled when the customer closes the sheet', async () => {
      const { page, sheet, modal, eventTypes } = await setup();
      const result = sheet.present();

      await flush(page);
      await modal().closeModal();
      await flush(page);

      await expect(result).resolves.toEqual({ paymentResult: 'paymentSheetCanceled' });
      expect(eventTypes()).toEqual(['paymentSheetLoaded', 'paymentSheetCanceled']);
      expect(sheet.open).toBe(false);
    });

    it('returns the same promise while a presentation is pending', async () => {
      const { page, sheet, modal } = await setup();
      const first = sheet.present();
      const second = sheet.present();

      await flush(page);
      await modal().closeModal();
      await flush(page);

      await expect(first).resolves.toEqual({ paymentResult: 'paymentSheetCanceled' });
      await expect(second).resolves.toEqual({ paymentResult: 'paymentSheetCanceled' });
    });

    it('cannot be closed while confirming', async () => {
      let finishConfirm: (value: unknown) => void;

      stripe.confirmPayment.mockReturnValueOnce(new Promise(resolve => (finishConfirm = resolve)));
      const { page, sheet, modal, submit, eventTypes } = await setup();
      const result = sheet.present();

      await flush(page);
      await submit();
      await modal().closeModal();
      await flush(page);

      expect(modal().open).toBe(true);
      expect(eventTypes()).toEqual(['paymentSheetLoaded']);

      finishConfirm({ paymentIntent: { id: 'pi_3Mtw', status: 'succeeded' } });
      await flush(page);

      await expect(result).resolves.toEqual({ paymentResult: 'paymentSheetCompleted' });
    });
  });

  describe('attributes', () => {
    it('does not reload when the Checkout Session attribute is set to an empty value', async () => {
      const { page, sheet } = await setup();

      sheet.checkoutSessionClientSecret = '';
      await flush(page);

      expect(mockStripeService.initialize).toHaveBeenCalledTimes(1);
      expect(mockPaymentElementManager.initialize).toHaveBeenCalledTimes(1);
    });

    it('opens with the open attribute', async () => {
      const { modal } = await setup({ open: true });

      expect(modal().open).toBe(true);
    });

    it('cancels when the open attribute turns false', async () => {
      const { page, sheet, modal, eventTypes } = await setup({ open: true });

      sheet.open = false;
      await flush(page);

      expect(modal().open).toBe(false);
      expect(eventTypes()).toEqual(['paymentSheetLoaded', 'paymentSheetCanceled']);
    });
  });

  describe('Checkout Session', () => {
    // Stripe does not document the format of a Checkout Session client secret; the sheet must not depend on it
    const CHECKOUT_SECRET = 'cs_test_a1_secret_zzz';
    const SESSION_RESULT = { type: 'success', session: { id: 'cs_test_a1' } };
    let checkoutConfirm: Mock;
    let checkout: { loadActions: Mock };

    beforeEach(() => {
      checkoutConfirm = vi.fn().mockResolvedValue(SESSION_RESULT);
      checkout = { loadActions: vi.fn().mockResolvedValue({ type: 'success', actions: { confirm: checkoutConfirm } }) };
      mockStripeService.initializeWithCheckoutSession.mockImplementation(async () => {
        mockStripeService.state.loadStripeStatus = 'success';
      });
      mockStripeService.getCheckout.mockReturnValue(checkout as any);
    });

    /**
     * Render the sheet with a Checkout Session secret, recording its events.
     */
    const setupCheckout = async (options?: object) => {
      const page = await newSpecPage({ components: [StripePaymentSheet, StripeModal], html: '<stripe-payment-sheet></stripe-payment-sheet>' });
      const sheet = page.root as HTMLStripePaymentSheetElement;
      const events: { type: string; detail: unknown }[] = [];

      ['paymentSheetLoaded', 'paymentSheetFailedToLoad', 'paymentSheetCompleted', 'paymentSheetCanceled', 'paymentSheetFailed'].forEach(type => {
        sheet.addEventListener(type, (e: CustomEvent) => events.push({ type, detail: e.detail }));
      });

      if (options != null) {
        sheet.options = options;
      }

      sheet.publishableKey = 'pk_test_123';
      sheet.checkoutSessionClientSecret = CHECKOUT_SECRET;
      await flush(page);

      const modal = () => sheet.querySelector('stripe-modal') as HTMLStripeModalElement;
      const submit = async () => {
        sheet.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
        await flush(page);
      };

      return { page, sheet, events, modal, submit, eventTypes: () => events.map(e => e.type) };
    };

    it('loads the Checkout Session and mounts the Payment Element with the options it supports', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { sheet, eventTypes } = await setupCheckout({ merchantDisplayName: 'Example Inc.', paymentMethodLayout: 'vertical', style: 'alwaysDark' });

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toContain('no effect with a Checkout Session: merchantDisplayName');
      expect(mockStripeService.initializeWithCheckoutSession).toHaveBeenCalledWith(
        'pk_test_123',
        CHECKOUT_SECRET,
        expect.objectContaining({ applicationName: 'stripe-pwa-elements', elementsOptions: { appearance: { theme: 'night' } } }),
      );
      expect(mockStripeService.initialize).not.toHaveBeenCalled();
      expect(elements.update).not.toHaveBeenCalled();
      expect(mockPaymentElementManager.initialize).toHaveBeenCalledWith(sheet, { layout: 'accordion' });
      expect(eventTypes()).toEqual(['paymentSheetLoaded']);
    });

    it('does not mount the extra billing elements, warns about the intent-only options, and does not call elements.submit()', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { page, sheet, submit, eventTypes } = await setupCheckout({
        billingDetailsCollectionConfiguration: { email: 'always', address: 'full' },
        shippingDetails: { name: 'Jenny', address: { country: 'JP' } },
        enableApplePay: true,
      });

      expect(mockLinkAuthenticationManager.initialize).not.toHaveBeenCalled();
      addressManagers.forEach(manager => expect(manager.initialize).not.toHaveBeenCalled());
      expect(sheet.querySelector('#link-authentication-element')).toBeNull();
      expect(sheet.querySelector('#address-element')).toBeNull();
      expect(warn.mock.calls.map(call => call[0]).join('\n')).toContain(
        'no effect with a Checkout Session: billingDetailsCollectionConfiguration, enableApplePay, shippingDetails',
      );
      expect(eventTypes()).toEqual(['paymentSheetLoaded']);

      sheet.present();
      await flush(page);
      await submit();

      expect(elements.submit).not.toHaveBeenCalled();
      expect(checkoutConfirm).toHaveBeenCalledWith({ returnUrl: window.location.href, redirect: 'if_required' });
    });

    it('unmounts the extra elements of an earlier intent load when switching to a Checkout Session', async () => {
      const { page, sheet } = await setup({}, { billingDetailsCollectionConfiguration: { email: 'always' } });

      expect(mockLinkAuthenticationManager.initialize).toHaveBeenCalledTimes(1);
      expect(sheet.querySelector('#link-authentication-element')).not.toBeNull();

      sheet.intentClientSecret = '';
      sheet.checkoutSessionClientSecret = CHECKOUT_SECRET;
      await flush(page);

      expect(mockStripeService.initializeWithCheckoutSession).toHaveBeenCalledTimes(1);
      expect(mockLinkAuthenticationManager.unmount).toHaveBeenCalled();
      expect(sheet.querySelector('#link-authentication-element')).toBeNull();
    });

    it('does not load when both client secret attributes are set', async () => {
      const page = await newSpecPage({
        components: [StripePaymentSheet, StripeModal],
        html: `<stripe-payment-sheet publishable-key="pk_test_123" intent-client-secret="${PI_SECRET}" checkout-session-client-secret="${CHECKOUT_SECRET}"></stripe-payment-sheet>`,
      });
      const sheet = page.root as HTMLStripePaymentSheetElement;
      const result = sheet.present();

      await flush(page);

      expect(mockStripeService.initializeWithCheckoutSession).not.toHaveBeenCalled();
      expect(mockStripeService.initialize).not.toHaveBeenCalled();
      expect(page.rootInstance.errorMessage).toMatch(/not both/i);
      await expect(result).resolves.toEqual({ paymentResult: 'paymentSheetFailed' });
    });

    it('keeps the Checkout Session when the intent attribute is set afterwards', async () => {
      const { page, sheet, submit, eventTypes } = await setupCheckout();

      sheet.intentClientSecret = PI_SECRET;
      await flush(page);
      sheet.present();
      await flush(page);
      await submit();

      expect(eventTypes()).toContain('paymentSheetFailedToLoad');
      expect(mockStripeService.initialize).not.toHaveBeenCalled();
      expect(checkoutConfirm).toHaveBeenCalled();
      expect(stripe.confirmPayment).not.toHaveBeenCalled();
    });

    it('reports a conflict when the intent attribute is set while the Checkout Session is shown', async () => {
      const { page, sheet, modal, submit, eventTypes } = await setupCheckout();
      const result = sheet.present();

      await flush(page);
      sheet.intentClientSecret = PI_SECRET;
      await flush(page);

      expect(mockStripeService.initializeWithCheckoutSession).toHaveBeenCalledTimes(1);
      expect(mockPaymentElementManager.initialize).toHaveBeenCalledTimes(1);
      expect(modal().open).toBe(true);
      expect(eventTypes()).toContain('paymentSheetFailedToLoad');

      await submit();

      await expect(result).resolves.toEqual({ paymentResult: 'paymentSheetFailed' });
      expect(checkoutConfirm).toHaveBeenCalled();
    });

    it('ignores a change to the intent attribute while confirming the Checkout Session', async () => {
      let settle: (value: unknown) => void;

      checkoutConfirm.mockReturnValueOnce(new Promise(resolve => (settle = resolve)));
      const { page, sheet, modal, submit, eventTypes } = await setupCheckout();

      sheet.present();
      await flush(page);
      await submit();
      sheet.intentClientSecret = PI_SECRET;
      await flush(page);
      settle({ type: 'error', error: { code: 'paymentFailed', message: 'Your card was declined.', paymentFailed: { declineCode: 'generic_decline' } } });
      await flush(page);

      expect(mockStripeService.initializeWithCheckoutSession).toHaveBeenCalledTimes(1);
      expect(modal().open).toBe(true);
      expect(eventTypes()).toEqual(['paymentSheetLoaded', 'paymentSheetFailedToLoad']);
    });

    it('reloads the Checkout Session when a conflicting intent attribute is cleared', async () => {
      const { page, sheet } = await setupCheckout();

      sheet.intentClientSecret = PI_SECRET;
      await flush(page);
      sheet.intentClientSecret = '';
      await flush(page);

      expect(mockStripeService.initializeWithCheckoutSession).toHaveBeenCalledTimes(2);
    });

    it('reloads the Checkout Session when the publishable key changes', async () => {
      const { page, sheet } = await setupCheckout();

      sheet.publishableKey = 'pk_test_456';
      await flush(page);

      expect(mockStripeService.initializeWithCheckoutSession).toHaveBeenCalledTimes(2);
      expect(mockStripeService.initializeWithCheckoutSession).toHaveBeenLastCalledWith('pk_test_456', CHECKOUT_SECRET, expect.anything());
    });

    it('does not reload the Checkout Session when the stripe account changes between unset values', async () => {
      const { page, sheet } = await setupCheckout();

      sheet.stripeAccount = '';
      await flush(page);

      expect(mockStripeService.initializeWithCheckoutSession).toHaveBeenCalledTimes(1);
    });

    it('switches to the intent when the Checkout Session attribute is cleared', async () => {
      const { page, sheet } = await setupCheckout();

      sheet.intentClientSecret = PI_SECRET;
      sheet.checkoutSessionClientSecret = undefined;
      await flush(page);

      expect(mockStripeService.initialize).toHaveBeenCalledWith('pk_test_123', expect.objectContaining({ clientSecret: PI_SECRET }));
    });

    it('confirms through the Checkout actions and resolves with paymentSheetCompleted', async () => {
      const { page, sheet, modal, submit, events, eventTypes } = await setupCheckout();
      const result = sheet.present();

      await flush(page);
      expect(modal().open).toBe(true);
      await submit();

      await expect(result).resolves.toEqual({ paymentResult: 'paymentSheetCompleted' });
      expect(checkout.loadActions).toHaveBeenCalled();
      expect(checkoutConfirm).toHaveBeenCalledWith({ returnUrl: window.location.href, redirect: 'if_required' });
      expect(stripe.confirmPayment).not.toHaveBeenCalled();
      expect(stripe.confirmSetup).not.toHaveBeenCalled();
      expect(eventTypes()).toEqual(['paymentSheetLoaded', 'paymentSheetCompleted']);
      expect(events[1].detail).toEqual(SESSION_RESULT);
      expect(modal().open).toBe(false);
    });

    it('passes returnURL and the default billing email to confirm', async () => {
      const { page, sheet, submit } = await setupCheckout({ returnURL: 'https://example.com/return', defaultBillingDetails: { email: 'jenny@example.com', name: 'Jenny' } });

      sheet.present();
      await flush(page);
      await submit();

      expect(checkoutConfirm).toHaveBeenCalledWith({ returnUrl: 'https://example.com/return', redirect: 'if_required', email: 'jenny@example.com' });
    });

    it('keeps the sheet open and shows the message when the payment fails', async () => {
      checkoutConfirm.mockResolvedValueOnce({
        type: 'error',
        error: { code: 'paymentFailed', message: 'Your card was declined.', paymentFailed: { declineCode: 'generic_decline' } },
      });
      const { page, sheet, modal, submit, eventTypes } = await setupCheckout();
      const result = sheet.present();

      await flush(page);
      await submit();

      expect(modal().open).toBe(true);
      expect(sheet.querySelector('.stripe-element-errors').textContent).toBe('Your card was declined.');

      await submit();

      await expect(result).resolves.toEqual({ paymentResult: 'paymentSheetCompleted' });
      expect(eventTypes()).toEqual(['paymentSheetLoaded', 'paymentSheetCompleted']);
    });

    it('resolves with paymentSheetFailed when the session expired', async () => {
      let status: object = { type: 'open' };

      checkoutConfirm.mockImplementationOnce(async () => {
        status = { type: 'expired' };

        return { type: 'error', error: { code: null, message: 'This Checkout Session is no longer active.' } };
      });
      checkout.loadActions.mockResolvedValue({ type: 'success', actions: { confirm: checkoutConfirm, getSession: () => ({ id: 'cs_test_a1', status }) } });
      const { page, sheet, modal, submit, events, eventTypes } = await setupCheckout();
      const result = sheet.present();

      await flush(page);
      await submit();

      await expect(result).resolves.toEqual({ paymentResult: 'paymentSheetFailed' });
      expect(eventTypes()).toEqual(['paymentSheetLoaded', 'paymentSheetFailed']);
      expect(events[1].detail).toMatchObject({ type: 'invalid_request_error', code: 'checkout_session_expired' });
      expect(modal().open).toBe(false);
    });

    it('resolves with paymentSheetFailed when confirming throws an unexpected error', async () => {
      checkoutConfirm.mockRejectedValueOnce(new Error('boom'));
      const { page, sheet, modal, submit, eventTypes } = await setupCheckout();
      const result = sheet.present();

      await flush(page);
      await submit();

      await expect(result).resolves.toEqual({ paymentResult: 'paymentSheetFailed' });
      expect(eventTypes()).toEqual(['paymentSheetLoaded', 'paymentSheetFailed']);
      expect(modal().open).toBe(false);
    });

    it('emits paymentSheetFailedToLoad when the Checkout Session fails to load', async () => {
      mockStripeService.initializeWithCheckoutSession.mockImplementation(async () => {
        mockStripeService.state.loadStripeStatus = 'failure';
      });
      const { sheet, eventTypes } = await setupCheckout();

      expect(eventTypes()).toEqual(['paymentSheetFailedToLoad']);
      expect(mockPaymentElementManager.initialize).not.toHaveBeenCalled();
      await expect(sheet.present()).resolves.toEqual({ paymentResult: 'paymentSheetFailed' });
    });
  });
});
