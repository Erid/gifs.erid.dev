import { and, desc, eq } from "drizzle-orm"
import type { Database } from "../../db/client"
import { gifs, type GifRow } from "./schema"

export type GifRepository = ReturnType<typeof createGifRepository>

/**
 * The only place GIF rows are read or written. Every function takes the verified owner's ID
 * first and filters by it, so one user can never reach another user's rows.
 */
export function createGifRepository(db: Database) {
  return {
    /** The owner's GIFs, newest first. */
    listForOwner(ownerId: string): Promise<GifRow[]> {
      return db
        .select()
        .from(gifs)
        .where(eq(gifs.ownerId, ownerId))
        .orderBy(desc(gifs.createdAt), desc(gifs.id))
    },

    async insertForOwner(
      ownerId: string,
      values: { storageKey: string; name: string; sizeBytes: number },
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
      const [row] = await db
        .select()
        .from(gifs)
        .where(and(eq(gifs.ownerId, ownerId), eq(gifs.id, id)))
        .limit(1)
      return row ?? null
    },
  }
}
