# Release Guide

This repository uses an automated release flow built on **Changesets**.
Two packages are published:

| Package | Location |
| --- | --- |
| `stripe-pwa-elements` | Repository root |
| `hono-stripe-elements` | `packages/hono-stripe-elements` |

## Release flow overview

```
Development
  ↓
Describe the change with pnpm changeset (include .changeset/*.md in the PR)
  ↓
Merge the PR into main
  ↓
CircleCI (npm-monorepo.yaml) runs the following automatically in one pass:
  changeset version (version bump + CHANGELOG)
    → commit & push to main ([skip ci])
    → changeset publish (npm publish, OIDC)
    → push tags
```

> The CI configuration for releases lives in a separate repository, [`hideokamoto/circleci-configurations`](https://github.com/hideokamoto/circleci-configurations),
> at `workflows/publish/npm-monorepo.yaml`, and is linked to this project through a CircleCI Pipeline Definition (config source).
> **Do not add a publish workflow file to this repository.**
> Both the version bump and the publish are handled by CircleCI, so the "Version Packages" PR is not used.
> npm publishing uses **OIDC Trusted Publishing**, so no long-lived npm token is needed.
> Because CI **pushes the version bump commit directly to main**, if you enable branch protection on main, allow the bot/token to bypass the protection.

---

## Steps

### 1. When creating a PR

```bash
pnpm changeset
```

- **Which packages changed** (`stripe-pwa-elements` / `hono-stripe-elements`)
- **Version bump type** (`patch` / `minor` / `major`)
- **Description of the change** (written to the CHANGELOG)

Include the generated `.changeset/*.md` in the PR. Changes that do not need a release (docs-only, CI-only, etc.) do not need a changeset.

### 2. After merging into main (automatic)

1. **Check for unconsumed changesets** - exits immediately if there is no `.changeset/*.md` (other than the README)
2. **`changeset version`** - bumps the versions in `package.json`, generates `CHANGELOG.md`, and deletes the changesets it consumed
3. **Commit & push to main** - `chore: release version packages [skip ci]`
4. **`changeset publish`** - builds and publishes unpublished versions to npm (OIDC)
5. **Push tags** - in the `<package name>@<version>` format (e.g. `stripe-pwa-elements@4.1.0`)

> Tags up to 4.0.1 use the `v4.0.1` format. From then on, tags use the standard Changesets `<package name>@<version>` format.

> **If publishing fails partway**: if step 4 fails after the push in step 3, main has the version bump but npm has not been published.
> Re-run `pnpm changeset:publish` manually (it compares package.json against npm and publishes only the unpublished versions, so nothing is published twice).

### Note: peer dependency range

`hono-stripe-elements` has `stripe-pwa-elements` as a peerDependency (`>=4.0.1`).
Because `onlyUpdatePeerDependentsWhenOutOfRange` is enabled in `.changeset/config.json`,
a patch/minor release of `stripe-pwa-elements` does not bump the peer range or the hono package's version along with it.

---

## Manual local release (emergencies only)

```bash
pnpm changeset:version   # version bump + CHANGELOG
git add -A && git commit -m "chore: release version packages"
npm login
pnpm changeset:publish   # build → publish
git push origin --tags
```

---

## Required setup

### On npmjs.com: register a Trusted Publisher (required)

Register a Trusted Publisher (CircleCI) for **each published package** (`stripe-pwa-elements`, `hono-stripe-elements`).

| Field | Value |
| --- | --- |
| Organization ID | From CircleCI Organization Settings (UUID) |
| Project ID | From CircleCI Project Settings (UUID) |
| Pipeline definition ID | ID of the publish Pipeline Definition |
| VCS origin | `github.com/hideokamoto/stripe-pwa-elements` |

### On CircleCI

- Pipeline Definition: set the config source to `workflows/publish/npm-monorepo.yaml` in `circleci-configurations`, and the checkout source to this repository
- Trigger: push to main (`default-branch-pushes`, `config-ref main`)
- Contexts: `npm-publish-guard` (restricts which branches/users can run it; do not store an npm token in it) and `github` (for pushing the version bump commit and tags; requires `contents:write`)

### Branch protection on main

CI pushes the version bump commit directly to main. If main is protected, allow the bot/token to bypass the protection.

---

## Troubleshooting

- **Nothing gets published**: Check whether a `.changeset/*.md` (other than the README) exists on main, and check the logs of the CircleCI `release` job
- **Pushing the version bump commit fails**: Check the token permissions of the `github` Context and the branch protection bypass
- **Publish fails**: Check each package's Trusted Publisher registration, whether `NODE_AUTH_TOKEN` / `NPM_TOKEN` or an `_authToken` in `.npmrc` is left over (if present, the OIDC exchange is skipped), and whether `pnpm build` succeeds
- **You do not want to publish a specific package**: Add the package name to `ignore` in `.changeset/config.json`

## References

- [Changesets](https://github.com/changesets/changesets/blob/main/docs/intro-to-changesets.md)
- [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)
- [circleci-configurations/workflows/publish](https://github.com/hideokamoto/circleci-configurations/tree/main/workflows/publish)
