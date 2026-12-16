import { UploadIcon } from "lucide-react"
import { useRef, useState } from "react"
import { Outlet, useSearchParams } from "react-router"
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

  return (
    <div className="flex min-h-screen flex-col">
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

      <DropZone onFiles={uploads.addFiles}>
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
          (deleting && cardNextTo(gifs.data ?? [], deleting)) ?? uploadButton.current
        }
      />
      <UploadSheet entries={uploads.entries} onClearFinished={uploads.clearFinished} />
      <Outlet />
    </div>
  )
}

/** The card after the deleted one, or before it if it was last; null when none is left. */
function cardNextTo(gifs: GifItem[], deleted: GifItem): HTMLElement | null {
  const index = gifs.findIndex((gif) => gif.id === deleted.id)
  const neighbour = gifs[index + 1] ?? gifs[index - 1]
  if (!neighbour) return null
  return document.querySelector<HTMLElement>(`[data-gif-id="${CSS.escape(neighbour.id)}"]`)
}
