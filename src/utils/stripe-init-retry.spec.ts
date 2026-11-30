import { shouldRetryStripeInit } from './stripe-init-retry';

describe('shouldRetryStripeInit', () => {
  it('returns false when Stripe.js already succeeded or is loading', () => {
    expect(shouldRetryStripeInit('success')).toBe(false);
    expect(shouldRetryStripeInit('loading')).toBe(false);
  });

  it('returns true when Stripe.js has not started or the last load failed', () => {
    expect(shouldRetryStripeInit('')).toBe(true);
    expect(shouldRetryStripeInit('failure')).toBe(true);
  });
});
