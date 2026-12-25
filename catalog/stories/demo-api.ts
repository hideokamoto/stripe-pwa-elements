/**
 * Test-mode credentials from the docs site's demo API, so that the stories show real Stripe fields.
 * The published catalog is part of the docs site and calls its own origin; a local catalog calls the published API.
 */
const API_BASE = location.hostname === 'localhost' ? 'https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/api' : '/api';

/** The demo API creates every payment with this amount and accepts `jpy`, among others */
export const DEMO_AMOUNT = 1000;
export const DEMO_CURRENCY = 'jpy';

/** An event whose listener is on the component itself, so that a story can call the component's methods */
export type ElementEvent<T extends HTMLElement> = CustomEvent & { currentTarget: T };

type StoryContext = { viewMode?: string; args: Record<string, unknown>; loaded?: Record<string, unknown> };

async function call(path: string, body?: Record<string, string>): Promise<Record<string, string>> {
  const response = await fetch(`${API_BASE}/${path}`, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  if (!response.ok) {
    throw new Error(`Demo API: ${path} failed (HTTP ${response.status}) ${await response.text()}`);
  }

  return response.json();
}

const cache = new Map<string, Promise<Record<string, string>>>();

function cached(path: string, body?: Record<string, string>) {
  const key = JSON.stringify([path, body]);
  const pending = cache.get(key) ?? call(path, body);

  cache.set(key, pending);
  pending.catch(() => cache.delete(key));

  return pending;
}

/** A docs page draws every story of the component at once, so they share one payment there. A story on its own gets a new one. */
const createOnce = (viewMode: string | undefined, path: string, body: Record<string, string>) => (viewMode === 'docs' ? cached(path, body) : call(path, body));

/** Loads the publishable key, and passes it to the component as an arg (see `withCredentials`) */
export const publishableKeyLoader = async () => {
  const { publishableKey } = await cached('config');

  return { credentials: { publishableKey } };
};

/** Like `publishableKeyLoader`, with a new PaymentIntent. `prop` is the component's prop for the client secret. */
export const paymentIntentLoader =
  (prop: 'intentClientSecret' | 'clientSecret' = 'intentClientSecret') =>
  async ({ viewMode }: StoryContext) => {
    const [{ publishableKey }, { clientSecret }] = await Promise.all([cached('config'), createOnce(viewMode, 'create-payment-intent', { currency: DEMO_CURRENCY })]);

    return { credentials: { publishableKey, [prop]: clientSecret } };
  };

/** Like `publishableKeyLoader`, with a new Checkout Session */
export const checkoutSessionLoader =
  (currency = DEMO_CURRENCY) =>
  async ({ viewMode }: StoryContext) => {
    const [{ publishableKey }, { clientSecret }] = await Promise.all([cached('config'), createOnce(viewMode, 'create-checkout-session', { currency, uiMode: 'elements' })]);

    return { credentials: { publishableKey, checkoutSessionClientSecret: clientSecret } };
  };

/** Decorator: sets the loaded credentials on the component. They stay out of the Controls panel and the URL. */
export const withCredentials = (story: (update: { args: Record<string, unknown> }) => unknown, { args, loaded }: StoryContext) =>
  story({ args: { ...args, ...(loaded?.['credentials'] as Record<string, string> | undefined) } });
