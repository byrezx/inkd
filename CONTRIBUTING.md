# Contributing to Inkd

## Make a change

Start a short-lived branch from the latest `main`. Keep each pull request focused on one change.

```sh
git switch main
git pull --ff-only
git switch -c feat/scheduled-posts
npm ci
```

Make commits as you work. Before opening a pull request, run `npm run check`, `npm test`, `npm run test:package` and `npm run build`. For Journal, also run `npm --prefix examples/journal ci`, then `npm --prefix examples/journal run check` and `npm --prefix examples/journal run build`.

Use a [Conventional Commit](https://www.conventionalcommits.org/en/v1.0.0/) title. GitHub uses it as the squash commit title on `main`. Leave the title intact when merging. Explain breaking changes and migration steps in the description.

| Pull request title | Effect after the first release |
| --- | --- |
| `fix(reader): handle empty feeds` | Patch |
| `feat: schedule posts` | Minor |
| `feat(api)!: remove the legacy route` | Major |
| `docs: clarify local setup` | No release on its own |

Use `perf` for performance fixes and `revert` for reversions. Other accepted types are `build`, `chore`, `ci`, `refactor`, `style` and `test`. A breaking change takes precedence over the type. Leave version files and the changelog to the release workflow.

## Release on GitHub

1. CI checks the package on Node 24 and 26 and builds Journal on Node 24. After a successful push to `main`, [Release Please](https://github.com/googleapis/release-please) opens or updates a release PR. It groups changes into one version using the largest required bump.
2. Review the proposed version, changelog, CMS and Journal files together. If GitHub asks for approval to run checks on a bot PR, review its diff and select **Approve workflows to run**.
3. **Merging the release PR authorizes publication on GitHub.** Leave it open to wait for more changes. Keep the generated title, body and `autorelease: pending` label intact. After CI passes on `main`, the workflow tags the merge commit as `vX.Y.Z` and creates the GitHub Release. The workflow has no npm publishing step.
4. The final job installs the package built from that tag and checks that `inkd add site` downloads the matching Journal files. If the download fails, rerun the failed job. Correct a bad release with a follow-up PR and a new version. Moving or deleting a tag would break existing installations.

Starting with 1.1.0, the workflow attaches the tested archive and its SHA-256 checksum to the GitHub Release. The repository requires squash merges and the `title`, `test (24)` and `test (26)` checks on `main`. GitHub Actions needs permission to create pull requests. Only the release and attachment jobs request write access. Test jobs use read-only access.

## Release on npm

After approval for an npm release, download the verified `inkd.tgz` and `inkd.tgz.sha256` assets from the matching GitHub release into a clean directory. Check the version and file list before publishing the same archive.

```sh
shasum -a 256 -c inkd.tgz.sha256
npm publish --dry-run --access public ./inkd.tgz
npm publish --access public ./inkd.tgz
```

Check `npm view inkd-cms version dist.integrity` against the release, then test `npx inkd-cms@latest init my-publication` and `npm install` in a fresh project. New projects require their exact CLI version on npm. The optional Journal download uses the corresponding GitHub tag.

## Publish an existing release to GitHub Packages

After approval, run **Publish to GitHub Packages** from the Actions tab on `main`. The workflow downloads the latest stable release and verifies its archive. It scopes the package, starter dependencies, imports and Cloudflare entrypoint to `@byrezx/inkd` in a temporary directory. It leaves the original release, CLI name and npmjs.org package unchanged.

The workflow checks a fresh installation before it publishes. Only the publish job has `packages: write`. A separate job downloads the GitHub Packages copy with read-only permissions, compares its checksum and tests the CLI. For the first release, check the visibility under **Package settings**. GitHub requires authentication to install even public npm packages.
