import { PaymentElementManager } from './payment-element-manager';
import type { IStripeService } from './interfaces';
import type { StripePaymentElement, StripeCheckoutElementsSdk } from '@stripe/stripe-js';
import type { Mocked } from 'vitest';
import { FakeCheckout, createFakeCheckoutService } from '../testing/fake-stripe';
import { PollingMutationObserver } from '../testing/polling-mutation-observer';

describe('PaymentElementManager', () => {
  let manager: PaymentElementManager;
  let mockStripeService: Mocked<IStripeService>;
  let mockElements: any;
  let mockPaymentElement: Mocked<StripePaymentElement>;
  let mockCheckout: Mocked<StripeCheckoutElementsSdk>;

  beforeEach(() => {
    // Create mock payment element
    mockPaymentElement = {
      mount: vi.fn(),
      unmount: vi.fn(),
      on: vi.fn(),
      update: vi.fn(),
      destroy: vi.fn(),
      collapse: vi.fn(),
    } as any;

    // Create mock elements
    mockElements = {
      create: vi.fn().mockReturnValue(mockPaymentElement),
    };

    // Create mock checkout
    mockCheckout = {
      createPaymentElement: vi.fn().mockReturnValue(mockPaymentElement),
      confirm: vi.fn(),
      session: vi.fn(),
    } as any;

    // Create mock stripe service for Payment Intent mode
    mockStripeService = {
      state: {
        loadStripeStatus: 'success',
        applicationName: 'stripe-pwa-elements',
        publishableKey: 'pk_test_xxx',
        stripeAccount: undefined,
        stripe: {} as any,
        elements: mockElements,
        isCheckoutSession: false,
      },
      initialize: vi.fn(),
      initializeWithCheckoutSession: vi.fn(),
      onChange: vi.fn(),
      getStripe: vi.fn(),
      getElements: vi.fn().mockReturnValue(mockElements),
      getCheckout: vi.fn().mockReturnValue(undefined),
      reset: vi.fn(),
      dispose: vi.fn(),
    } as any;

    manager = new PaymentElementManager(mockStripeService);
  });

  describe('constructor', () => {
    it('should initialize with empty error message', () => {
      const state = manager.getState();

      expect(state.errorMessage).toBe('');
    });
  });

  describe('getState', () => {
    it('should return current state with errorMessage property', () => {
      const state = manager.getState();

      expect(state).toHaveProperty('errorMessage');
    });
  });

  describe('initialize in Payment Intent mode', () => {
    let containerElement: HTMLElement;

    beforeEach(() => {
      containerElement = document.createElement('div');
      containerElement.innerHTML = '<div id="payment-element"></div>';
    });

    it('should throw error when stripe service not initialized', async () => {
      mockStripeService.getElements.mockReturnValue(undefined);

      await expect(manager.initialize(containerElement)).rejects.toThrow('Stripe is not initialized. Call initialize() first.');
    });

    it('should create payment element with default options', async () => {
      await manager.initialize(containerElement);

      expect(mockElements.create).toHaveBeenCalledWith('payment', {});
    });

    it('should create payment element with provided options', async () => {
      const options = {
        layout: 'tabs' as const,
        defaultValues: {
          billingDetails: {
            name: 'John Doe',
          },
        },
      };

      await manager.initialize(containerElement, options);

      expect(mockElements.create).toHaveBeenCalledWith('payment', options);
    });

    it('should mount payment element to DOM', async () => {
      await manager.initialize(containerElement);

      const targetElement = containerElement.querySelector('#payment-element');

      expect(mockPaymentElement.mount).toHaveBeenCalledWith(targetElement);
    });

    it('should return payment element instance', async () => {
      const result = await manager.initialize(containerElement);

      expect(result).toBe(mockPaymentElement);
    });

    it('should unmount previous element before initializing new one', async () => {
      await manager.initialize(containerElement);
      await manager.initialize(containerElement);

      expect(mockPaymentElement.unmount).toHaveBeenCalledTimes(1);
    });
  });

  describe('initialize in Checkout Session mode', () => {
    let containerElement: HTMLElement;

    beforeEach(() => {
      containerElement = document.createElement('div');
      containerElement.innerHTML = '<div id="payment-element"></div>';

      // Configure for Checkout Session mode
      mockStripeService.state.isCheckoutSession = true;
      mockStripeService.state.elements = undefined;
      mockStripeService.state.checkout = mockCheckout as any;
      mockStripeService.getElements.mockReturnValue(undefined);
      mockStripeService.getCheckout.mockReturnValue(mockCheckout);
    });

    it('should throw error when checkout not initialized', async () => {
      mockStripeService.getCheckout.mockReturnValue(undefined);

      await expect(manager.initialize(containerElement)).rejects.toThrow(
        'Stripe Checkout is not initialized. Call initializeWithCheckoutSession() first.',
      );
    });

    it('should create payment element using checkout.createPaymentElement', async () => {
      await manager.initialize(containerElement);

      expect(mockCheckout.createPaymentElement).toHaveBeenCalled();
    });

    it('should create payment element with provided options', async () => {
      const options = {
        layout: 'accordion' as const,
      };

      await manager.initialize(containerElement, options);

      expect(mockCheckout.createPaymentElement).toHaveBeenCalledWith(options);
    });

    it('should mount payment element to DOM in checkout session mode', async () => {
      await manager.initialize(containerElement);

      const targetElement = containerElement.querySelector('#payment-element');

      expect(mockPaymentElement.mount).toHaveBeenCalledWith(targetElement);
    });

    it('should return payment element instance in checkout session mode', async () => {
      const result = await manager.initialize(containerElement);

      expect(result).toBe(mockPaymentElement);
    });
  });

  describe('on a Checkout that peers share', () => {
    const newCheckout = () => new FakeCheckout({ clientSecret: 'cs_test_1_secret_1' });
    let checkout: FakeCheckout;
    let replaceCheckout: (next: FakeCheckout) => void;
    let containerElement: HTMLElement;

    beforeEach(() => {
      checkout = newCheckout();
      const fake = createFakeCheckoutService(checkout);

      replaceCheckout = fake.replaceCheckout;
      manager = new PaymentElementManager(fake.service);
      containerElement = document.createElement('div');
      containerElement.innerHTML = '<div id="payment-element"></div>';
    });

    it('returns the existing element when it is called again on the same Checkout', async () => {
      const first = await manager.initialize(containerElement);

      expect(await manager.initialize(containerElement)).toBe(first);
      expect(checkout.shown).toEqual(['payment']);
    });

    it('resolves a repeated call only after the element is in the page', async () => {
      const mountPoint = containerElement.querySelector('#payment-element');
      const repeated = vi.fn();

      vi.stubGlobal('MutationObserver', PollingMutationObserver);
      mountPoint.remove();
      const first = manager.initialize(containerElement);
      const second = manager.initialize(containerElement).then(repeated);

      await new Promise(resolve => setTimeout(resolve, 5));
      expect(repeated).not.toHaveBeenCalled();

      containerElement.appendChild(mountPoint);
      await Promise.all([first, second]);

      expect(checkout.elements[0].container).toBe(mountPoint);
      vi.unstubAllGlobals();
    });

    it('shows only the element of the latest Checkout when it changes before the page is rendered', async () => {
      const mountPoint = containerElement.querySelector('#payment-element');
      const next = newCheckout();

      vi.stubGlobal('MutationObserver', PollingMutationObserver);
      mountPoint.remove();
      const first = manager.initialize(containerElement);

      replaceCheckout(next);
      containerElement.appendChild(mountPoint);
      await first;
      await vi.waitFor(() => expect(next.shown).toEqual(['payment']));

      expect(checkout.shown).toEqual([]);
      vi.unstubAllGlobals();
    });

    it('moves to the Checkout that a peer brings, each time, with the same options', async () => {
      const options = { layout: 'accordion' as const };
      const second = newCheckout();
      const third = newCheckout();

      await manager.initialize(containerElement, options);
      replaceCheckout(second);
      await vi.waitFor(() => expect(second.shown).toEqual(['payment']));
      expect(checkout.shown).toEqual([]);

      replaceCheckout(third);
      await vi.waitFor(() => expect(third.shown).toEqual(['payment']));

      expect(second.shown).toEqual([]);
      expect(third.elements[0].options).toEqual(options);
      expect(third.elements[0].container).toBe(containerElement.querySelector('#payment-element'));
      expect(manager.getElement()).toBe(third.elements[0]);
    });

    it('does not follow the Checkout after unmount', async () => {
      await manager.initialize(containerElement);
      manager.unmount();
      const next = newCheckout();

      replaceCheckout(next);

      expect(next.elements).toEqual([]);
    });
  });

  describe('getElement', () => {
    it('should return undefined when not initialized', () => {
      const element = manager.getElement();

      expect(element).toBeUndefined();
    });

    it('should return payment element after initialization', async () => {
      const containerElement = document.createElement('div');

      containerElement.innerHTML = '<div id="payment-element"></div>';

      await manager.initialize(containerElement);

      const element = manager.getElement();

      expect(element).toBe(mockPaymentElement);
    });
  });

  describe('setError', () => {
    it('should set error message in state', () => {
      manager.setError('Test error message');

      const state = manager.getState();

      expect(state.errorMessage).toBe('Test error message');
    });

    it('should update state with different error messages', () => {
      manager.setError('First error');
      manager.setError('Second error');

      const state = manager.getState();

      expect(state.errorMessage).toBe('Second error');
    });
  });

  describe('unmount', () => {
    it('should do nothing when element not initialized', () => {
      expect(() => manager.unmount()).not.toThrow();
    });

    it('should unmount payment element', async () => {
      const containerElement = document.createElement('div');

      containerElement.innerHTML = '<div id="payment-element"></div>';

      await manager.initialize(containerElement);
      manager.unmount();

      expect(mockPaymentElement.unmount).toHaveBeenCalled();
    });

    it('should clear element reference after unmounting', async () => {
      const containerElement = document.createElement('div');

      containerElement.innerHTML = '<div id="payment-element"></div>';

      await manager.initialize(containerElement);
      manager.unmount();

      const element = manager.getElement();

      expect(element).toBeUndefined();
    });

    it('should be idempotent when called multiple times', async () => {
      const containerElement = document.createElement('div');

      containerElement.innerHTML = '<div id="payment-element"></div>';

      await manager.initialize(containerElement);
      manager.unmount();
      manager.unmount();

      expect(mockPaymentElement.unmount).toHaveBeenCalledTimes(1);
    });
  });
});
