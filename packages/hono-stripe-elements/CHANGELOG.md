# hono-stripe-elements

## 0.1.5

### Patch Changes

- 96fb45b: `StripeExpressCheckoutElement` accepts `returnUrl`, forwarded as the new `return-url` attribute.

## 0.1.4

### Patch Changes

- 446b86b: `elementsGroup` is now accepted by `stripe-card-element`, `stripe-express-checkout-element`, and `stripe-currency-selector`, so those components can share one Stripe Elements group with the payment, address, and link elements.

  `stripeLoadFailed` detail is the load error (`unknown`). A listener typed as `(event: CustomEvent<void>) => void` no longer type-checks under `strictFunctionTypes`. Listeners that ignore the detail behave the same at runtime.

  Demos: `example/currency-example.html`, and a Payment Element page at `examples/codesandbox/payment.html`.

  `hono-stripe-elements` adds `elementsGroup` to the card, express checkout, currency selector, address, and link prop types.

## 0.1.3

### Patch Changes

- a962540: Document `stripe-payment-sheet` in the agent skill, verification map, and `example/payment-sheet-example.html`.

  Extend `hono-stripe-elements` with `StripePaymentSheet` and props aligned with current web components (`returnUrl`, `elementsGroup`, load-failure events, and secret prop aliases).

## 0.1.2

### Patch Changes

- 393a69f: Add the missing `author` field to the published package manifest.

## 0.1.1

### Patch Changes

- a11db1d: Add a README describing installation, usage and prop mapping.

## 0.1.0

### Minor Changes

- 7a46db1: Initial release: hono/jsx components wrapping stripe-pwa-elements Web Components (`<StripeCardElement>`, `<StripePaymentElement>`, `<StripeExpressCheckoutElement>`, `<StripeAddressElement>`, `<StripeLinkAuthenticationElement>`, `<StripeCurrencySelector>`).
