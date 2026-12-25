---
'stripe-pwa-elements': patch
---

Show the close icon of `<stripe-modal>` when the component is imported from `dist/components` in a bundler such as Vite. The icon is now part of the build instead of being fetched from an asset path at runtime. This also fixes the components that open in the modal: `<stripe-card-element-modal>` and `<stripe-payment-sheet>`.
