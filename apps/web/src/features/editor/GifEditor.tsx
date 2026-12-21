import { GlobeIcon, LockIcon, Trash2Icon } from "lucide-react"
import { useId, useRef, useState, type RefObject } from "react"
import { Link, useLocation, useNavigate, useParams } from "react-router"
import { toast } from "sonner"
import { ApiError } from "@/api/client"
import { describeError } from "@/api/describe-error"
import { useShareLink, useStopSharing, useUpdateGif } from "@/api/gif-mutations"
import { gifContentUrl, useGif, type GifItem } from "@/api/gif-queries"
import { useCurrentUser } from "@/features/auth/use-current-user"
import { useLibraryOutlet, type ReturnFocus } from "@/features/library/library-outlet"
import { TagInput } from "./TagInput"
import { UnsavedChangesDialog } from "./UnsavedChangesDialog"
import { useGifDraft } from "./use-gif-draft"
import { useLeaveGuard } from "./use-leave-guard"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { formatBytes, formatDate } from "@/lib/format"

/**
 * The editor at `/gifs/:id`, shown as a modal dialog over the library: a large preview beside
 * the details on wide screens, a full-screen sheet on phones. Closing it (Esc, Cancel, Save or
 * Delete) returns to the library with the same search. With unsaved edits, it asks first.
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
        {gif.data && !isMissing(gif.error) ? (
          <EditorForm
            key={gif.data.id}
            gif={gif.data}
            userId={user.id}
            nameInput={nameInput}
            onDone={() => close({ focusGifId: id })}
            onDelete={
              library &&
              ((deleted) => {
                const next = library.neighbourOf(deleted.id)
                library.deleteGif(deleted)
                close(next ? { focusGifId: next } : { focusUpload: true })
              })
            }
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

function isMissing(error: Error | null): boolean {
  return error instanceof ApiError && error.status === 404
}

function EditorProblem({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  const missing = isMissing(error)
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
  /** Absent when the editor is rendered outside the library, which owns deletion. */
  onDelete?: (gif: GifItem) => void
}

/** Preview, name, tags, sharing and deletion for one GIF. Holds the edits until they are saved. */
function EditorForm({ gif, userId, nameInput, onDone, onDelete }: EditorFormProps) {
  const draft = useGifDraft(gif)
  const update = useUpdateGif(userId)
  // While saving, the cached GIF already shows the changes, so the draft alone looks unedited.
  const guard = useLeaveGuard({ hasEdits: draft.hasEdits, isSaving: update.isPending })
  const nameId = useId()
  const nameErrorId = useId()

  const canSave = draft.hasEdits && !draft.problem && !update.isPending

  function save() {
    if (!canSave) return
    const { changes } = draft
    draft.commitTagText()
    update.mutate(
      { id: gif.id, changes },
      {
        onSuccess: () => {
          toast.success("Saved", { description: changes.name ?? gif.name })
          guard.leaveFreely()
          onDone()
        },
      },
    )
  }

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
            save()
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor={nameId}>Name</Label>
            <Input
              ref={nameInput}
              id={nameId}
              value={draft.name}
              onChange={(event) => draft.setName(event.target.value)}
              // Typing during a save would be lost when it succeeds and the editor closes.
              readOnly={update.isPending}
              aria-invalid={draft.nameProblem ? true : undefined}
              aria-describedby={draft.nameProblem ? nameErrorId : undefined}
              className="h-9"
            />
            {draft.nameProblem && (
              <p id={nameErrorId} className="text-sm text-destructive">
                {draft.nameProblem}
              </p>
            )}
          </div>

          <TagInput
            tags={draft.tags}
            onChange={draft.setTags}
            text={draft.tagText}
            onTextChange={draft.setTagText}
            readOnly={update.isPending}
          />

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
        {onDelete && (
          <>
            <Separator />
            <Button
              variant="ghost"
              className="-ml-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => {
                guard.leaveFreely()
                onDelete(gif)
              }}
            >
              <Trash2Icon aria-hidden />
              Delete
            </Button>
          </>
        )}
      </div>

      <UnsavedChangesDialog
        open={guard.isAsking}
        problem={draft.problem}
        onSave={() => {
          guard.stay()
          save()
        }}
        onDiscard={guard.leave}
        onKeepEditing={guard.stay}
      />
    </div>
  )
}

/** "480 × 270 · 2.5 MB · Uploaded Dec 15, 2026", leaving out the size if it isn't known. */
function describe(gif: GifItem): string {
  const parts = [formatBytes(gif.sizeBytes), `Uploaded ${formatDate(gif.createdAt)}`]
  if (gif.width && gif.height) parts.unshift(`${gif.width} × ${gif.height}`)
  return parts.join(" · ")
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
