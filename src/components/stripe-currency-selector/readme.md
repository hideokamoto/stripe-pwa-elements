# stripe-currency-selector

<!-- Auto Generated Below -->


## Overview

Stripe Currency Selector Element
Allows customers to select their preferred currency for Adaptive Pricing.
Give it the same `elements-group` and the same Checkout Session as the `<stripe-payment-element>`,
so that the payment form follows the selected currency.

## Properties

| Property                      | Attribute                        | Description                                                                                                                                                                                                        | Type                                                    | Default                 |
| ----------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ----------------------- |
| `applicationName`             | `application-name`               | Overwrite the application name that registered For wrapper library (like Capacitor)                                                                                                                                | `string`                                                | `'stripe-pwa-elements'` |
| `checkoutSessionClientSecret` | `checkout-session-client-secret` | Alias of `clientSecret`. The Checkout Session client secret.                                                                                                                                                       | `string`                                                | `undefined`             |
| `clientSecret`                | `client-secret`                  | The client secret from Checkout Session. Nothing is shown until it is set. Use the session of the `<stripe-payment-element>` in the same `elements-group`, so that the payment form follows the selected currency. | `string`                                                | `undefined`             |
| `elementsGroup`               | `elements-group`                 | Optional id shared with other Stripe-backed components on the page so they use one Elements group                                                                                                                  | `string`                                                | `undefined`             |
| `handleCurrencyChange`        | --                               | Currency change event handler                                                                                                                                                                                      | `(props: CurrencySelectorChangeEvent) => Promise<void>` | `undefined`             |
| `publishableKey`              | `publishable-key`                | Your Stripe publishable API key.                                                                                                                                                                                   | `string`                                                | `undefined`             |
| `stripeAccount`               | `stripe-account`                 | Optional. Making API calls for connected accounts                                                                                                                                                                  | `string`                                                | `undefined`             |
| `stripeDidLoaded`             | --                               | Stripe.js class loaded handler                                                                                                                                                                                     | `(event: StripeLoadedEvent) => Promise<void>`           | `undefined`             |


## Events

| Event              | Description                                                           | Type                                 |
| ------------------ | --------------------------------------------------------------------- | ------------------------------------ |
| `currencyChange`   | Currency change event. `currency` is a lowercase code such as `eur`.  | `CustomEvent<{ currency: string; }>` |
| `stripeLoaded`     | Stripe Client loaded event                                            | `CustomEvent<{ stripe: Stripe; }>`   |
| `stripeLoadFailed` | Fires when Stripe.js fails to load (`loadStripeStatus` is `failure`). | `CustomEvent<unknown>`               |


## Methods

### `getSelectedCurrency() => Promise<string | undefined>`

Get the selected currency

#### Returns

Type: `Promise<string>`

Promise resolving to the lowercase currency code of the Checkout Session (e.g., 'usd', 'eur'), or undefined until it is known

### `initStripe(publishableKey: string, options?: InitStripeOptions) => Promise<void>`

Get Stripe.js, and initialize elements.
Without a client secret the call resolves at once, and the element starts when `clientSecret` is set.
Listen to `stripeLoaded` to know when it is ready.

#### Parameters

| Name             | Type                                                                                         | Description                                             |
| ---------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `publishableKey` | `string`                                                                                     | - Your Stripe publishable API key                       |
| `options`        | `{ stripeAccount?: string; appearance?: Appearance; customerSessionClientSecret?: string; }` | - Optional initialization options (e.g., stripeAccount) |

#### Returns

Type: `Promise<void>`



### `setErrorMessage(errorMessage: string) => Promise<this>`

Set error message

#### Parameters

| Name           | Type     | Description                    |
| -------------- | -------- | ------------------------------ |
| `errorMessage` | `string` | - The error message to display |

#### Returns

Type: `Promise<this>`

Promise resolving to this instance for method chaining


----------------------------------------------

*Built with [StencilJS](https://stenciljs.com/)*
