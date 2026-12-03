import { newSpecPage } from '@stencil/core/testing';
import { StripeExpressCheckoutElement } from '../stripe-express-checkout-element';
import * as factoryModule from '../../../services/factory';

vi.mock('@stripe/stripe-js', () => ({
  loadStripe: vi.fn(() => Promise.resolve(null)),
}));

vi.mock('../../../utils/i18n', () => ({
  i18n: { t: (key: string) => key },
}));

describe('stripe-express-checkout-element component tests', () => {
  beforeEach(() => {
    vi.spyOn(factoryModule.serviceFactory, 'createStripeService').mockReturnValue({
      state: { loadStripeStatus: 'success', applicationName: 'stripe-pwa-elements' },
      initialize: vi.fn().mockResolvedValue(undefined),
      onChange: vi.fn().mockReturnValue(vi.fn()),
      getStripe: vi.fn(),
      getElements: vi.fn(),
      reset: vi.fn(),
      dispose: vi.fn(),
    } as any);
    vi.spyOn(factoryModule.serviceFactory, 'createExpressCheckoutElementManager').mockReturnValue({
      getState: vi.fn().mockReturnValue({ errorMessage: '', isReady: true }),
      initialize: vi.fn().mockResolvedValue({}),
      update: vi.fn(),
      setError: vi.fn(),
      unmount: vi.fn(),
    } as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('updateProgress marks the element busy while loading', async () => {
    const page = await newSpecPage({
      components: [StripeExpressCheckoutElement],
      html: `<stripe-express-checkout-element></stripe-express-checkout-element>`,
    });
    const wrap = () => page.root.querySelector('.stripe-express-checkout-wrap');

    await page.root.updateProgress('loading');
    await page.waitForChanges();

    expect(wrap().getAttribute('aria-busy')).toBe('true');
    expect(wrap().getAttribute('data-progress')).toBe('loading');

    await page.root.updateProgress('');
    await page.waitForChanges();

    expect(wrap().hasAttribute('aria-busy')).toBe(false);
    expect(wrap().hasAttribute('data-progress')).toBe(false);
  });
});
