import { UploadIcon } from "lucide-react"
import { useRef } from "react"
import { Outlet, useSearchParams } from "react-router"
import { useGifs } from "../../api/gifs"
import { AppHeader } from "@/components/AppHeader"
import { Button } from "@/components/ui/button"
import { useCurrentUser } from "../auth/use-current-user"
import { useSignOut } from "../auth/use-sign-out"
import { UploadSheet } from "../upload/UploadSheet"
import { useUploadQueue } from "../upload/use-upload-queue"
import { DropZone } from "./DropZone"
import { GifGrid } from "./GifGrid"
import { SearchBox } from "./SearchBox"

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

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader email={email} onSignOut={signOut}>
        <SearchBox />
        <Button size="lg" onClick={() => fileInput.current?.click()} className="shrink-0">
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
          />
        </main>
      </DropZone>

      <UploadSheet entries={uploads.entries} onClearFinished={uploads.clearFinished} />
      <Outlet />
    </div>
  )
}
