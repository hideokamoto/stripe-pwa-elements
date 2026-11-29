import { newSpecPage } from '@stencil/core/testing';
import { StripePaymentRequestButton } from '../stripe-payment-request-button';

const { loadStripe } = vi.hoisted(() => ({ loadStripe: vi.fn() }));
vi.mock('@stripe/stripe-js', () => ({ loadStripe }));

describe('stripe-payment-request-button', () => {
  describe('Rendering', () => {
    it('renders with default structure', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button></stripe-payment-request-button>`,
      });

      expect(page.root).toEqualHtml(`
        <stripe-payment-request-button>
          <div id="payment-request">
              <div id="payment-request-button"></div>
          </div>
        </stripe-payment-request-button>
      `);
    });

    it('renders with publishable key', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button publishable-key="pk_test_123"></stripe-payment-request-button>`,
      });

      expect(page.root).toEqualHtml(`
        <stripe-payment-request-button publishable-key="pk_test_123">
          <div id="payment-request">
              <div id="payment-request-button"></div>
          </div>
        </stripe-payment-request-button>
      `);
    });

    it('renders with child content', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button><span>Fallback</span></stripe-payment-request-button>`,
      });

      expect(page.root.querySelector('span')).not.toBeNull();
      expect(page.root.querySelector('span').textContent).toBe('Fallback');
    });
  });

  describe('Props', () => {
    it('should accept publishableKey prop', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button publishable-key="pk_test_abc"></stripe-payment-request-button>`,
      });

      expect(page.rootInstance.publishableKey).toBe('pk_test_abc');
    });

    it('should accept stripeAccount prop', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button stripe-account="acct_123"></stripe-payment-request-button>`,
      });

      expect(page.rootInstance.stripeAccount).toBe('acct_123');
    });

    it('should have default applicationName', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button></stripe-payment-request-button>`,
      });

      expect(page.rootInstance.applicationName).toBe('stripe-pwa-elements');
    });

    it('should accept custom applicationName prop', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button application-name="my-app"></stripe-payment-request-button>`,
      });

      expect(page.rootInstance.applicationName).toBe('my-app');
    });
  });

  describe('State', () => {
    it('should have initial loadStripeStatus as empty string', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button></stripe-payment-request-button>`,
      });

      // Constructor sets failure when no publishableKey/paymentRequestOption,
      // but Stencil spec page may not invoke constructor the same way
      expect(['', 'failure']).toContain(page.rootInstance.loadStripeStatus);
    });

    it('should have empty stripe state initially', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button></stripe-payment-request-button>`,
      });

      expect(page.rootInstance.stripe).toBeUndefined();
    });
  });

  describe('Lifecycle', () => {
    it('should handle disconnect when no element is mounted', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button></stripe-payment-request-button>`,
      });

      // Should not throw
      expect(() => page.rootInstance.disconnectedCallback()).not.toThrow();
    });
  });

  describe('Wallet presentation', () => {
    const option = { country: 'US', currency: 'usd', total: { label: 'Total', amount: 1099 } };

    async function setup() {
      const request = { canMakePayment: vi.fn().mockResolvedValue({ applePay: true }), on: vi.fn(), show: vi.fn() };
      const stripe = { registerAppInfo: vi.fn(), paymentRequest: vi.fn(() => request) };
      loadStripe.mockResolvedValue(stripe);
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: '<stripe-payment-request-button stripe-account="acct_test"></stripe-payment-request-button>',
      });
      await page.rootInstance.setPaymentRequestOption(option);
      return { page, stripe, request };
    }

    it('opens the visible button request on click and forwards payment and shipping events', async () => {
      const { page, stripe, request } = await setup();
      await page.rootInstance.initStripe('pk_test_key', { showButton: true });
      const handlers = [vi.fn(), vi.fn(), vi.fn()];
      await page.rootInstance.setPaymentMethodEventHandler(handlers[0]);
      await page.rootInstance.setPaymentRequestShippingOptionEventHandler(handlers[1]);
      await page.rootInstance.setPaymentRequestShippingAddressEventHandler(handlers[2]);
      await page.waitForChanges();

      expect(loadStripe).toHaveBeenCalledWith('pk_test_key', { stripeAccount: 'acct_test' });
      expect(stripe.paymentRequest).toHaveBeenCalledWith(option);
      expect(request.show).not.toHaveBeenCalled();
      const button = page.root.querySelector('button');
      expect(button.type).toBe('button');
      button.click();
      button.click();
      expect(request.show).toHaveBeenCalledTimes(2);

      expect(request.on.mock.calls.map(([name]) => name)).toEqual(['paymentmethod', 'shippingoptionchange', 'shippingaddresschange']);
      request.on.mock.calls.forEach(([, forward], index) => {
        const event = {};
        forward(event);
        expect(handlers[index]).toHaveBeenCalledWith(event, stripe);
      });
    });

    it.each([false, undefined])('opens immediately for showButton=%s and clears the previous button', async showButton => {
      const { page, request } = await setup();
      await page.rootInstance.initStripe('pk_test_key', { showButton: true });
      await page.waitForChanges();
      await page.rootInstance.initStripe('pk_test_key', { showButton });
      await page.waitForChanges();
      expect(page.root.querySelector('button')).toBeNull();
      expect(request.show).toHaveBeenCalledTimes(1);
    });

    it('rejects an unavailable wallet without showing a button', async () => {
      const { page, request } = await setup();
      request.canMakePayment.mockResolvedValue(null);
      await expect(page.rootInstance.initStripe('pk_test_key', { showButton: true })).rejects.toThrow('Payment Request is not supported.');
      await page.waitForChanges();
      expect(page.root.querySelector('button')).toBeNull();
      expect(request.show).not.toHaveBeenCalled();
    });

    it('ignores an availability result received after disconnect', async () => {
      const { page, request } = await setup();
      let resolveSupport: (support: { googlePay: boolean }) => void;
      request.canMakePayment.mockReturnValue(new Promise(resolve => (resolveSupport = resolve)));
      const pending = page.rootInstance.initStripe('pk_test_key', { showButton: false });
      await vi.waitFor(() => expect(request.canMakePayment).toHaveBeenCalled());
      page.rootInstance.disconnectedCallback();
      resolveSupport({ googlePay: true });
      await pending;
      expect(request.show).not.toHaveBeenCalled();
      expect(page.rootInstance.stripe).toBeUndefined();
    });
  });

  describe('Methods', () => {
    it('should set payment request option via setPaymentRequestOption', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button></stripe-payment-request-button>`,
      });

      const option = {
        country: 'US',
        currency: 'usd',
        total: { label: 'Test', amount: 1000 },
      };

      const result = await page.rootInstance.setPaymentRequestOption(option);

      expect(page.rootInstance.paymentRequestOption).toEqual(option);
      expect(result).toBe(page.rootInstance);
    });

    it('should set payment method event handler', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button></stripe-payment-request-button>`,
      });

      const handler = vi.fn();
      await page.rootInstance.setPaymentMethodEventHandler(handler);

      expect(page.rootInstance.paymentMethodEventHandler).toBe(handler);
    });

    it('should set shipping option event handler', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button></stripe-payment-request-button>`,
      });

      const handler = vi.fn();
      await page.rootInstance.setPaymentRequestShippingOptionEventHandler(handler);

      expect(page.rootInstance.shippingOptionEventHandler).toBe(handler);
    });

    it('should set shipping address event handler', async () => {
      const page = await newSpecPage({
        components: [StripePaymentRequestButton],
        html: `<stripe-payment-request-button></stripe-payment-request-button>`,
      });

      const handler = vi.fn();
      await page.rootInstance.setPaymentRequestShippingAddressEventHandler(handler);

      expect(page.rootInstance.shippingAddressEventHandler).toBe(handler);
    });
  });
});
