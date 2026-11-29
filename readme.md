[![npm version](https://img.shields.io/npm/v/stripe-pwa-elements.svg)](https://www.npmjs.com/package/stripe-pwa-elements)
[![CircleCI](https://circleci.com/gh/hideokamoto/stripe-pwa-elements/tree/main.svg?style=svg)](https://circleci.com/gh/hideokamoto/stripe-pwa-elements/tree/main)
[![license](https://img.shields.io/npm/l/stripe-pwa-elements.svg)](https://github.com/hideokamoto/stripe-pwa-elements/blob/main/LICENSE)
[![npm downloads](https://img.shields.io/npm/dm/stripe-pwa-elements.svg)](https://www.npmjs.com/package/stripe-pwa-elements)
![Built With Stencil](https://img.shields.io/badge/-Built%20With%20Stencil-16161d.svg?logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0idXRmLTgiPz4KPCEtLSBHZW5lcmF0b3I6IEFkb2JlIElsbHVzdHJhdG9yIDE5LjIuMSwgU1ZHIEV4cG9ydCBQbHVnLUluIC4gU1ZHIFZlcnNpb246IDYuMDAgQnVpbGQgMCkgIC0tPgo8c3ZnIHZlcnNpb249IjEuMSIgaWQ9IkxheWVyXzEiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgeG1sbnM6eGxpbms9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkveGxpbmsiIHg9IjBweCIgeT0iMHB4IgoJIHZpZXdCb3g9IjAgMCA1MTIgNTEyIiBzdHlsZT0iZW5hYmxlLWJhY2tncm91bmQ6bmV3IDAgMCA1MTIgNTEyOyIgeG1sOnNwYWNlPSJwcmVzZXJ2ZSI%2BCjxzdHlsZSB0eXBlPSJ0ZXh0L2NzcyI%2BCgkuc3Qwe2ZpbGw6I0ZGRkZGRjt9Cjwvc3R5bGU%2BCjxwYXRoIGNsYXNzPSJzdDAiIGQ9Ik00MjQuNywzNzMuOWMwLDM3LjYtNTUuMSw2OC42LTkyLjcsNjguNkgxODAuNGMtMzcuOSwwLTkyLjctMzAuNy05Mi43LTY4LjZ2LTMuNmgzMzYuOVYzNzMuOXoiLz4KPHBhdGggY2xhc3M9InN0MCIgZD0iTTQyNC43LDI5Mi4xSDE4MC40Yy0zNy42LDAtOTIuNy0zMS05Mi43LTY4LjZ2LTMuNkgzMzJjMzcuNiwwLDkyLjcsMzEsOTIuNyw2OC42VjI5Mi4xeiIvPgo8cGF0aCBjbGFzcz0ic3QwIiBkPSJNNDI0LjcsMTQxLjdIODcuN3YtMy42YzAtMzcuNiw1NC44LTY4LjYsOTIuNy02OC42SDMzMmMzNy45LDAsOTIuNywzMC43LDkyLjcsNjguNlYxNDEuN3oiLz4KPC9zdmc%2BCg%3D%3D&colorA=16161d&style=flat-square)

# stripe-pwa-elements

Framework-agnostic Stripe payment components built with Web Components. Works with any web framework — React, Vue, Angular, Svelte, or plain HTML.

Contributing with a coding agent? See [`AGENTS.md`](AGENTS.md) and run `pnpm run verify:agent` before opening a PR.

> **Note:** The current npm package is **`stripe-pwa-elements`** (this repo).
> The old package `@stripe-elements/stripe-elements` (v2.0.2) is deprecated and superseded — please use `stripe-pwa-elements` instead.

## Try it first

[![Edit in CodeSandbox](https://codesandbox.io/static/img/play-codesandbox.svg)](https://codesandbox.io/p/devbox/github/hideokamoto/stripe-pwa-elements/tree/main/examples/codesandbox)

Open the live demo in CodeSandbox (Stripe test mode, no setup or API keys needed) before installing anything. The demo covers:

- `<stripe-card-element>` — card number / expiry / CVC with a PaymentIntent confirm flow
- `<stripe-address-element>` — billing address form
- `<stripe-express-checkout-element>` — Apple Pay / Google Pay / Link (device-dependent)

There is no `<stripe-payment-element>` demo yet. See [`examples/codesandbox`](examples/codesandbox) for details.

## Used in production

[![capacitor-community/stripe](https://img.shields.io/badge/capacitor--community%2Fstripe-4000%2B%20weekly%20downloads-brightgreen)](https://github.com/capacitor-community/stripe)

This library powers the Web implementation of [`@capacitor-community/stripe`](https://github.com/capacitor-community/stripe), which receives 4,000+ weekly downloads. If you use Capacitor for cross-platform apps, `stripe-pwa-elements` handles all Stripe UI on the web layer.

## Why stripe-pwa-elements?

Integrating Stripe from scratch requires wiring up several moving parts. This library collapses all of that into a single HTML element.

### Before — raw `@stripe/stripe-js` (≈ 40 lines)

```html
<div id="payment-element"></div>
<button id="pay" disabled>Pay</button>

<script type="module">
  import { loadStripe } from 'https://esm.sh/@stripe/stripe-js';

  // 1. Load Stripe.js
  const stripe = await loadStripe('pk_test_xxxxx');

  // 2. Create an Elements instance with your PaymentIntent client secret
  const elements = stripe.elements({
    clientSecret: 'pi_xxxxx_secret_xxxxx',
  });

  // 3. Create and mount the Payment Element
  const paymentElement = elements.create('payment');
  paymentElement.mount('#payment-element');

  // 4. Enable the button once the element is ready
  paymentElement.on('ready', () => {
    document.getElementById('pay').disabled = false;
  });

  // 5. Handle form submission
  document.getElementById('pay').addEventListener('click', async e => {
    e.preventDefault();

    // 6. Validate the payment details before confirming
    const { error: submitError } = await elements.submit();
    if (submitError) {
      console.error(submitError.message);
      return;
    }

    // 7. Confirm the payment (redirects on success)
    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: window.location.href,
      },
    });

    if (error) {
      console.error(error.message);
    }
  });
</script>
```

### After — stripe-pwa-elements (≈ 5 lines)

```html
<!-- One CDN line registers the custom element -->
<script type="module" src="https://unpkg.com/stripe-pwa-elements/dist/stripe-elements/stripe-elements.esm.js"></script>

<!-- Drop in the element — Stripe.js loading, Elements creation, mounting,
     form submission, and confirmPayment are all handled for you -->
<stripe-payment-element
  publishable-key="pk_test_xxxxx"
  intent-client-secret="pi_xxxxx_secret_xxxxx"
></stripe-payment-element>
```

The component emits a `defaultFormSubmitResult` event when the payment completes, so you can react to success or failure without writing any Stripe boilerplate.

### Value props

- **Framework-agnostic** — Standard Web Components: drop into React, Vue, Angular, Svelte, or plain HTML with no adapter needed.
- **No build step — one CDN line** — Load via `<script type="module">` from unpkg; no npm, no bundler, no configuration required.
- **PCI DSS SAQ-A eligible** — All card data is entered inside Stripe-hosted iframes. Your page never touches raw card numbers, keeping you in the lightest PCI self-assessment tier.

### Trust signal

[![capacitor-community/stripe — 4000+ weekly downloads](https://img.shields.io/badge/capacitor--community%2Fstripe-4000%2B%20weekly%20downloads-brightgreen)](https://github.com/capacitor-community/stripe)

Used in production as the web layer of [`@capacitor-community/stripe`](https://github.com/capacitor-community/stripe), which sees 4,000+ weekly npm downloads across Capacitor-powered iOS and Android apps.

## Features

- **Framework-agnostic** — Standard Web Components that work everywhere
- **Full Stripe Elements coverage** — Card, Payment, Express Checkout, Address, and more
- **Multiple payment flows** — PaymentIntent, SetupIntent, and Checkout Session
- **Apple Pay / Google Pay** — Express Checkout with Stripe-rendered wallet buttons
- **Internationalization** — Built-in i18n support (English, Japanese, Portuguese)
- **Lightweight** — Minimal dependencies, lazy-loaded Stripe.js

## Installation

```bash
npm install stripe-pwa-elements
```

### Upgrading from Stripe.js 9

This package loads Stripe.js 10 (Endive). If your app includes Stripe.js directly, use `https://js.stripe.com/endive/stripe.js` so all integrations on the page share the same release train.

The deprecated payment request component now renders a localized Pay button when you pass `showButton: true`. Its payment and shipping callbacks and its direct wallet flow (`showButton: false`) continue to use the Payment Request API. For Stripe-rendered Apple Pay and Google Pay buttons, use the Express Checkout Element. See the [migration guide](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/guides/migrate-payment-request-button-to-express-checkout/).

### Earlier migration from Stripe.js 8 to 9

Stripe.js 9 introduced Dahlia. Component methods and event names are unchanged, but Stripe objects exposed through events follow the [Dahlia breaking changes](https://docs.stripe.com/changelog/dahlia):

- Replace direct `stripe.initCheckout()` calls and `StripeCheckout` imports with `initCheckoutElementsSdk()` and `StripeCheckoutElementsSdk`. The component's `initStripeWithCheckoutSession()` handles this internally.
- Handle the Promise returned by `elements.update()` and replace boolean `layout.radios` options with supported string values.
- Replace legacy Sources/Intent methods (including `createSource` in older examples) with current Payment Methods/Intent APIs. Direct Embedded Checkout integrations must use `createEmbeddedCheckoutPage()`.
- The Address component explicitly requests localized values to preserve its existing `getValue()` and submit results. Raw Stripe Address Element change events now return Latin-formatted `address.state` values.
- On Dahlia, this component's Checkout Sessions use `ui_mode: 'elements'`.

### Script tag

```html
<script type="module" src="https://unpkg.com/stripe-pwa-elements/dist/stripe-elements/stripe-elements.esm.js"></script>
```

### ES Module

```javascript
import { defineCustomElements } from 'stripe-pwa-elements/loader';
defineCustomElements();
```

### Bundlers (Vite, webpack, Capacitor)

When using a bundler — including Capacitor apps built with Vite — import the
components you need directly from the custom-elements build. Each module
auto-registers its element on import, so no `defineCustomElements()` call is needed:

```javascript
import 'stripe-pwa-elements/dist/components/stripe-payment-element';
```

This avoids the runtime dynamic import the lazy `loader` relies on, which can fail
with `Failed to fetch dynamically imported module` under Vite. See the
[Bundler Integration guide](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/guides/bundler-integration/)
for Vite/webpack/Rollup and Capacitor setup examples.

## Components

### `<stripe-card-element>`

Stripe Card form with split fields (card number, expiry, CVC).

[Documentation](https://github.com/hideokamoto/stripe-pwa-elements/blob/main/src/components/stripe-card-element/readme.md)

### `<stripe-payment-element>`

Unified payment form supporting multiple payment methods.

[Documentation](https://github.com/hideokamoto/stripe-pwa-elements/blob/main/src/components/stripe-payment-element/readme.md)

### `<stripe-express-checkout-element>`

Express Checkout with Apple Pay, Google Pay, Link, and more.

[Documentation](https://github.com/hideokamoto/stripe-pwa-elements/blob/main/src/components/stripe-express-checkout-element/readme.md)

### `<stripe-payment-request-button>`

(Beta) Payment Request API button (Apple Pay / Google Pay).

[Documentation](https://github.com/hideokamoto/stripe-pwa-elements/blob/main/src/components/stripe-payment-request-button/readme.md)

### `<stripe-address-element>`

Address collection form with autocomplete.

[Documentation](https://github.com/hideokamoto/stripe-pwa-elements/blob/main/src/components/stripe-address-element/readme.md)

### `<stripe-link-authentication-element>`

Email collection with Stripe Link one-click checkout.

[Documentation](https://github.com/hideokamoto/stripe-pwa-elements/blob/main/src/components/stripe-link-authentication-element/readme.md)

### `<stripe-currency-selector>`

Currency selection component.

[Documentation](https://github.com/hideokamoto/stripe-pwa-elements/blob/main/src/components/stripe-currency-selector/readme.md)

### `<stripe-modal>`

Modal wrapper for payment components.

[Documentation](https://github.com/hideokamoto/stripe-pwa-elements/blob/main/src/components/stripe-modal/readme.md)

### `<stripe-card-element-modal>`

Combined Card Element with Modal wrapper.

[Documentation](https://github.com/hideokamoto/stripe-pwa-elements/blob/main/src/components/stripe-card-element-modal/readme.md)

## Quick Start

### HTML

```html
<stripe-card-element
  publishable-key="pk_test_xxxxx"
  intent-client-secret="pi_xxxxx_secret_xxxxx"
></stripe-card-element>

<script type="module" src="https://unpkg.com/stripe-pwa-elements/dist/stripe-elements/stripe-elements.esm.js"></script>
<script>
  customElements.whenDefined('stripe-card-element').then(() => {
    const element = document.querySelector('stripe-card-element');
    element.addEventListener('formSubmit', async ({ detail }) => {
      const { stripe, cardNumber } = detail;
      const result = await stripe.createPaymentMethod({
        type: 'card',
        card: cardNumber,
      });
      console.log(result);
      element.updateProgress('success');
    });
  });
</script>
```

### React

Import the component from the custom-elements build, then listen for events through a `ref`. React 18 does not attach custom element events from props, and React 19 uses the text after `on` as the event name unchanged, so `onFormSubmit` would listen for `FormSubmit` instead of `formSubmit`. `addEventListener` works in both.

```jsx
import { useEffect, useRef } from 'react';
import 'stripe-pwa-elements/dist/components/stripe-card-element';

export function PaymentForm({ publishableKey, clientSecret }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    const onResult = (e) => {
      if (e.detail instanceof Error) {
        console.error('Payment failed:', e.detail.message);
      } else {
        console.log('Payment result:', e.detail.paymentIntent.status);
      }
    };
    el.addEventListener('defaultFormSubmitResult', onResult);
    return () => el.removeEventListener('defaultFormSubmitResult', onResult);
  }, []);

  return (
    <stripe-card-element
      ref={ref}
      publishable-key={publishableKey}
      intent-client-secret={clientSecret}
    />
  );
}
```

The component confirms the payment itself and emits the result on `defaultFormSubmitResult`.

### Vue

Tell the Vue compiler that `stripe-*` tags are custom elements:

```js
// vite.config.js
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag.startsWith('stripe-'),
        },
      },
    }),
  ],
});
```

```vue
<template>
  <stripe-card-element
    :publishable-key="publishableKey"
    :intent-client-secret="clientSecret"
    @defaultFormSubmitResult="onResult"
  />
</template>

<script setup>
import 'stripe-pwa-elements/dist/components/stripe-card-element';

defineProps({ publishableKey: String, clientSecret: String });

const onResult = (e) => {
  if (e.detail instanceof Error) {
    console.error('Payment failed:', e.detail.message);
  } else {
    console.log('Payment result:', e.detail.paymentIntent.status);
  }
};
</script>
```

## Use with AI assistants

The documentation site publishes machine-readable plain-text files that AI coding assistants (Claude Code, Cursor, GitHub Copilot, etc.) can use to answer questions about this library without hallucinating outdated API details.

| File | Purpose |
| --- | --- |
| [`/llms.txt`](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/llms.txt) | Index — links to the full and compact documentation sets |
| [`/llms-full.txt`](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/llms-full.txt) | Full API reference for all components |
| [`/llms-small.txt`](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/llms-small.txt) | Compact version with non-essential content removed |

These files are generated automatically from the documentation source at build time using the [`starlight-llms-txt`](https://github.com/HiDeoo/starlight-llms-txt) plugin and always reflect the latest published docs.

## Examples

See the [example/](./example) directory for complete working examples:

- [Card Element (dynamic)](./example/index.html) — JavaScript-driven component creation
- [Card Element (static)](./example/example2.html) — Declarative HTML markup
- [Payment Element](./example/example3.html) — Unified payment form
- [Link Authentication](./example/example4.html) — Email + Link checkout
- [Address Element](./example/address-example.html) — Address collection
- [Express Checkout](./example/example-express-checkout.html) — Apple Pay, Google Pay, etc.

## Use with coding agents (Agent Skill)

This repo ships an [Agent Skill](https://agentskills.io/specification) that teaches
coding agents how to integrate `stripe-pwa-elements` correctly — picking the right
component, wiring the publishable key + client secret, handling the
submit/confirm flow, and asking before anything that changes your Stripe account.
The skill lives in [`plugins/stripe-pwa-elements/skills/stripe-pwa-elements/`](./plugins/stripe-pwa-elements/skills/stripe-pwa-elements/SKILL.md).

Install it with the [`skills`](https://www.npmjs.com/package/skills) CLI:

```bash
npx skills add hideokamoto/stripe-pwa-elements
```

Or, in [Claude Code](https://claude.com/claude-code), install it as a plugin:

```text
/plugin marketplace add hideokamoto/stripe-pwa-elements
/plugin install stripe-pwa-elements@stripe-pwa-elements
```

Once installed in Claude Code, the skill activates automatically when Claude detects you are
working with the library, or you can invoke it explicitly with
`/stripe-pwa-elements:stripe-pwa-elements`.

The documentation site also serves the skill over HTTP, built from the same file:

| URL | Purpose |
| --- | --- |
| [`/skill.md`](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/skill.md) | The skill's `SKILL.md` |
| [`/.well-known/agent-skills/index.json`](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/.well-known/agent-skills/index.json) | Discovery index ([Agent Skills Discovery RFC](https://github.com/cloudflare/agent-skills-discovery-rfc), draft v0.2.0) with a SHA-256 digest per skill |
| [`/.well-known/agent-skills/stripe-pwa-elements/SKILL.md`](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/.well-known/agent-skills/stripe-pwa-elements/SKILL.md) | The skill at the path the discovery index points to |

## Contribution

### Getting Started

```bash
pnpm install
pnpm start
```

To build the component for production, run:

```bash
pnpm run build
```

To run the unit tests for the components, run:

```bash
pnpm test
```

### Real-browser checks against Stripe test mode

`e2e/stripe/` holds Playwright checks that drive the built components in Chromium against the real Stripe.js, in Stripe **test mode**. They use the docs site's demo API (`https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/api`) for the `pk_test_` key and for new PaymentIntents, so no keys are needed. They need network access to `js.stripe.com` and to that API, so they are not part of CI.

```bash
pnpm run build                            # the harness serves www/build
pnpm exec playwright install chromium     # once, if Playwright has no Chromium yet
pnpm run test:e2e:stripe
```

- The harness is served on `http://localhost:4321`, an origin the demo API allows. Set `STRIPE_E2E_PORT` only if the demo API allows that origin too.
- To use an already installed Chromium, set `PLAYWRIGHT_BROWSERS_PATH`, or point `STRIPE_E2E_CHROMIUM_PATH` at the executable.
- Traces and screenshots of failed tests go to `test-reports/stripe-e2e/`.
- Type-check the suite with `pnpm exec tsc -p e2e/stripe/tsconfig.json`.

To add a check: add a scenario to `e2e/stripe/*.pw.ts` using `PaymentSheetHarness` (`e2e/stripe/support/payment-sheet.ts`) and the demo API helpers (`e2e/stripe/support/demo-api.ts`). Element options and attributes go through `harness.mount({ publishableKey, clientSecret, options, attributes })`. To check what Stripe received or saved (confirm request params, billing details on the PaymentMethod, shipping on the PaymentIntent), use `e2e/stripe/support/stripe-api.ts`, as `payment-sheet-billing.pw.ts` does. For a different page, add an HTML file to `e2e/stripe/pages/` that exposes the same `window.harness` contract and open it with `harness.goto('/e2e/<file>.html')`.

### Keep the Agent Skill up to date

When you add, rename or remove a component, or change its props, events, methods or how it is loaded,
update the Agent Skill in [`plugins/stripe-pwa-elements/skills/stripe-pwa-elements/`](./plugins/stripe-pwa-elements/skills/stripe-pwa-elements/)
in the same pull request. `src/agent-skill.unit.spec.ts` fails when the skill's component tags,
CDN bundle path or i18n languages no longer match the code.

## Security & PCI DSS SAQ-A

Card data **never** passes through this library's DOM, JavaScript state, or network requests.
All sensitive input fields (card number, expiry, CVC) are rendered inside **Stripe-hosted iframes**,
meaning your page never has access to raw card data. This architecture keeps integrations
eligible for the lightest PCI DSS self-assessment questionnaire: **SAQ-A**.

### How iframe isolation works

```
Your page (your domain)
┌─────────────────────────────────────────────────────────┐
│  <stripe-card-element>                                  │
│  ┌───────────────────────────────────────────────────┐  │
│  │  <iframe src="https://js.stripe.com/...">         │  │
│  │  ┌─────────────────────────────────────────────┐  │  │
│  │  │  Card number  [____ ____ ____ ____]          │  │  │
│  │  │  Expiry       [MM/YY]  CVC  [___]            │  │  │
│  │  │                                              │  │  │
│  │  │  (Stripe's origin — cross-origin boundary)   │  │  │
│  │  └─────────────────────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────┘  │
│                                                         │
│  Your JS can call stripe.confirmPayment() but           │
│  CANNOT read card values from the iframe.               │
└─────────────────────────────────────────────────────────┘
```

- The browser's **same-origin policy** prevents any JavaScript on your page from reading
  input values inside Stripe's iframe.
- Card data travels directly from the iframe to **Stripe's servers over TLS** — it never
  touches your application server.
- This library only manages the mounting, styling, and event wiring of those iframes; it
  does not alter Stripe's security model.

For a complete explanation see [Stripe's SAQ-A documentation](https://stripe.com/docs/security/stripe#saq-a).

For the vulnerability reporting channel and supply-chain notes (npm provenance), see [SECURITY.md](./SECURITY.md).

---

## Sponsors

If stripe-pwa-elements saves you time, please consider sponsoring the lead maintainer:

[![Sponsor hideokamoto](https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?logo=github-sponsors&style=flat-square)](https://github.com/sponsors/hideokamoto)

---

## Public API & TypeScript types

All user-facing TypeScript types are exported directly from the package root. Import them using the package name:

```ts
import type {
  FormSubmitEvent,
  FormSubmitHandler,
  StripeLoadedEvent,
  StripeDidLoadedHandler,
  ProgressStatus,
  IntentType,
  InitStripeOptions,
  LinkAuthenticationElementChangeEvent,
  LinkAuthenticationElementChangeHandler,
  CurrencySelectorChangeEvent,
  CurrencySelectorChangeHandler,
  DefaultFormSubmitResult,
} from 'stripe-pwa-elements';
```

The custom-elements entry `stripe-pwa-elements/dist/components/<tag>` is a supported import path for bundler-based setups (see [Bundlers](#bundlers-vite-webpack-capacitor) above). However, **do not** import from internal paths such as `dist/types/interfaces`. Those paths are implementation details and are not part of the public API — they may change without notice across any release.

### Semver policy

All types exported from the package root (`stripe-pwa-elements`) are considered **public API** and follow [Semantic Versioning](https://semver.org/). Within a major version range (for example `^4.0.0`):

- No breaking changes will be made to the shape of any publicly exported type.
- New optional fields may be added to event objects without a major bump.
- Removals or renames of exported types always require a new major version.

## Maintainers

| Maintainer | GitHub | Social |
| --- | --- | --- |
| Hidetaka Okamoto | [hideokamoto](https://github.com/hideokamoto) | [@hide__dev](https://twitter.com/hide__dev) |
| Masaki Hirano | [contiki9](https://github.com/contiki9) | [@maki_saki](https://twitter.com/maki_saki) |
| Masahiko Sakakibara | [rdlabo](https://github.com/rdlabo) | [@rdlabo](https://twitter.com/rdlabo) |

## License

MIT
