---
'stripe-pwa-elements': patch
---

`<stripe-address-element>` now appears in the same `elements-group` as a `<stripe-payment-element>` with a Checkout Session. The session decides the countries and default values there, so `defaultCountry` and `allowedCountries` have no effect. If the payment form starts later than the address form, the address form is created again for the session and starts empty.

Every component now shows its Stripe fields again when you move it to another place in the page. The fields start empty. Before, they disappeared.

`<stripe-address-element>` no longer goes blank when `defaultCountry` or `allowedCountries` changes.

While Stripe.js cannot be reached, components now wait between attempts: 1 second, then 2, 4 and so on, up to 30 seconds. Before, they tried again without a pause.
