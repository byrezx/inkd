# Inkd Journal

Journal is an optional English publication built with React, Vinext, Three.js and ECharts. It reads public content from the Inkd HTTP API. Its Worker has no D1 binding, owner session, agent token or access to private drafts.

## Use it in your project

In a folder created with `npx inkd init`, run `npx inkd add site`. It downloads the versioned website into `site/`, verifies each file and writes the public CMS settings to `site.config.ts`. Then start both.

```sh
npx inkd dev
# in a second terminal
cd site && npm install && npm run dev
```

Inkd runs at `http://localhost:8791`. The rest of this page works from a checkout of the Inkd repository.

## Deploy the example

Finish the [CMS setup](../../README.md#deploy-to-cloudflare) first. For the sample story, publish the [Journal template](starter/journal.json) and [The six o’clock boat](starter/hello-world.json) with `npx inkd example --publish --remote` on an empty publication.

Run these commands from the **repository root**. Keep the root dependencies installed for the shared [contracts](../../contracts/).

```sh
export INKD_SITE_NAME=inkd-site
export INKD_ORIGIN="https://inkd-engine.YOUR-SUBDOMAIN.workers.dev"
export INKD_PUBLIC_URL="https://inkd-site.YOUR-SUBDOMAIN.workers.dev"
export INKD_PROJECT=journal
export INKD_LANGUAGE=en

npm --prefix examples/journal ci
npm --prefix examples/journal run check
npm --prefix examples/journal run deploy -- --dry-run
npm --prefix examples/journal run deploy
```

Replace the subdomain with your own. `INKD_ORIGIN` is the CMS origin without `/mcp`. `INKD_PUBLIC_URL` is the reader's canonical origin without a trailing slash. Use an unused Worker name, and match the CMS project and language settings. Only public settings belong on this Worker.

Open `/en/hello-world` on the website. You can also check the article and discovery files directly.

```sh
curl -fsS "$INKD_PUBLIC_URL/en/hello-world.md"
curl -fsS "$INKD_PUBLIC_URL/llms.txt"
curl -fsS "$INKD_PUBLIC_URL/feed.xml"
```

## Make it yours

- **Design** — Try [Observatory](../observatory.json) or [Dusk](../dusk.json) with `preview: true` in `inkd_style`. Run `npx inkd call style examples/dusk.json` from a checkout with editor access to create a private template draft. Publish the template through the normal review process. Set `template` on an individual post, or publish a `routes` record with ID `site` to select the site's template. Set `useForAllPosts` to apply it to existing posts too.
- **Navigation** — The default archive and About paths are `/en/stories` and `/en/about`. Change `archive` and `about` in the same `routes` record. A post with `page: true` uses its ID as a standalone page slug.
- **Live coverage** — [An opening](../live-open.json) and [an update](../live-update.json) show the inputs for `inkd_stream_open` and `inkd_stream_post`. Publisher writes appear immediately. Use `/en/live/night-watch` for the example and append `.md` for Markdown.
- **Code** — Replace components, styles and assets in this folder and redeploy the website. Content and template changes through MCP do not require a rebuild.

To use another frontend, read `/v1/{project}/routes`, `/v1/{project}/posts`, `/v1/{project}/posts/{slug}` and `/v1/{project}/streams` on the CMS. Copy or replace any relative image URLs from [public](public/).
