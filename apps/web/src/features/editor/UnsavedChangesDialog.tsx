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

type UnsavedChangesDialogProps = {
  open: boolean
  /** Why the edits can't be saved; Save is then left out. */
  problem: string | null
  onSave: () => void
  onDiscard: () => void
  onKeepEditing: () => void
}

/** Asks what to do with unsaved edits before the editor closes. Escape keeps editing. */
export function UnsavedChangesDialog(props: UnsavedChangesDialogProps) {
  const { open, problem, onSave, onDiscard, onKeepEditing } = props
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onKeepEditing()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {problem ? "Discard your changes?" : "Save your changes?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {problem
              ? `They can’t be saved yet. ${problem}`
              : "The name or tags of this GIF have changes that aren’t saved."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onDiscard}>
            Discard
          </AlertDialogAction>
          {!problem && <AlertDialogAction onClick={onSave}>Save</AlertDialogAction>}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
