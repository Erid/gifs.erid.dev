import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import { Link, useLocation, useNavigate, useParams } from "react-router"
import { ApiError } from "../../api/client"
import {
  useDeleteGif,
  useShareLink,
  useStopSharing,
  useUpdateGif,
  type GifChanges,
} from "../../api/gif-mutations"
import { gifContentUrl, useGif, type GifItem } from "../../api/gifs"
import { useCurrentUser } from "../auth/use-current-user"
import { nameError } from "./gif-rules"
import { TagInput } from "./TagInput"

/**
 * The editor at `/gifs/:id`, shown as a modal dialog over the library. Closing it (Esc, Cancel,
 * Save or Delete) returns to the library with the same search.
 */
export function GifEditor() {
  const { id = "" } = useParams()
  const user = useCurrentUser()
  const gif = useGif(user.id, id)
  const close = useCloseEditor(id)

  return (
    <EditorDialog onClose={close}>
      {gif.data ? (
        <EditorForm key={gif.data.id} gif={gif.data} userId={user.id} onDone={close} />
      ) : gif.isPending ? (
        <p className="p-6 text-sm text-muted-foreground">Loading…</p>
      ) : (
        <EditorProblem error={gif.error} onRetry={() => void gif.refetch()} />
      )}
    </EditorDialog>
  )
}

/**
 * Navigates back to the library, keeping `?q=` so the search survives opening a GIF. The state
 * tells the GIF's card to take focus again, so keyboard users continue where they were.
 */
function useCloseEditor(id: string) {
  const navigate = useNavigate()
  const { search } = useLocation()
  return () => navigate({ pathname: "/", search }, { state: { focusGifId: id } })
}

/** A native modal `<dialog>`: the browser traps focus and turns Esc into `close`. */
function EditorDialog({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // Removing the element on unmount ends the modal state, so there is no cleanup. Calling
  // close() there would fire `close` and navigate a second time.
  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl bg-card p-0 shadow-xl outline-none backdrop:bg-black/50"
    >
      <h2 id={titleId} className="sr-only">
        Edit GIF
      </h2>
      {children}
    </dialog>
  )
}

function EditorProblem({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  const missing = error instanceof ApiError && error.status === 404
  return (
    <div className="space-y-3 p-6 text-sm">
      <p role="alert" className="font-medium">
        {missing ? "This GIF doesn't exist." : (error?.message ?? "Something went wrong.")}
      </p>
      <div className="flex gap-3">
        {!missing && (
          <button type="button" onClick={onRetry} className={secondaryButton}>
            Try again
          </button>
        )}
        <Link to="/" className="font-medium text-primary hover:underline">
          Back to your library
        </Link>
      </div>
    </div>
  )
}

type EditorFormProps = { gif: GifItem; userId: string; onDone: () => void }

/** Name, tags, sharing and deletion for one GIF. Holds the edits until they are saved. */
function EditorForm({ gif, userId, onDone }: EditorFormProps) {
  const [name, setName] = useState(gif.name)
  const [tags, setTags] = useState(gif.tags)
  const update = useUpdateGif(userId)
  const nameId = useId()
  const nameErrorId = useId()

  const changes = changedFields(gif, name, tags)
  const problem = nameError(name)
  const canSave = Object.keys(changes).length > 0 && !problem && !update.isPending

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (canSave) update.mutate({ id: gif.id, changes }, { onSuccess: onDone })
      }}
      className="space-y-4 p-6"
    >
      <img
        src={gifContentUrl(gif.id)}
        alt=""
        className="mx-auto max-h-60 rounded-md bg-muted object-contain"
      />

      <div>
        <label htmlFor={nameId} className="block text-sm font-medium">
          Name
        </label>
        <input
          id={nameId}
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? nameErrorId : undefined}
          className="mt-1 block w-full rounded-md border border-input px-3 py-2 text-sm"
        />
        {problem && (
          <p id={nameErrorId} className="mt-1 text-sm text-destructive">
            {problem}
          </p>
        )}
      </div>

      <TagInput tags={tags} onChange={setTags} />

      {update.error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Couldn't save: {update.error.message}
        </p>
      )}

      <div className="flex justify-end gap-3">
        <button type="button" onClick={onDone} className={secondaryButton}>
          Cancel
        </button>
        <button type="submit" disabled={!canSave} className={primaryButton}>
          {update.isPending ? "Saving…" : "Save"}
        </button>
      </div>

      <ShareSection gif={gif} userId={userId} />
      <DeleteSection gif={gif} userId={userId} onDeleted={onDone} />
    </form>
  )
}

/** Only the fields that differ from the saved GIF, so a save never overwrites untouched data. */
function changedFields(gif: GifItem, name: string, tags: string[]): GifChanges {
  const changes: GifChanges = {}
  if (name.trim() !== gif.name) changes.name = name.trim()
  if (tags.join("\n") !== gif.tags.join("\n")) changes.tags = tags
  return changes
}

/**
 * Creates or copies the public link, and turns it off. The URL is fetched on each copy (the
 * request is idempotent), so the client never has to remember it.
 */
function ShareSection({ gif, userId }: { gif: GifItem; userId: string }) {
  const share = useShareLink(userId)
  const stop = useStopSharing(userId)
  const [copied, setCopied] = useState<"copied" | { url: string } | null>(null)

  async function copyLink() {
    setCopied(null)
    const url = await share.mutateAsync(gif.id)
    try {
      await navigator.clipboard.writeText(url)
      setCopied("copied")
    } catch {
      // Clipboard access can be refused; show the URL so it can be copied by hand.
      setCopied({ url })
    }
  }

  const error = share.error ?? stop.error
  return (
    <section aria-label="Public link" className="space-y-2 border-t border-border pt-4">
      <p className="text-sm text-muted-foreground">
        {gif.isShared
          ? "Anyone with the link can view this GIF."
          : "Only you can see this GIF. Create a link to share it."}
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void copyLink().catch(() => undefined)}
          disabled={share.isPending}
          className={secondaryButton}
        >
          {gif.isShared ? "Copy link" : "Create link"}
        </button>
        {gif.isShared && (
          <button
            type="button"
            onClick={() => {
              setCopied(null)
              stop.mutate(gif.id)
            }}
            disabled={stop.isPending}
            className={secondaryButton}
          >
            Stop sharing
          </button>
        )}
      </div>
      <p aria-live="polite" className="text-sm text-success">
        {copied === "copied" ? "Link copied." : ""}
      </p>
      {copied && copied !== "copied" && (
        <input
          readOnly
          aria-label="Public link"
          value={copied.url}
          onFocus={(event) => event.target.select()}
          className="block w-full rounded-md border border-input px-3 py-2 text-sm"
        />
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
    </section>
  )
}

/** Deletion needs a second, explicit click. It waits for the server before closing. */
function DeleteSection(props: { gif: GifItem; userId: string; onDeleted: () => void }) {
  const remove = useDeleteGif(props.userId)
  const [confirming, setConfirming] = useState(false)
  // Each button replaces the other, so focus moves to the one that appears: "Keep it" (the safe
  // choice) when asking, and back to "Delete…" after keeping the GIF.
  const [kept, setKept] = useState(false)

  return (
    <section aria-label="Delete" className="space-y-2 border-t border-border pt-4">
      {confirming ? (
        <>
          <p className="text-sm font-medium">
            Delete this GIF? {props.gif.isShared && "Its link will stop working. "}This can't be
            undone.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => remove.mutate(props.gif.id, { onSuccess: props.onDeleted })}
              disabled={remove.isPending}
              className={dangerButton}
            >
              {remove.isPending ? "Deleting…" : "Delete GIF"}
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => {
                setConfirming(false)
                setKept(true)
              }}
              className={secondaryButton}
            >
              Keep it
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          autoFocus={kept}
          onClick={() => setConfirming(true)}
          className={dangerLink}
        >
          Delete…
        </button>
      )}
      {remove.error && (
        <p role="alert" className="text-sm text-destructive">
          {remove.error.message}
        </p>
      )}
    </section>
  )
}

const secondaryButton =
  "rounded-md border border-input px-3 py-1.5 text-sm font-medium hover:bg-muted disabled:opacity-50"
const primaryButton =
  "rounded-md bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
const dangerButton =
  "rounded-md bg-destructive px-3 py-1.5 text-sm font-medium text-white hover:bg-destructive/90 disabled:opacity-50"
const dangerLink = "text-sm font-medium text-destructive hover:underline"
