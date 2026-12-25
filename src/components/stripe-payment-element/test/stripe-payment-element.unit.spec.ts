import { StripePaymentElement } from '../stripe-payment-element';
import { StripeCardElement } from '../../stripe-card-element/stripe-card-element';
import { StripeCurrencySelector } from '../../stripe-currency-selector/stripe-currency-selector';
import { StripeExpressCheckoutElement } from '../../stripe-express-checkout-element/stripe-express-checkout-element';
import { confirmPaymentOrSetup } from '../stripe-payment-element.helpers';
import type { IStripeService, IPaymentElementManager } from '../../../services/interfaces';
import * as factoryModule from '../../../services/factory';
import type { Mocked } from 'vitest';

// Mock loadStripe to avoid actual network calls
vi.mock('@stripe/stripe-js', () => ({
  loadStripe: vi.fn(() =>
    Promise.resolve({
      registerAppInfo: vi.fn(),
      elements: vi.fn(() => ({})),
    }),
  ),
}));

// Mock i18n
vi.mock('../../../utils/i18n', () => ({
  i18n: {
    t: (key: string) => key,
  },
}));

vi.mock('../stripe-payment-element.helpers', async () => {
  const actual = await vi.importActual<typeof import('../stripe-payment-element.helpers')>('../stripe-payment-element.helpers');

  return {
    ...actual,
    confirmPaymentOrSetup: vi.fn().mockResolvedValue({ paymentIntent: { status: 'succeeded' } }),
  };
});

/**
 * Unit tests for StripePaymentElement component
 *
 * Following Kent Beck's test pyramid philosophy:
 * - These are pure unit tests that test class logic in isolation
 * - No DOM rendering, no Stencil page context
 * - Fast, isolated, deterministic
 */
function mountPaymentElement(): StripePaymentElement {
  const element = new StripePaymentElement();

  element.componentWillLoad();

  return element;
}

describe('stripe-payment-element unit tests', () => {
  // Mock service implementations
  let mockStripeService: Mocked<IStripeService>;
  let mockPaymentElementManager: Mocked<IPaymentElementManager>;

  // Set up mocks before each test
  beforeEach(() => {
    // Create fresh mock implementations
    mockStripeService = {
      state: {
        loadStripeStatus: '',
        applicationName: 'stripe-pwa-elements',
        publishableKey: undefined,
        stripeAccount: undefined,
        stripe: undefined,
        elements: undefined,
      },
      initialize: vi.fn().mockResolvedValue(undefined),
      onChange: vi.fn().mockReturnValue(vi.fn()),
      getStripe: vi.fn().mockReturnValue(undefined),
      getElements: vi.fn().mockReturnValue(undefined),
      reset: vi.fn(),
      dispose: vi.fn(),
    } as any;

    mockPaymentElementManager = {
      getState: vi.fn().mockReturnValue({
        errorMessage: '',
      }),
      initialize: vi.fn().mockResolvedValue({} as any),
      getElement: vi.fn().mockReturnValue(undefined),
      setError: vi.fn(),
      clearError: vi.fn(),
      unmount: vi.fn(),
    } as any;

    // Spy on factory methods to return our mocks
    vi.spyOn(factoryModule.serviceFactory, 'createStripeService').mockReturnValue(mockStripeService);
    vi.spyOn(factoryModule.serviceFactory, 'createPaymentElementManager').mockReturnValue(mockPaymentElementManager);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('#componentWillRender', () => {
    let element: StripePaymentElement;

    beforeEach(() => {
      element = mountPaymentElement();
      element.initStripe = vi.fn();
    });

    it.each([['' as const], ['failure' as const]])('If the publishableKey is not provided, should not call initStripe method(status: %s)', async loadingStatus => {
      mockStripeService.state.loadStripeStatus = loadingStatus;
      element.componentWillRender();
      expect(element.initStripe).toHaveBeenCalledTimes(0);
    });

    it.each([['' as const], ['failure' as const]])('Should call initStripe method when the status is not a part of "success" or "loading" (status: %s)', async loadingStatus => {
      mockStripeService.state.publishableKey = 'pk_test_xxxx';
      mockStripeService.state.loadStripeStatus = loadingStatus;
      element.componentWillRender();
      expect(element.initStripe).toHaveBeenCalledWith('pk_test_xxxx', {
        stripeAccount: undefined,
      });
    });

    it.each([['success' as const], ['loading' as const]])(
      'Should not call initStripe method when the status is a part of "success" or "loading" (status: %s)',
      async loadingStatus => {
        mockStripeService.state.publishableKey = 'pk_test_xxxx';
        mockStripeService.state.loadStripeStatus = loadingStatus;
        element.componentWillRender();
        expect(element.initStripe).toHaveBeenCalledTimes(0);
      },
    );
  });

  describe('#setErrorMessage', () => {
    let element: StripePaymentElement;

    beforeEach(() => {
      element = mountPaymentElement();
    });

    it('should set the certain error message', async () => {
      const message = 'Error message is here';

      await element.setErrorMessage(message);
      expect(mockPaymentElementManager.setError).toHaveBeenCalledWith(message);
    });
  });

  describe('#initStripe', () => {
    let element: StripePaymentElement;

    beforeEach(() => {
      element = mountPaymentElement();

      // Mock element.el.querySelector for form submission listener
      const mockFormElement = {
        addEventListener: vi.fn(),
      };
      vi.spyOn(element.el, 'querySelector').mockReturnValue(mockFormElement as any);

      // Mock successful initialization
      mockStripeService.state.loadStripeStatus = 'success';
      mockStripeService.initialize.mockResolvedValue(undefined);
      mockPaymentElementManager.initialize.mockResolvedValue({} as any);
    });

    it('should call stripeService.initialize with correct parameters', async () => {
      await element.initStripe('pk_test_xxx');

      expect(mockStripeService.initialize).toHaveBeenCalledWith('pk_test_xxx', {
        stripeAccount: undefined,
        applicationName: 'stripe-pwa-elements',
      });
    });

    it('should call stripeService.initialize with account id', async () => {
      await element.initStripe('pk_test_xxx', {
        stripeAccount: 'acct_xxx',
      });

      expect(mockStripeService.initialize).toHaveBeenCalledWith('pk_test_xxx', {
        stripeAccount: 'acct_xxx',
        applicationName: 'stripe-pwa-elements',
      });
    });
  });

  describe('intent client secret handling', () => {
    let element: StripePaymentElement;

    beforeEach(() => {
      element = mountPaymentElement();
      vi.spyOn(element.el, 'querySelector').mockReturnValue({ addEventListener: vi.fn() } as any);
      mockStripeService.state.loadStripeStatus = 'success';
    });

    it('#initStripe should pass intentClientSecret to stripeService.initialize', async () => {
      (element as any).intentClientSecret = 'pi_xxx_secret_xxx';
      await element.initStripe('pk_test_xxx');

      expect(mockStripeService.initialize).toHaveBeenCalledWith('pk_test_xxx', {
        stripeAccount: undefined,
        applicationName: 'stripe-pwa-elements',
        clientSecret: 'pi_xxx_secret_xxx',
      });
    });

    it('#updateIntentClientSecret should re-initialize Elements with the new secret', async () => {
      mockStripeService.state.publishableKey = 'pk_test_xxx';
      (element as any).intentClientSecret = 'pi_new_secret_new';
      await element.updateIntentClientSecret();

      expect(mockStripeService.initialize).toHaveBeenCalledWith('pk_test_xxx', expect.objectContaining({ clientSecret: 'pi_new_secret_new' }));
      expect(mockPaymentElementManager.initialize).toHaveBeenCalled();
    });

    it('#updateIntentClientSecret should keep Checkout Session mode while checkout-session-client-secret is set', async () => {
      mockStripeService.state.publishableKey = 'pk_test_xxx';
      (element as any).checkoutSessionClientSecret = 'cs_test_secret';
      (element as any).intentClientSecret = 'pi_new_secret_new';
      await element.updateIntentClientSecret();

      expect(mockStripeService.initialize).not.toHaveBeenCalled();
    });

    it('#updateIntentClientSecret should do nothing before the publishable key is known', async () => {
      await element.updateIntentClientSecret();

      expect(mockStripeService.initialize).not.toHaveBeenCalled();
    });

    it('#updateIntentClientSecret should re-enable the submit button after a successful payment', async () => {
      mockStripeService.state.publishableKey = 'pk_test_xxx';
      (element as any).intentClientSecret = 'pi_new_secret_new';
      (element as any).progress = 'success';
      await element.updateIntentClientSecret();

      expect((element as any).progress).toBe('');
    });
  });

  describe('#componentWillRender retry mode', () => {
    it('retries in Checkout Session mode after a failure when checkout-session-client-secret is set', () => {
      const element = mountPaymentElement();

      element.initStripe = vi.fn();
      element.initStripeWithCheckoutSession = vi.fn();
      (element as any).checkoutSessionClientSecret = 'cs_test_secret';
      mockStripeService.state.publishableKey = 'pk_test_xxx';
      mockStripeService.state.loadStripeStatus = 'failure';
      element.componentWillRender();

      expect(element.initStripeWithCheckoutSession).toHaveBeenCalledWith('pk_test_xxx', 'cs_test_secret', { stripeAccount: undefined });
      expect(element.initStripe).not.toHaveBeenCalled();
    });
  });

  describe('startup mode', () => {
    let element: StripePaymentElement;

    beforeEach(() => {
      element = mountPaymentElement();
      element.initStripe = vi.fn();
      element.initStripeWithCheckoutSession = vi.fn();
      (element as any).publishableKey = 'pk_test_xxx';
    });

    it('uses Checkout Session mode when only checkout-session-client-secret is set', () => {
      (element as any).checkoutSessionClientSecret = 'cs_test_secret';
      (element as any).startStripe();

      expect(element.initStripeWithCheckoutSession).toHaveBeenCalledWith('pk_test_xxx', 'cs_test_secret', { stripeAccount: undefined });
      expect(element.initStripe).not.toHaveBeenCalled();
    });

    it('uses PaymentIntent mode otherwise', () => {
      (element as any).startStripe();

      expect(element.initStripe).toHaveBeenCalledWith('pk_test_xxx', { stripeAccount: undefined });
      expect(element.initStripeWithCheckoutSession).not.toHaveBeenCalled();
    });
  });

  describe('watchers in Checkout Session mode', () => {
    let element: StripePaymentElement;

    beforeEach(() => {
      element = mountPaymentElement();
      element.initStripe = vi.fn();
      element.initStripeWithCheckoutSession = vi.fn();
      (element as any).checkoutSessionClientSecret = 'cs_test_secret';
    });

    it('#updatePublishableKey keeps Checkout Session mode', () => {
      mockStripeService.state.stripeAccount = 'acct_xxx';
      element.updatePublishableKey('pk_test_new');

      expect(element.initStripeWithCheckoutSession).toHaveBeenCalledWith('pk_test_new', 'cs_test_secret', { stripeAccount: 'acct_xxx' });
      expect(element.initStripe).not.toHaveBeenCalled();
    });

    it('#updateStripeAccountId keeps Checkout Session mode', () => {
      mockStripeService.state.publishableKey = 'pk_test_xxx';
      element.updateStripeAccountId('acct_new');

      expect(element.initStripeWithCheckoutSession).toHaveBeenCalledWith('pk_test_xxx', 'cs_test_secret', { stripeAccount: 'acct_new' });
      expect(element.initStripe).not.toHaveBeenCalled();
    });

    it('#updateCheckoutSessionClientSecret re-enables the submit button after a successful payment', async () => {
      (element as any).publishableKey = 'pk_test_xxx';
      (element as any).progress = 'success';

      await element.updateCheckoutSessionClientSecret('cs_test_new');

      expect(element.initStripeWithCheckoutSession).toHaveBeenCalledWith('pk_test_xxx', 'cs_test_new', { stripeAccount: undefined });
      expect((element as any).progress).toBe('');
    });
  });

  describe('overlapping #initStripe calls', () => {
    it('only the latest call mounts the element and emits stripeLoaded', async () => {
      const element = mountPaymentElement();

      vi.spyOn(element.el, 'querySelector').mockReturnValue({ addEventListener: vi.fn() } as any);
      mockStripeService.state.loadStripeStatus = 'success';

      let releaseFirst: () => void = () => undefined;

      mockStripeService.initialize.mockReturnValueOnce(new Promise<void>(resolve => (releaseFirst = resolve))).mockResolvedValueOnce(undefined);

      const first = element.initStripe('pk_test_xxx');
      const second = element.initStripe('pk_test_xxx');

      await second;
      releaseFirst();
      await first;

      expect(mockPaymentElementManager.initialize).toHaveBeenCalledTimes(1);
    });
  });

  describe('overlapping mode switches', () => {
    let element: StripePaymentElement;
    let releaseFirst: () => void;

    beforeEach(() => {
      element = mountPaymentElement();
      vi.spyOn(element.el, 'querySelector').mockReturnValue({ addEventListener: vi.fn() } as any);
      mockStripeService.state.loadStripeStatus = 'success';
      (mockStripeService as any).initializeWithCheckoutSession = vi.fn().mockResolvedValue(undefined);
      releaseFirst = () => undefined;
    });

    it('initStripe superseded by initStripeWithCheckoutSession does not mount', async () => {
      mockStripeService.initialize.mockReturnValueOnce(new Promise<void>(resolve => (releaseFirst = resolve)));

      const first = element.initStripe('pk_test_xxx');
      const second = element.initStripeWithCheckoutSession('pk_test_xxx', 'cs_test_secret');

      await second;
      releaseFirst();
      await first;

      expect(mockPaymentElementManager.initialize).toHaveBeenCalledTimes(1);
    });

    it('initStripeWithCheckoutSession superseded by initStripe does not mount', async () => {
      (mockStripeService as any).initializeWithCheckoutSession.mockReturnValueOnce(new Promise<void>(resolve => (releaseFirst = resolve)));

      const first = element.initStripeWithCheckoutSession('pk_test_xxx', 'cs_test_secret');
      const second = element.initStripe('pk_test_xxx');

      await second;
      releaseFirst();
      await first;

      expect(mockPaymentElementManager.initialize).toHaveBeenCalledTimes(1);
    });
  });

  describe('#updateStripeAccountId', () => {
    let element: StripePaymentElement;

    beforeEach(() => {
      element = mountPaymentElement();
      element.initStripe = vi.fn();
      mockStripeService.state.publishableKey = 'pk_test_xxxx';
    });

    it('When call this, should call the #initStripe method only one time', async () => {
      await element.updateStripeAccountId('acct_xxx');
      expect(element.initStripe).toHaveBeenCalledTimes(1);
    });

    it('When call this, should call the #initStripe method with expected props', async () => {
      await element.updateStripeAccountId('acct_xxx');
      expect(element.initStripe).toHaveBeenCalledWith('pk_test_xxxx', {
        stripeAccount: 'acct_xxx',
      });
    });
  });

  describe('Elements create options', () => {
    it('passes appearance and customerSessionClientSecret to StripeService.initialize', async () => {
      const element = mountPaymentElement();

      (element as any).intentClientSecret = 'pi_secret';
      (element as any).appearance = { theme: 'night' };
      (element as any).customerSessionClientSecret = 'cuss_secret';

      await element.initStripe('pk_test_xxx');

      expect(mockStripeService.initialize).toHaveBeenCalledWith(
        'pk_test_xxx',
        expect.objectContaining({
          clientSecret: 'pi_secret',
          appearance: { theme: 'night' },
          customerSessionClientSecret: 'cuss_secret',
        }),
      );
    });
  });

  describe('conflicting client secrets', () => {
    it('sets an error when a watcher adds a second secret', async () => {
      const element = mountPaymentElement();

      Object.assign(element, {
        publishableKey: 'pk_test_xxx',
        intentClientSecret: 'pi_test_secret',
      });
      mockPaymentElementManager.setError.mockClear();
      vi.spyOn(element, 'initStripeWithCheckoutSession');

      (element as any).checkoutSessionClientSecret = 'cs_test_secret';
      await element.updateCheckoutSessionClientSecret('cs_test_secret');

      expect(mockPaymentElementManager.setError).toHaveBeenCalledWith(expect.stringMatching(/not both/i));
      expect(element.initStripeWithCheckoutSession).not.toHaveBeenCalled();
    });

    it('sets an error when both intent and checkout secrets are provided', () => {
      const element = new StripePaymentElement();

      Object.assign(element, {
        publishableKey: 'pk_test_xxx',
        intentClientSecret: 'pi_test_secret',
        checkoutSessionClientSecret: 'cs_test_secret',
      });

      vi.spyOn(element, 'initStripe');
      vi.spyOn(element, 'initStripeWithCheckoutSession');

      element.componentWillLoad();

      expect(mockPaymentElementManager.setError).toHaveBeenCalledWith(expect.stringMatching(/not both/i));
      expect(element.initStripe).not.toHaveBeenCalled();
      expect(element.initStripeWithCheckoutSession).not.toHaveBeenCalled();
    });
  });

  describe('#updatePublishableKey', () => {
    let element: StripePaymentElement;

    beforeEach(() => {
      element = mountPaymentElement();
      element.initStripe = vi.fn();
    });

    it('When call this, should call the #initStripe method only one time', async () => {
      await element.updatePublishableKey('pk_test_xxx');
      expect(element.initStripe).toHaveBeenCalledTimes(1);
    });

    it('When call this, should call the #initStripe method with expected props', async () => {
      await element.updatePublishableKey('pk_test_xxx');
      expect(element.initStripe).toHaveBeenCalledWith('pk_test_xxx', undefined);
    });

    it('When call this, should call the #initStripe method with expected props (with options)', async () => {
      mockStripeService.state.stripeAccount = 'acct_xxx';
      await element.updatePublishableKey('pk_test_xxx');
      expect(element.initStripe).toHaveBeenCalledWith('pk_test_xxx', {
        stripeAccount: 'acct_xxx',
      });
    });
  });

  describe('elements group and remount', () => {
    it('passes elementsGroup to createStripeService', () => {
      const element = new StripePaymentElement();

      (element as any).elementsGroup = 'checkout-block';
      element.componentWillLoad();

      expect(factoryModule.serviceFactory.createStripeService).toHaveBeenCalledWith('checkout-block');
    });

    it('passes elementsGroup from stripe-card-element to createStripeService', () => {
      const element = new StripeCardElement();

      element.elementsGroup = 'checkout-block';
      element.componentWillLoad();

      expect(factoryModule.serviceFactory.createStripeService).toHaveBeenCalledWith('checkout-block');
    });

    it('passes elementsGroup from stripe-express-checkout-element to createStripeService', () => {
      const element = new StripeExpressCheckoutElement();

      element.elementsGroup = 'checkout-block';
      element.componentWillLoad();

      expect(factoryModule.serviceFactory.createStripeService).toHaveBeenCalledWith('checkout-block');
    });

    it('passes elementsGroup from stripe-currency-selector to createStripeService', () => {
      const element = new StripeCurrencySelector();

      element.elementsGroup = 'checkout-block';
      element.componentWillLoad();

      expect(factoryModule.serviceFactory.createStripeService).toHaveBeenCalledWith('checkout-block');
    });

    it('mounts again when reconnected after Stripe has loaded', async () => {
      const element = mountPaymentElement();

      element.stripeLoaded = { emit: vi.fn() } as any;
      (element as any).publishableKey = 'pk_test_xxx';
      mockStripeService.state.loadStripeStatus = 'success';
      vi.spyOn(element.el, 'querySelector').mockReturnValue({ addEventListener: vi.fn(), removeEventListener: vi.fn() } as any);

      mockPaymentElementManager.getElement.mockReturnValue({} as any);
      element.disconnectedCallback();
      element.connectedCallback();
      await vi.waitFor(() => expect(element.stripeLoaded.emit).toHaveBeenCalled());
      expect(mockPaymentElementManager.initialize).toHaveBeenCalled();
    });

    it('does not call initStripe when stripeAccount changes before a publishable key exists', () => {
      const element = mountPaymentElement();

      element.initStripe = vi.fn();
      mockStripeService.state.publishableKey = undefined;
      element.updateStripeAccountId('acct_xxx');

      expect(element.initStripe).not.toHaveBeenCalled();
    });
  });

  describe('default confirm return URL', () => {
    it('passes returnUrl to confirmPaymentOrSetup', async () => {
      const element = mountPaymentElement();

      (element as any).returnUrl = 'https://example.com/thanks';
      (element as any).intentType = 'payment';
      element.defaultFormSubmitResult = { emit: vi.fn() } as any;

      await (element as any).defaultFormSubmitAction({ preventDefault: vi.fn() }, { stripe: { id: 'stripe' }, elements: { id: 'elements' } });

      expect(confirmPaymentOrSetup).toHaveBeenCalledWith({ id: 'stripe' }, { id: 'elements' }, 'payment', 'https://example.com/thanks');
    });
  });

  describe('stripeLoadFailed', () => {
    it('emits when Stripe.js failed to load', async () => {
      const element = mountPaymentElement();
      const emit = vi.fn();
      const loadError = new Error('Network error');

      element.stripeLoadFailed = { emit } as any;
      mockStripeService.state.loadStripeStatus = 'failure';
      mockStripeService.state.loadError = loadError;

      await element.initStripe('pk_test_xxx');

      expect(emit).toHaveBeenCalledWith(loadError);
      expect(mockPaymentElementManager.initialize).not.toHaveBeenCalled();
    });
  });

  describe('initStripe before componentWillLoad', () => {
    it('applies the key after the service is created with elementsGroup', async () => {
      const element = new StripePaymentElement();

      (element as any).elementsGroup = 'checkout-block';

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

    it('applies a Checkout Session init after the service is created', async () => {
      const element = new StripePaymentElement();

      mockStripeService.initializeWithCheckoutSession = vi.fn().mockResolvedValue(undefined);

      await element.initStripeWithCheckoutSession('pk_test_early', 'cs_test_secret');

      expect(mockStripeService.initializeWithCheckoutSession).not.toHaveBeenCalled();

      element.componentWillLoad();

      await vi.waitFor(() => {
        expect(mockStripeService.initializeWithCheckoutSession).toHaveBeenCalledWith(
          'pk_test_early',
          'cs_test_secret',
          expect.objectContaining({
            applicationName: 'stripe-pwa-elements',
          }),
        );
      });
    });
  });
});
