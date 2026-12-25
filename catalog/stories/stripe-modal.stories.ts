import type { Meta, StoryObj } from '@soroe/soroe';
import { expect, fn, waitFor } from '@soroe/soroe/test';
import { html } from 'lit';
import type { Components } from '../../dist/types/components';
import '../../dist/components/stripe-modal';

type Args = Pick<Components.StripeModal, 'open' | 'showCloseButton'> & { onClose: (event: CustomEvent) => void };

const meta: Meta<Args> = {
  title: 'Components/stripe-modal',
  component: 'stripe-modal',
  parameters: {
    docs: {
      // The modal covers the page, so each story needs a page of its own
      story: { inline: false, height: '320px' },
      description: {
        component:
          'A bottom sheet for any content. It needs no Stripe key. [Guide and full API](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/components/stripe-modal/)',
      },
    },
  },
  args: { open: true, showCloseButton: true, onClose: fn() },
  render: ({ open, showCloseButton, onClose }) => html`
    <stripe-modal .open=${open} .showCloseButton=${showCloseButton} @close=${onClose}>
      <p style="padding: 24px">Any content</p>
    </stripe-modal>
  `,
};

export default meta;
type Story = StoryObj<Args>;

export const Open: Story = {};

export const WithoutCloseButton: Story = { args: { showCloseButton: false } };

export const ClosesWithEscape: Story = {
  play: async ({ args, canvasElement, userEvent }) => {
    const modal = canvasElement.querySelector('stripe-modal');

    await waitFor(() => expect(modal).toHaveAttribute('role', 'dialog'));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(args.onClose).toHaveBeenCalledOnce());
  },
};
