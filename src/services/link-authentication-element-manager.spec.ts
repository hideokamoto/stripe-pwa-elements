import { LinkAuthenticationElementManager } from './link-authentication-element-manager';
import type { IStripeService } from './interfaces';
import type { StripeLinkAuthenticationElement } from '@stripe/stripe-js';
import type { Mocked } from 'vitest';
import { createFakeStripe } from '../testing/fake-stripe';

describe('LinkAuthenticationElementManager', () => {
  let manager: LinkAuthenticationElementManager;
  let mockStripeService: Mocked<IStripeService>;
  let mockElements: any;
  let mockLinkAuthenticationElement: Mocked<StripeLinkAuthenticationElement>;

  beforeEach(() => {
    // Create mock link authentication element
    mockLinkAuthenticationElement = {
      mount: vi.fn(),
      unmount: vi.fn(),
      on: vi.fn(),
      update: vi.fn(),
      destroy: vi.fn(),
    } as any;

    // Create mock elements
    mockElements = {
      create: vi.fn().mockReturnValue(mockLinkAuthenticationElement),
    };

    // Create mock stripe service
    mockStripeService = {
      state: {
        loadStripeStatus: 'success',
        applicationName: 'stripe-pwa-elements',
        publishableKey: 'pk_test_xxx',
        stripeAccount: undefined,
        stripe: {} as any,
        elements: mockElements,
        elementsHavePaymentDetails: true,
        isCheckoutSession: false,
      },
      initialize: vi.fn(),
      onChange: vi.fn(),
      getStripe: vi.fn(),
      getElements: vi.fn().mockReturnValue(mockElements),
      getCheckout: vi.fn(),
      reset: vi.fn(),
      dispose: vi.fn(),
    } as any;

    manager = new LinkAuthenticationElementManager(mockStripeService);
  });

  describe('constructor', () => {
    it('should initialize with empty error message', () => {
      const state = manager.getState();

      expect(state.errorMessage).toBe('');
    });

    it('should initialize with undefined email', () => {
      const state = manager.getState();

      expect(state.email).toBeUndefined();
    });
  });

  describe('getState', () => {
    it('should return current state with errorMessage property', () => {
      const state = manager.getState();

      expect(state).toHaveProperty('errorMessage');
    });

    it('should return current state with email property', () => {
      const state = manager.getState();

      expect(state).toHaveProperty('email');
    });
  });

  describe('onChange', () => {
    it('should register callback for state changes', async () => {
      const callback = vi.fn();

      manager.onChange('email', callback);

      // Simulate state change through initialize
      const containerElement = document.createElement('div');

      containerElement.innerHTML = '<div id="link-authentication-element"></div>';

      let changeHandler: ((event: any) => void) | undefined;

      mockLinkAuthenticationElement.on.mockImplementation((eventName: any, handler: any) => {
        if (eventName === 'change') {
          changeHandler = handler;
        }
        return mockLinkAuthenticationElement;
      });

      await manager.initialize(containerElement);

      changeHandler!({
        value: { email: 'test@example.com' },
      });

      expect(callback).toHaveBeenCalledWith('test@example.com');
    });

    it('should return unsubscribe function', () => {
      const callback = vi.fn();
      const unsubscribe = manager.onChange('email', callback);

      expect(typeof unsubscribe).toBe('function');
    });
  });

  describe('initialize', () => {
    let containerElement: HTMLElement;

    beforeEach(() => {
      containerElement = document.createElement('div');
      containerElement.innerHTML = '<div id="link-authentication-element"></div>';
    });

    it('should throw error when stripe service not initialized', async () => {
      mockStripeService.getElements.mockReturnValue(undefined);

      await expect(manager.initialize(containerElement)).rejects.toThrow('Stripe is not initialized. Call initialize() first.');
    });

    it('should create link authentication element without options', async () => {
      await manager.initialize(containerElement);

      expect(mockElements.create).toHaveBeenCalledWith('linkAuthentication', undefined);
    });

    it('should create link authentication element with provided options', async () => {
      const options = {
        defaultValues: {
          email: 'prefilled@example.com',
        },
      };

      await manager.initialize(containerElement, options);

      expect(mockElements.create).toHaveBeenCalledWith('linkAuthentication', options);
    });

    it('should mount link authentication element to DOM', async () => {
      await manager.initialize(containerElement);

      const targetElement = containerElement.querySelector('#link-authentication-element');

      expect(mockLinkAuthenticationElement.mount).toHaveBeenCalledWith(targetElement);
    });

    it('should return link authentication element instance', async () => {
      const result = await manager.initialize(containerElement);

      expect(result).toBe(mockLinkAuthenticationElement);
    });

    it('should set up change event listener', async () => {
      await manager.initialize(containerElement);

      expect(mockLinkAuthenticationElement.on).toHaveBeenCalledWith('change', expect.any(Function));
    });

    it('should update email state when change event fires with email', async () => {
      let changeHandler: ((event: any) => void) | undefined;

      mockLinkAuthenticationElement.on.mockImplementation((eventName: any, handler: any) => {
        if (eventName === 'change') {
          changeHandler = handler;
        }
        return mockLinkAuthenticationElement;
      });

      await manager.initialize(containerElement);

      expect(changeHandler).toBeDefined();

      changeHandler!({
        value: { email: 'user@example.com' },
      });

      const state = manager.getState();

      expect(state.email).toBe('user@example.com');
    });

    it('should track whether the email is complete from the change event, and reset it on initialize', async () => {
      let changeHandler: ((event: any) => void) | undefined;

      mockLinkAuthenticationElement.on.mockImplementation((eventName: any, handler: any) => {
        if (eventName === 'change') {
          changeHandler = handler;
        }
        return mockLinkAuthenticationElement;
      });

      await manager.initialize(containerElement);
      changeHandler!({ complete: false, empty: false, value: { email: 'foo' } });

      expect(manager.getState()).toEqual(expect.objectContaining({ email: 'foo', complete: false }));

      changeHandler!({ complete: true, empty: false, value: { email: 'foo@example.com' } });

      expect(manager.getState().complete).toBe(true);

      await manager.initialize(containerElement);

      expect(manager.getState().email).toBeUndefined();
      expect(manager.getState().complete).toBeUndefined();
    });

    it('should handle undefined email in change event', async () => {
      let changeHandler: ((event: any) => void) | undefined;

      mockLinkAuthenticationElement.on.mockImplementation((eventName: any, handler: any) => {
        if (eventName === 'change') {
          changeHandler = handler;
        }
        return mockLinkAuthenticationElement;
      });

      await manager.initialize(containerElement);

      changeHandler!({
        value: { email: undefined },
      });

      const state = manager.getState();

      expect(state.email).toBeUndefined();
    });

    it('should handle empty string email in change event', async () => {
      let changeHandler: ((event: any) => void) | undefined;

      mockLinkAuthenticationElement.on.mockImplementation((eventName: any, handler: any) => {
        if (eventName === 'change') {
          changeHandler = handler;
        }
        return mockLinkAuthenticationElement;
      });

      await manager.initialize(containerElement);

      changeHandler!({
        value: { email: '' },
      });

      const state = manager.getState();

      expect(state.email).toBe('');
    });

    it('should handle missing value in change event', async () => {
      let changeHandler: ((event: any) => void) | undefined;

      mockLinkAuthenticationElement.on.mockImplementation((eventName: any, handler: any) => {
        if (eventName === 'change') {
          changeHandler = handler;
        }
        return mockLinkAuthenticationElement;
      });

      await manager.initialize(containerElement);

      changeHandler!({});

      const state = manager.getState();

      expect(state.email).toBeUndefined();
    });

    it('should unmount previous element before initializing new one', async () => {
      await manager.initialize(containerElement);
      await manager.initialize(containerElement);

      expect(mockLinkAuthenticationElement.unmount).toHaveBeenCalledTimes(1);
    });
  });

  describe('without payment details in the shared Elements group', () => {
    let containerElement: HTMLElement;
    let fake: ReturnType<typeof createFakeStripe>;

    beforeEach(() => {
      containerElement = document.createElement('div');
      containerElement.innerHTML = '<div id="link-authentication-element"></div>';
      fake = createFakeStripe();
      mockStripeService.getStripe.mockReturnValue(fake.stripe as any);
    });

    it('shows the element from a group of its own and leaves the shared one to its peers', async () => {
      const shared = fake.stripe.elements();

      mockStripeService.state.elementsHavePaymentDetails = false;
      mockStripeService.getElements.mockReturnValue(shared as any);
      const options = { defaultValues: { email: 'prefilled@example.com' } };

      const element = await manager.initialize(containerElement, options);
      const [, own] = fake.groups;

      expect(shared.elements).toEqual([]);
      expect(own.options).toEqual({ mode: 'setup', currency: 'usd' });
      expect(own.elements).toEqual([element]);
      expect(own.elements[0].options).toEqual(options);
      expect(own.elements[0].container).toBe(containerElement.querySelector('#link-authentication-element'));
    });

    it('shows the element when there is no shared group, as in Checkout Session mode', async () => {
      mockStripeService.state.elementsHavePaymentDetails = false;
      mockStripeService.getElements.mockReturnValue(undefined);

      await manager.initialize(containerElement);

      expect(fake.groups[0].shown).toEqual(['linkAuthentication']);
    });

    it('shows one element when it is initialized twice before the page is ready', async () => {
      mockStripeService.state.elementsHavePaymentDetails = false;

      const [, last] = await Promise.all([manager.initialize(containerElement), manager.initialize(containerElement)]);

      expect(fake.groups.flatMap(({ shown }) => shown)).toEqual(['linkAuthentication']);
      expect(manager.getElement()).toBe(last);
    });
  });

  describe('getElement', () => {
    it('should return undefined when not initialized', () => {
      const element = manager.getElement();

      expect(element).toBeUndefined();
    });

    it('should return link authentication element after initialization', async () => {
      const containerElement = document.createElement('div');

      containerElement.innerHTML = '<div id="link-authentication-element"></div>';

      await manager.initialize(containerElement);

      const element = manager.getElement();

      expect(element).toBe(mockLinkAuthenticationElement);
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

    it('should unmount link authentication element', async () => {
      const containerElement = document.createElement('div');

      containerElement.innerHTML = '<div id="link-authentication-element"></div>';

      await manager.initialize(containerElement);
      manager.unmount();

      expect(mockLinkAuthenticationElement.unmount).toHaveBeenCalled();
    });

    it('should clear element reference after unmounting', async () => {
      const containerElement = document.createElement('div');

      containerElement.innerHTML = '<div id="link-authentication-element"></div>';

      await manager.initialize(containerElement);
      manager.unmount();

      const element = manager.getElement();

      expect(element).toBeUndefined();
    });

    it('should be idempotent when called multiple times', async () => {
      const containerElement = document.createElement('div');

      containerElement.innerHTML = '<div id="link-authentication-element"></div>';

      await manager.initialize(containerElement);
      manager.unmount();
      manager.unmount();

      expect(mockLinkAuthenticationElement.unmount).toHaveBeenCalledTimes(1);
    });
  });
});
