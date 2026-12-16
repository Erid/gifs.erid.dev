import { sql } from "drizzle-orm"
import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core"
import { user } from "../../db/auth-schema"

/** One row per uploaded GIF. Only `features/gifs/repository.ts` queries this table. */
export const gifs = pgTable(
  "gifs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Opaque, immutable key of the object in file storage. Never sent to clients. */
    storageKey: text("storage_key").notNull().unique(),
    name: text("name").notNull(),
    tags: text("tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    sizeBytes: integer("size_bytes").notNull(),
    /** Logical screen size in pixels. Null for GIFs uploaded before it was recorded. */
    width: integer("width"),
    height: integer("height"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Set on the first share request (phase 3). Never sent in list or edit responses. */
    shareToken: text("share_token").unique(),
  },
  (table) => [index("gifs_owner_created_idx").on(table.ownerId, table.createdAt.desc())],
)

export type GifRow = typeof gifs.$inferSelect
