import { shouldRetryStripeInit } from './stripe-init-retry';
import { integrationError } from '../testing/fake-stripe';

describe('shouldRetryStripeInit', () => {
  it('returns false when Stripe.js already succeeded or is loading', () => {
    expect(shouldRetryStripeInit({ loadStripeStatus: 'success' })).toBe(false);
    expect(shouldRetryStripeInit({ loadStripeStatus: 'loading' })).toBe(false);
  });

  it('returns true when Stripe.js has not started or the last load failed', () => {
    expect(shouldRetryStripeInit({ loadStripeStatus: '' })).toBe(true);
    expect(shouldRetryStripeInit({ loadStripeStatus: 'failure' })).toBe(true);
    expect(shouldRetryStripeInit({ loadStripeStatus: 'failure', loadError: new Error('Failed to load Stripe.js') })).toBe(true);
  });

  it('returns false when Stripe.js rejected the setup, because the same call fails again', () => {
    expect(shouldRetryStripeInit({ loadStripeStatus: 'failure', loadError: integrationError('Invalid clientSecret') })).toBe(false);
  });

  it('returns true for a rejected setup once its options changed', () => {
    const loadError = integrationError('Invalid currency');

    expect(shouldRetryStripeInit({ loadStripeStatus: 'failure', loadError }, true)).toBe(true);
    expect(shouldRetryStripeInit({ loadStripeStatus: 'loading' }, true)).toBe(false);
    expect(shouldRetryStripeInit({ loadStripeStatus: 'success' }, true)).toBe(false);
  });
});
