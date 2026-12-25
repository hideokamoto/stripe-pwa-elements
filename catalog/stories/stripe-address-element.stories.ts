import type { Meta, StoryObj } from '@soroe/soroe';
import { fn } from '@soroe/soroe/test';
import type { Components } from '../../dist/types/components';
import '../../dist/components/stripe-address-element';
import { publishableKeyLoader, withCredentials } from './demo-api';

type Args = Partial<Components.StripeAddressElement> & Partial<Record<'onStripeLoaded' | 'onFormSubmit', (event: CustomEvent) => void>>;

const meta: Meta<Args> = {
  title: 'Components/stripe-address-element',
  component: 'stripe-address-element',
  loaders: [publishableKeyLoader],
  decorators: [withCredentials],
  parameters: {
    docs: {
      description: {
        component:
          'Collects a billing or shipping address. It needs no client secret. [Guide and full API](https://stripe-pwa-elements-docs.wp-kyoto.workers.dev/en/components/stripe-address-element/)',
      },
    },
  },
  args: { mode: 'billing', sheetTitle: 'Billing address', buttonLabel: 'Save', onStripeLoaded: fn(), onFormSubmit: fn() },
};

export default meta;
type Story = StoryObj<Args>;

export const Billing: Story = {};

export const Shipping: Story = { args: { mode: 'shipping', sheetTitle: 'Shipping address' } };

/** `default-country` picks the country, and with it the fields. */
export const Japan: Story = { args: { defaultCountry: 'JP' } };
