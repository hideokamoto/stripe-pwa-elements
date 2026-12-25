import { defineConfig } from '@soroe/soroe';

export default defineConfig({
  title: 'stripe-pwa-elements',
  // The demo API accepts requests from localhost:3000 (not from soroe's default port)
  port: 3000,
  outDir: '../docs/public/catalog',
  stories: ['stories/**/*.stories.ts'],
  docs: [],
  // The Lit renderer creates elements by tag name; it works for any custom element, Stencil's included
  framework: { name: 'lit', options: { customElementsManifest: './.generated/manifest.json' } },
  storySort: {
    order: [
      'Components',
      [
        'stripe-payment-element',
        'stripe-payment-sheet',
        'stripe-express-checkout-element',
        'stripe-address-element',
        'stripe-link-authentication-element',
        'stripe-currency-selector',
        'stripe-card-element',
        'stripe-card-element-modal',
        'stripe-modal',
      ],
    ],
  },
});
