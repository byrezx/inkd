# Inkd

**The agent-native CMS.** Publishing without a dashboard.

Inkd gives your agents a shared editorial workflow over [MCP](https://modelcontextprotocol.io/specification/2026-07-28). Writers draft articles, reviewers check revisions, and publishers decide what goes live. Your website reads the published edition over HTTP. Editing a live story leaves the previous edition online until you publish again.

Install Inkd with npm. Your project holds a config file and your content, and Inkd supplies the server, the MCP tools and the commands. Run it on your computer, on your own server, or on one Cloudflare Worker with one D1 database.

[Quick start](#quick-start) · [Raw material](#start-from-raw-material) · [Use it in your app](#use-it-in-your-app) · [Cloudflare](#deploy-to-cloudflare) · [Agent access](#give-an-agent-write-access) · [Backups](#back-up-and-restore-content)

## Quick start

You need Node.js 24.13 or newer and a browser that supports passkeys. The npm package is `inkd-cms`. Its command is `inkd`.

```sh
npx inkd-cms@latest init my-publication
cd my-publication
npm install
npm run dev
```

New projects pin the version you used to create them. For an existing app, run `npm install --save-exact inkd-cms`, then `npx inkd init` and `npx inkd dev` from the app's root.

If your project uses a release archive through v1.1.1 with a dependency named `inkd`, remove that dependency before installing `inkd-cms`. Update imports such as `inkd/config` to `inkd-cms/config` in your configuration and application code. Keep your existing config filenames and data. GitHub Packages users can continue using `@byrezx/inkd`.

<details>
<summary>Install a release archive directly</summary>

Download the [latest release](https://github.com/byrezx/inkd/releases/latest) and check its SHA-256 checksum. Keep the archive with the project for future installs.

```sh
mkdir my-publication
cd my-publication
release=https://github.com/byrezx/inkd/releases/latest/download
curl -fsSLO "$release/inkd.tgz"
curl -fsSLO "$release/inkd.tgz.sha256"
shasum -a 256 -c inkd.tgz.sha256 && npm install ./inkd.tgz
npx --no-install inkd init
npx --no-install inkd dev
```

For an existing app, skip the first two commands and run the rest in the app's root. Run the app and CMS in separate terminals.

</details>

<details>
<summary>Install from GitHub Packages</summary>

<!-- github-packages-start -->
GitHub requires [registry authentication](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-npm-registry) even for public npm packages. Sign in with your GitHub username and a classic personal access token with `read:packages` at the password prompt. Keep credentials out of the project.

```sh
npm login --scope=@byrezx --auth-type=legacy --registry=https://npm.pkg.github.com
npx @byrezx/inkd@latest init my-publication
cd my-publication
npm install
npm run dev
```

For an existing app, sign in as above, run `npm install --save-exact @byrezx/inkd`, then `npx inkd init` and `npx inkd dev`.
<!-- github-packages-end -->

With this installation, use `@byrezx/inkd` in place of `inkd-cms` in package imports below, for example `@byrezx/inkd/config`. The CLI command remains `inkd`.

</details>

<details>
<summary>Build from a checkout instead</summary>

```sh
git clone https://github.com/byrezx/inkd.git
cd inkd
npm ci
mkdir ../my-publication
archive=$(npm pack --silent --pack-destination ../my-publication)
INKD_PACKAGE="file:./$archive" node bin/inkd.mjs init ../my-publication
cd ../my-publication
npm install
npm run dev
```

For an existing Next.js, React or Node app, clone Inkd and run `npm ci` in the checkout as above. Then run these commands from the checkout, replacing `../my-app` with your app's path. `init` keeps your existing scripts and configuration and adds missing private data exclusions to `.gitignore`. Run your app and the CMS in separate terminals.

```sh
archive=$(npm pack --silent --pack-destination ../my-app)
cd ../my-app
npm install "./$archive"
npx inkd init
npx inkd dev
```

</details>

A site that only reads published content can [use the standalone reader](#use-it-in-your-app) without installing Inkd in the frontend.

The first start prints the owner address and two private file paths.

1. Open the address ending in `/admin`. Select **Open file** and choose `.data/access.json.setup`, or paste the code from that file. Select **Create passkey** and confirm on your device.
2. Move `.data/access.json.recovery` to a secure offline location. Anyone with that file can replace your passkey. Select **Continue to workspace**.

The setup code works once and expires after 24 hours. If it expires before setup, run `npx inkd key --renew-setup` in the project and restart the local server. Use the [Cloudflare instructions](#deploy-to-cloudflare) for a Worker.

Select **Copy owner token**, then run these commands in a second terminal. Owner commands ask for the token at a hidden prompt. The token expires in 15 minutes. Return to `/admin` to sign in again.

```sh
npx inkd example --publish     # sample template and story, optional
npx inkd key writer            # creates a private key, prints its fingerprint
npx inkd owner grant writer editor 60 FINGERPRINT
```

If you want only the Journal template on an empty English publication, the owner can run `npx inkd example --template-only` instead of publishing the sample story. Both commands publish immediately.

A new project includes `.mcp.json` and `AGENTS.md`, so an MCP client opened in this folder can start as that writer. Check the connection with `INKD_TOKEN_FILE=.data/keys/writer.token npx inkd check`.

The optional [Journal website](https://github.com/byrezx/inkd/blob/main/examples/journal/README.md) and its frontend dependencies stay out of the core install. To use Journal, run these commands in a second terminal.

```sh
npx inkd add site
cd site
npm install
npm run dev
```

The command downloads Journal from the matching GitHub tag. For a source build, run `INKD_SITE_SOURCE=../inkd/examples/journal npx inkd add site` to use the same checkout. In both cases Inkd verifies SHA-256 hashes before writing the files. Journal gets the public types and language helper directly, so it can build independently of the CMS. The generated `site.config.ts` contains the public CMS address, project and languages. To target the configured Worker, use `npx inkd add site --remote`. If you change these settings later, update the website's config or environment too.

### Commands

| Command | What it does |
| --- | --- |
| `init`, `add reader`, `add site`, `add cloudflare` | Create a project, copy the public reader, add a website, add hosting |
| `dev`, `start` | Run the CMS |
| `owner`, `key`, `check`, `doctor` | Manage and diagnose access |
| `preview`, `diff` | Preview a private post and compare revisions |
| `ingest`, `markdown`, `image`, `call` | Create drafts, upload images, call any tool |
| `export`, `import` | Back up and restore content |
| `keys`, `migrate`, `deploy` | Set up and deploy to Cloudflare |

Add `--remote` to send a command to the Cloudflare address in your config. Run `npx inkd help` for the full list.

### Diagnose an installation

Run `npx inkd doctor` from the project directory with the CMS running. It checks the configuration, owner origin, local SQLite integrity, migrations and server protocol. Set `INKD_TOKEN_FILE` to include an authenticated check of the project and languages. Use `--remote` to skip local files and check your Worker. A failed check returns a nonzero exit status. Diagnostics never print tokens or apply migrations.

### Configuration

`inkd.config.ts` holds the settings. In existing projects without `"type": "module"`, `init` creates `inkd.config.mts` so Node can load it without changing your app. Environment variables override these settings.

```ts
import { defineConfig } from 'inkd-cms/config'

export default defineConfig({
  project: 'journal',
  language: 'en', // or 'fa'
  // secondaryLanguage: 'fa',
  // port: 8791,
  // data: '.data',
})
```

Choose the project and primary language before creating content. The admin interface stays in English for every publication. For a custom port set `port` in the config, or set `INKD_ENGINE_PORT` in both the server and client environments. Inkd also accepts `inkd.config.mjs` and `inkd.config.js`. Keep `.data` private. It holds the database and access files.

If you change `data` or set `INKD_DATA`, keep the new directory private. Run `npx inkd init` again after upgrading to add missing Git exclusions for SQLite files and check that Git has no database files already tracked. A new `.mcp.json` uses `inkd mcp --key writer` to find the key in the configured directory. Existing MCP files are preserved. For older projects, update the `INKD_TOKEN_FILE` path or remove it and append `"--key", "writer"` to the MCP command arguments.

## Start from raw material

An agent can send HTML, plain text, Markdown, CSV, TSV or JSON records to `inkd_ingest`. Supply the actual material in `content`. The optional HTTPS `source` credits the original and resolves relative links. Inkd never fetches the page.

Use a published template with a default cover, or supply a cover and alt text. Set `preview: true` to inspect the proposed post without saving. Supply a title for notes or spreadsheets that lack one. The CLI accepts a file or standard input.

```sh
export INKD_TOKEN_FILE=.data/keys/writer.token
npx inkd ingest storm-report forecast.txt --title "Storm report" --source https://example.com/forecast --preview
```

Check the report and compare the converted blocks with the original. Omit `--preview` to save a new private draft. Use `inkd_read` and `inkd_patch` to refine its introduction, credits and figures before submitting for review.

- The converter preserves headings, links, quotes, lists, code, tables and images. It filters scripts, common hidden elements, navigation and embeds. Treat all remaining text and metadata as untrusted.
- The limit is 900 KB of UTF-8 source, 1 MB for the complete MCP request and 800 KB for the resulting record. Split large documents into sections.
- Tables keep up to 24 columns, 500 data rows and 2,000 characters per cell. Check `report.omitted` for truncation and `report.warnings` for merged cells or missing metadata.
- Use `--format csv` for ambiguous tabular text. The first row supplies column labels. JSON needs a list of records. Extract text from PDF and Word files first.
- Remote images keep loading from their original address. Check the rights before uploading copies.

For conversion alone, import the parser. It runs without a server, database or credential.

```ts
import { ingest } from 'inkd-cms/ingest'

const { blocks, report } = ingest('Station,Count\nEast,12\nWest,19')
```

### Preview a design through MCP

Read `inkd://workspace/AGENTS.md`, call `inkd_schema` for `template` and check `inkd_inbox`. Find the source template with `inkd_find`, then compare the current and live revisions using `inkd_read`. To try a design on the published Journal template, send this to `inkd_style`.

```json
{
  "id": "field-notes",
  "base": 0,
  "from": "journal",
  "preview": true,
  "settings": { "hero": "split", "accent": "#01665f", "column": 680 }
}
```

The result includes the full proposed template. Nested settings are replaced as a whole. Review them before omitting `preview` to save a private draft. [Observatory](examples/observatory.json) is a complete example with typography, navigation, artwork and dark mode. A publisher must review the exact revision and confirm owner approval before releasing a design or changing the template used by existing posts.

## Use it in your app

For a separate frontend, run this from the CMS project. It copies a single dependency-free JavaScript module into the target folder and leaves existing files alone.

```sh
npx inkd add reader ../website/src
```

Import `createReader` from `./inkd-reader.mjs` in that folder. The copy stays at the version you generated. To update it, generate a fresh copy in another folder and review the changes.

For TypeScript declarations and package updates, install `inkd-cms` and import from `inkd-cms` or `inkd-cms/client`. npm installs the full CMS dependencies, but importing the reader loads just the public client. This example uses Next.js revalidation.

```ts
import { createReader } from 'inkd-cms'

const inkd = createReader({
  origin: process.env.INKD_ORIGIN!,
  init: { next: { revalidate: 60 } },
})

const stories = await inkd.posts()
const story = await inkd.post('hello-world') // null if it is not published
const title = story?.post.title
const heading = title?.en ?? title?.fa
```

Only configured languages appear in localized fields. A single-language publication returns one key, either `en` or `fa`. A bilingual publication supplies both keys and falls back to the primary text for missing translations.

`inkd-cms/contracts/model` exports the content types. To run the CMS inside your own Node server, use the engine. It takes a standard `Request` and returns a `Response`. The engine loads passkey verification, MCP handling and source conversion on demand.

```ts
import { createEngine } from 'inkd-cms/engine'

const engine = createEngine({ data: '.data', access: process.env.INKD_ACCESS! })
const response = await engine.fetch(request)
```

## Deploy to Cloudflare

```sh
npx inkd add cloudflare
```

This adds the hosting files and prints the packages to install. Install them, then sign in and create a database.

```sh
npx cf auth login
npx cf auth whoami
npx cf d1 create --name inkd
```

Confirm the account before continuing. With several accounts, set `CLOUDFLARE_ACCOUNT_ID`. Find your [workers.dev subdomain](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) in Workers & Pages, then add this to `inkd.config.ts`.

```ts
cloudflare: {
  origin: 'https://inkd-engine.YOUR-SUBDOMAIN.workers.dev',
  database: { id: 'D1_UUID' },
  // images: 'inkd-media',
},
```

The origin is permanent because passkeys depend on the hostname. If you plan to use a custom domain, connect it first. To let agents upload images, run `npx cf r2 buckets create --name inkd-media` and set `images`. Without it, images must be bundled with the website or already hosted over HTTPS.

```sh
npx inkd keys
npx inkd deploy --dry-run
npx inkd migrate
npx inkd deploy
```

`keys` writes three files to `~/.config/inkd/inkd-engine` and refuses to overwrite them.

| File | How to protect it |
| --- | --- |
| `worker.json` | Store in an encrypted vault. Reuse for deployments. It holds the project, origin and hashes of the initial codes. |
| `worker.json.setup` | One-time enrollment code. It expires in 24 hours. Delete it after enrollment. |
| `worker.json.recovery` | Move to a separate offline vault. Anyone with this code can replace the owner passkey. |

Only `worker.json` goes to [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/). Never put credentials in Git, chat, screenshots, shell arguments or website configuration.

Open the address printed by `keys`, ending in `/admin`, and enroll with the setup code. Then use the owner commands with `--remote`.

```sh
npx inkd owner list --remote
npx inkd example --publish --remote
```

Owner sessions last **15 minutes**. Signing in again ends the previous one. If the setup code expires unused, run `npx inkd keys --renew-setup` and redeploy. To recover an existing account, use **Recover access** at `/admin` and save the replacement key immediately. Recovery revokes agent grants.

## Give an agent write access

Use a separate key per agent. Start with `editor` for a writer.

| Role | Access |
| --- | --- |
| `reader` | Read private records, history and live coverage. Public readers need no token. |
| `editor` | Also create drafts, edit content and templates, collaborate, and submit for review. |
| `publisher` | Also approve, publish, archive and send immediate live updates. |

Only the owner manages grants and transfers private archives.

**On the agent's machine**, run `npx inkd key writer`. The private token stays in `.data/keys/writer.token`. Send the owner only the printed SHA-256 fingerprint. You can also create a key in the browser at `/admin#agent`.

**On the owner's machine**, verify the fingerprint with the recipient and grant one hour of editing.

```sh
npx inkd owner grant writer editor 60 REPLACE_WITH_64_HEX_FINGERPRINT --remote
```

Grants last 1–1,440 minutes. For remote MCP, configure Streamable HTTP at your address followed by `/mcp`, and supply the token as a Bearer credential through your client's secret store. For stdio, use `npx inkd mcp` as in the generated `.mcp.json`. Both transports require MCP `2026-07-28`. The server enforces the role on every request.

## Preview a private post

Run your trusted local Journal site from version 1.1.0 or newer. From the CMS project, with `INKD_TOKEN_FILE` set, run `npx inkd preview my-story 2`. Replace the slug and revision with the ones you want to read. Add `--owner` to use the hidden owner prompt instead, or `--remote` for content from the configured Worker.

Open the private link on the same computer within five minutes. The terminal serves only that revision, once. It closes after delivery. Journal removes the handoff code from the address bar and renders the post in the usual reader with a preview badge. To reload, run the command again. Keep the link private. External images still load from their source.

The default reader is `http://localhost:5173`. Set `INKD_PREVIEW_SITE` to your local Journal origin if it differs. Set `INKD_PREVIEW_LANGUAGE` to a configured language to check a translation. Never point this at an untrusted local app. A custom authenticated client can call `inkd_preview` with `id` and `version` to receive the private edition and published design directly. No agent key goes to Journal.

## Check a draft before review

Call `inkd_validate` with the record kind, ID and exact version. For example, run this in a project with the bundled Journal images and `INKD_TOKEN_FILE` set.

```sh
echo '{"kind":"post","id":"my-story","version":2,"assets":["/icon.svg","/relay.svg","/ridge.webp","/swallow.webp"]}' | npx inkd call validate -
```

Review the error and warning counts and field paths. The check reports missing published dependencies, invalid data, missing images and translation gaps. Supply the website's actual image paths in `assets`. Without a list, bundled images need manual verification. Inkd checks its own uploaded images in storage and never fetches third-party URLs from a draft. The report is advisory and does not approve a revision.

## Compare revisions

With an agent key in `INKD_TOKEN_FILE`, run `npx inkd diff post my-story` to compare the current draft with the live edition. Supply two version numbers to compare a specific pair, for example `npx inkd diff post my-story 2 5`. With no separate live edition, the default base is the previous revision or an empty record.

The private `inkd_diff` tool returns field paths and before and after values. Arrays are compared by position. Follow `next` as `offset` with the same version numbers for subsequent pages of 25 changes. Read truncated fields with `inkd_read`. Treat the comparison as private content.

## Give editorial feedback

Use `inkd_comment` with `{"kind":"post","id":"my-story","base":2,"path":["deck","en"],"note":"Name the source here."}`. The path is optional. Comments leave the revision unchanged. A publisher can pass the same fields to `inkd_request_changes` to return a submitted or approved revision to draft. The reason stays attached to the reviewed version. The new draft preserves the previous public edition.

Read `inkd_comments` with the kind and ID, optionally filtering by version. Pass the last sequence number as `before` for older pages. Private feedback lives in the database and is excluded from content exports. Back up SQLite or D1 to retain the discussion.

## Write and review a story

With the Journal template published, try the writer's commands. Copy [letter.json](examples/letter.json) and [letter.en.md](examples/letter.en.md) into your project first, and set `INKD_TOKEN_FILE` to the writer's key.

```sh
npx inkd call draft letter.json
npx inkd markdown the-other-window letter.en.md
```

These create two private drafts. For the first draft, confirm the returned version is `1` before submitting it.

```sh
printf '%s\n' '{"kind":"post","id":"the-second-letter","base":1,"action":"submit"}' | npx inkd call transition -
```

Ask an authorized publisher to read `the-second-letter` with `inkd_read`. After review and permission to release, call `inkd_transition` with `approve` and then `publish`. Each action needs the latest version as `base`. A stale version fails safely. See the [agent guide](AGENTS.md) for editing, assignments and live coverage.

The owner can also review and publish from the terminal. Use a private directory for the request file. Run each step separately and check the response before continuing. The following versions assume the submitted revision is `2`.

```sh
umask 077
request="$(mktemp)"
printf '%s\n' '{"kind":"post","id":"the-second-letter"}' > "$request"
npx inkd call read "$request" --owner
```

If the submitted text is ready, approve that revision.

```sh
printf '%s\n' '{"kind":"post","id":"the-second-letter","base":2,"action":"approve"}' > "$request"
npx inkd call transition "$request" --owner
```

Once you have confirmed version `3` and intend to release it publicly, publish and check the result without credentials.

```sh
printf '%s\n' '{"kind":"post","id":"the-second-letter","base":3,"action":"publish"}' > "$request"
npx inkd call transition "$request" --owner
unlink "$request"
```

```sh
curl -fsS http://localhost:8791/v1/journal/posts/the-second-letter
```

## Schedule an approved post

Scheduling uses the exact approved version, including the version increment from approval. Only the owner can authorize a time. A publisher can propose one with `inkd_schedule`. A proposal alone never publishes. Use a future ISO timestamp with seconds and a timezone, for example `2028-05-12T09:00:00+01:00`.

1. Read the approved revision, compare it with the live edition and verify the date and time. Use `inkd_schedules` with the post ID to check existing proposals. Times are returned in UTC.
2. For a direct owner decision, save `{"id":"my-story","base":4,"at":"2028-05-12T08:00:00Z"}` in a private file called `schedule.json`. To accept an agent proposal, include `"confirm":7` with its actual sequence number, version and time.
3. Run `npx inkd call schedule schedule.json --owner` and check for `scheduled`. For Cloudflare add `--remote`. To cancel, call `inkd_unschedule` with the same ID, base and returned `seq`. Only the owner can cancel a confirmed time. To change it, cancel first and create a fresh schedule.

The previous edition stays online until delivery. Editing, restoring, archiving, or requesting changes supersedes the schedule. Manual early publication requires cancellation first. A confirmed time survives logout and server restarts. Account recovery cancels outstanding jobs. Missing dependencies or another editor's active reservation at delivery produce a `blocked` result. Resolve the problem, review the revision and schedule a new time.

The Node server checks on startup and every 30 seconds. The Cloudflare configuration includes a one-minute cron trigger. Run `npx inkd migrate` before deploying to an existing D1 database. Embedded Node servers must call `await engine.runScheduled()` periodically. Each check handles up to 25 due jobs per project. An offline server catches up at its next check. Scheduling does not change the post's displayed date. Schedules stay in the database and are excluded from content exports.

### Add images

With an `images` bucket configured, editors and publishers can upload PNG, JPEG, WebP and AVIF files up to 10 MB.

```sh
npx inkd image photo.webp
```

Use the returned `url` as a cover, figure or liveblog image. Each URL is derived from the file's contents and never changes. Uploads are public to anyone with the URL, even while the article is a draft. The bucket itself can stay private because the CMS serves the files. To remove an image, delete its object from the bucket. Browsers may keep a cached copy.

## Manage access

Read `npx inkd owner list` first. Each successful change increments the grant version. The numbers below assume a new grant at version 1. Use the actual versions you receive.

```sh
npx inkd owner update writer 1 reader 30
npx inkd owner rotate writer 2 REPLACE_WITH_NEW_FINGERPRINT
npx inkd owner revoke writer 3
npx inkd owner audit
```

For rotation, generate a fresh key under a new file label. Rotation keeps the current expiry and invalidates the old token. For an emergency, `npx inkd owner revoke-all "REVOKE ALL"` disables every agent grant.

## Back up and restore content

Run these commands as the owner. Choose a fresh filename and protect the archive like private drafts.

```sh
umask 077
mkdir -p "$HOME/.config/inkd/backups"
archive="$HOME/.config/inkd/backups/$(date -u +%Y%m%dT%H%M%SZ).inkd.jsonl"
npx inkd export "$archive"
npx inkd import "$archive"
```

Import previews changes by default. To restore elsewhere, set `INKD_ENDPOINT` to the destination address ending in `/mcp`, sign in there, and preview again. Run `npx inkd import "$archive" --apply` only after reviewing the result. Extending an existing history also requires `--extend`. Back up assets, including the R2 bucket, access files and D1 separately. The content archive omits credentials.

## Production operations

- **Updates** — Keep the same config and secret file, back up D1, install the new version of `inkd-cms`, then run `npx inkd migrate` and `npx inkd deploy`. Keep the existing database and keys.
- **Automated deployment** — [Create a scoped Cloudflare API token](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/) for the target account. Use [Workers Scripts and D1 write permissions, plus R2 if you store images,](https://developers.cloudflare.com/fundamentals/api/reference/permissions/) for deployment and migrations. Inject `CLOUDFLARE_API_TOKEN` from a CI secret store and set `CLOUDFLARE_ACCOUNT_ID`. Mount `worker.json` privately with mode `600` and point `INKD_SECRETS_FILE` to it. Editorial agents never need Cloudflare credentials.
- **Self-hosting** — `npx inkd start` runs the CMS with SQLite at `http://localhost:8791`. The [Dockerfile](https://github.com/byrezx/inkd/blob/main/Dockerfile) packages the CMS alone. Image uploads need R2 and are only available on Cloudflare. Persist `/data`, set `INKD_ADMIN_ORIGIN` before the first start, and terminate HTTPS at your reverse proxy.

## Work on Inkd itself

See [Contributing to Inkd](https://github.com/byrezx/inkd/blob/main/CONTRIBUTING.md) for feature branches, pull request titles and GitHub releases.

```sh
git clone https://github.com/byrezx/inkd.git
cd inkd
npm ci
npm run check
npm run build:node && npm start
```

### Verify a release locally

Run `npm test` for parser, reader and configuration tests. Run `npm run test:package` to pack the release, install it in a temporary directory, start SQLite, and exercise the generated HTTP and stdio clients against disposable fixtures. Run `npm run build` for the Worker. Check the optional frontend with `npm --prefix examples/journal ci`, `npm --prefix examples/journal run check` and `npm --prefix examples/journal run build`.

The checkout instructions in [Quick start](#quick-start) build a local archive with compiled modules and migrations. To check a tag after a GitHub release, check out that tag, run `npm ci` and run `INKD_RELEASE_TAG="$(git describe --tags --exact-match)" npm run test:package`. This exercises the installed package against the files hosted at the tag.

In a checkout, `npm run check` checks TypeScript without writing files. Use `npm run mcp:check` for the agent connection check that installed projects run with `npx inkd check`.

[MIT license](LICENSE)
