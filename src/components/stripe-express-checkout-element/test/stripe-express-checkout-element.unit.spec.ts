import { StripeExpressCheckoutElement } from '../stripe-express-checkout-element';
import type { IStripeService, IExpressCheckoutElementManager } from '../../../services/interfaces';
import * as factoryModule from '../../../services/factory';
import type { Mocked } from 'vitest';

/**
 * Unit tests for StripeExpressCheckoutElement
 *
 * Following Kent Beck's unit test philosophy:
 * - Test one thing per test
 * - Run in milliseconds (no newSpecPage)
 * - Completely isolated with mocks
 */

// Mock all external dependencies
vi.mock('@stripe/stripe-js', () => ({
  loadStripe: vi.fn(() => Promise.resolve(null)),
}));

vi.mock('../../../utils/i18n', () => ({
  i18n: { t: (key: string) => key },
}));

function mountExpressCheckoutElement(): StripeExpressCheckoutElement {
  const element = new StripeExpressCheckoutElement();

  element.componentWillLoad();

  return element;
}

describe('StripeExpressCheckoutElement', () => {
  let mockStripeService: Mocked<IStripeService>;
  let mockExpressCheckoutManager: Mocked<IExpressCheckoutElementManager>;

  beforeEach(() => {
    mockStripeService = {
      state: {
        loadStripeStatus: '',
        applicationName: 'stripe-pwa-elements',
        publishableKey: undefined,
        stripeAccount: undefined,
        stripe: undefined,
        elements: undefined,
        isCheckoutSession: false,
      },
      initialize: vi.fn().mockResolvedValue(undefined),
      initializeWithCheckoutSession: vi.fn().mockResolvedValue(undefined),
      onChange: vi.fn().mockReturnValue(vi.fn()),
      getStripe: vi.fn().mockReturnValue(undefined),
      getElements: vi.fn().mockReturnValue(undefined),
      getCheckout: vi.fn().mockReturnValue(undefined),
      reset: vi.fn(),
      dispose: vi.fn(),
    } as any;

    mockExpressCheckoutManager = {
      getState: vi.fn().mockReturnValue({ errorMessage: '', isReady: false }),
      initialize: vi.fn().mockResolvedValue({} as any),
      getElement: vi.fn().mockReturnValue(undefined),
      update: vi.fn(),
      setError: vi.fn(),
      clearError: vi.fn(),
      unmount: vi.fn(),
    } as any;

    vi.spyOn(factoryModule.serviceFactory, 'createStripeService').mockReturnValue(mockStripeService);
    vi.spyOn(factoryModule.serviceFactory, 'createExpressCheckoutElementManager').mockReturnValue(mockExpressCheckoutManager);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('default property values', () => {
    it('intentType defaults to payment', () => {
      const element = mountExpressCheckoutElement();
      expect(element.intentType).toBe('payment');
    });

    it('shouldUseDefaultConfirmAction defaults to true', () => {
      const element = mountExpressCheckoutElement();
      expect(element.shouldUseDefaultConfirmAction).toBe(true);
    });

    it('applicationName defaults to stripe-pwa-elements', () => {
      const element = mountExpressCheckoutElement();
      expect(element.applicationName).toBe('stripe-pwa-elements');
    });
  });

  describe('componentWillUpdate', () => {
    it('does not call initStripe when publishableKey is undefined', () => {
      const element = mountExpressCheckoutElement();
      element.initStripe = vi.fn();
      mockStripeService.state.publishableKey = undefined;

      element.componentWillUpdate();

      expect(element.initStripe).not.toHaveBeenCalled();
    });

    it('does not call initStripe when status is success', () => {
      const element = mountExpressCheckoutElement();
      element.initStripe = vi.fn();
      mockStripeService.state.publishableKey = 'pk_test_xxx';
      mockStripeService.state.loadStripeStatus = 'success';

      element.componentWillUpdate();

      expect(element.initStripe).not.toHaveBeenCalled();
    });

    it('does not call initStripe when status is loading', () => {
      const element = mountExpressCheckoutElement();
      element.initStripe = vi.fn();
      mockStripeService.state.publishableKey = 'pk_test_xxx';
      mockStripeService.state.loadStripeStatus = 'loading';

      element.componentWillUpdate();

      expect(element.initStripe).not.toHaveBeenCalled();
    });

    it('calls initStripe when status is empty', () => {
      const element = mountExpressCheckoutElement();
      element.initStripe = vi.fn();
      mockStripeService.state.publishableKey = 'pk_test_xxx';
      mockStripeService.state.loadStripeStatus = '';

      element.componentWillUpdate();

      expect(element.initStripe).toHaveBeenCalledWith('pk_test_xxx', { stripeAccount: undefined });
    });

    it('calls initStripe when a failed load may start again', () => {
      const element = mountExpressCheckoutElement();
      element.initStripe = vi.fn();
      mockStripeService.state.publishableKey = 'pk_test_xxx';
      mockStripeService.state.loadStripeStatus = '';

      element.componentWillUpdate();

      expect(element.initStripe).toHaveBeenCalledWith('pk_test_xxx', { stripeAccount: undefined });
    });
  });

  describe('setErrorMessage', () => {
    it('delegates to manager.setError', async () => {
      const element = mountExpressCheckoutElement();

      await element.setErrorMessage('Test error');

      expect(mockExpressCheckoutManager.setError).toHaveBeenCalledWith('Test error');
    });

    it('returns the element for chaining', async () => {
      const element = mountExpressCheckoutElement();

      const result = await element.setErrorMessage('error');

      expect(result).toBe(element);
    });
  });

  describe('updateProgress', () => {
    it('sets progress to loading', async () => {
      const element = mountExpressCheckoutElement();

      await element.updateProgress('loading');

      expect((element as any).progress).toBe('loading');
    });

    it('sets progress to success', async () => {
      const element = mountExpressCheckoutElement();

      await element.updateProgress('success');

      expect((element as any).progress).toBe('success');
    });

    it('sets progress to failure', async () => {
      const element = mountExpressCheckoutElement();

      await element.updateProgress('failure');

      expect((element as any).progress).toBe('failure');
    });

    it('returns the element for chaining', async () => {
      const element = mountExpressCheckoutElement();

      const result = await element.updateProgress('loading');

      expect(result).toBe(element);
    });
  });

  describe('initStripe', () => {
    it('calls stripeService.initialize with key', async () => {
      const element = mountExpressCheckoutElement();

      await element.initStripe('pk_test_xxx');

      expect(mockStripeService.initialize).toHaveBeenCalledWith('pk_test_xxx', {
        stripeAccount: undefined,
        applicationName: 'stripe-pwa-elements',
      });
    });

    it('passes clientSecret to initialize so Elements is created with it', async () => {
      const element = mountExpressCheckoutElement();

      (element as any).clientSecret = 'pi_xxx_secret_xxx';
      await element.initStripe('pk_test_xxx');

      expect(mockStripeService.initialize).toHaveBeenCalledWith('pk_test_xxx', expect.objectContaining({ clientSecret: 'pi_xxx_secret_xxx' }));
    });

    it('passes mode, amount and currency to initialize as elementsOptions', async () => {
      const element = mountExpressCheckoutElement();

      (element as any).amount = 1099;
      (element as any).currency = 'usd';
      await element.initStripe('pk_test_xxx');

      expect(mockStripeService.initialize).toHaveBeenCalledWith('pk_test_xxx', expect.objectContaining({ elementsOptions: { mode: 'payment', amount: 1099, currency: 'usd' } }));
    });

    it('uses setup mode in elementsOptions when intentType is setup', async () => {
      const element = mountExpressCheckoutElement();

      (element as any).intentType = 'setup';
      (element as any).currency = 'usd';
      await element.initStripe('pk_test_xxx');

      expect(mockStripeService.initialize).toHaveBeenCalledWith('pk_test_xxx', expect.objectContaining({ elementsOptions: { mode: 'setup', currency: 'usd' } }));
    });

    it('omits elementsOptions when currency is missing', async () => {
      const element = mountExpressCheckoutElement();

      (element as any).amount = 1099;
      await element.initStripe('pk_test_xxx');

      const options = mockStripeService.initialize.mock.calls[0][1];

      expect(options.elementsOptions).toBeUndefined();
    });

    it('passes stripeAccount to initialize', async () => {
      const element = mountExpressCheckoutElement();

      await element.initStripe('pk_test_xxx', { stripeAccount: 'acct_xxx' });

      expect(mockStripeService.initialize).toHaveBeenCalledWith('pk_test_xxx', {
        stripeAccount: 'acct_xxx',
        applicationName: 'stripe-pwa-elements',
      });
    });

    it('mounts the button when Stripe.js is already loaded', async () => {
      const element = mountExpressCheckoutElement();
      mockStripeService.state.loadStripeStatus = 'success';
      const loaded = vi.fn();
      element.stripeDidLoaded = loaded;

      await element.initStripe('pk_test_xxx');

      expect(mockExpressCheckoutManager.initialize).toHaveBeenCalledTimes(1);
      expect(loaded).toHaveBeenCalledTimes(1);
      expect(mockStripeService.onChange).not.toHaveBeenCalled();
    });
  });

  describe('updateElementOptions', () => {
    it('delegates to manager.update', async () => {
      const element = mountExpressCheckoutElement();

      await element.updateElementOptions({ amount: 2000 });

      expect(mockExpressCheckoutManager.update).toHaveBeenCalledWith({ amount: 2000 });
    });

    it('returns the element for chaining', async () => {
      const element = mountExpressCheckoutElement();

      const result = await element.updateElementOptions({ amount: 2000 });

      expect(result).toBe(element);
    });
  });

  describe('updatePublishableKey', () => {
    it('calls initStripe with new key', async () => {
      const element = mountExpressCheckoutElement();
      element.initStripe = vi.fn();

      await element.updatePublishableKey('pk_test_new');

      expect(element.initStripe).toHaveBeenCalledWith('pk_test_new', undefined);
    });

    it('preserves existing stripeAccount', async () => {
      const element = mountExpressCheckoutElement();
      element.initStripe = vi.fn();
      mockStripeService.state.stripeAccount = 'acct_existing';

      await element.updatePublishableKey('pk_test_new');

      expect(element.initStripe).toHaveBeenCalledWith('pk_test_new', { stripeAccount: 'acct_existing' });
    });
  });

  describe('updateStripeAccountId', () => {
    it('calls initStripe with new account', async () => {
      const element = mountExpressCheckoutElement();
      element.initStripe = vi.fn();
      mockStripeService.state.publishableKey = 'pk_test_xxx';

      await element.updateStripeAccountId('acct_new');

      expect(element.initStripe).toHaveBeenCalledWith('pk_test_xxx', { stripeAccount: 'acct_new' });
    });
  });

  describe('disconnectedCallback', () => {
    it('calls manager.unmount', () => {
      const element = mountExpressCheckoutElement();

      element.disconnectedCallback();

      expect(mockExpressCheckoutManager.unmount).toHaveBeenCalled();
    });
  });

  describe('onConfirm handler', () => {
    it('does not emit confirm when the default confirm action runs', async () => {
      const element = mountExpressCheckoutElement();
      const emitSpy = vi.spyOn(element.confirm, 'emit');

      mockStripeService.state.loadStripeStatus = 'success';
      (element as any).clientSecret = 'pi_test_secret';

      await element.initStripe('pk_test_xxx');

      const handlers = mockExpressCheckoutManager.initialize.mock.calls[0]?.[2];

      expect(handlers).toBeDefined();

      const paymentFailed = vi.fn();
      const confirmEvent = {
        paymentFailed,
        expressPaymentType: 'google_pay',
      } as import('@stripe/stripe-js').StripeExpressCheckoutElementConfirmEvent;

      mockStripeService.getStripe.mockReturnValue({
        confirmPayment: vi.fn().mockResolvedValue({ paymentIntent: { id: 'pi_test' } }),
      } as unknown as import('@stripe/stripe-js').Stripe);
      mockStripeService.getElements.mockReturnValue({} as import('@stripe/stripe-js').StripeElements);

      await handlers!.onConfirm(confirmEvent);

      expect(emitSpy).not.toHaveBeenCalled();
    });
  });

  describe('onClick handler', () => {
    const clickHandler = async (element: StripeExpressCheckoutElement) => {
      mockStripeService.state.loadStripeStatus = 'success';
      await element.initStripe('pk_test_xxx');

      return mockExpressCheckoutManager.initialize.mock.calls[0]![2]!.onClick!;
    };

    const clickEvent = () =>
      ({
        elementType: 'expressCheckout',
        expressPaymentType: 'apple_pay',
        resolve: vi.fn(),
        reject: vi.fn(),
      }) as unknown as import('@stripe/stripe-js').StripeExpressCheckoutElementClickEvent;

    it('opens the wallet sheet when no listener takes over', async () => {
      const element = mountExpressCheckoutElement();
      const onClick = await clickHandler(element);
      const event = clickEvent();

      onClick(event);

      expect(event.resolve).toHaveBeenCalledTimes(1);
    });

    it('leaves resolve to the listener that called preventDefault', async () => {
      const element = mountExpressCheckoutElement();
      const onClick = await clickHandler(element);
      const event = clickEvent();

      element.expressCheckoutClick = { emit: () => ({ defaultPrevented: true }) } as any;
      onClick(event);

      expect(event.resolve).not.toHaveBeenCalled();
    });
  });

  describe('returnUrl', () => {
    it('is passed to confirmPayment', async () => {
      const element = mountExpressCheckoutElement();
      const confirmPayment = vi.fn().mockResolvedValue({ paymentIntent: { id: 'pi_test' } });

      mockStripeService.getStripe.mockReturnValue({ confirmPayment } as unknown as import('@stripe/stripe-js').Stripe);
      mockStripeService.getElements.mockReturnValue({} as import('@stripe/stripe-js').StripeElements);
      (element as any).clientSecret = 'pi_test_secret';
      (element as any).returnUrl = 'https://example.com/done';

      await (element as any).defaultConfirmAction({ paymentFailed: vi.fn() });

      expect(confirmPayment.mock.calls[0][0].confirmParams.return_url).toBe('https://example.com/done');
    });
  });

  describe('defaultConfirmAction', () => {
    it('calls paymentFailed when confirmation throws', async () => {
      const element = mountExpressCheckoutElement();
      const paymentFailed = vi.fn();
      const event = {
        paymentFailed,
        expressPaymentType: 'google_pay',
      } as import('@stripe/stripe-js').StripeExpressCheckoutElementConfirmEvent;

      mockStripeService.getStripe.mockReturnValue({} as unknown as import('@stripe/stripe-js').Stripe);
      mockStripeService.getElements.mockReturnValue({} as import('@stripe/stripe-js').StripeElements);
      (element as any).clientSecret = '';

      await (element as any).defaultConfirmAction(event);

      expect(paymentFailed).toHaveBeenCalledWith({ reason: 'fail', message: 'Client secret is required' });
      expect(mockExpressCheckoutManager.setError).toHaveBeenCalledWith('Client secret is required');
    });

    it('leaves paymentFailed unused when confirm succeeds', async () => {
      const element = mountExpressCheckoutElement();
      const paymentFailed = vi.fn();
      const event = {
        paymentFailed,
        expressPaymentType: 'google_pay',
      } as import('@stripe/stripe-js').StripeExpressCheckoutElementConfirmEvent;

      mockStripeService.getStripe.mockReturnValue({
        confirmPayment: vi.fn().mockResolvedValue({ paymentIntent: { id: 'pi_test' } }),
      } as unknown as import('@stripe/stripe-js').Stripe);
      mockStripeService.getElements.mockReturnValue({} as import('@stripe/stripe-js').StripeElements);

      (element as any).clientSecret = 'pi_test_secret';
      (element as any).intentType = 'payment';

      await (element as any).defaultConfirmAction(event);

      expect(paymentFailed).not.toHaveBeenCalled();
    });
  });

  describe('stripeLoadFailed', () => {
    it('emits when Stripe.js failed to load', async () => {
      const element = mountExpressCheckoutElement();
      const emit = vi.fn();
      const loadError = new Error('Network error');

      element.stripeLoadFailed = { emit } as any;
      mockStripeService.state.loadStripeStatus = 'failure';
      mockStripeService.state.loadError = loadError;
      mockStripeService.initialize.mockImplementation(async () => undefined);

      await element.initStripe('pk_test_xxx');

      expect(emit).toHaveBeenCalledWith(loadError);
    });
  });

  describe('client secret alias', () => {
    it('stores intentClientSecret in clientSecret and sends it to Stripe.js', async () => {
      const element = mountExpressCheckoutElement();

      element.intentClientSecret = 'pi_alias';
      mockStripeService.state.loadStripeStatus = 'success';

      expect(element.clientSecret).toBe('pi_alias');

      await element.initStripe('pk_test_xxx');

      expect(mockStripeService.initialize).toHaveBeenCalledWith(
        'pk_test_xxx',
        expect.objectContaining({
          clientSecret: 'pi_alias',
        }),
      );
    });

    it('reinitializes when the client secret changes and a publishable key is known', () => {
      const element = mountExpressCheckoutElement();
      const init = vi.spyOn(element, 'initStripe').mockResolvedValue(undefined);

      element.publishableKey = 'pk_test_xxx';
      element.updateClientSecret();

      expect(init).toHaveBeenCalledWith('pk_test_xxx', { stripeAccount: undefined });
    });

    it('keeps the connected account given to initStripe when the client secret changes', () => {
      const element = mountExpressCheckoutElement();
      const init = vi.spyOn(element, 'initStripe').mockResolvedValue(undefined);

      mockStripeService.state.publishableKey = 'pk_test_xxx';
      mockStripeService.state.stripeAccount = 'acct_A';
      element.updateClientSecret();

      expect(init).toHaveBeenCalledWith('pk_test_xxx', { stripeAccount: 'acct_A' });
    });
  });

  describe('initStripe before componentWillLoad', () => {
    it('applies the key after the service is created with elementsGroup', async () => {
      const element = new StripeExpressCheckoutElement();

      element.elementsGroup = 'checkout-block';

      await element.initStripe('pk_test_early');

      expect(mockStripeService.initialize).not.toHaveBeenCalled();

      element.componentWillLoad();

      await vi.waitFor(() => {
        expect(mockStripeService.initialize).toHaveBeenCalledWith(
          'pk_test_early',
          expect.objectContaining({
            applicationName: 'stripe-pwa-elements',
          }),
        );
      });
      expect(factoryModule.serviceFactory.createStripeService).toHaveBeenCalledWith('checkout-block');
    });

    it('applies setErrorMessage after the manager is created', async () => {
      const element = new StripeExpressCheckoutElement();

      await element.setErrorMessage('Payment failed');

      expect(mockExpressCheckoutManager.setError).not.toHaveBeenCalled();

      element.componentWillLoad();

      expect(mockExpressCheckoutManager.setError).toHaveBeenCalledWith('Payment failed');
    });
  });
});
