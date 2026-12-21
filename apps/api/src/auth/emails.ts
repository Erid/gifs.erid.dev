import { html } from "hono/html"
import type { MailMessage } from "../mail/mailer"

/** The link that sets a new password. Expires after an hour (Better Auth's default). */
export function resetPasswordEmail(to: string, url: string): MailMessage {
  return accountEmail(to, "Reset your Loopshelf password", {
    preheader: "Use this link within an hour to choose a new Loopshelf password.",
    heading: "Reset your password",
    intro: "Someone asked to reset the password for your Loopshelf account.",
    action: { label: "Choose a new password", url },
    notes: [
      "The link works for one hour.",
      "If you didn't ask for this, ignore this email. Your password stays the same.",
    ],
  })
}

/** The link that confirms the address belongs to the account holder. */
export function verifyEmailEmail(to: string, url: string): MailMessage {
  return accountEmail(to, "Confirm your Loopshelf email", {
    preheader: "Confirm this address to finish setting up your Loopshelf account.",
    heading: "Confirm your email",
    intro: "Confirm that this address belongs to your Loopshelf account.",
    action: { label: "Confirm email", url },
    notes: ["If you didn't create an account, ignore this email."],
  })
}

/** What an account email says. The HTML and plain-text bodies are both rendered from it. */
type EmailContent = {
  /** The inbox preview line: why the email arrived. */
  preheader: string
  heading: string
  intro: string
  /** The one thing the recipient should do. */
  action: { label: string; url: string }
  /** Quieter supporting lines below the action. */
  notes: string[]
}

function accountEmail(to: string, subject: string, content: EmailContent): MailMessage {
  return { to, subject, text: plainText(content), html: String(layout(content)) }
}

function plainText({ heading, intro, action, notes }: EmailContent) {
  return ["Loopshelf", heading, intro, `${action.label}:\n${action.url}`, ...notes].join("\n\n")
}

/** The Loopshelf colours from the web app's light theme (apps/web/src/index.css), as hex. */
const colors = {
  primary: "#6d4ae4",
  onPrimary: "#ffffff",
  text: "#171721",
  muted: "#62626e",
  page: "#efeff5",
  card: "#ffffff",
  border: "#e0e1e6",
}

const font =
  "font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

/**
 * The layout both account emails share. Tables and inline styles keep it intact in email clients,
 * and each part still reads in order when styles are off.
 */
function layout({ preheader, heading, intro, action, notes }: EmailContent) {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        <title>${heading}</title>
      </head>
      <body style="margin: 0; padding: 0; background-color: ${colors.page}; ${font}">
        <div style="display: none; max-height: 0; overflow: hidden; mso-hide: all">
          ${preheader}
        </div>
        <table
          role="presentation"
          width="100%"
          cellpadding="0"
          cellspacing="0"
          border="0"
          bgcolor="${colors.page}"
          style="background-color: ${colors.page}"
        >
          <tr>
            <td align="center" style="padding: 32px 16px">
              <table
                role="presentation"
                width="100%"
                cellpadding="0"
                cellspacing="0"
                border="0"
                style="max-width: 560px"
              >
                <tr>
                  <td style="padding: 0 4px 20px">${brand()}</td>
                </tr>
                <tr>
                  <td
                    bgcolor="${colors.card}"
                    style="background-color: ${colors.card}; border: 1px solid ${colors.border}; border-radius: 12px; padding: 32px 28px; color: ${colors.text}; font-size: 16px; line-height: 1.5"
                  >
                    <h1
                      style="margin: 0 0 12px; font-size: 22px; line-height: 1.3; font-weight: 600; color: ${colors.text}"
                    >
                      ${heading}
                    </h1>
                    <p style="margin: 0 0 24px">${intro}</p>
                    ${button(action)}
                    <p style="margin: 24px 0 0; font-size: 14px; color: ${colors.muted}">
                      Button not working? Paste this link into your browser:<br />
                      <a
                        href="${action.url}"
                        style="color: ${colors.primary}; word-break: break-all; overflow-wrap: anywhere"
                        >${action.url}</a
                      >
                    </p>
                  </td>
                </tr>
                <tr>
                  <td
                    style="padding: 20px 4px 0; font-size: 14px; line-height: 1.5; color: ${colors.muted}"
                  >
                    ${notes.map((note) => html`<p style="margin: 0 0 8px">${note}</p>`)}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>`
}

/**
 * The Loopshelf mark (a primary-coloured square, hidden from screen readers) and name, drawn with
 * HTML so it shows when images are blocked.
 */
function brand() {
  return html`<table role="presentation" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td
        aria-hidden="true"
        width="32"
        height="32"
        bgcolor="${colors.primary}"
        style="width: 32px; height: 32px; background-color: ${colors.primary}; border-radius: 8px; font-size: 1px; line-height: 32px"
      >
        &#160;
      </td>
      <td
        style="padding-left: 10px; font-size: 18px; font-weight: 600; letter-spacing: -0.01em; color: ${colors.text}"
      >
        Loopshelf
      </td>
    </tr>
  </table>`
}

/** A link styled as a button: at least 48px tall, and a plain link when styles are off. */
function button({ label, url }: EmailContent["action"]) {
  return html`<table role="presentation" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td
        bgcolor="${colors.primary}"
        style="background-color: ${colors.primary}; border-radius: 8px"
      >
        <a
          href="${url}"
          style="display: inline-block; padding: 14px 24px; font-size: 16px; font-weight: 600; line-height: 20px; color: ${colors.onPrimary}; text-decoration: none; border-radius: 8px"
          >${label}</a
        >
      </td>
    </tr>
  </table>`
}
