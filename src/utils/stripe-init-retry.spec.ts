import { shouldRetryStripeInit } from './stripe-init-retry';

describe('shouldRetryStripeInit', () => {
  it.each([
    ['', false, true],
    ['', true, true],
    ['loading', false, false],
    ['loading', true, false],
    ['success', false, false],
    ['success', true, false],
    ['failure', false, false],
    ['failure', true, true],
  ] as const)('in the state "%s" with options changed: %s returns %s', (loadStripeStatus, optionsChanged, expected) => {
    expect(shouldRetryStripeInit({ loadStripeStatus }, optionsChanged)).toBe(expected);
  });
});
