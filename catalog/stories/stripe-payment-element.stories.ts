import type { Meta, StoryObj } from '@soroe/soroe';
import { fn } from '@soroe/soroe/test';
import type { Components } from '../../dist/types/components';
import '../../dist/components/stripe-payment-element';
import { checkoutSessionLoader, paymentIntentLoader, withCredentials, type ElementEvent } from './demo-api';

type Args = Partial<Components.StripePaymentElement> & {
  onStripeLoaded?: (event: ElementEvent<HTMLStripePaymentElementElement>) => void;
  onFormSubmit?: (event: CustomEvent) => void;
  onDefaultFormSubmitResult?: (event: CustomEvent) => void;
  onCheckoutSessionConfirmResult?: (event: CustomEvent) => void;
};

const meta: Meta<Args> = {
  title: 'Components/stripe-payment-element',
  component: 'stripe-payment-element',
  decorators: [withCredentials],
  parameters: {
    docs: {
      description: {
        component:
          'The recommended payment form: cards, wallets and local payment methods in one element. [Guide and full API](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/components/stripe-payment-element/)',
      },
    },
  },
  args: {
    sheetTitle: 'Add your payment information',
    buttonLabel: 'Pay',
    onStripeLoaded: fn(),
    onFormSubmit: fn(),
    onDefaultFormSubmitResult: fn(),
    onCheckoutSessionConfirmResult: fn(),
  },
};

export default meta;
type Story = StoryObj<Args>;

/** Pay with the test card `4242 4242 4242 4242`, any future date and any CVC. */
export const PaymentIntent: Story = { loaders: [paymentIntentLoader()] };

/** The mode that Stripe recommends for new integrations. The session is created with `ui_mode: 'elements'`. */
export const CheckoutSession: Story = { loaders: [checkoutSessionLoader()] };

/** `appearance` takes the options of Stripe's Appearance API. It styles Stripe's fields, not the page around them. */
export const NightTheme: Story = {
  loaders: [paymentIntentLoader()],
  args: { appearance: { theme: 'night' } },
};

/** `updateProgress('loading')`: the state while your server or Stripe handles the payment. */
export const Loading: Story = {
  loaders: [paymentIntentLoader()],
  args: { onStripeLoaded: ({ currentTarget }) => void currentTarget.updateProgress('loading') },
};

/** `setErrorMessage()`: a declined payment. */
export const Declined: Story = {
  loaders: [paymentIntentLoader()],
  args: { onStripeLoaded: ({ currentTarget }) => void currentTarget.setErrorMessage('Your card was declined.') },
};
