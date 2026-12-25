import type { Meta, StoryObj } from '@soroe/soroe';
import { fn } from '@soroe/soroe/test';
import { html, nothing } from 'lit';
import type { Components } from '../../dist/types/components';
import '../../dist/components/stripe-link-authentication-element';
import '../../dist/components/stripe-payment-element';
import { paymentIntentLoader, publishableKeyLoader, withCredentials } from './demo-api';

type Args = Pick<Components.StripeLinkAuthenticationElement, 'elementsGroup' | 'defaultEmail'> &
  Partial<Record<'onStripeLoaded' | 'onLinkAuthenticationChange', (event: CustomEvent) => void>>;

/** What `withCredentials` adds to the args */
type Credentials = { publishableKey?: string; intentClientSecret?: string };

const meta: Meta<Args> = {
  title: 'Components/stripe-link-authentication-element',
  component: 'stripe-link-authentication-element',
  decorators: [withCredentials],
  parameters: {
    docs: {
      description: {
        component:
          'An email field that also signs customers in to Link. It works with the publishable key alone. Give it the same `elements-group` as a payment form for a PaymentIntent or SetupIntent, and Link fills in that form too. [Guide and full API](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/components/stripe-link-authentication-element/)',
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
      ${intentClientSecret == null
        ? nothing
        : html`<stripe-payment-element
            publishable-key=${publishableKey ?? nothing}
            intent-client-secret=${intentClientSecret}
            elements-group=${elementsGroup ?? nothing}
          ></stripe-payment-element>`}
    `;
  },
};

export default meta;
type Story = StoryObj<Args>;

/** Collect the email before the payment step. */
export const PublishableKeyOnly: Story = { loaders: [publishableKeyLoader] };

export const WithPaymentElement: Story = { loaders: [paymentIntentLoader()], args: { elementsGroup: 'checkout' } };

export const WithDefaultEmail: Story = { loaders: [paymentIntentLoader()], args: { elementsGroup: 'checkout-with-email', defaultEmail: 'customer@example.com' } };
