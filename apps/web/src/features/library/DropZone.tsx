import { ImageUpIcon } from "lucide-react"
import { useEffect, useState, type DragEvent, type ReactNode } from "react"

type DropZoneProps = {
  onFiles: (files: File[]) => void
  className?: string
  children: ReactNode
}

/**
 * Accepts files dropped anywhere inside it. While files hover, a full-screen overlay shows where
 * they will go; it ignores the pointer, so the drop still lands on the zone underneath.
 */
export function DropZone({ onFiles, className, children }: DropZoneProps) {
  // Counts nested dragenter/dragleave pairs so moving over child elements doesn't flicker.
  const [depth, setDepth] = useState(0)
  usePreventFileDropNavigation()

  function handleDragEnter(event: DragEvent) {
    if (!carriesFiles(event)) return
    event.preventDefault()
    setDepth((value) => value + 1)
  }

  function handleDragOver(event: DragEvent) {
    if (!carriesFiles(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = "copy"
  }

  function handleDragLeave(event: DragEvent) {
    if (!carriesFiles(event)) return
    setDepth((value) => Math.max(0, value - 1))
  }

  function handleDrop(event: DragEvent) {
    if (!carriesFiles(event)) return
    event.preventDefault()
    setDepth(0)
    onFiles(Array.from(event.dataTransfer.files))
  }

  return (
    <div
      className={className}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {children}
      {depth > 0 && (
        <div
          role="status"
          className="pointer-events-none fixed inset-0 z-50 bg-background/80 p-4 backdrop-blur-sm animate-in fade-in-0"
        >
          <div className="flex h-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-primary bg-primary/5 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <ImageUpIcon aria-hidden className="size-7" />
            </span>
            <p className="font-heading text-xl font-semibold">Drop GIFs to upload</p>
            <p className="text-sm text-muted-foreground">GIF files up to 10 MB each</p>
          </div>
        </div>
      )}
    </div>
  )
}

function carriesFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer.types).includes("Files")
}

/** A file dropped just outside the zone would otherwise make the browser navigate to it. */
function usePreventFileDropNavigation() {
  useEffect(() => {
    const prevent = (event: globalThis.DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault()
    }
    window.addEventListener("dragover", prevent)
    window.addEventListener("drop", prevent)
    return () => {
      window.removeEventListener("dragover", prevent)
      window.removeEventListener("drop", prevent)
    }
  }, [])
}
