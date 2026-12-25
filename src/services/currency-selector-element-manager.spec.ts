import { CurrencySelectorElementManager } from './currency-selector-element-manager';
import { STRIPE_CHECKOUT_NOT_INITIALIZED_MESSAGE } from './stripe-init-guards';
import { FakeCheckout, createFakeCheckoutService } from '../testing/fake-stripe';
import { PollingMutationObserver } from '../testing/polling-mutation-observer';

const newCheckout = () => new FakeCheckout({ clientSecret: 'cs_test_1_secret_1', adaptivePricing: { allowed: true } });

describe('CurrencySelectorElementManager', () => {
  let manager: CurrencySelectorElementManager;
  let checkout: FakeCheckout;
  let replaceCheckout: (next: FakeCheckout) => void;
  let containerElement: HTMLElement;
  let mountPoint: Element;

  beforeEach(() => {
    checkout = newCheckout();
    const fake = createFakeCheckoutService(checkout);

    replaceCheckout = fake.replaceCheckout;
    manager = new CurrencySelectorElementManager(fake.service);
    containerElement = document.createElement('div');
    containerElement.innerHTML = '<div id="currency-selector"></div>';
    mountPoint = containerElement.querySelector('#currency-selector');
  });

  it('starts with an empty state and no element', () => {
    expect(manager.getState().errorMessage).toBe('');
    expect(manager.getState().selectedCurrency).toBeUndefined();
    expect(manager.getElement()).toBeUndefined();
  });

  it('sets the error message', () => {
    manager.setError('Test error message');

    expect(manager.getState().errorMessage).toBe('Test error message');
  });

  describe('initialize', () => {
    it('throws when there is no Checkout', async () => {
      replaceCheckout(undefined);

      await expect(manager.initialize(containerElement)).rejects.toThrow(STRIPE_CHECKOUT_NOT_INITIALIZED_MESSAGE);
    });

    it('shows the element of the Checkout', async () => {
      const element = await manager.initialize(containerElement);

      expect(checkout.elements).toEqual([element]);
      expect(checkout.elements[0].type).toBe('currencySelector');
      expect(checkout.elements[0].container).toBe(mountPoint);
      expect(manager.getElement()).toBe(element);
    });

    it('returns the existing element when it is called again on the same Checkout', async () => {
      const [first, second] = await Promise.all([manager.initialize(containerElement), manager.initialize(containerElement)]);

      expect(second).toBe(first);
      expect(await manager.initialize(containerElement)).toBe(first);
      expect(checkout.shown).toEqual(['currencySelector']);
    });
  });

  describe('selected currency', () => {
    it('is the currency of the session', async () => {
      checkout.currency = 'eur';
      await manager.initialize(containerElement);

      await vi.waitFor(() => expect(manager.getState().selectedCurrency).toBe('eur'));
    });

    it('does not hold back the element while the session loads', async () => {
      vi.spyOn(checkout, 'loadActions').mockReturnValue(new Promise(() => undefined));

      await manager.initialize(containerElement);

      expect(checkout.shown).toEqual(['currencySelector']);
    });

    it('stays unknown when the session cannot be read', async () => {
      vi.spyOn(checkout, 'loadActions').mockResolvedValue({ type: 'error', error: { message: 'expired', code: null } } as never);

      await manager.initialize(containerElement);

      expect(manager.getState().selectedCurrency).toBeUndefined();
    });

    it('reports a change to another currency and clears the error', async () => {
      const changed = vi.fn();

      await manager.initialize(containerElement, changed);
      await vi.waitFor(() => expect(manager.getState().selectedCurrency).toBe('usd'));
      expect(changed).not.toHaveBeenCalled();
      manager.setError('Choose a currency');

      checkout.changeSession({ currency: 'jpy' });

      expect(changed.mock.calls).toEqual([['jpy']]);
      expect(manager.getState().selectedCurrency).toBe('jpy');
      expect(manager.getState().errorMessage).toBe('');
    });

    it('does not report a session change that keeps the currency, and keeps the error', async () => {
      const changed = vi.fn();

      await manager.initialize(containerElement, changed);
      await vi.waitFor(() => expect(manager.getState().selectedCurrency).toBe('usd'));
      manager.setError('Choose a currency');

      checkout.changeSession({ currency: 'usd' });

      expect(changed).not.toHaveBeenCalled();
      expect(manager.getState().errorMessage).toBe('Choose a currency');
    });

    it('does not report the first currency when a session change brings it', async () => {
      const changed = vi.fn();

      vi.spyOn(checkout, 'loadActions').mockReturnValue(new Promise(() => undefined));
      await manager.initialize(containerElement, changed);

      checkout.changeSession({ currency: 'eur' });

      expect(manager.getState().selectedCurrency).toBe('eur');
      expect(changed).not.toHaveBeenCalled();
    });
  });

  describe('when a peer replaces the Checkout', () => {
    it('shows the element of the new Checkout and destroys the old one', async () => {
      await manager.initialize(containerElement);
      const next = newCheckout();

      replaceCheckout(next);
      await vi.waitFor(() => expect(next.shown).toEqual(['currencySelector']));

      expect(next.elements[0].container).toBe(mountPoint);
      expect(checkout.elements[0].destroyed).toBe(true);
      expect(manager.getElement()).toBe(next.elements[0]);
    });

    it('shows only the element of the latest Checkout when it changes before the page is rendered', async () => {
      const next = newCheckout();

      vi.stubGlobal('MutationObserver', PollingMutationObserver);
      mountPoint.remove();
      const first = manager.initialize(containerElement);

      replaceCheckout(next);
      containerElement.appendChild(mountPoint);
      await first;
      await vi.waitFor(() => expect(next.shown).toEqual(['currencySelector']));

      expect(checkout.shown).toEqual([]);
      vi.unstubAllGlobals();
    });

    it('follows the currency of the new Checkout only', async () => {
      const changed = vi.fn();

      await manager.initialize(containerElement, changed);
      await vi.waitFor(() => expect(manager.getState().selectedCurrency).toBe('usd'));
      const next = newCheckout();

      next.currency = 'eur';
      replaceCheckout(next);
      expect(manager.getState().selectedCurrency).toBeUndefined();
      await vi.waitFor(() => expect(manager.getState().selectedCurrency).toBe('eur'));

      checkout.changeSession({ currency: 'gbp' });
      expect(manager.getState().selectedCurrency).toBe('eur');
      expect(changed).not.toHaveBeenCalled();

      next.changeSession({ currency: 'jpy' });
      expect(changed.mock.calls).toEqual([['jpy']]);
    });
  });

  describe('unmount', () => {
    it('does nothing when there is no element', () => {
      expect(() => manager.unmount()).not.toThrow();
    });

    it('removes the element, so that it can be shown again on the same Checkout', async () => {
      await manager.initialize(containerElement);
      manager.unmount();

      expect(manager.getElement()).toBeUndefined();
      expect(checkout.shown).toEqual([]);

      await manager.initialize(containerElement);

      expect(checkout.shown).toEqual(['currencySelector']);
    });

    it('stops following the Checkout and its currency', async () => {
      const changed = vi.fn();

      await manager.initialize(containerElement, changed);
      await vi.waitFor(() => expect(manager.getState().selectedCurrency).toBe('usd'));
      manager.unmount();

      checkout.changeSession({ currency: 'jpy' });
      const next = newCheckout();

      replaceCheckout(next);

      expect(changed).not.toHaveBeenCalled();
      expect(next.elements).toEqual([]);
    });
  });
});
