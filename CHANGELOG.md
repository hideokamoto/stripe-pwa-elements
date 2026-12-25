# stripe-pwa-elements

## 5.3.5

### Patch Changes

- cced5f7: `<stripe-address-element>` now appears in the same `elements-group` as a `<stripe-payment-element>` with a Checkout Session. The session decides the countries and default values there, so `defaultCountry` and `allowedCountries` have no effect. If the payment form starts later than the address form, the address form is created again for the session and starts empty.

  Components now show their Stripe fields again when you move them to another place in the page. The fields start empty. Before, they disappeared. The deprecated `<stripe-payment-request-button>` is not changed.

  `<stripe-address-element>` no longer goes blank when `defaultCountry` or `allowedCountries` changes.

  While Stripe.js cannot be reached, components now wait between attempts: 1 second, then 2, 4 and so on, up to 30 seconds. Before, they tried again without a pause.

## 5.3.4

### Patch Changes

- 76f77a6: `<stripe-currency-selector>` now works with the client secret of a Checkout Session. Before, it never appeared and it retried without end, which froze the page. Give it the same `elements-group` and the same Checkout Session as the `<stripe-payment-element>`, so that the payment form follows the chosen currency. `currencyChange` and `getSelectedCurrency()` report the currency of the session as a lowercase code, such as `eur`.

  `<stripe-link-authentication-element>` now appears with only a publishable key.

  A setup mistake that Stripe.js rejects, such as a malformed client secret or a secret key in place of the publishable key, no longer makes a component retry without end. The component fires `stripeLoadFailed` once and starts again when you correct the value.

## 5.3.3

### Patch Changes

- 9ec6e9f: Show the close icon of `<stripe-modal>` when the component is imported from `dist/components` in a bundler such as Vite. The icon is now part of the build instead of being fetched from an asset path at runtime. This also fixes the components that open in the modal: `<stripe-card-element-modal>` and `<stripe-payment-sheet>`.

## 5.3.2

### Patch Changes

- e30f8ab: Fix several component contracts that silently dropped input:
  - `<stripe-card-element>` sends the ZIP field as `billing_details.address.postal_code` when it confirms the intent.
  - `<stripe-express-checkout-element>` calls `resolve()` on click so the wallet sheet opens. A listener that calls `preventDefault()` on `expressCheckoutClick` resolves it itself. New `return-url` prop, defaulting to the current page (the query string is now kept).
  - `<stripe-currency-selector>` initializes again when `client-secret` is set after load.
  - `<stripe-address-element>` mounts the fields again when `mode`, `default-country` or `allowed-countries` change.
  - `updateProgress` on `<stripe-link-authentication-element>` and `<stripe-express-checkout-element>` sets `aria-busy` and `data-progress` on the wrapper.
  - Form components no longer force the unloaded `Roboto` font and inherit the page font. Express Checkout error and loading colors fall back to `--color-text-error` and `--color-primary`.

## 5.3.1

### Patch Changes

- 37c9c4b: Improve payment sheet confirm (shipping address, late `options`, dual-secret guard), unify error messages, add `PaymentElementInitStripeOptions` alias, and refresh getting-started and readme docs.

## 5.3.0

### Minor Changes

- 3ad4344: Upgrade to Stripe.js 10.4 and use a localized Pay button for the deprecated Payment Request Button.

## 5.2.0

### Minor Changes

- 446b86b: `elementsGroup` is now accepted by `stripe-card-element`, `stripe-express-checkout-element`, and `stripe-currency-selector`, so those components can share one Stripe Elements group with the payment, address, and link elements.

  `stripeLoadFailed` detail is the load error (`unknown`). A listener typed as `(event: CustomEvent<void>) => void` no longer type-checks under `strictFunctionTypes`. Listeners that ignore the detail behave the same at runtime.

  Demos: `example/currency-example.html`, and a Payment Element page at `examples/codesandbox/payment.html`.

  `hono-stripe-elements` adds `elementsGroup` to the card, express checkout, currency selector, address, and link prop types.

## 5.1.0

### Minor Changes

- a962540: Document `stripe-payment-sheet` in the agent skill, verification map, and `example/payment-sheet-example.html`.

  Extend `hono-stripe-elements` with `StripePaymentSheet` and props aligned with current web components (`returnUrl`, `elementsGroup`, load-failure events, and secret prop aliases).

## 5.0.0

### Major Changes

- fbeac19: Remove `showPaymentRequestButton`, `createPaymentRequestButton`, and `setPaymentRequestOption` from `stripe-card-element`, and `setPaymentRequestButton` from `stripe-card-element-modal`. New integrations should use `stripe-express-checkout-element`.

  `stripe-payment-element` and `stripe-card-element` emit `stripeLoadFailed` when Stripe.js fails to load. The payment element accepts `returnUrl` for the default confirm. Express Checkout accepts `intentClientSecret` as an alias of `clientSecret`, and the currency selector accepts `checkoutSessionClientSecret` as an alias of `clientSecret`. Portuguese (`pt`) uses the same catalog as Brazilian Portuguese. The payment sheet mounts shipping and billing addresses on distinct elements.

## 4.1.4

### Patch Changes

- e310898: Re-export the Stripe.js types used in the components' public API (`PaymentIntentResult`, `SetupIntentResult`, `StripeCheckoutConfirmResult`, `PaymentRequestOptions`, `PaymentRequestWallet`, `StripeExpressCheckoutElementClickEvent`, `StripeExpressCheckoutElementConfirmEvent`) as type-only exports, so the published typings no longer look like runtime named exports that the CommonJS entry does not provide. The set of exported names is unchanged.

## 4.1.3

### Patch Changes

- 725f38d: Express Checkout default confirmation now reports failures through `paymentFailed` instead of calling the removed `complete` API. Managers drop stale Stripe.js workaround comments and type casts where the installed SDK already defines the APIs.

## 4.1.2

### Patch Changes

- 7d5e05b: Add agent guardrail scripts, example feature map, AGENTS.md, and CI smoke checks (no public component API changes).

## 4.1.1

### Patch Changes

- ecb8a38: Document agent verification (`AGENTS.md`, verification map, `pnpm run verify:agent`), refresh contributing guidance, and narrow the Agent Skill away from deprecated payment-request-button patterns.

## 4.1.0

### Minor Changes

- fc33dbe: Improve Checkout Session mode for `<stripe-payment-element>` and `<stripe-payment-sheet>`
  - Fix the default submit for Checkout Sessions created with `return_url`: the confirmation is retried without `returnUrl` when Stripe rejects it, so Sessions work with or without `return_url` (previously every Session created with `return_url` failed with "You cannot provide `returnUrl` to confirm() when `return_url` was already provided when creating the Checkout Session.")
  - Add `checkout-session-return-url` and `checkout-session-email` attributes and the `checkoutSessionDefaultValues` property to `<stripe-payment-element>` (email is required when the Session has no `customer_email`/`customer`; default values prefill the Checkout Elements)
  - Prefill `options.defaultBillingDetails` through the Checkout Elements `defaultValues` in Checkout Session mode of `<stripe-payment-sheet>`, and pass `defaultValues` through `initializeWithCheckoutSession` of the Stripe service
  - Align `<stripe-payment-element>` Checkout Session error types with `<stripe-payment-sheet>`: declines are `card_error`, other failures are `api_error`, and expired or complete Sessions are `invalid_request_error`

## 4.0.5

### Patch Changes

- 5f4cca0: Fix the section heading above the postal code field in `<stripe-card-element>`: it read "Country or region" ("地域" in Japanese) even though the component only collects a postal code and has no country selector. It now reads "Postal Code" ("郵便番号"), and the unused `Country or region` translations were removed.
- f0c4741: Stop i18next from printing its one-time Locize promotional notice to the console on initialization by setting `showSupportNotice: false`.

## 4.0.4

### Patch Changes

- 80efc33: Disable the submit button after a successful payment in `<stripe-card-element>` and `<stripe-payment-element>`. A succeeded PaymentIntent/SetupIntent (or a completed Checkout Session) cannot be confirmed again, so the form no longer accepts a second submit; the button stays enabled after a failure so the user can retry with another card. `<stripe-payment-sheet>` already behaved this way.

## 4.0.3

### Patch Changes

- 72aa0d8: Let content taller than the viewport scroll inside `<stripe-modal>` (and so inside `<stripe-card-element-modal>` and `<stripe-payment-sheet>`). The modal panel is now capped at the viewport height and scrolls its own overflow, so the close button and the top of the form are no longer pushed off-screen.

## 4.0.2

### Patch Changes

- 02124f9: Document that `should-use-default-form-submit-action` on `<stripe-card-element>` and `<stripe-card-element-modal>` confirms with `stripe.confirmCardSetup` when `intent-type` is `setup`, not only `stripe.confirmCardPayment`.
