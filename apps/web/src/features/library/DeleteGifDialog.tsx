import { useRef } from "react"
import { toast } from "sonner"
import { describeError } from "../../api/describe-error"
import type { GifItem } from "../../api/gifs"
import { useDeleteGif } from "../../api/gif-mutations"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

type DeleteGifDialogProps = {
  userId: string
  /** The GIF to confirm; null keeps the dialog closed. */
  gif: GifItem | null
  onClose: () => void
  onDeleted?: () => void
  /** Where focus goes after a deletion, since the control that opened the dialog is gone. */
  focusAfterDelete?: () => HTMLElement | null
  /** Where focus returns when the GIF is kept, such as the button that asked. */
  focusAfterKeep?: () => HTMLElement | null
}

/**
 * Asks before deleting. "Keep it" is focused first, as the safe choice. The dialog stays open
 * until the server answers, so a failure is shown here rather than lost.
 */
export function DeleteGifDialog(props: DeleteGifDialogProps) {
  const { userId, gif, onClose, onDeleted, focusAfterDelete, focusAfterKeep } = props
  const remove = useDeleteGif(userId)
  // Set when the deletion succeeds; read by the dialog as it closes.
  const focusTarget = useRef<HTMLElement | null>(null)

  function close() {
    remove.reset()
    onClose()
  }

  return (
    <AlertDialog
      open={gif !== null}
      onOpenChange={(open) => !open && close()}
      // Cleared on each opening, so "Keep it" returns focus to the menu that opened the dialog.
      // (Not on closing: the dialog reads the target after its closing animation.)
      onOpenChangeComplete={(open) => open && (focusTarget.current = null)}
    >
      <AlertDialogContent finalFocus={() => focusTarget.current ?? focusAfterKeep?.() ?? true}>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{gif?.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            {gif?.isShared && "Its public link will stop working. "}This can’t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {remove.error && (
          <p role="alert" className="text-sm text-destructive">
            {describeError(remove.error)}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel autoFocus>Keep it</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={remove.isPending}
            // Keeps focus inside the dialog while deleting, so it can be moved on afterwards.
            focusableWhenDisabled
            onClick={() => {
              if (!gif) return
              // Chosen now, while the list still shows the GIF; it refreshes before success.
              const target = focusAfterDelete?.() ?? null
              remove.mutate(gif.id, {
                onSuccess: () => {
                  toast.success(`Deleted “${gif.name}”`)
                  focusTarget.current = target
                  close()
                  onDeleted?.()
                },
              })
            }}
          >
            {remove.isPending ? "Deleting…" : "Delete GIF"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
