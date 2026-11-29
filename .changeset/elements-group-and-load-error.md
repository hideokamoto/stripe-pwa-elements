---
"stripe-pwa-elements": minor
"hono-stripe-elements": patch
---

`elementsGroup` is now accepted by `stripe-card-element`, `stripe-express-checkout-element`, and `stripe-currency-selector`, so those components can share one Stripe Elements group with the payment, address, and link elements.

`stripeLoadFailed` detail is the load error.

Demos: `example/currency-example.html`, and a Payment Element page at `examples/codesandbox/payment.html`.

`hono-stripe-elements` adds `elementsGroup` to the card, express checkout, currency selector, address, and link prop types.
