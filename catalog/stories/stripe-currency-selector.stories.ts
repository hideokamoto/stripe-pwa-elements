import type { Meta, StoryObj } from '@soroe/soroe';
import { fn } from '@soroe/soroe/test';
import { html, nothing } from 'lit';
import type { Components } from '../../dist/types/components';
import '../../dist/components/stripe-currency-selector';
import '../../dist/components/stripe-payment-element';
import { checkoutSessionLoader, withCredentials } from './demo-api';

type Args = Pick<Components.StripeCurrencySelector, 'elementsGroup'> & Partial<Record<'onStripeLoaded' | 'onCurrencyChange', (event: CustomEvent) => void>>;

type Credentials = { publishableKey?: string; checkoutSessionClientSecret?: string };

const meta: Meta<Args> = {
  title: 'Components/stripe-currency-selector',
  component: 'stripe-currency-selector',
  decorators: [withCredentials],
  parameters: {
    docs: {
      description: {
        component:
          'Lets customers pay in their own currency (Adaptive Pricing). It needs a Checkout Session and the same `elements-group` as the payment form. Stripe shows it only to customers whose local currency differs from the currency of the session, which is US dollars here. For everyone else it stays empty. [Guide and full API](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/components/stripe-currency-selector/)',
      },
    },
  },
  args: { onStripeLoaded: fn(), onCurrencyChange: fn() },
  render: ({ elementsGroup, onStripeLoaded, onCurrencyChange, ...rest }) => {
    const { publishableKey, checkoutSessionClientSecret } = rest as Credentials;

    return html`
      <stripe-currency-selector
        publishable-key=${publishableKey ?? nothing}
        checkout-session-client-secret=${checkoutSessionClientSecret ?? nothing}
        elements-group=${elementsGroup ?? nothing}
        @stripeLoaded=${onStripeLoaded}
        @currencyChange=${onCurrencyChange}
      ></stripe-currency-selector>
      <stripe-payment-element
        publishable-key=${publishableKey ?? nothing}
        checkout-session-client-secret=${checkoutSessionClientSecret ?? nothing}
        elements-group=${elementsGroup ?? nothing}
      ></stripe-payment-element>
    `;
  },
};

export default meta;
type Story = StoryObj<Args>;

export const WithPaymentElement: Story = { loaders: [checkoutSessionLoader('usd')], args: { elementsGroup: 'currency' } };
