import { UploadIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Outlet, useLocation, useSearchParams } from "react-router"
import { useGifs, type GifItem } from "../../api/gifs"
import { AppHeader } from "@/components/AppHeader"
import { Button } from "@/components/ui/button"
import { useCurrentUser } from "../auth/use-current-user"
import { useSignOut } from "../auth/use-sign-out"
import { UploadSheet } from "../upload/UploadSheet"
import { useUploadQueue } from "../upload/use-upload-queue"
import { DeleteGifDialog } from "./DeleteGifDialog"
import { DropZone } from "./DropZone"
import { GifGrid } from "./GifGrid"
import { returnFocusOf, type LibraryOutlet } from "./library-outlet"
import { SearchBox } from "./SearchBox"
import { useCopyLink } from "./use-copy-link"

/**
 * The signed-in user's GIF library. Keyed by user, so switching accounts starts fresh. The editor
 * route renders into the `<Outlet />` as a dialog over it.
 */
export function LibraryPage() {
  const user = useCurrentUser()
  return <Library key={user.id} userId={user.id} email={user.email} />
}

function Library({ userId, email }: { userId: string; email: string }) {
  const signOut = useSignOut()
  const [params, setParams] = useSearchParams()
  const search = params.get("q")?.trim() ?? ""
  const gifs = useGifs(userId, search)
  const uploads = useUploadQueue(userId)
  const fileInput = useRef<HTMLInputElement>(null)
  const uploadButton = useRef<HTMLButtonElement>(null)
  const copyLink = useCopyLink(userId)
  const [deleting, setDeleting] = useState<GifItem | null>(null)
  const chooseFiles = () => fileInput.current?.click()
  const neighbourOf = (gifId: string) => neighbourIn(gifs.data ?? [], gifId)

  // The editor closed after deleting the last GIF: continue from the Upload button.
  const { focusUpload } = returnFocusOf(useLocation().state)
  useEffect(() => {
    if (focusUpload) uploadButton.current?.focus()
  }, [focusUpload])

  return (
    <>
      <DropZone onFiles={uploads.addFiles} className="flex min-h-screen flex-col">
        <AppHeader email={email} onSignOut={signOut}>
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
            gifs={gifs.data}
            isPending={gifs.isPending}
            error={gifs.error}
            onRetry={() => void gifs.refetch()}
            search={search}
            isUpdating={gifs.isPlaceholderData}
            onClearSearch={() => setParams({}, { replace: true })}
            onUpload={chooseFiles}
            onCopyLink={(gif) => void copyLink(gif)}
            onDelete={setDeleting}
          />
        </main>
      </DropZone>

      <DeleteGifDialog
        userId={userId}
        gif={deleting}
        onClose={() => setDeleting(null)}
        focusAfterDelete={() =>
          (deleting && cardElement(neighbourOf(deleting.id))) ?? uploadButton.current
        }
        focusAfterKeep={() => deleting && cardElement(deleting.id)}
      />
      <UploadSheet entries={uploads.entries} onClearFinished={uploads.clearFinished} />
      <Outlet context={{ neighbourOf } satisfies LibraryOutlet} />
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
