---
'stripe-pwa-elements': patch
---

`<stripe-currency-selector>` now works with the client secret of a Checkout Session. Before, it never appeared and it retried without end, which froze the page. Give it the same `elements-group` and the same Checkout Session as the `<stripe-payment-element>`, so that the payment form follows the chosen currency. `currencyChange` and `getSelectedCurrency()` report the currency of the session as a lowercase code, such as `eur`.

`<stripe-link-authentication-element>` now appears with only a publishable key.

A setup mistake that Stripe.js rejects, such as a malformed client secret or a secret key in place of the publishable key, no longer makes a component retry without end. The component fires `stripeLoadFailed` once and starts again when you correct the value.
