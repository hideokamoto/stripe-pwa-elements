---
'stripe-pwa-elements': patch
---

Fix several component contracts that silently dropped input:

- `<stripe-card-element>` sends the ZIP field as `billing_details.address.postal_code` when it confirms the intent.
- `<stripe-express-checkout-element>` calls `resolve()` on click so the wallet sheet opens. A listener that calls `preventDefault()` on `expressCheckoutClick` resolves it itself. New `return-url` prop, defaulting to the current page (the query string is now kept).
- `<stripe-currency-selector>` initializes again when `client-secret` is set after load.
- `<stripe-address-element>` mounts the fields again when `mode`, `default-country` or `allowed-countries` change.
- `updateProgress` on `<stripe-link-authentication-element>` and `<stripe-express-checkout-element>` sets `aria-busy` and `data-progress` on the wrapper.
- Form components no longer force the unloaded `Roboto` font and inherit the page font. Express Checkout error and loading colors fall back to `--color-text-error` and `--color-primary`.
