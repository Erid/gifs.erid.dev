import { and, desc, eq, inArray, sql } from "drizzle-orm"
import type { Database } from "../../db/client"
import type { ListCursor } from "./list-cursor"
import { gifs, type GifRow } from "../../db/gifs-schema"

export type GifRepository = ReturnType<typeof createGifRepository>

export type GifChanges = { name?: string; tags?: string[] }

/**
 * The only place GIF rows are read or written. Every owner function takes the verified owner's ID
 * first and filters by it, so one user can never reach another user's rows. The two system
 * functions at the end are the only exceptions, and say why.
 */
export function createGifRepository(db: Database) {
  return {
    /**
     * One page of the owner's GIFs, newest first, starting after `cursor`. With `search`, keeps
     * GIFs whose name or any single tag contains it, ignoring case. `strpos` matches literally,
     * so `%` and `_` need no escaping. Paging by position rather than offset means uploads and
     * deletes between pages never skip or repeat a GIF.
     */
    async listForOwner(
      ownerId: string,
      { search = "", cursor, limit }: { search?: string; cursor?: ListCursor; limit: number },
    ): Promise<{ rows: GifRow[]; nextCursor: ListCursor | null }> {
      const matchesSearch = search
        ? sql`(strpos(lower(${gifs.name}), lower(${search})) > 0
            or exists (select 1 from unnest(${gifs.tags}) as tag
                       where strpos(lower(tag), lower(${search})) > 0))`
        : undefined
      const afterCursor = cursor
        ? sql`(${gifs.createdAt}, ${gifs.id}) < (${cursor.createdAt}::timestamptz, ${cursor.id}::uuid)`
        : undefined
      // One extra row tells whether another page follows.
      const found = await db
        .select({ row: gifs, createdAtText: sql<string>`${gifs.createdAt}::text` })
        .from(gifs)
        .where(and(eq(gifs.ownerId, ownerId), matchesSearch, afterCursor))
        .orderBy(desc(gifs.createdAt), desc(gifs.id))
        .limit(limit + 1)
      const page = found.slice(0, limit)
      const last = page.at(-1)
      const nextCursor =
        found.length > limit && last ? { createdAt: last.createdAtText, id: last.row.id } : null
      return { rows: page.map(({ row }) => row), nextCursor }
    },

    async insertForOwner(
      ownerId: string,
      values: {
        storageKey: string
        name: string
        sizeBytes: number
        width: number
        height: number
      },
    ): Promise<GifRow> {
      const [row] = await db
        .insert(gifs)
        .values({ ownerId, ...values })
        .returning()
      if (!row) throw new Error("Insert returned no row.")
      return row
    },

    /** Returns `null` for a missing GIF and for one owned by someone else. */
    async findForOwner(ownerId: string, id: string): Promise<GifRow | null> {
      const [row] = await db.select().from(gifs).where(ownedBy(ownerId, id)).limit(1)
      return row ?? null
    },

    /** Applies the given fields and leaves the others alone. Returns `null` if not found. */
    async updateForOwner(ownerId: string, id: string, changes: GifChanges): Promise<GifRow | null> {
      const [row] = await db.update(gifs).set(changes).where(ownedBy(ownerId, id)).returning()
      return row ?? null
    },

    /** Removes the row, which revokes its share link at once. Returns the storage key to clean up. */
    async deleteForOwner(ownerId: string, id: string): Promise<string | null> {
      const [row] = await db
        .delete(gifs)
        .where(ownedBy(ownerId, id))
        .returning({ storageKey: gifs.storageKey })
      return row?.storageKey ?? null
    },

    /**
     * Stores `newToken` only if the GIF has no token yet, and returns whichever token is stored.
     * One statement, so concurrent requests all get the same token.
     */
    async shareForOwner(ownerId: string, id: string, newToken: string): Promise<string | null> {
      const [row] = await db
        .update(gifs)
        .set({ shareToken: sql`coalesce(${gifs.shareToken}, ${newToken})` })
        .where(ownedBy(ownerId, id))
        .returning({ shareToken: gifs.shareToken })
      return row?.shareToken ?? null
    },

    /** Clears the share token. Returns `false` if the GIF was not found. */
    async unshareForOwner(ownerId: string, id: string): Promise<boolean> {
      const rows = await db
        .update(gifs)
        .set({ shareToken: null })
        .where(ownedBy(ownerId, id))
        .returning({ id: gifs.id })
      return rows.length > 0
    },

    /** System: anonymous share-link delivery. The token itself is the permission. */
    async findByShareToken(token: string): Promise<GifRow | null> {
      const [row] = await db.select().from(gifs).where(eq(gifs.shareToken, token)).limit(1)
      return row ?? null
    },

    /** System: the orphan sweep asks which of these storage keys still belong to a GIF. */
    async findExistingStorageKeys(keys: string[]): Promise<Set<string>> {
      if (keys.length === 0) return new Set()
      const rows = await db
        .select({ storageKey: gifs.storageKey })
        .from(gifs)
        .where(inArray(gifs.storageKey, keys))
      return new Set(rows.map((row) => row.storageKey))
    },
  }
}

function ownedBy(ownerId: string, id: string) {
  return and(eq(gifs.ownerId, ownerId), eq(gifs.id, id))
}
