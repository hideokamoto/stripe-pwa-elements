import type { Meta, StoryObj } from '@soroe/soroe';
import { fn } from '@soroe/soroe/test';
import type { Components } from '../../dist/types/components';
import '../../dist/components/stripe-card-element';
import { paymentIntentLoader, withCredentials, type ElementEvent } from './demo-api';

type Args = Partial<Components.StripeCardElement> & {
  onStripeLoaded?: (event: ElementEvent<HTMLStripeCardElementElement>) => void;
  onFormSubmit?: (event: CustomEvent) => void;
  onDefaultFormSubmitResult?: (event: CustomEvent) => void;
};

const meta: Meta<Args> = {
  title: 'Components/stripe-card-element',
  component: 'stripe-card-element',
  loaders: [paymentIntentLoader()],
  decorators: [withCredentials],
  parameters: {
    docs: {
      description: {
        component: `Card number, expiry date and CVC as separate fields. For new integrations, prefer \`stripe-payment-element\`. [Guide and full API](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/components/stripe-card-element/)`,
      },
    },
  },
  args: {
    sheetTitle: 'Add your payment information',
    buttonLabel: 'Pay',
    zip: true,
    showLabel: false,
    onStripeLoaded: fn(),
    onFormSubmit: fn(),
    onDefaultFormSubmitResult: fn(),
  },
};

export default meta;
type Story = StoryObj<Args>;

/** Pay with the test card `4242 4242 4242 4242`, any future date and any CVC. */
export const Default: Story = {};

export const WithLabels: Story = { args: { showLabel: true } };

export const WithoutPostalCode: Story = { args: { zip: false } };

/** `updateProgress('loading')`: the state while your server or Stripe handles the payment. */
export const Loading: Story = { args: { onStripeLoaded: ({ currentTarget }) => void currentTarget.updateProgress('loading') } };

/** `setErrorMessage()`: a declined payment. */
export const Declined: Story = { args: { onStripeLoaded: ({ currentTarget }) => void currentTarget.setErrorMessage('Your card was declined.') } };
