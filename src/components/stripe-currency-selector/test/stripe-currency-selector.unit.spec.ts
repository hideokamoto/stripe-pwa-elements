import { StripeCurrencySelector } from '../stripe-currency-selector';
import type { IStripeService, ICurrencySelectorElementManager } from '../../../services/interfaces';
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

const CLIENT_SECRET = 'cs_test_secret';

function mountCurrencySelector(): StripeCurrencySelector {
  const element = new StripeCurrencySelector();

  element.clientSecret = CLIENT_SECRET;
  element.componentWillLoad();

  return element;
}

/**
 * Unit tests for StripeCurrencySelector component
 *
 * Following Kent Beck's test pyramid philosophy:
 * - These are pure unit tests that test class logic in isolation
 * - No DOM rendering, no Stencil page context
 * - Fast, isolated, deterministic
 */
describe('stripe-currency-selector unit tests', () => {
  // Mock service implementations
  let mockStripeService: Mocked<IStripeService>;
  let mockCurrencySelectorElementManager: Mocked<ICurrencySelectorElementManager>;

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
      initializeWithCheckoutSession: vi.fn().mockResolvedValue(undefined),
      onChange: vi.fn().mockReturnValue(vi.fn()),
      getStripe: vi.fn().mockReturnValue(undefined),
      getElements: vi.fn().mockReturnValue(undefined),
      reset: vi.fn(),
      dispose: vi.fn(),
    } as any;

    mockCurrencySelectorElementManager = {
      getState: vi.fn().mockReturnValue({
        errorMessage: '',
        selectedCurrency: undefined,
      }),
      initialize: vi.fn().mockResolvedValue({} as any),
      getElement: vi.fn().mockReturnValue(undefined),
      setError: vi.fn(),
      clearError: vi.fn(),
      unmount: vi.fn(),
    } as any;

    // Spy on factory methods to return our mocks
    vi.spyOn(factoryModule.serviceFactory, 'createStripeService').mockReturnValue(mockStripeService);
    vi.spyOn(factoryModule.serviceFactory, 'createCurrencySelectorElementManager').mockReturnValue(mockCurrencySelectorElementManager);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('#componentWillRender', () => {
    let element: StripeCurrencySelector;

    beforeEach(() => {
      element = mountCurrencySelector();

      // Mock element.el (host element) using defineProperty
      Object.defineProperty(element, 'el', {
        value: {
          querySelector: vi.fn(),
          classList: {
            add: vi.fn(),
          },
        },
        writable: true,
        configurable: true,
      });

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
    let element: StripeCurrencySelector;

    beforeEach(() => {
      element = mountCurrencySelector();

      // Mock element.el (host element) using defineProperty
      Object.defineProperty(element, 'el', {
        value: {
          querySelector: vi.fn(),
          classList: {
            add: vi.fn(),
          },
        },
        writable: true,
        configurable: true,
      });
    });

    it('should set the certain error message', async () => {
      const message = 'Error message is here';

      await element.setErrorMessage(message);
      expect(mockCurrencySelectorElementManager.setError).toHaveBeenCalledWith(message);
    });
  });

  describe('#initStripe', () => {
    let element: StripeCurrencySelector;

    beforeEach(() => {
      element = mountCurrencySelector();

      // Mock currency selector element with 'on' method
      const mockCurrencySelectorElement = {
        on: vi.fn(),
        mount: vi.fn(),
        unmount: vi.fn(),
      };

      // Mock element.el (host element) using defineProperty
      const mockElement = {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
      Object.defineProperty(element, 'el', {
        value: {
          querySelector: vi.fn().mockReturnValue(mockElement),
          classList: {
            add: vi.fn(),
          },
        },
        writable: true,
        configurable: true,
      });

      // Mock successful initialization
      mockStripeService.state.loadStripeStatus = 'success';
      mockCurrencySelectorElementManager.initialize.mockResolvedValue(mockCurrencySelectorElement as any);
    });

    it('should start the Checkout Session with Adaptive Pricing allowed', async () => {
      const loaded = vi.fn();
      element.stripeDidLoaded = loaded;

      await element.initStripe('pk_test_xxx');

      expect(mockStripeService.initializeWithCheckoutSession).toHaveBeenCalledWith('pk_test_xxx', CLIENT_SECRET, {
        stripeAccount: undefined,
        applicationName: 'stripe-pwa-elements',
        adaptivePricing: { allowed: true },
      });
      expect(mockCurrencySelectorElementManager.initialize).toHaveBeenCalledTimes(1);
      expect(loaded).toHaveBeenCalledTimes(1);
      expect(mockStripeService.onChange).not.toHaveBeenCalled();
    });

    it('should start the Checkout Session with account id', async () => {
      await element.initStripe('pk_test_xxx', {
        stripeAccount: 'acct_xxx',
      });

      expect(mockStripeService.initializeWithCheckoutSession).toHaveBeenCalledWith('pk_test_xxx', CLIENT_SECRET, expect.objectContaining({ stripeAccount: 'acct_xxx' }));
    });

    it.each([[undefined], ['']])('does not start without a client secret (%s)', async clientSecret => {
      const loaded = vi.fn();

      element.stripeDidLoaded = loaded;
      element.clientSecret = clientSecret;

      await element.initStripe('pk_test_xxx');

      expect(mockStripeService.initializeWithCheckoutSession).not.toHaveBeenCalled();
      expect(loaded).not.toHaveBeenCalled();
    });
  });

  describe('client secret that arrives after initStripe', () => {
    let element: StripeCurrencySelector;

    beforeEach(() => {
      element = new StripeCurrencySelector();
      element.componentWillLoad();
      mockStripeService.state.loadStripeStatus = 'success';
    });

    const startedWith = () => mockStripeService.initializeWithCheckoutSession.mock.calls.map(([key, secret, options]) => [key, secret, options?.stripeAccount]);

    it('starts with the key and account given to initStripe', async () => {
      await element.initStripe('pk_test_method', { stripeAccount: 'acct_method' });
      element.clientSecret = CLIENT_SECRET;
      element.updateClientSecret();

      expect(startedWith()).toEqual([['pk_test_method', CLIENT_SECRET, 'acct_method']]);
    });

    it('starts with the account that was set in between', async () => {
      await element.initStripe('pk_test_method', { stripeAccount: 'acct_method' });
      element.stripeAccount = 'acct_later';
      element.updateStripeAccountId('acct_later');
      element.clientSecret = CLIENT_SECRET;
      element.updateClientSecret();

      expect(startedWith()).toEqual([['pk_test_method', CLIENT_SECRET, 'acct_later']]);
    });

    it('uses a later change of the key, not the call that waited before', async () => {
      await element.initStripe('pk_test_first', { stripeAccount: 'acct_first' });
      element.clientSecret = CLIENT_SECRET;
      element.updateClientSecret();
      mockStripeService.state.publishableKey = 'pk_test_first';
      element.publishableKey = 'pk_test_second';
      element.updatePublishableKey('pk_test_second');
      mockStripeService.state.publishableKey = 'pk_test_second';
      mockStripeService.state.stripeAccount = undefined;
      element.clientSecret = 'cs_other_secret';
      element.updateClientSecret();

      expect(startedWith()).toEqual([
        ['pk_test_first', CLIENT_SECRET, 'acct_first'],
        ['pk_test_second', CLIENT_SECRET, undefined],
        ['pk_test_second', 'cs_other_secret', undefined],
      ]);
    });
  });

  describe('#updateStripeAccountId', () => {
    let element: StripeCurrencySelector;

    beforeEach(() => {
      element = mountCurrencySelector();

      // Mock element.el (host element) using defineProperty
      Object.defineProperty(element, 'el', {
        value: {
          querySelector: vi.fn(),
          classList: {
            add: vi.fn(),
          },
        },
        writable: true,
        configurable: true,
      });

      element.initStripe = vi.fn();
    });

    it('Should not call initStripe when publishableKey is not set', async () => {
      mockStripeService.state.publishableKey = undefined;
      await element.updateStripeAccountId('acct_xxx');
      expect(element.initStripe).toHaveBeenCalledTimes(0);
    });

    it('When call this, should call the #initStripe method only one time', async () => {
      mockStripeService.state.publishableKey = 'pk_test_xxxx';
      await element.updateStripeAccountId('acct_xxx');
      expect(element.initStripe).toHaveBeenCalledTimes(1);
    });

    it('When call this, should call the #initStripe method with expected props', async () => {
      mockStripeService.state.publishableKey = 'pk_test_xxxx';
      await element.updateStripeAccountId('acct_xxx');
      expect(element.initStripe).toHaveBeenCalledWith('pk_test_xxxx', {
        stripeAccount: 'acct_xxx',
      });
    });

    it('Should fallback to publishableKey prop when service state is not initialized', async () => {
      mockStripeService.state.publishableKey = undefined;
      element.publishableKey = 'pk_prop_value';

      await element.updateStripeAccountId('acct_xxx');
      expect(element.initStripe).toHaveBeenCalledWith('pk_prop_value', {
        stripeAccount: 'acct_xxx',
      });
    });
  });

  describe('#updatePublishableKey', () => {
    let element: StripeCurrencySelector;

    beforeEach(() => {
      element = mountCurrencySelector();

      // Mock element.el (host element) using defineProperty
      Object.defineProperty(element, 'el', {
        value: {
          querySelector: vi.fn(),
          classList: {
            add: vi.fn(),
          },
        },
        writable: true,
        configurable: true,
      });

      element.initStripe = vi.fn();
    });

    it('When call this, should call the #initStripe method only one time', async () => {
      await element.updatePublishableKey('pk_test_xxx');
      expect(element.initStripe).toHaveBeenCalledTimes(1);
    });

    it('When call this, should call the #initStripe method with expected props', async () => {
      await element.updatePublishableKey('pk_test_xxx');
      expect(element.initStripe).toHaveBeenCalledWith('pk_test_xxx', {
        stripeAccount: undefined,
      });
    });

    it('When call this, should call the #initStripe method with expected props (with options)', async () => {
      element.stripeAccount = 'acct_xxx';
      await element.updatePublishableKey('pk_test_xxx');
      expect(element.initStripe).toHaveBeenCalledWith('pk_test_xxx', {
        stripeAccount: 'acct_xxx',
      });
    });
  });

  describe('#getSelectedCurrency', () => {
    let element: StripeCurrencySelector;

    beforeEach(() => {
      element = mountCurrencySelector();

      // Mock element.el (host element) using defineProperty
      Object.defineProperty(element, 'el', {
        value: {
          querySelector: vi.fn(),
          classList: {
            add: vi.fn(),
          },
        },
        writable: true,
        configurable: true,
      });
    });

    it('should return undefined when no currency is selected', async () => {
      const currency = await element.getSelectedCurrency();

      expect(currency).toBeUndefined();
    });

    it('should return selected currency from state', async () => {
      mockCurrencySelectorElementManager.getState.mockReturnValue({
        errorMessage: '',
        selectedCurrency: 'EUR',
      });

      const currency = await element.getSelectedCurrency();

      expect(currency).toBe('EUR');
    });
  });

  describe('stripeLoadFailed', () => {
    it('emits when Stripe.js failed to load', async () => {
      const element = mountCurrencySelector();
      const emit = vi.fn();
      const loadError = new Error('Network error');

      element.stripeLoadFailed = { emit } as any;
      mockStripeService.state.loadStripeStatus = 'failure';
      mockStripeService.state.loadError = loadError;
      await element.initStripe('pk_test_xxx');

      expect(emit).toHaveBeenCalledWith(loadError);
    });
  });

  describe('checkout session client secret alias', () => {
    it('stores checkoutSessionClientSecret in clientSecret and starts that session', async () => {
      const element = mountCurrencySelector();

      element.checkoutSessionClientSecret = 'cs_alias';
      mockStripeService.state.loadStripeStatus = 'success';

      expect(element.clientSecret).toBe('cs_alias');

      await element.initStripe('pk_test_xxx');

      expect(mockStripeService.initializeWithCheckoutSession).toHaveBeenCalledWith('pk_test_xxx', 'cs_alias', expect.anything());
    });
  });

  describe('initStripe before componentWillLoad', () => {
    it('applies the key after the service is created with elementsGroup', async () => {
      const element = new StripeCurrencySelector();

      element.elementsGroup = 'checkout-block';
      element.clientSecret = CLIENT_SECRET;

      await element.initStripe('pk_test_early');

      expect(mockStripeService.initializeWithCheckoutSession).not.toHaveBeenCalled();

      element.componentWillLoad();

      await vi.waitFor(() => {
        expect(mockStripeService.initializeWithCheckoutSession).toHaveBeenCalledWith('pk_test_early', CLIENT_SECRET, expect.anything());
      });
      expect(factoryModule.serviceFactory.createStripeService).toHaveBeenCalledWith('checkout-block');
    });

    it('applies setErrorMessage after the manager is created', async () => {
      const element = new StripeCurrencySelector();

      await element.setErrorMessage('Invalid currency');

      expect(mockCurrencySelectorElementManager.setError).not.toHaveBeenCalled();

      element.componentWillLoad();

      expect(mockCurrencySelectorElementManager.setError).toHaveBeenCalledWith('Invalid currency');
    });
  });
});
