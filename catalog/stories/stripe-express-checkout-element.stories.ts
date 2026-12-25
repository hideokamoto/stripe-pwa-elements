import type { Meta, StoryObj } from '@soroe/soroe';
import { fn } from '@soroe/soroe/test';
import type { Components } from '../../dist/types/components';
import '../../dist/components/stripe-express-checkout-element';
import { DEMO_AMOUNT, DEMO_CURRENCY, paymentIntentLoader, withCredentials } from './demo-api';

type Args = Partial<Components.StripeExpressCheckoutElement> &
  Partial<Record<'onStripeLoaded' | 'onExpressCheckoutClick' | 'onConfirm' | 'onCancel' | 'onDefaultConfirmResult', (event: CustomEvent) => void>>;

const meta: Meta<Args> = {
  title: 'Components/stripe-express-checkout-element',
  component: 'stripe-express-checkout-element',
  loaders: [paymentIntentLoader('clientSecret')],
  decorators: [withCredentials],
  parameters: {
    docs: {
      description: {
        component:
          'One-click payment buttons. Stripe shows only the wallets that the browser, the device and the domain support, so this can be empty on your machine. [Guide and full API](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/components/stripe-express-checkout-element/)',
      },
    },
  },
  args: {
    amount: DEMO_AMOUNT,
    currency: DEMO_CURRENCY,
    onStripeLoaded: fn(),
    onExpressCheckoutClick: fn(),
    onConfirm: fn(),
    onCancel: fn(),
    onDefaultConfirmResult: fn(),
  },
};

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {};
