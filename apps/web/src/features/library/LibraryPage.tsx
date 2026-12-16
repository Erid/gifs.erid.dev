import { useRef } from "react"
import { Outlet, useSearchParams } from "react-router"
import { useGifs } from "../../api/gifs"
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
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <span className="text-lg font-semibold">GIF Share</span>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-slate-600 sm:inline">{email}</span>
            <button
              type="button"
              onClick={signOut}
              className="rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-100"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <DropZone onFiles={uploads.addFiles}>
        <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 pb-40">
          <div className="flex gap-3">
            <SearchBox />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="shrink-0 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              Upload GIFs
            </button>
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
          </div>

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
