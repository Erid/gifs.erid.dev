import { html, raw } from "hono/html"

export type SharedGif = {
  name: string
  tags: string[]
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
export function sharePage(gif: SharedGif, homeUrl: string) {
  const size = gif.width && gif.height ? { width: gif.width, height: gif.height } : null
  const description = gif.tags.length > 0 ? gif.tags.join(" · ") : null
  return layout({
    homeUrl,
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
      ${
        description &&
        html`<meta name="description" content="${description}" />
          <meta property="og:description" content="${description}" />`
      }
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
          ${
            gif.tags.length > 0 &&
            html`<ul class="tags" aria-label="Tags">
              ${gif.tags.map((tag) => html`<li>${tag}</li>`)}
            </ul>`
          }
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
export function deadLinkPage(homeUrl: string) {
  return layout({
    homeUrl,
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

function layout({
  homeUrl,
  title,
  head,
  body,
}: {
  homeUrl: string
  title: string
  head: unknown
  body: unknown
}) {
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
        <header>
          <div class="bar">
            <a class="brand" href="${homeUrl}">
              <span class="logo" aria-hidden="true">${raw(LOGO_ICON)}</span>GIF Share
            </a>
          </div>
        </header>
        <main>${body}</main>
      </body>
    </html>`
}

/** Keeps the owner's name, adding `.gif` when it lacks one, so the download opens as an image. */
function downloadName(name: string): string {
  return /\.gif$/i.test(name) ? name : `${name}.gif`
}

// The ImagePlay icon from lucide-react, which the web app's LogoMark shows. Inline, as the CSP
// allows no other source. A plain string with no user input, so `raw` inserts it as is.
const LOGO_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 15.003a1 1 0 0 1 1.517-.859l4.997 2.997a1 1 0 0 1 0 1.718l-4.997 2.997a1 1 0 0 1-1.517-.86z"/><path d="M21 12.17V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6"/><path d="m6 21 5-5"/><circle cx="9" cy="9" r="2"/></svg>`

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
    --secondary: oklch(0.955 0.008 286);
    --secondary-foreground: oklch(0.27 0.03 286);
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
      --secondary: oklch(0.27 0.015 286);
      --secondary-foreground: oklch(0.97 0.005 286);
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
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    border-bottom: 1px solid var(--border);
    background: color-mix(in oklch, var(--background) 80%, transparent);
    backdrop-filter: blur(12px);
  }
  .bar { max-width: 72rem; margin: 0 auto; padding: 0.75rem 1rem; }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    border-radius: 0.375rem;
    color: inherit;
    font-size: 1.125rem;
    font-weight: 600;
    letter-spacing: -0.025em;
    text-decoration: none;
  }
  .brand:focus-visible { outline: 3px solid var(--primary); outline-offset: 2px; }
  .logo {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    border-radius: 0.75rem;
    background: var(--primary);
    color: var(--primary-foreground);
  }
  .logo svg { width: 1rem; height: 1rem; }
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
  .tags { display: flex; flex-wrap: wrap; gap: 0.375rem; margin: 0 0 0.75rem; padding: 0; list-style: none; }
  .tags li {
    padding: 0.125rem 0.5rem;
    border-radius: 999px;
    background: var(--secondary);
    color: var(--secondary-foreground);
    font-size: 0.75rem;
    font-weight: 500;
    overflow-wrap: anywhere;
  }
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
