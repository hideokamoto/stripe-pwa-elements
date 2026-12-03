# stripe-express-checkout-element

[![Edit in CodeSandbox](https://codesandbox.io/static/img/play-codesandbox.svg)](https://codesandbox.io/p/devbox/github/hideokamoto/stripe-pwa-elements/tree/main/examples/codesandbox) — Try it first: open the live demo (Stripe test mode, `express-checkout.html`) in CodeSandbox.

<!-- Auto Generated Below -->


## Overview

Express Checkout Element Component
Provides one-click payment methods (Apple Pay, Google Pay, Link, PayPal, etc.)

## Properties

| Property                        | Attribute                           | Description                                                                                                                                                                | Type                                          | Default                 |
| ------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ----------------------- |
| `amount`                        | `amount`                            | Payment amount in cents (e.g., 1099 for $10.99)                                                                                                                            | `number`                                      | `undefined`             |
| `applicationName`               | `application-name`                  | Overwrite the application name that registered For wrapper library (like Capacitor)                                                                                        | `string`                                      | `'stripe-pwa-elements'` |
| `buttonHeight`                  | `button-height`                     | Button height in pixels (e.g., '48px')                                                                                                                                     | `string`                                      | `undefined`             |
| `clientSecret`                  | `client-secret`                     | The client secret from paymentIntent.create or setupIntent.create response                                                                                                 | `string`                                      | `undefined`             |
| `currency`                      | `currency`                          | Three-letter ISO currency code (e.g., 'usd', 'eur')                                                                                                                        | `string`                                      | `undefined`             |
| `elementsGroup`                 | `elements-group`                    | Optional id shared with other Stripe-backed components on the page so they use one Elements group                                                                          | `string`                                      | `undefined`             |
| `intentClientSecret`            | `intent-client-secret`              | Alias of `clientSecret` for callers that already pass `intent-client-secret`.                                                                                              | `string`                                      | `undefined`             |
| `intentType`                    | `intent-type`                       | Default submit handle type. If you want to use `setupIntent`, should update this attribute.                                                                                | `"payment" \| "setup"`                        | `'payment'`             |
| `publishableKey`                | `publishable-key`                   | Your Stripe publishable API key.                                                                                                                                           | `string`                                      | `undefined`             |
| `returnUrl`                     | `return-url`                        | Return URL for the default confirm action when Stripe redirects the buyer. Defaults to the current page                                                                    | `string`                                      | `undefined`             |
| `shouldUseDefaultConfirmAction` | `should-use-default-confirm-action` | The component will provide a function to call the confirmation API. If you want to customize the behavior, should set false. And listen the 'confirm' event on the element | `boolean`                                     | `true`                  |
| `stripeAccount`                 | `stripe-account`                    | Optional. Making API calls for connected accounts                                                                                                                          | `string`                                      | `undefined`             |
| `stripeDidLoaded`               | --                                  | Stripe.js class loaded handler                                                                                                                                             | `(event: StripeLoadedEvent) => Promise<void>` | `undefined`             |


## Events

| Event                  | Description                                                                                                                                                                                                                                                                          | Type                                                                                                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cancel`               | Express Checkout cancel event Fired when user cancels the express checkout flow                                                                                                                                                                                                      | `CustomEvent<void>`                                                                                                                                                                                                                        |
| `confirm`              | Express Checkout confirm event for manual handling. Emitted only when `should-use-default-confirm-action` is false; the default confirm path does not emit this event. Listen to `defaultConfirmResult` for the built-in confirm outcome.                                            | `CustomEvent<StripeExpressCheckoutElementConfirmEvent>`                                                                                                                                                                                    |
| `defaultConfirmResult` | Receive the result of default confirm action                                                                                                                                                                                                                                         | `CustomEvent<Error \| { paymentIntent: PaymentIntent; error?: undefined; } \| { paymentIntent?: undefined; error: StripeError; } \| { setupIntent: SetupIntent; error?: undefined; } \| { setupIntent?: undefined; error: StripeError; }>` |
| `expressCheckoutClick` | Express Checkout click event Fired when user clicks on an express checkout button. The component calls `detail.resolve()` so the wallet sheet opens. To pass options such as `lineItems`, call `event.preventDefault()` and then `detail.resolve(options)` yourself within 1 second. | `CustomEvent<StripeExpressCheckoutElementClickEvent>`                                                                                                                                                                                      |
| `stripeLoaded`         | Stripe Client loaded event                                                                                                                                                                                                                                                           | `CustomEvent<{ stripe: Stripe; }>`                                                                                                                                                                                                         |
| `stripeLoadFailed`     | Fires when Stripe.js fails to load (`loadStripeStatus` is `failure`).                                                                                                                                                                                                                | `CustomEvent<unknown>`                                                                                                                                                                                                                     |


## Methods

### `initStripe(publishableKey: string, options?: InitStripeOptions) => Promise<void>`

Get Stripe.js, and initialize elements

#### Parameters

| Name             | Type                                                                                         | Description |
| ---------------- | -------------------------------------------------------------------------------------------- | ----------- |
| `publishableKey` | `string`                                                                                     |             |
| `options`        | `{ stripeAccount?: string; appearance?: Appearance; customerSessionClientSecret?: string; }` |             |

#### Returns

Type: `Promise<void>`



### `setErrorMessage(errorMessage: string) => Promise<this>`

Set error message

#### Parameters

| Name           | Type     | Description |
| -------------- | -------- | ----------- |
| `errorMessage` | `string` | string      |

#### Returns

Type: `Promise<this>`



### `updateElementOptions(options: Partial<ExpressCheckoutElementOptions>) => Promise<this>`

Update element options dynamically

#### Parameters

| Name      | Type                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Description                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `options` | `{ mode?: "setup" \| "payment" \| "subscription"; amount?: number; currency?: string; paymentMethods?: { applePay?: "never" \| "always" \| "auto"; googlePay?: "never" \| "always" \| "auto"; link?: "never" \| "always" \| "auto"; paypal?: "never" \| "always" \| "auto"; amazonPay?: "never" \| "always" \| "auto"; }; buttonType?: { applePay?: "buy" \| "donate" \| "plain" \| "book" \| "check-out" \| "subscribe"; googlePay?: "checkout" \| "buy" \| "donate" \| "plain" \| "book" \| "subscribe" \| "order" \| "pay"; }; buttonTheme?: { applePay?: "black" \| "white" \| "white-outline"; googlePay?: "black" \| "white"; }; buttonHeight?: string \| number; layout?: { maxColumns?: number; maxRows?: number; overflow?: "never" \| "auto"; }; }` | - Partial options to update |

#### Returns

Type: `Promise<this>`



### `updateProgress(progress: ProgressStatus) => Promise<this>`

Update the progress status

#### Parameters

| Name       | Type                                        | Description |
| ---------- | ------------------------------------------- | ----------- |
| `progress` | `"" \| "loading" \| "success" \| "failure"` |             |

#### Returns

Type: `Promise<this>`




----------------------------------------------

*Built with [StencilJS](https://stenciljs.com/)*
