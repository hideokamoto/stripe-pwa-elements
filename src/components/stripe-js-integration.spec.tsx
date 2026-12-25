import { newSpecPage } from '@stencil/core/testing';
import { loadStripe } from '@stripe/stripe-js';
import './stripe-address-element/stripe-address-element';
import './stripe-card-element/stripe-card-element';
import './stripe-currency-selector/stripe-currency-selector';
import './stripe-express-checkout-element/stripe-express-checkout-element';
import './stripe-link-authentication-element/stripe-link-authentication-element';
import './stripe-payment-element/stripe-payment-element';
import './stripe-payment-sheet/stripe-payment-sheet';
import { serviceFactory } from '../services/factory';
import { createFakeStripe, integrationError } from '../testing/fake-stripe';
import { PollingMutationObserver } from '../testing/polling-mutation-observer';

vi.mock('@stripe/stripe-js', () => ({ loadStripe: vi.fn() }));

const SECRET = 'cs_test_a1_secret_b2';

describe('components on Stripe.js', () => {
  let fake: ReturnType<typeof createFakeStripe>;
  let group: string;
  let groupCount = 0;

  const settle = async (page: Awaited<ReturnType<typeof newSpecPage>>) => {
    for (let i = 0; i < 10; i++) {
      await new Promise(resolve => setTimeout(resolve, 0));
      await page.waitForChanges();
    }
  };

  const open = async (html: string) => {
    const page = await newSpecPage({ components: [], html });

    await settle(page);

    return page;
  };

  const shown = () => [...fake.groups, ...fake.checkouts].flatMap(source => source.shown);

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('MutationObserver', PollingMutationObserver);
    fake = createFakeStripe();
    vi.mocked(loadStripe).mockReset();
    vi.mocked(loadStripe).mockImplementation(async () => fake.stripe as any);
    group = `group-${++groupCount}`;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('currency selector', () => {
    const selector = () => `<stripe-currency-selector publishable-key="pk_test_xxx" client-secret="${SECRET}" elements-group="${group}"></stripe-currency-selector>`;
    const payment = () => `<stripe-payment-element publishable-key="pk_test_xxx" checkout-session-client-secret="${SECRET}" elements-group="${group}"></stripe-payment-element>`;

    it('shows the element of its Checkout Session', async () => {
      const page = await open(`<div>${selector()}</div>`);

      const [element] = fake.checkouts[0].elements;

      expect(element.type).toBe('currencySelector');
      expect(element.container).toBe(page.doc.querySelector('stripe-currency-selector #currency-selector'));
    });

    it.each([
      ['before', () => selector() + payment()],
      ['after', () => payment() + selector()],
    ])('is on the same Checkout as the payment element when it stands %s it', async (_position, html) => {
      await open(`<div>${html()}</div>`);

      const current = fake.checkouts[fake.checkouts.length - 1];

      expect([...current.shown].sort()).toEqual(['currencySelector', 'payment']);
    });

    it('moves the payment element to its Checkout when it arrives later, so that the form can still be paid', async () => {
      const page = await open(`<div>${payment()}</div>`);
      const paymentElement = page.doc.querySelector('stripe-payment-element');
      const confirmed = vi.fn();

      paymentElement.addEventListener('checkoutSessionConfirmResult', (event: CustomEvent) => confirmed(event.detail));
      expect(fake.checkouts.map(({ shown }) => shown)).toEqual([['payment']]);

      const late = page.doc.createElement('stripe-currency-selector');

      late.setAttribute('publishable-key', 'pk_test_xxx');
      late.setAttribute('client-secret', SECRET);
      late.setAttribute('elements-group', group);
      paymentElement.parentElement.appendChild(late);
      await settle(page);

      expect(fake.checkouts[0].shown).toEqual([]);
      expect([...fake.checkouts[1].shown].sort()).toEqual(['currencySelector', 'payment']);

      paymentElement.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
      await settle(page);

      expect(confirmed).toHaveBeenCalledWith(expect.objectContaining({ type: 'success' }));
    });

    it.each([
      ['before', () => selector() + payment()],
      ['after', () => payment() + selector()],
    ])('stays with the payment element when that one initializes the session again and it stands %s it', async (_position, html) => {
      const page = await open(`<div>${html()}</div>`);

      await page.doc.querySelector('stripe-payment-element').initStripeWithCheckoutSession('pk_test_xxx', SECRET, { elementsOptions: { loader: 'never' } });
      await settle(page);

      const shown = fake.checkouts.map(checkout => [...checkout.shown].sort());

      expect(shown[shown.length - 1]).toEqual(['currencySelector', 'payment']);
      expect(shown.slice(0, -1).flat()).toEqual([]);
    });

    it('waits for the client secret and starts with the key and account given to initStripe', async () => {
      const page = await open('<stripe-currency-selector></stripe-currency-selector>');

      await page.root.initStripe('pk_test_method', { stripeAccount: 'acct_A' });
      await settle(page);
      expect(loadStripe).not.toHaveBeenCalled();

      page.root.setAttribute('client-secret', SECRET);
      await settle(page);

      expect(loadStripe).toHaveBeenCalledWith('pk_test_method', { stripeAccount: 'acct_A' });
      expect(fake.checkouts[0].shown).toEqual(['currencySelector']);
    });

    it('reports the currency the customer picks', async () => {
      const page = await open(`<div>${selector()}</div>`);
      const element = page.doc.querySelector('stripe-currency-selector');
      const changed = vi.fn();

      element.addEventListener('currencyChange', (event: CustomEvent) => changed(event.detail));
      expect(await element.getSelectedCurrency()).toBe('usd');

      fake.checkouts[0].changeSession({ currency: 'jpy' });

      expect(await element.getSelectedCurrency()).toBe('jpy');
      expect(changed.mock.calls).toEqual([[{ currency: 'jpy' }]]);
    });
  });

  it('shows the link authentication element with only a publishable key', async () => {
    const page = await open('<stripe-link-authentication-element publishable-key="pk_test_xxx"></stripe-link-authentication-element>');
    const shown = fake.groups.flatMap(({ elements }) => elements).filter(({ container }) => container != null);

    expect(shown.map(({ type }) => type)).toEqual(['linkAuthentication']);
    expect(shown[0].container).toBe(page.root.querySelector('#link-authentication-element'));
  });

  it('shows the link authentication element next to a payment element on a Checkout Session', async () => {
    await open(`<div>
      <stripe-payment-element publishable-key="pk_test_xxx" checkout-session-client-secret="${SECRET}" elements-group="${group}"></stripe-payment-element>
      <stripe-link-authentication-element publishable-key="pk_test_xxx" elements-group="${group}"></stripe-link-authentication-element>
    </div>`);

    expect(fake.checkouts[0].shown).toEqual(['payment']);
    expect(fake.groups.flatMap(({ shown }) => shown)).toEqual(['linkAuthentication']);
  });

  it('shows the payment sheet of a new Checkout Session with the new options', async () => {
    const page = await open('<stripe-payment-sheet publishable-key="pk_test_xxx"></stripe-payment-sheet>');

    page.root.options = { paymentMethodLayout: 'horizontal' };
    page.root.checkoutSessionClientSecret = SECRET;
    await settle(page);
    page.root.options = { paymentMethodLayout: 'vertical' };
    page.root.checkoutSessionClientSecret = 'cs_test_a2_secret_b3';
    await settle(page);

    const current = fake.checkouts[fake.checkouts.length - 1];

    expect(current.options.clientSecret).toBe('cs_test_a2_secret_b3');
    expect(current.shown).toEqual(['payment']);
    expect(current.elements[0].options).toEqual({ layout: 'accordion' });
  });

  it('drops an option of the payment sheet that was removed for the same Checkout Session', async () => {
    const page = await open('<stripe-payment-sheet publishable-key="pk_test_xxx"></stripe-payment-sheet>');

    page.root.options = { style: 'alwaysDark', defaultBillingDetails: { email: 'jenny@example.com' } };
    page.root.checkoutSessionClientSecret = SECRET;
    await settle(page);
    page.root.options = {};
    await settle(page);

    const [first, last] = fake.checkouts.slice(-2).map(({ options }) => options);

    expect(first).toEqual(expect.objectContaining({ elementsOptions: { appearance: { theme: 'night' } }, defaultValues: { email: 'jenny@example.com' } }));
    expect(last.elementsOptions?.appearance).toBeUndefined();
    expect(last.defaultValues?.email).toBeUndefined();
  });

  describe('setup mistakes', () => {
    it.each([
      ['stripe-payment-element', 'intent-client-secret', 'pi_1_secret_1', 'payment'],
      ['stripe-payment-element', 'checkout-session-client-secret', SECRET, 'payment'],
      ['stripe-express-checkout-element', 'client-secret', 'pi_1_secret_1', 'expressCheckout'],
      ['stripe-currency-selector', 'client-secret', SECRET, 'currencySelector'],
    ])('%s with a malformed %s stops after one attempt and starts when the value is corrected', async (tag, attribute, corrected, type) => {
      const page = await open(`<${tag} publishable-key="pk_test_xxx" ${attribute}="malformed"></${tag}>`);

      expect(loadStripe).toHaveBeenCalledTimes(1);
      expect(page.root.textContent).toContain('Failed to load Stripe');

      page.root.setAttribute(attribute, corrected);
      await settle(page);

      expect(loadStripe).toHaveBeenCalledTimes(2);
      expect(shown()).toEqual([type]);
    });

    it.each([
      ['stripe-express-checkout-element', 'currency', { amount: 1000, currency: 'malformed' }, { currency: 'usd' }, 'expressCheckout'],
      ['stripe-payment-element', 'appearance', { intentClientSecret: 'pi_1_secret_1', appearance: 'malformed' }, { appearance: { theme: 'night' } }, 'payment'],
      [
        'stripe-payment-element',
        'checkoutSessionDefaultValues',
        { checkoutSessionClientSecret: SECRET, checkoutSessionDefaultValues: 'malformed' },
        { checkoutSessionDefaultValues: undefined },
        'payment',
      ],
    ])('%s with a malformed %s stops after one attempt and starts when the value is corrected', async (tag, _prop, malformed, corrected, type) => {
      const page = await open(`<${tag}></${tag}>`);

      Object.assign(page.root, malformed, { publishableKey: 'pk_test_xxx' });
      await settle(page);
      expect(loadStripe).toHaveBeenCalledTimes(1);

      Object.assign(page.root, corrected);
      await settle(page);

      expect(shown()).toEqual([type]);
    });

    it('starts again when the value is corrected before Stripe.js rejects it', async () => {
      let finishLoading: (stripe: any) => void;

      vi.mocked(loadStripe).mockReturnValueOnce(new Promise(resolve => (finishLoading = resolve)));

      const page = await open('<stripe-express-checkout-element publishable-key="pk_test_xxx" amount="1000" currency="malformed"></stripe-express-checkout-element>');

      page.root.setAttribute('currency', 'usd');
      await settle(page);
      finishLoading(fake.stripe);
      await settle(page);

      expect(shown()).toEqual(['expressCheckout']);
    });

    it.each([
      ['stripe-card-element', ['cardNumber', 'cardExpiry', 'cardCvc']],
      ['stripe-address-element', ['address']],
      ['stripe-link-authentication-element', ['linkAuthentication']],
    ])('%s with a secret key stops after one attempt and starts once when the key is corrected', async (tag, types) => {
      vi.mocked(loadStripe).mockImplementation(async key => {
        if (key.startsWith('sk_')) {
          throw integrationError('You should not use your secret key with Stripe.js.');
        }

        return fake.stripe as any;
      });

      const page = await open(`<${tag} publishable-key="sk_test_xxx"></${tag}>`);
      const loaded = vi.fn();

      page.root.addEventListener('stripeLoaded', loaded);
      expect(loadStripe).toHaveBeenCalledTimes(1);

      page.root.setAttribute('publishable-key', 'pk_test_xxx');
      await settle(page);

      expect(shown()).toEqual(types);
      expect(loaded).toHaveBeenCalledTimes(1);
    });
  });

  describe('address element on a Checkout Session', () => {
    const address = (attributes = '') => `<stripe-address-element publishable-key="pk_test_xxx" elements-group="${group}" ${attributes}></stripe-address-element>`;
    const payment = () => `<stripe-payment-element publishable-key="pk_test_xxx" checkout-session-client-secret="${SECRET}" elements-group="${group}"></stripe-payment-element>`;

    it.each([
      ['before', () => address() + payment()],
      ['after', () => payment() + address()],
    ])('is shown when it stands %s the payment element', async (_position, html) => {
      await open(`<div>${html()}</div>`);

      expect(shown().sort()).toEqual(['billingAddress', 'payment']);
    });

    it('collects the shipping address, and leaves out the options that a Checkout Session decides', async () => {
      await open(`<div>${payment()}${address('mode="shipping" default-country="JP"')}</div>`);

      expect(shown().sort()).toEqual(['payment', 'shippingAddress']);
    });

    it('moves to the Checkout Session when the payment element arrives later', async () => {
      const page = await open(`<div>${address()}</div>`);

      expect(shown()).toEqual(['address']);

      const late = page.doc.createElement('stripe-payment-element');

      late.setAttribute('publishable-key', 'pk_test_xxx');
      late.setAttribute('checkout-session-client-secret', SECRET);
      late.setAttribute('elements-group', group);
      page.doc.querySelector('div').appendChild(late);
      await settle(page);

      expect(shown().sort()).toEqual(['billingAddress', 'payment']);
    });
  });

  it('moves the address element back when the payment element leaves the Checkout Session', async () => {
    const page = await open(
      `<div><stripe-payment-element publishable-key="pk_test_xxx" checkout-session-client-secret="${SECRET}" elements-group="${group}"></stripe-payment-element><stripe-address-element publishable-key="pk_test_xxx" elements-group="${group}"></stripe-address-element></div>`,
    );
    const payment = page.doc.querySelector('stripe-payment-element');

    payment.checkoutSessionClientSecret = undefined;
    payment.intentClientSecret = 'pi_1_secret_1';
    await settle(page);

    const current = fake.groups[fake.groups.length - 1];

    expect([...current.shown].sort()).toEqual(['address', 'payment']);
  });

  it.each([
    ['defaultCountry', 'JP'],
    ['allowedCountries', ['JP', 'US']],
  ])('shows the address element again when %s changes', async (prop, value) => {
    const page = await open('<stripe-address-element publishable-key="pk_test_xxx"></stripe-address-element>');

    page.root[prop] = value;
    await settle(page);

    const current = fake.groups.flatMap(({ elements }) => elements).filter(({ container }) => container != null);

    expect(current).toHaveLength(1);
    expect(JSON.stringify(current[0].options)).toContain('JP');
  });

  describe('moved to another place in the page', () => {
    const cases: Array<[string, string, string[]]> = [
      ['stripe-card-element', '', ['cardNumber', 'cardExpiry', 'cardCvc']],
      ['stripe-address-element', '', ['address']],
      ['stripe-link-authentication-element', '', ['linkAuthentication']],
      ['stripe-express-checkout-element', 'client-secret="pi_1_secret_1"', ['expressCheckout']],
      ['stripe-payment-element', 'intent-client-secret="pi_1_secret_1"', ['payment']],
      ['stripe-payment-element', `checkout-session-client-secret="${SECRET}"`, ['payment']],
      ['stripe-currency-selector', `client-secret="${SECRET}"`, ['currencySelector']],
      ['stripe-payment-sheet', 'intent-client-secret="pi_1_secret_1"', ['payment']],
    ];

    it.each(cases)('%s %s is shown again', async (tag, attributes, types) => {
      const page = await open(`<div><${tag} publishable-key="pk_test_xxx" ${attributes}></${tag}><section></section></div>`);

      expect(shown()).toEqual(types);
      page.doc.querySelector('section').appendChild(page.doc.querySelector(tag));
      await settle(page);

      expect(shown()).toEqual(types);
    });

    it.each(cases)('%s %s waits for the page when Stripe.js loads while it is away', async (tag, attributes, types) => {
      const page = await open(`<div><${tag} publishable-key="pk_test_xxx" ${attributes} elements-group="${group}"></${tag}></div>`);
      const element = page.doc.querySelector(tag);
      const parent = page.doc.querySelector('div');
      const { state } = serviceFactory.createStripeService(group);

      element.remove();
      state.loadStripeStatus = 'loading';
      parent.appendChild(element);
      element.remove();
      state.loadStripeStatus = 'success';
      await settle(page);

      expect(shown()).toEqual([]);

      parent.appendChild(element);
      await settle(page);

      expect(shown()).toEqual(types);
    });

    it('is shown again when it was started with initStripe()', async () => {
      const page = await open('<div><stripe-address-element></stripe-address-element><section></section></div>');
      const element = page.doc.querySelector('stripe-address-element');

      await element.initStripe('pk_test_xxx');
      await settle(page);
      page.doc.querySelector('section').appendChild(element);
      await settle(page);

      expect(shown()).toEqual(['address']);
    });
  });

  it('tries again after a pause when Stripe.js could not be reached, and shows one element', async () => {
    vi.mocked(loadStripe).mockRejectedValueOnce(new Error('Failed to load Stripe.js'));

    const page = await open('<stripe-link-authentication-element publishable-key="pk_test_xxx"></stripe-link-authentication-element>');

    expect(loadStripe).toHaveBeenCalledTimes(1);
    expect(page.root.textContent).toContain('Failed to load Stripe');

    await new Promise(resolve => setTimeout(resolve, 1000));
    await settle(page);

    expect(loadStripe).toHaveBeenCalledTimes(2);
    expect(shown()).toEqual(['linkAuthentication']);
  });
});
