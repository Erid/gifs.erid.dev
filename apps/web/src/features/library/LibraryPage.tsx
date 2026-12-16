import { useId } from "react"
import { useCurrentUser } from "../auth/use-current-user"
import { useSignOut } from "../auth/use-sign-out"

/** The signed-in user's GIF library. Phase 1 shows the empty state; uploads arrive in phase 2. */
export function LibraryPage() {
  const user = useCurrentUser()
  const signOut = useSignOut()
  const searchId = useId()

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <span className="text-lg font-semibold">GIF Share</span>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-slate-600 sm:inline">{user.email}</span>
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

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6">
        <div>
          <label htmlFor={searchId} className="sr-only">
            Search by name or tag
          </label>
          <input
            id={searchId}
            type="search"
            placeholder="Search by name or tag"
            disabled
            className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
          />
        </div>

        <section
          aria-label="Your GIFs"
          className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white px-6 py-20 text-center"
        >
          <h2 className="text-lg font-semibold">No GIFs yet</h2>
          <p className="mt-1 text-sm text-slate-600">
            Drop GIFs here to upload them. Up to 10 MB each.
          </p>
        </section>
      </main>
    </div>
  )
}
