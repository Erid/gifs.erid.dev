import { html, raw } from "hono/html"

export type SharedGif = {
  name: string
  width: number | null
  height: number | null
  /** Absolute URLs, as link previews need them. */
  pageUrl: string
  imageUrl: string
}

/**
 * Headers for both share pages. The pages run no script and load only their own image, so the
 * policy allows nothing else. `no-referrer` keeps the token out of other sites' logs when a
 * visitor follows a link, and `noindex` keeps shared GIFs out of search results.
 */
export const SHARE_PAGE_HEADERS = {
  "Content-Security-Policy":
    "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
}

/**
 * The page a share link opens: the GIF, its name, and links to open or download it. The Open
 * Graph tags give chat apps a preview. `html` escapes every interpolated value.
 */
export function sharePage(gif: SharedGif) {
  const size = gif.width && gif.height ? { width: gif.width, height: gif.height } : null
  return layout({
    title: gif.name,
    head: html`
      <meta property="og:site_name" content="GIF Share" />
      <meta property="og:type" content="website" />
      <meta property="og:title" content="${gif.name}" />
      <meta property="og:url" content="${gif.pageUrl}" />
      <meta property="og:image" content="${gif.imageUrl}" />
      <meta property="og:image:type" content="image/gif" />
      ${
        size &&
        html`<meta property="og:image:width" content="${size.width}" />
          <meta property="og:image:height" content="${size.height}" />`
      }
      <meta name="twitter:card" content="summary_large_image" />
    `,
    body: html`
      <figure>
        <img
          src="${gif.imageUrl}"
          alt="${gif.name}"
          ${size && html`width="${size.width}" height="${size.height}"`}
        />
        <figcaption>
          <h1>${gif.name}</h1>
          <p class="actions">
            <a class="button" href="${gif.imageUrl}">Open image</a>
            <a class="button" href="${gif.imageUrl}" download="${downloadName(gif.name)}"
              >Download</a
            >
          </p>
        </figcaption>
      </figure>
    `,
  })
}

/** Shown for unknown, revoked and deleted links, with a 404 status. */
export function deadLinkPage() {
  return layout({
    title: "Link not available",
    head: html``,
    body: html`
      <section class="message">
        <h1>This link doesn’t work anymore</h1>
        <p>The GIF may have been deleted, or its owner stopped sharing it.</p>
      </section>
    `,
  })
}

function layout({ title, head, body }: { title: string; head: unknown; body: unknown }) {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <meta name="referrer" content="no-referrer" />
        <title>${title} · GIF Share</title>
        ${head}
        <style>
          ${raw(STYLES)}
        </style>
      </head>
      <body>
        <header><span class="logo" aria-hidden="true"></span>GIF Share</header>
        <main>${body}</main>
      </body>
    </html>`
}

/** Keeps the owner's name, adding `.gif` when it lacks one, so the download opens as an image. */
function downloadName(name: string): string {
  return /\.gif$/i.test(name) ? name : `${name}.gif`
}

// The web app's palette (apps/web/src/index.css), light and dark, without its build step. A
// plain string so it stays readable; `raw` inserts it as is, as it holds no user input.
const STYLES = `
  :root {
    color-scheme: light dark;
    --background: oklch(0.985 0.002 286);
    --foreground: oklch(0.21 0.02 286);
    --muted: oklch(0.5 0.02 286);
    --card: oklch(1 0 0);
    --border: oklch(0.91 0.008 286);
    --primary: oklch(0.54 0.22 287);
    --primary-foreground: oklch(0.985 0 0);
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --background: oklch(0.16 0.012 286);
      --foreground: oklch(0.97 0.005 286);
      --muted: oklch(0.72 0.015 286);
      --card: oklch(0.205 0.014 286);
      --border: oklch(1 0 0 / 10%);
      --primary: oklch(0.7 0.17 287);
      --primary-foreground: oklch(0.16 0.012 286);
    }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    background: var(--background);
    color: var(--foreground);
    font: 16px/1.5 system-ui, sans-serif;
  }
  header { display: flex; align-items: center; gap: 0.5rem; padding: 1rem 1.5rem; font-weight: 600; }
  .logo { width: 1.5rem; height: 1.5rem; border-radius: 0.4rem; background: var(--primary); }
  main { flex: 1; display: grid; place-items: center; padding: 1rem; }
  figure {
    margin: 0;
    /* A fixed width, so small GIFs scale up instead of shrinking the card. */
    width: min(100%, 40rem);
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: 0.75rem;
    background: var(--card);
  }
  img {
    display: block;
    width: 100%;
    height: auto;
    max-height: 75dvh;
    object-fit: contain;
    background: var(--border);
  }
  figcaption { padding: 1rem 1.25rem 1.25rem; }
  h1 { margin: 0 0 0.75rem; font-size: 1.125rem; overflow-wrap: anywhere; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0; }
  .button {
    padding: 0.5rem 0.875rem;
    border: 1px solid var(--border);
    border-radius: 0.5rem;
    color: inherit;
    font-size: 0.875rem;
    font-weight: 500;
    text-decoration: none;
  }
  .button:first-child {
    border-color: var(--primary);
    background: var(--primary);
    color: var(--primary-foreground);
  }
  .button:focus-visible { outline: 3px solid var(--primary); outline-offset: 2px; }
  .message { max-width: 28rem; text-align: center; }
  .message p { color: var(--muted); }
`
