import { UploadIcon } from "lucide-react"
import { useEffect, useRef } from "react"
import { Outlet, useLocation, useSearchParams } from "react-router"
import { useGifs, type GifItem } from "@/api/gif-queries"
import { AppHeader } from "@/components/AppHeader"
import { Button } from "@/components/ui/button"
import { displayName } from "@/features/auth/display-name"
import { isAdmin } from "@/features/auth/is-admin"
import { useCurrentUser } from "@/features/auth/use-current-user"
import { useSignOut } from "@/features/auth/use-sign-out"
import { UploadSheet } from "@/features/upload/UploadSheet"
import { useUploadQueue } from "@/features/upload/use-upload-queue"
import { DropZone } from "./DropZone"
import { GifGrid } from "./GifGrid"
import { returnFocusOf, type LibraryOutlet } from "./library-outlet"
import { SearchBox } from "./SearchBox"
import { useCopyLink } from "./use-copy-link"
import { useDeferredDeletes } from "./use-deferred-deletes"

/**
 * The signed-in user's GIF library. Keyed by user, so switching accounts starts fresh. The editor
 * route renders into the `<Outlet />` as a dialog over it.
 */
export function LibraryPage() {
  const user = useCurrentUser()
  return <Library key={user.id} userId={user.id} name={displayName(user)} isAdmin={isAdmin(user)} />
}

type LibraryProps = { userId: string; name: string; isAdmin: boolean }

function Library({ userId, name, isAdmin }: LibraryProps) {
  const signOut = useSignOut()
  const [params, setParams] = useSearchParams()
  const search = params.get("q")?.trim() ?? ""
  const gifs = useGifs(userId, search)
  const uploads = useUploadQueue(userId)
  const fileInput = useRef<HTMLInputElement>(null)
  const uploadButton = useRef<HTMLButtonElement>(null)
  const copyLink = useCopyLink(userId)
  const deletes = useDeferredDeletes(userId)
  const visible = gifs.data?.filter((gif) => !deletes.pending.has(gif.id))
  const chooseFiles = () => fileInput.current?.click()
  const neighbourOf = (gifId: string) => neighbourIn(visible ?? [], gifId)
  // A failed next page keeps the GIFs already shown; only a failed first page replaces them.
  const loadMoreError = gifs.isFetchNextPageError ? gifs.error : null

  function loadMore() {
    // A second request while one is running would race it and could drop a page.
    if (gifs.hasNextPage && !gifs.isFetchingNextPage) void gifs.fetchNextPage()
  }

  function deleteFromCard(gif: GifItem) {
    // Chosen while the card is still shown, so keyboard users carry on from its neighbour. Moved
    // once the card and its menu are gone, as the closing menu moves focus too.
    const next = cardElement(neighbourOf(gif.id)) ?? uploadButton.current
    deletes.deleteGif(gif)
    setTimeout(() => next?.focus())
  }

  // The editor closed after deleting the last GIF: continue from the Upload button.
  const { focusUpload } = returnFocusOf(useLocation().state)
  useEffect(() => {
    if (focusUpload) uploadButton.current?.focus()
  }, [focusUpload])

  return (
    <>
      <DropZone onFiles={uploads.addFiles} className="flex min-h-screen flex-col">
        <AppHeader
          name={name}
          isAdmin={isAdmin}
          onSignOut={() => void deletes.flush().then(signOut)}
        >
          <SearchBox />
          <Button ref={uploadButton} size="lg" onClick={chooseFiles} className="shrink-0">
            <UploadIcon aria-hidden />
            Upload GIFs
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="image/gif"
            multiple
            hidden
            data-testid="file-input"
            onChange={(event) => {
              uploads.addFiles(Array.from(event.target.files ?? []))
              event.target.value = ""
            }}
          />
        </AppHeader>

        <main className="mx-auto w-full max-w-6xl px-4 py-6 pb-40">
          <GifGrid
            gifs={visible}
            isPending={gifs.isPending}
            error={loadMoreError ? null : gifs.error}
            onRetry={() => void gifs.refetch()}
            search={search}
            isUpdating={gifs.isPlaceholderData}
            onClearSearch={() => setParams({}, { replace: true })}
            onUpload={chooseFiles}
            hasMore={gifs.hasNextPage}
            isLoadingMore={gifs.isFetchingNextPage}
            loadMoreError={loadMoreError}
            onLoadMore={loadMore}
            onCopyLink={(gif) => void copyLink(gif)}
            onDelete={deleteFromCard}
          />
        </main>
      </DropZone>

      <UploadSheet entries={uploads.entries} onClearFinished={uploads.clearFinished} />
      <Outlet context={{ neighbourOf, deleteGif: deletes.deleteGif } satisfies LibraryOutlet} />
    </>
  )
}

/** The GIF after `gifId`, or before it if it is last; null when no other GIF is shown. */
function neighbourIn(gifs: GifItem[], gifId: string): string | null {
  const index = gifs.findIndex((gif) => gif.id === gifId)
  if (index === -1) return null
  return (gifs[index + 1] ?? gifs[index - 1])?.id ?? null
}

function cardElement(gifId: string | null): HTMLElement | null {
  if (!gifId) return null
  return document.querySelector<HTMLElement>(`[data-gif-id="${CSS.escape(gifId)}"]`)
}
