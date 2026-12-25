# Component catalog

Every component in its main states, with real Stripe fields in test mode. It is published with the docs site at `/catalog/`.
Built with [soroe](https://github.com/aozame-io/soroe). Private package; nothing here is part of the npm package.

## Run

```bash
pnpm run catalog:dev     # http://localhost:3000
pnpm run catalog:build   # writes docs/public/catalog, which docs:build runs for you
```

- Use port 3000: a local catalog calls the published demo API, which accepts `http://localhost:3000`.
- soroe runs on Bun 1.5 or later. If you don't have it, soroe downloads its own copy (about 160 MB) to `~/.cache/soroe` once. Set `SOROE_CACHE_DIR` to change the folder.
- After you change a component, restart `catalog:dev`. The stories load the built components from `dist/components`.

## How it fits together

| Part | Role |
| --- | --- |
| `stories/*.stories.ts` | One file per component |
| `stories/demo-api.ts` | Gets test credentials from the docs site's demo API and passes them to the component |
| `scripts/prepare-manifest.mjs` | Adapts Stencil's Custom Elements Manifest, the source of the args tables |
| `soroe.config.ts` | Title, port, output folder and the order in the sidebar |

To add a component, copy a story file and add the tag to `storySort` in `soroe.config.ts`.
To show a state, call the component's own methods from `onStripeLoaded`, as the `Loading` and `Declined` stories do.

## Not in the catalog

- `stripe-payment-request-button`: deprecated.
- `stripe-currency-selector`: with the client secret of a Checkout Session, it fails to initialize and retries without end, which freezes the page. Add a story once that is fixed.

## Upgrading or removing soroe

soroe is pinned to an exact version, because any release before 0.1.0 can change how it works. Check the stories in a browser after an upgrade.
No CI check on pull requests builds the catalog, but the docs deploy does: if the catalog build fails, the docs site stays at its previous version.

To remove the catalog, delete this folder and its entries in `pnpm-workspace.yaml`, `stencil.config.ts`, `renovate.json`, the root `package.json`, `docs/package.json`, `docs/astro.config.mjs` and `docs/.gitignore`.
