import { useEffect, useState, type DragEvent, type ReactNode } from "react"

type DropZoneProps = {
  onFiles: (files: File[]) => void
  children: ReactNode
}

/** Accepts files dropped anywhere inside it and shows an indicator while files hover over it. */
export function DropZone({ onFiles, children }: DropZoneProps) {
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
      className="relative flex-1"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {children}
      {depth > 0 && (
        <div
          role="status"
          className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-xl border-4 border-dashed border-indigo-400 bg-indigo-50/90"
        >
          <p className="text-lg font-semibold text-indigo-700">Drop GIFs to upload</p>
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
