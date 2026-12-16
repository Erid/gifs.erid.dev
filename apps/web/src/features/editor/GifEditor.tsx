import { GlobeIcon, LockIcon, Trash2Icon } from "lucide-react"
import { useId, useRef, useState, type RefObject } from "react"
import { Link, useLocation, useNavigate, useParams } from "react-router"
import { toast } from "sonner"
import { ApiError } from "../../api/client"
import { describeError } from "../../api/describe-error"
import {
  useShareLink,
  useStopSharing,
  useUpdateGif,
  type GifChanges,
} from "../../api/gif-mutations"
import { gifContentUrl, useGif, type GifItem } from "../../api/gifs"
import { useCurrentUser } from "../auth/use-current-user"
import { DeleteGifDialog } from "../library/DeleteGifDialog"
import { useLibraryOutlet, type ReturnFocus } from "../library/library-outlet"
import { nameError } from "./gif-rules"
import { TagInput } from "./TagInput"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { formatBytes, formatDate } from "@/lib/format"

/**
 * The editor at `/gifs/:id`, shown as a modal dialog over the library: a large preview beside
 * the details on wide screens, a full-screen sheet on phones. Closing it (Esc, Cancel, Save or
 * Delete) returns to the library with the same search.
 */
export function GifEditor() {
  const { id = "" } = useParams()
  const user = useCurrentUser()
  const gif = useGif(user.id, id)
  const close = useCloseEditor()
  const library = useLibraryOutlet()
  const nameInput = useRef<HTMLInputElement>(null)

  return (
    <Dialog open onOpenChange={(open) => !open && close({ focusGifId: id })}>
      <DialogContent
        // Start in the name field, except on touch screens, where that would open the keyboard.
        initialFocus={(openType) => (openType === "touch" ? true : (nameInput.current ?? true))}
        className="gap-0 overflow-hidden p-0 sm:max-w-4xl max-sm:inset-0 max-sm:h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none"
      >
        {gif.data ? (
          <EditorForm
            key={gif.data.id}
            gif={gif.data}
            userId={user.id}
            nameInput={nameInput}
            onDone={() => close({ focusGifId: id })}
            onDeleted={() => {
              const next = library?.neighbourOf(id)
              close(next ? { focusGifId: next } : { focusUpload: true })
            }}
          />
        ) : (
          <div className="space-y-3 p-6">
            <DialogTitle>Edit GIF</DialogTitle>
            {gif.isPending ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              <EditorProblem error={gif.error} onRetry={() => void gif.refetch()} />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

/**
 * Navigates back to the library, keeping `?q=` so the search survives opening a GIF. The state
 * says where keyboard focus continues: the GIF's card, or a neighbour after a deletion.
 */
function useCloseEditor() {
  const navigate = useNavigate()
  const { search } = useLocation()
  return (focus: ReturnFocus) => navigate({ pathname: "/", search }, { state: focus })
}

function EditorProblem({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  const missing = error instanceof ApiError && error.status === 404
  return (
    <>
      <p role="alert" className="text-sm font-medium">
        {missing ? "This GIF doesn't exist." : describeError(error)}
      </p>
      <div className="flex items-center gap-3">
        {!missing && (
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        )}
        <Link to="/" className={buttonVariants({ variant: "link", className: "px-0" })}>
          Back to your library
        </Link>
      </div>
    </>
  )
}

type EditorFormProps = {
  gif: GifItem
  userId: string
  nameInput: RefObject<HTMLInputElement | null>
  onDone: () => void
  onDeleted: () => void
}

/** Preview, name, tags, sharing and deletion for one GIF. Holds the edits until they are saved. */
function EditorForm({ gif, userId, nameInput, onDone, onDeleted }: EditorFormProps) {
  const [name, setName] = useState(gif.name)
  const [tags, setTags] = useState(gif.tags)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const update = useUpdateGif(userId)
  const nameId = useId()
  const nameErrorId = useId()

  const changes = changedFields(gif, name, tags)
  const problem = nameError(name)
  const canSave = Object.keys(changes).length > 0 && !problem && !update.isPending

  return (
    <div className="grid max-h-[90dvh] overflow-y-auto max-sm:h-full max-sm:max-h-none sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] sm:overflow-hidden">
      <div className="flex items-center justify-center bg-muted p-4 sm:p-6">
        {/* Decorative: the dialog is named by its title, and the name field holds the GIF's name. */}
        <img
          src={gifContentUrl(gif.id)}
          alt=""
          className="h-auto max-h-[40dvh] w-full rounded-lg object-contain sm:max-h-[70dvh]"
          style={gif.width && gif.height ? { aspectRatio: `${gif.width} / ${gif.height}` } : {}}
        />
      </div>

      <div className="space-y-5 p-5 sm:overflow-y-auto sm:p-6">
        <div className="space-y-1 pr-8">
          <DialogTitle>Edit GIF</DialogTitle>
          <DialogDescription>{describe(gif)}</DialogDescription>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!canSave) return
            update.mutate(
              { id: gif.id, changes },
              {
                onSuccess: () => {
                  toast.success("Saved", { description: changes.name ?? gif.name })
                  onDone()
                },
              },
            )
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor={nameId}>Name</Label>
            <Input
              ref={nameInput}
              id={nameId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={problem ? true : undefined}
              aria-describedby={problem ? nameErrorId : undefined}
              className="h-9"
            />
            {problem && (
              <p id={nameErrorId} className="text-sm text-destructive">
                {problem}
              </p>
            )}
          </div>

          <TagInput tags={tags} onChange={setTags} />

          {update.error && (
            <p
              role="alert"
              className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              Couldn't save: {describeError(update.error)}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="outline" size="lg" onClick={onDone}>
              Cancel
            </Button>
            <Button type="submit" size="lg" disabled={!canSave}>
              {update.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>

        <Separator />
        <ShareSection gif={gif} userId={userId} />
        <Separator />

        <Button
          ref={deleteButton}
          variant="ghost"
          className="-ml-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => setConfirmingDelete(true)}
        >
          <Trash2Icon aria-hidden />
          Delete…
        </Button>
        <DeleteGifDialog
          userId={userId}
          gif={confirmingDelete ? gif : null}
          onClose={() => setConfirmingDelete(false)}
          onDeleted={onDeleted}
          focusAfterKeep={() => deleteButton.current}
        />
      </div>
    </div>
  )
}

/** "480 × 270 · 2.5 MB · Uploaded Dec 15, 2026", leaving out the size if it isn't known. */
function describe(gif: GifItem): string {
  const parts = [formatBytes(gif.sizeBytes), `Uploaded ${formatDate(gif.createdAt)}`]
  if (gif.width && gif.height) parts.unshift(`${gif.width} × ${gif.height}`)
  return parts.join(" · ")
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
    <section aria-label="Public link" className="space-y-3">
      <ShareStatus shared={gif.isShared} />
      <div className="flex flex-wrap gap-2">
        <Button
          variant={gif.isShared ? "default" : "outline"}
          onClick={() => void copyLink().catch(() => undefined)}
          disabled={share.isPending}
        >
          {gif.isShared ? "Copy link" : "Create link"}
        </Button>
        {gif.isShared && (
          <Button
            variant="outline"
            onClick={() => {
              setCopied(null)
              stop.mutate(gif.id, {
                onSuccess: () =>
                  toast.success("Sharing stopped", {
                    description: "The old link no longer works.",
                  }),
              })
            }}
            disabled={stop.isPending}
          >
            Stop sharing
          </Button>
        )}
      </div>
      <p aria-live="polite" className="text-sm text-success">
        {copied === "copied" ? "Link copied." : ""}
      </p>
      {copied && copied !== "copied" && (
        <Input
          readOnly
          aria-label="Public link"
          value={copied.url}
          onFocus={(event) => event.target.select()}
        />
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {describeError(error)}
        </p>
      )}
    </section>
  )
}

function ShareStatus({ shared }: { shared: boolean }) {
  const Icon = shared ? GlobeIcon : LockIcon
  return (
    <div className="flex gap-3">
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"
      >
        <Icon className="size-4" />
      </span>
      <div className="text-sm">
        <p className="font-medium">{shared ? "Shared with a link" : "Private"}</p>
        <p className="text-muted-foreground">
          {shared
            ? "Anyone with the link can view this GIF."
            : "Only you can see this GIF. Create a link to share it."}
        </p>
      </div>
    </div>
  )
}
