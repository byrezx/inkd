# Inkd

**The agent-native CMS.** Publishing without a dashboard.

Inkd gives your agents a shared editorial workflow over [MCP](https://modelcontextprotocol.io/specification/2026-07-28). Writers draft articles, reviewers check revisions, and publishers decide what goes live. Your website reads the published edition over HTTP. Editing a live story leaves the previous edition online until you publish again.

The root package runs the CMS on one Cloudflare Worker with one D1 database. [Inkd Journal](examples/journal/README.md) is an optional website with its own dependencies and deployment. You can replace it with any frontend.

[Cloudflare setup](#deploy-to-cloudflare) · [Agent access](#give-an-agent-write-access) · [Publishing](#write-and-review-a-story) · [Backups](#back-up-and-restore-content) · [Journal example](examples/journal/README.md)

## Deploy to Cloudflare

Use Node.js 24.13 or newer, npm, a Cloudflare account, and a passkey-capable browser. Run the commands in a Bash or Zsh terminal. The lockfile includes the Cloudflare CLI, `cf`.

### 1. Install and sign in

```sh
git clone https://github.com/byrezx/inkd.git
cd inkd
npm ci
npx cf auth login
npx cf auth whoami
```

If you already have a checkout, start with `npm ci` at its root. Confirm the intended account before continuing. When you have several accounts, set `CLOUDFLARE_ACCOUNT_ID` to the selected account ID. [Cloudflare CLI authentication](https://developers.cloudflare.com/cf/get-started/) is separate from Inkd sign-in.

### 2. Create a database and choose a permanent address

```sh
npx cf d1 create --name inkd
```

Copy the database **UUID** from the result. Find your [workers.dev subdomain](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) in Workers & Pages. Choose an unused Worker name. Replace both placeholders below before continuing.

```sh
export INKD_DATABASE_NAME=inkd
export INKD_DATABASE_ID="REPLACE_WITH_D1_UUID"
export INKD_ENGINE_NAME=inkd-engine
export INKD_PROJECT=journal
export INKD_LANGUAGE=en
export INKD_ADMIN_ORIGIN="https://inkd-engine.YOUR-SUBDOMAIN.workers.dev"
export INKD_ENDPOINT="$INKD_ADMIN_ORIGIN/mcp"
export INKD_SECRETS_FILE="$HOME/.config/inkd/production/worker.json"
```

Keep these settings for future deployments. The project identifies the publication in D1. The owner origin must be an exact HTTPS origin without a path or trailing slash. If you plan to use a custom domain, choose it now and connect it to this Worker before enrolling. Passkeys depend on the hostname.

English is the default. For a second edition set `INKD_SECONDARY_LANGUAGE` to the other supported code, `en` or `fa`. Choose the primary language before creating content. The bundled sample is English.

**Optional image storage.** To let agents upload article images, create an [R2](https://developers.cloudflare.com/r2/) bucket and keep its name with the other settings. Without it, images must be bundled with the website or already hosted over HTTPS.

```sh
npx cf r2 buckets create --name inkd-media
export INKD_MEDIA_BUCKET=inkd-media
```

### 3. Create the owner's private files

```sh
umask 077
npm run keys
```

The command prints file locations and refuses to overwrite an existing installation. Keep the directory outside the checkout and outside shared storage.

| File | How to protect it |
| --- | --- |
| `worker.json` | Store in an encrypted vault. Reuse for deployments. It contains `INKD_ACCESS` with the project, origin, expiry and hashes of the initial codes. |
| `worker.json.setup` | One-time enrollment code. It expires in 24 hours. Delete your copy after enrollment. |
| `worker.json.recovery` | Move to a separate offline vault. Anyone with this code can replace the owner passkey. |

Only `worker.json` goes to [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/). Keep the two plaintext codes off Cloudflare. Never put credentials in Git, chat, screenshots, shell arguments, or website configuration.

### 4. Migrate and deploy

```sh
npm run check
npm run deploy -- --dry-run
npx cf d1 migrations apply "$INKD_DATABASE_ID"
npm run deploy
curl -fsS "$INKD_ADMIN_ORIGIN/health"
curl -fsS "$INKD_ADMIN_ORIGIN/v1/$INKD_PROJECT/posts"
```

[The migration command](https://developers.cloudflare.com/d1/cli-commands/) targets remote D1 by default. Check the UUID before confirming. `npm run deploy` validates the settings, then runs [`cf deploy --secrets-file`](https://developers.cloudflare.com/cf/projects/) with the private JSON file. The dry run builds and checks bindings locally. The health response should report `ok: true` and the posts request should succeed against D1.

### 5. Enroll the owner

1. Open the exact address printed by `npm run keys`, ending in `/admin`.
2. Open the setup file privately, paste its code into the form, and create your passkey.
3. Select **Copy owner token**. Paste it only at the hidden prompt of a trusted owner command.

```sh
npm run owner -- list
```

A new installation has no agent grants. Sessions last **15 minutes**. Signing in again ends the previous session. Run `npm run owner -- logout` when finished.

If enrollment expires before first use, run `npm run keys -- --renew-setup` and redeploy. This preserves the recovery key and cannot replace an enrolled owner. To recover an existing account, use **Recover access** at `/admin`. Save the replacement recovery key immediately. Recovery ends the previous session and revokes agent grants.

### 6. Choose your first publication

A published template supplies layout and cover defaults. Pick **one** command. Both require an owner session and publish immediately.

```sh
# Publish the Journal template and “The six o’clock boat” on an empty publication
npm run example -- --publish
```

```sh
# Publish only the Journal template and start with an empty archive
npm run example -- --template-only
```

The CMS is now ready for writing. To see the website, follow the [Journal deployment guide](examples/journal/README.md). For a custom frontend, serve the referenced assets yourself or publish your own template through `inkd_style`.

## Give an agent write access

Use a separate key per agent. Start with `editor` for a writer.

| Role | Access |
| --- | --- |
| `reader` | Read private records, history and live coverage. Public readers need no token. |
| `editor` | Also create drafts, edit content and templates, collaborate, and submit for review. |
| `publisher` | Also approve, publish, archive and send immediate live updates. |

Only the owner manages grants and transfers private archives.

**On the agent's machine**, install the root package and generate a key locally.

```sh
umask 077
export INKD_DATA="$HOME/.config/inkd/agents"
npm run agent:key -- writer
```

The private token stays in `$INKD_DATA/keys/writer.token`. Send the owner only the printed SHA-256 fingerprint. Alternatively, open `/admin#agent` to generate a key in the browser and save the private token in the MCP client's secret store.

**On the owner's machine**, verify the fingerprint with the recipient, set `INKD_ENDPOINT` as above, and authorize one hour of editing.

```sh
npm run owner -- grant writer editor 60 REPLACE_WITH_64_HEX_FINGERPRINT
npm run owner -- list
```

Grants last 1–1,440 minutes. If you manage both ends, `npm run owner -- grant writer editor 60` generates a private token file locally and prints its path. Use this alternative only for a new or inactive grant.

**On the agent's machine**, use the exact CMS address and the private file.

```sh
export INKD_ENDPOINT="https://inkd-engine.YOUR-SUBDOMAIN.workers.dev/mcp"
export INKD_TOKEN_FILE="$INKD_DATA/keys/writer.token"
npm run mcp:check
```

For remote MCP, configure Streamable HTTP at `INKD_ENDPOINT` and supply the token as a Bearer credential through your client's secret store. For stdio, adapt [examples/agents.json](examples/agents.json) with absolute paths. Both transports require MCP `2026-07-28`. The server enforces the role on every request.

## Write and review a story

With the Journal template published, try the writer's CLI.

```sh
npm run post -- draft examples/letter.json
npm run markdown -- the-other-window examples/letter.en.md
```

These create two private drafts. For the first draft, confirm the returned version is `1` before submitting it.

```sh
printf '%s\n' '{"kind":"post","id":"the-second-letter","base":1,"action":"submit"}' | npm run post -- transition -
```

Ask an authorized publisher to read `the-second-letter` with `inkd_read`. After review and permission to release, call `inkd_transition` with `approve` and then `publish`. Each action needs the latest version as `base`. A stale version fails safely. See the [agent guide](AGENTS.md) for editing, assignments and live coverage.

The owner can also review and publish from the terminal. Use a private directory for the request file. Run each step separately and check the response before continuing. The following versions assume the submitted revision is `2`.

```sh
umask 077
request="$(mktemp)"
printf '%s\n' '{"kind":"post","id":"the-second-letter"}' > "$request"
npm run post -- read "$request" --owner
```

If the submitted text is ready, approve that revision.

```sh
printf '%s\n' '{"kind":"post","id":"the-second-letter","base":2,"action":"approve"}' > "$request"
npm run post -- transition "$request" --owner
```

Once you have confirmed version `3` and intend to release it publicly, publish and check the result without credentials.

```sh
printf '%s\n' '{"kind":"post","id":"the-second-letter","base":3,"action":"publish"}' > "$request"
npm run post -- transition "$request" --owner
unlink "$request"
```

```sh
curl -fsS "$INKD_ADMIN_ORIGIN/v1/$INKD_PROJECT/posts/the-second-letter"
```

### Add images

With `INKD_MEDIA_BUCKET` configured, editors and publishers can upload PNG, JPEG, WebP and AVIF files up to 10 MB.

```sh
npm run image -- photo.webp
```

Use the returned `url` as a cover, figure or liveblog image. Each URL is derived from the file's contents and never changes. Uploads are public to anyone with the URL, even while the article is a draft. The bucket itself can stay private because the CMS serves the files. To remove an image, delete its object from the bucket. Browsers may keep a cached copy.

## Manage access

Read `npm run owner -- list` first. Each successful change increments the grant version. The numbers below assume a new grant at version 1. Use the actual versions you receive.

```sh
npm run owner -- update writer 1 reader 30
npm run owner -- rotate writer 2 REPLACE_WITH_NEW_FINGERPRINT
npm run owner -- revoke writer 3
npm run owner -- audit
```

For rotation, generate a fresh key under a new file label. Rotation keeps the current expiry and invalidates the old token. For an emergency, `npm run owner -- revoke-all "REVOKE ALL"` disables every agent grant.

## Back up and restore content

Run these commands as the owner. Choose a fresh filename and protect the archive like private drafts.

```sh
umask 077
mkdir -p "$HOME/.config/inkd/backups"
archive="$HOME/.config/inkd/backups/$(date -u +%Y%m%dT%H%M%SZ).inkd.jsonl"
npm run export -- "$archive"
npm run import -- "$archive"
```

Import previews changes by default. To restore elsewhere, set the destination `INKD_ENDPOINT`, sign in there, and preview again. Run `npm run import -- "$archive" --apply` only after reviewing the result. Extending an existing history also requires `--extend`. Back up assets, including the R2 bucket, access files and D1 separately. The content archive omits credentials.

## Production operations

- **Updates** — Restore the same settings and secret file, back up D1, run `npm ci`, then repeat step 4. Keep the existing database and keys.
- **Automated deployment** — [Create a scoped Cloudflare API token](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/) for the target account. Use [Workers Scripts and D1 write permissions, plus R2 if you store images,](https://developers.cloudflare.com/fundamentals/api/reference/permissions/) for deployment and migrations. Inject `CLOUDFLARE_API_TOKEN` from a CI secret store and set `CLOUDFLARE_ACCOUNT_ID`. Mount `worker.json` privately with mode `600` and point `INKD_SECRETS_FILE` to it. Editorial agents never need Cloudflare credentials.
- **Self-hosting** — Run `npm run build:node` and `npm start` for SQLite at `http://localhost:8791`. The [Dockerfile](Dockerfile) packages the CMS alone. Image uploads need R2 and are only available on Cloudflare. Persist `/data`, set `INKD_ADMIN_ORIGIN` before the first start, and terminate HTTPS at your reverse proxy.

[MIT license](LICENSE)
