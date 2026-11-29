---
'stripe-pwa-elements': major
---

Remove `showPaymentRequestButton`, `createPaymentRequestButton`, and `setPaymentRequestOption` from `stripe-card-element`, and `setPaymentRequestButton` from `stripe-card-element-modal`. New integrations should use `stripe-express-checkout-element`.

`stripe-payment-element` and `stripe-card-element` emit `stripeLoadFailed` when Stripe.js fails to load. The payment element accepts `returnUrl` for the default confirm. Express Checkout accepts `intentClientSecret` as an alias of `clientSecret`, and the currency selector accepts `checkoutSessionClientSecret` as an alias of `clientSecret`. Portuguese (`pt`) uses the same catalog as Brazilian Portuguese. The payment sheet mounts shipping and billing addresses on distinct elements.
