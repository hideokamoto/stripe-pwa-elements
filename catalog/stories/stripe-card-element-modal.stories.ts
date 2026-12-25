import type { Meta, StoryObj } from '@soroe/soroe';
import { fn } from '@soroe/soroe/test';
import type { Components } from '../../dist/types/components';
import '../../dist/components/stripe-card-element-modal';
import { paymentIntentLoader, withCredentials } from './demo-api';

type Args = Partial<Components.StripeCardElementModal> & { onClosed?: (event: CustomEvent) => void };

const meta: Meta<Args> = {
  title: 'Components/stripe-card-element-modal',
  component: 'stripe-card-element-modal',
  loaders: [paymentIntentLoader()],
  decorators: [withCredentials],
  parameters: {
    docs: {
      // The modal covers the page, so each story needs a page of its own
      story: { inline: false, height: '560px' },
      description: {
        component:
          '`stripe-card-element` in a `stripe-modal`. [Guide and full API](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/components/stripe-card-element-modal/)',
      },
    },
  },
  args: { open: true, showCloseButton: true, sheetTitle: 'Add your payment information', buttonLabel: 'Pay', zip: true, showLabel: false, onClosed: fn() },
};

export default meta;
type Story = StoryObj<Args>;

export const Open: Story = {};

export const WithoutCloseButton: Story = { args: { showCloseButton: false } };
