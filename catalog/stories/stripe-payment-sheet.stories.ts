import type { Meta, StoryObj } from '@soroe/soroe';
import { fn } from '@soroe/soroe/test';
import type { Components } from '../../dist/types/components';
import '../../dist/components/stripe-payment-sheet';
import { paymentIntentLoader, withCredentials } from './demo-api';

type Args = Partial<Components.StripePaymentSheet> &
  Partial<Record<`onPaymentSheet${'Loaded' | 'Completed' | 'Canceled' | 'Failed' | 'FailedToLoad'}`, (event: CustomEvent) => void>>;

const meta: Meta<Args> = {
  title: 'Components/stripe-payment-sheet',
  component: 'stripe-payment-sheet',
  loaders: [paymentIntentLoader()],
  decorators: [withCredentials],
  parameters: {
    docs: {
      // The sheet covers the page, so each story needs a page of its own
      story: { inline: false, height: '720px' },
      description: { component: 'The Payment Element in a modal, with the same events and results as the native PaymentSheet of `@capacitor-community/stripe`.' },
    },
  },
  args: {
    open: true,
    sheetTitle: 'Add your payment information',
    buttonLabel: 'Pay',
    onPaymentSheetLoaded: fn(),
    onPaymentSheetCompleted: fn(),
    onPaymentSheetCanceled: fn(),
    onPaymentSheetFailed: fn(),
    onPaymentSheetFailedToLoad: fn(),
  },
};

export default meta;
type Story = StoryObj<Args>;

/** In your app, call `present()` to open the sheet and wait for its result. */
export const Open: Story = {};

/** `options` takes the keys of `CreatePaymentSheetOption`, a dark style among them. */
export const DarkStyle: Story = { args: { options: { style: 'alwaysDark' } } };
