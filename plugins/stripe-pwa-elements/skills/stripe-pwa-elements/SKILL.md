---
name: stripe-pwa-elements
description: >-
  Use when integrating Stripe payments into a web app with the
  `stripe-pwa-elements` library — i.e. when the user mentions stripe-pwa-elements
  or uses its custom element tags (<stripe-card-element>, <stripe-payment-element>,
  <stripe-express-checkout-element>, <stripe-address-element>,
  <stripe-link-authentication-element>, <stripe-currency-selector>, <stripe-modal>,
  <stripe-card-element-modal>, <stripe-payment-sheet>). Covers install,
  choosing the right component, wiring the publishable key + intent/checkout client
  secret, lazy-load timing, and the submit/confirm flow. Works for plain HTML/JS,
  React, Vue, Angular, and Svelte.
license: MIT
---

# Integrating stripe-pwa-elements

`stripe-pwa-elements` is a framework-agnostic Web Component library (built with
Stencil) that wraps Stripe Elements. It works in plain HTML, React, Vue, Angular,
and Svelte. This skill helps you pick the right component and wire it up correctly.

## Prerequisites

- A Stripe account. Develop against a sandbox: its keys start with `pk_test_`
  (publishable), `sk_test_` (secret) and `rk_test_` (restricted).
- A backend you control that creates the PaymentIntent / SetupIntent / Checkout
  Session with a secret or restricted key and hands the client secret to the page.
  The components only run in the browser; they never create these objects.
- `@stripe/stripe-js` is a regular dependency of `stripe-pwa-elements`, so installing
  the package installs it too. Do not add a second copy by hand.
- Optional: the [Stripe CLI](https://docs.stripe.com/stripe-cli) for creating test
  client secrets from a terminal.

## Safety rules

These steps change a real Stripe account, so treat them as external side effects:
creating objects (PaymentIntents, Customers, Checkout Sessions) with the Stripe CLI
or API, registering payment method domains, and changing Dashboard settings.

1. **Check before you run.** The Stripe CLI has no dry-run flag. Show the user the
   exact command first, and use read-only commands (`--help`, `list`, `retrieve`) to
   check the target account and parameters.
2. **Run only after the user approves.** Do not run a command that creates or changes
   anything until the user has seen it and said yes.
3. **Stay in the sandbox.** Stripe CLI resource commands make live requests only when
   given `--live`. Never add `--live`, and never use a `pk_live_` / `sk_live_` /
   `rk_live_` key, unless the user explicitly asks for live mode.
4. **Keep keys out of code.** Only the publishable key may appear in front-end code.
   Never write secret or restricted keys into client code or commit them.

## Stripe-side constraints

From the Stripe docs ([API keys](https://docs.stripe.com/keys),
[Express Checkout Element](https://docs.stripe.com/elements/express-checkout-element)):

- Only publishable keys are safe to expose outside your backend. For the server,
  Stripe recommends restricted keys with only the permissions the integration needs
  over unrestricted secret keys.
- Sandbox and live mode each have their own keys, and objects made in one mode are not
  accessible in the other. The publishable key and the client secret must come from
  the same mode.
- Wallets in `<stripe-express-checkout-element>` (Apple Pay, Google Pay, Link, …) need
  the domain [registered](https://docs.stripe.com/payments/payment-methods/pmd-registration)
  in both the sandbox and live mode, and some payment methods must be activated in the
  Dashboard before they appear.
- Inside an iframe, the iframe's origin must match the top-level page's origin for
  Express Checkout (Safari 17+ also works with `allow="payment"`).

## Install

```bash
npm install stripe-pwa-elements
```

With a bundler (Vite, webpack, …), import each component you use from the
custom-elements build. Importing it registers the tag:

```js
import 'stripe-pwa-elements/dist/components/stripe-payment-element';
```

Or load directly from a CDN (no build step):

```html
<script type="module" src="https://unpkg.com/stripe-pwa-elements/dist/stripe-elements/stripe-elements.esm.js"></script>
```

## Choose the right component

| You want to…                                                        | Use this tag                          |
| ------------------------------------------------------------------- | ------------------------------------- |
| One unified form for cards, wallets & local methods (**recommended**) | `<stripe-payment-element>`            |
| One-click Apple Pay / Google Pay / Link / PayPal                    | `<stripe-express-checkout-element>`   |
| Classic split card fields (number / expiry / CVC)                   | `<stripe-card-element>`               |
| Card fields presented inside a built-in modal                       | `<stripe-card-element-modal>`         |
| Collect a billing/shipping address                                  | `<stripe-address-element>`            |
| Collect email + offer Stripe Link                                   | `<stripe-link-authentication-element>`|
| Let the buyer choose a currency (Adaptive Pricing)                  | `<stripe-currency-selector>`          |
| Payment Element in a modal (Capacitor PaymentSheet–style)             | `<stripe-payment-sheet>`              |
| A reusable modal wrapper around any of the above                    | `<stripe-modal>`                      |

When unsure, prefer `<stripe-payment-element>` — it adapts to the buyer's location
and the payment methods enabled in the Stripe Dashboard.

## Deprecated components

Do **not** recommend `stripe-payment-request-button` for new integrations. Use `<stripe-express-checkout-element>` for Stripe-rendered wallet buttons.
On Stripe.js 10, the legacy component uses `PaymentRequest.show()` with a plain Pay button or a caller-supplied user action.
Migration guide: https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/guides/migrate-payment-request-button-to-express-checkout/

## Golden-path rules (always follow these)

1. **Secrets come from the server.** Create the PaymentIntent / SetupIntent /
   Checkout Session on your backend with your **secret** key, and pass only the
   *publishable* key (`pk_test_…` / `pk_live_…`) and the resulting *client secret*
   to the browser. Never put a secret key (`sk_…` / `rk_…`) in client code.

2. **Set the publishable key plus the correct secret prop** for the component:
   - `<stripe-payment-element>`, `<stripe-card-element>`, `<stripe-card-element-modal>` → `intent-client-secret` (`pi_…_secret_…` or `seti_…_secret_…`)
   - `<stripe-payment-element>` in Checkout Session mode → `checkout-session-client-secret` (or the `initStripeWithCheckoutSession()` method)
   - `<stripe-express-checkout-element>` → `client-secret` (alias: `intent-client-secret`)
   - `<stripe-currency-selector>` → `client-secret` (alias: `checkout-session-client-secret`, Checkout Session). Give it the same secret and `elements-group` as the `<stripe-payment-element>`, or the payment form does not follow the chosen currency
   - `<stripe-address-element>` / `<stripe-link-authentication-element>` → publishable key only. With the same `elements-group` as a `<stripe-payment-element>` that has an `intent-client-secret`, Link also fills in that form. It does not in Checkout Session mode, where the email field stands on its own. In Checkout Session mode with the same `elements-group`, the address form belongs to the session, which decides the countries and default values: `default-country` and `allowedCountries` have no effect there

3. **Wait for the element before scripting it.** Components lazy-load Stripe.js, so
   guard with `await customElements.whenDefined('<tag>')` and/or listen for the
   `stripeLoaded` event before calling any method.

4. **Verify before opening a PR.** In this repository run `pnpm run verify:agent`
   (lint, types, unit + component tests, build). Use `pnpm run verify:agent -- --quick`
   for a shorter loop; `--quick` cannot be combined with `--stripe-e2e`. Optional
   real-browser check: `pnpm run verify:agent -- --stripe-e2e`. Maps: repo root
   `AGENTS.md` and the docs
   [verification map](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/guides/agent-verification-map/).

5. **Attributes are kebab-case; events are camelCase `CustomEvent`s.** A prop like
   `intentClientSecret` is the HTML attribute `intent-client-secret`. Read event
   payloads from `event.detail`. In React attach listeners with `addEventListener`
   on a `ref` (`onFormSubmit` does not fire); in Vue use `@formSubmit`.

6. **Default vs. manual submit.** By default the form components confirm the payment
   for you and emit the result on `defaultFormSubmitResult` (or `defaultConfirmResult`
   for express checkout). To run your own logic instead, set
   `should-use-default-form-submit-action="false"` (express checkout:
   `should-use-default-confirm-action="false"`) and handle the `formSubmit` /
   `confirm` event yourself.

7. **Use test mode while developing** (`pk_test_…`). Generate a client secret fast
   with the Stripe CLI, e.g.
   `stripe payment_intents create --amount=1099 --currency=usd | jq -r .client_secret`.

## Shared API (most components)

- `initStripe(publishableKey, { stripeAccount? })` — load Stripe.js & mount.
- `updateProgress('' | 'loading' | 'success' | 'failure')` — drive the button state.
- `setErrorMessage(message)` — show an inline error.
- `stripeLoaded` event — fires with `{ stripe }` once Stripe.js is ready.
- `stripeLoadFailed` event — fires when Stripe.js fails to load (all Stripe-backed elements except
  `<stripe-payment-sheet>`, which uses `paymentSheetFailedToLoad`). The `stripeLoadFailed` detail is the load error.

`applicationName` and `stripe-account` (Connect) props are available on every
Stripe-backed component. i18n (English, Japanese, Portuguese, Brazilian Portuguese) is auto-detected from
the browser (`pt` falls back to `pt-BR`, then English).

When multiple Stripe-backed components on one page must share a single Stripe.js
Elements group (for example address plus payment), set the same `elements-group` on
`<stripe-payment-element>`, `<stripe-address-element>`,
`<stripe-link-authentication-element>`, `<stripe-card-element>`,
`<stripe-express-checkout-element>`, and `<stripe-currency-selector>`. A peer that calls `initStripe` without a client secret does not leave Checkout Session mode on that shared service. Passing a different client secret does. On `<stripe-payment-element>` and `<stripe-express-checkout-element>`, optional
`return-url` overrides the return URL used by default PaymentIntent / SetupIntent
confirm (otherwise the current page URL is used). Pair it with a return page that reads
`redirect_status` and `payment_intent` query params (see repo `example/return.html`).

## Exact props, events and methods

Do not guess attribute or event names. Look them up in the generated API, which always
matches the code:

- In the project: `node_modules/stripe-pwa-elements/dist/types/components.d.ts`
  (matches the installed version; each prop and event has its doc comment).
- Online: the component pages at https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/components/

## Recipes

Copy-paste starting points. Replace the placeholder values.

### 1. Payment Element — default submit (let the library confirm)

Simplest path. The component calls `stripe.confirmPayment()` and emits the result.

```html
<stripe-payment-element
  publishable-key="pk_test_xxxxx"
  intent-client-secret="pi_xxxxx_secret_xxxxx"
></stripe-payment-element>

<script>
  customElements.whenDefined('stripe-payment-element').then(() => {
    const el = document.querySelector('stripe-payment-element');
    el.addEventListener('defaultFormSubmitResult', ({ detail }) => {
      if (detail instanceof Error || detail.error) {
        console.error('Payment failed', detail);
      } else {
        console.log('Payment succeeded', detail);
      }
    });
  });
</script>
```

To save a card instead of charging, set `intent-type="setup"` and pass a SetupIntent
client secret (`seti_…_secret_…`).

### 2. Payment Element — manual submit (your own confirm logic)

Set `should-use-default-form-submit-action="false"` and handle `formSubmit`.

```html
<stripe-payment-element
  publishable-key="pk_test_xxxxx"
  intent-client-secret="pi_xxxxx_secret_xxxxx"
  should-use-default-form-submit-action="false"
></stripe-payment-element>

<script>
  customElements.whenDefined('stripe-payment-element').then(() => {
    const el = document.querySelector('stripe-payment-element');
    el.addEventListener('formSubmit', async ({ detail: { stripe, elements } }) => {
      const result = await stripe.confirmPayment({
        elements,
        confirmParams: { return_url: 'https://example.com/order/complete' },
        redirect: 'if_required',
      });
      if (result.error) {
        el.setErrorMessage(result.error.message);
        el.updateProgress('failure');
      } else {
        el.updateProgress('success');
      }
    });
  });
</script>
```

### 3. Payment Element — Checkout Session mode

Use a Checkout Session client secret (`cs_…_secret_…`) via the dedicated method.

```js
const el = document.querySelector('stripe-payment-element');
await customElements.whenDefined('stripe-payment-element');
await el.initStripeWithCheckoutSession('pk_test_xxxxx', 'cs_xxxxx_secret_xxxxx');

el.addEventListener('checkoutSessionConfirmResult', ({ detail }) => {
  if (detail instanceof Error) {
    el.setErrorMessage(detail.message);
    el.updateProgress('failure');
  } else if (detail.type === 'error') {
    el.setErrorMessage(detail.error.message);
    el.updateProgress('failure');
  } else {
    el.updateProgress('success');
  }
});
```

You can also set the `checkout-session-client-secret` attribute declaratively
instead of calling the method.

Related attributes (Checkout Session mode only):

- `checkout-session-return-url` — redirect target used when the Session was created
  WITHOUT `return_url` (defaults to the current page; a Session created WITH
  `return_url` redirects there automatically)
- `checkout-session-email` — required when the Session has no `customer_email`/`customer`
- `checkoutSessionDefaultValues` (JS property only) — prefill email/address, same shape as
  `defaultValues` of `stripe.initCheckoutElementsSdk`

### 4. Express Checkout (Apple Pay / Google Pay / Link)

```js
const el = document.createElement('stripe-express-checkout-element');
el.setAttribute('publishable-key', 'pk_test_xxxxx');
el.setAttribute('client-secret', 'pi_xxxxx_secret_xxxxx');
el.setAttribute('amount', '1099');
el.setAttribute('currency', 'usd');
el.setAttribute('button-height', '48px');
document.getElementById('container').appendChild(el);

await customElements.whenDefined('stripe-express-checkout-element');

el.addEventListener('defaultConfirmResult', ({ detail }) => {
  if (detail instanceof Error || detail.error) {
    el.setErrorMessage(detail.error ? detail.error.message : detail.message);
    el.updateProgress('failure');
  } else {
    el.updateProgress('success');
  }
});

await el.initStripe('pk_test_xxxxx');
```

Buttons only appear when the browser/device supports the wallet. For custom
handling set `should-use-default-confirm-action="false"` and handle `confirm`.
On click the component calls `detail.resolve()` so the wallet sheet opens. To pass
resolve options (for example `lineItems`), call `event.preventDefault()` in an
`expressCheckoutClick` listener and call `detail.resolve(options)` within 1 second.

### 5. Card Element inside a modal (manual flow)

```html
<stripe-modal open="true">
  <stripe-card-element
    publishable-key="pk_test_xxxxx"
    intent-client-secret="pi_xxxxx_secret_xxxxx"
    should-use-default-form-submit-action="false"
  ></stripe-card-element>
</stripe-modal>

<script>
  customElements.whenDefined('stripe-card-element').then(() => {
    const el = document.querySelector('stripe-card-element');
    el.addEventListener('formSubmit', async ({ detail }) => {
      const { stripe, cardNumberElement } = detail;
      const result = await stripe.createPaymentMethod({
        type: 'card',
        card: cardNumberElement,
      });
      if (result.error) {
        el.setErrorMessage(result.error.message);
        el.updateProgress('failure');
      } else {
        el.updateProgress('success');
      }
    });
  });
</script>
```

### 6. Address Element

```js
const el = document.querySelector('stripe-address-element');
await customElements.whenDefined('stripe-address-element');
el.addEventListener('formSubmit', ({ detail: { address } }) => {
  console.log(address.value, address.complete);
  el.updateProgress('success');
});
const { value, complete } = await el.getValue();
```

### 7. Payment Sheet (modal Payment Element)

```js
const sheet = document.createElement('stripe-payment-sheet');
sheet.publishableKey = 'pk_test_xxxxx';
sheet.intentClientSecret = 'pi_xxxxx_secret_xxxxx';
document.body.appendChild(sheet);

await customElements.whenDefined('stripe-payment-sheet');
const { paymentResult } = await sheet.present();
```

Use `checkoutSessionClientSecret` for Checkout Session mode. Set the `options` property for billing/shipping and `returnURL` when redirects apply.

### 8. Link Authentication Element

```js
const el = document.querySelector('stripe-link-authentication-element');
await customElements.whenDefined('stripe-link-authentication-element');
el.addEventListener('linkAuthenticationChange', ({ detail: { email } }) => {
  console.log('email', email);
});
const email = await el.getEmail();
```

---

### Framework notes

- **React**: import the component from `stripe-pwa-elements/dist/components/<tag>`
  (the lazy `loader` fails under Vite). Add JSX typings once:

```ts
import type { JSX as StripeElementsJSX } from 'stripe-pwa-elements/dist/types/components';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements extends StripeElementsJSX.IntrinsicElements {}
  }
}
```

  Attach event listeners with `addEventListener` on a `ref`: React 18 ignores custom element event
  props, and React 19 takes the text after `on` as the event name, so `onFormSubmit` waits for
  `FormSubmit` and never fires. Set array/object props (like `allowedCountries`) via the same `ref`
  since they aren't attributes. Docs: https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/guides/react-typescript/
- **Vue**: import from `dist/components/<tag>`; use `@formSubmit="handler"`; set
  `isCustomElement: (tag) => tag.startsWith('stripe-')` in the Vue compiler options.
- **Angular**: add `CUSTOM_ELEMENTS_SCHEMA`; bind with `(formSubmit)="handler($event)"`.
- **Plain HTML**: load the unpkg script tag and use `customElements.whenDefined`.

### Server side (create the secret)

Never expose your secret key in the browser. Create the intent server-side:

```js
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

async function createIntent() {
  const intent = await stripe.paymentIntents.create({
    amount: 1099,
    currency: 'usd',
    automatic_payment_methods: { enabled: true },
  });
  return intent.client_secret;
}
```

For quick local testing, generate one with the Stripe CLI:

```bash
stripe payment_intents create --amount=1099 --currency=usd | jq -r .client_secret
```

## Verification (library changes)

Follow golden-path rule 4 (`pnpm run verify:agent`). After a successful build, you may also run `pnpm run example:copy && pnpm run check:example-smoke`, then open the page named in `example/FEATURE_MAP.md` via `pnpm run example:serve` and attach a screenshot to the pull request. Do not add new demos using deprecated `<stripe-payment-request-button>`.
