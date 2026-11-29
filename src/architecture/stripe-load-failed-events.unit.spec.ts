import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const componentsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'components');

const stripeBackedTags = [
  'stripe-address-element',
  'stripe-card-element',
  'stripe-currency-selector',
  'stripe-express-checkout-element',
  'stripe-link-authentication-element',
  'stripe-payment-element',
];

describe('stripeLoadFailed events', () => {
  stripeBackedTags.forEach(tag => {
    it(`${tag} exposes stripeLoadFailed`, () => {
      const path = join(componentsDir, tag, `${tag}.tsx`);

      expect(existsSync(path)).toBe(true);
      expect(readFileSync(path, 'utf8')).toMatch(/stripeLoadFailed/);
    });
  });

  it('does not require stripeLoadFailed on payment-sheet (uses paymentSheetFailedToLoad)', () => {
    const path = join(componentsDir, 'stripe-payment-sheet', 'stripe-payment-sheet.tsx');
    const source = readFileSync(path, 'utf8');

    expect(source).toContain('paymentSheetFailedToLoad');
    expect(source).not.toMatch(/stripeLoadFailed/);
  });
});
