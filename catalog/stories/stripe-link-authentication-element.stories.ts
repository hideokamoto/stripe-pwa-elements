import type { Meta, StoryObj } from '@soroe/soroe';
import { fn } from '@soroe/soroe/test';
import { html, nothing } from 'lit';
import type { Components } from '../../dist/types/components';
import '../../dist/components/stripe-link-authentication-element';
import '../../dist/components/stripe-payment-element';
import { paymentIntentLoader, withCredentials } from './demo-api';

type Args = Pick<Components.StripeLinkAuthenticationElement, 'elementsGroup' | 'defaultEmail'> &
  Partial<Record<'onStripeLoaded' | 'onLinkAuthenticationChange', (event: CustomEvent) => void>>;

/** What `withCredentials` adds to the args */
type Credentials = { publishableKey?: string; intentClientSecret?: string };

const meta: Meta<Args> = {
  title: 'Components/stripe-link-authentication-element',
  component: 'stripe-link-authentication-element',
  loaders: [paymentIntentLoader()],
  decorators: [withCredentials],
  parameters: {
    docs: {
      description: {
        component:
          'An email field that also signs customers in to Link. Put it next to a payment form with the same `elements-group`: Stripe needs the client secret of that form to create the field. [Guide and full API](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/components/stripe-link-authentication-element/)',
      },
    },
  },
  args: { onStripeLoaded: fn(), onLinkAuthenticationChange: fn() },
  render: ({ elementsGroup, defaultEmail, onStripeLoaded, onLinkAuthenticationChange, ...rest }) => {
    const { publishableKey, intentClientSecret } = rest as Credentials;

    return html`
      <stripe-link-authentication-element
        publishable-key=${publishableKey ?? nothing}
        elements-group=${elementsGroup ?? nothing}
        default-email=${defaultEmail ?? nothing}
        @stripeLoaded=${onStripeLoaded}
        @linkAuthenticationChange=${onLinkAuthenticationChange}
      ></stripe-link-authentication-element>
      <stripe-payment-element
        publishable-key=${publishableKey ?? nothing}
        intent-client-secret=${intentClientSecret ?? nothing}
        elements-group=${elementsGroup ?? nothing}
      ></stripe-payment-element>
    `;
  },
};

export default meta;
type Story = StoryObj<Args>;

export const WithPaymentElement: Story = { args: { elementsGroup: 'checkout' } };

export const WithDefaultEmail: Story = { args: { elementsGroup: 'checkout-with-email', defaultEmail: 'customer@example.com' } };
