// Makes an existing account an admin: `pnpm admin:grant <email>` locally, or
// `pnpm admin:grant --production <email>` against Neon (apps/api/.prod.vars).
// Admins manage accounts at /admin/accounts in the web app, through Better Auth's admin plugin.
import pg from "pg"
import { readDatabaseUrl } from "./database-url.ts"

const args = process.argv.slice(2)
const production = args.includes("--production")
const emails = args.filter((arg) => arg !== "--production")

if (emails.length !== 1) {
  console.error("Usage: pnpm admin:grant [--production] <email>")
  process.exit(2)
}

const email = emails[0]
const client = new pg.Client({
  connectionString: readDatabaseUrl(production ? "production" : "local"),
})
await client.connect()
try {
  // Better Auth stores emails lowercase.
  const result = await client.query(`update "user" set role = 'admin' where email = lower($1)`, [
    email,
  ])
  if (result.rowCount === 0) {
    console.error(`No account uses ${email}. Sign up first, then run this again.`)
    process.exitCode = 1
  } else {
    console.log(`${email} is now an admin.`)
  }
} finally {
  await client.end()
}
