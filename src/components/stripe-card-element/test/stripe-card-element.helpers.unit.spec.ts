import type { Stripe, StripeCardNumberElement } from '@stripe/stripe-js';
import { confirmCardIntent } from '../stripe-card-element.helpers';

const card = {} as StripeCardNumberElement;

const stripeMock = () =>
  ({
    confirmCardPayment: vi.fn().mockResolvedValue({}),
    confirmCardSetup: vi.fn().mockResolvedValue({}),
  }) as unknown as Stripe & { confirmCardPayment: ReturnType<typeof vi.fn>; confirmCardSetup: ReturnType<typeof vi.fn> };

describe('confirmCardIntent', () => {
  it.each([
    ['payment', 'confirmCardPayment'],
    ['setup', 'confirmCardSetup'],
  ] as const)('sends the collected postal code as billing details (%s)', async (intentType, method) => {
    const stripe = stripeMock();

    await confirmCardIntent(stripe, intentType, 'secret', card, '94107');

    expect(stripe[method]).toHaveBeenCalledWith('secret', {
      payment_method: {
        card,
        billing_details: { address: { postal_code: '94107' } },
      },
    });
  });

  it('omits billing details when no postal code was entered', async () => {
    const stripe = stripeMock();

    await confirmCardIntent(stripe, 'payment', 'secret', card, '');

    expect(stripe.confirmCardPayment).toHaveBeenCalledWith('secret', { payment_method: { card } });
  });
});
