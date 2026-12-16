import {
  ChevronDownIcon,
  ChevronUpIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  ClockIcon,
  FileIcon,
  Loader2Icon,
  type LucideIcon,
} from "lucide-react"
import { cn } from "cn"
import { useCallback, useId, useState } from "react"
import { isActive, isFinished, type UploadEntry, type UploadStatus } from "./upload-queue"
import { Button } from "@/components/ui/button"
import { formatBytes } from "@/lib/format"

type UploadSheetProps = {
  entries: UploadEntry[]
  onClearFinished: () => void
}

/** Bottom sheet listing every upload of this session until the user clears finished ones. */
export function UploadSheet({ entries, onClearFinished }: UploadSheetProps) {
  const [expanded, setExpanded] = useState(true)
  const listId = useId()
  if (entries.length === 0) return null

  const active = entries.filter((entry) => isActive(entry) || entry.status === "queued").length
  const failed = entries.filter((entry) => entry.status === "failed").length
  const hasFinished = entries.some(isFinished)
  const Chevron = expanded ? ChevronDownIcon : ChevronUpIcon

  return (
    <section
      aria-label="Uploads"
      className="fixed inset-x-0 bottom-0 z-20 overflow-hidden rounded-t-xl border border-b-0 bg-card shadow-lg sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-96 sm:rounded-xl sm:border-b"
    >
      <div className="flex items-center justify-between gap-2 p-2">
        <Button
          variant="ghost"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded(!expanded)}
          className="font-semibold"
        >
          <Chevron aria-hidden />
          Uploads · {active} active{failed > 0 ? ` · ${failed} failed` : ""}
        </Button>
        <Button variant="ghost" size="sm" onClick={onClearFinished} disabled={!hasFinished}>
          Clear finished
        </Button>
      </div>
      <p className="sr-only" aria-live="polite">
        {active} uploads active, {failed} failed.
      </p>
      {expanded && (
        <ul
          id={listId}
          // Focusable, so the keyboard can scroll a long list: the rows hold no controls.
          tabIndex={0}
          className="max-h-72 divide-y overflow-y-auto border-t outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
        >
          {entries.map((entry) => (
            <UploadRow key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
    </section>
  )
}

function UploadRow({ entry }: { entry: UploadEntry }) {
  const percent = Math.round(entry.progress * 100)
  const { icon: Icon, className } = statusIcon[entry.status]
  return (
    <li className="flex items-center gap-3 px-4 py-2.5 text-sm">
      <Thumbnail file={entry.file} />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate font-medium">{entry.file.name}</p>
        {entry.status === "uploading" ? (
          <div
            role="progressbar"
            aria-label={`Uploading ${entry.file.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-1.5 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width]"
              style={{ width: `${percent}%` }}
            />
          </div>
        ) : (
          <p className="truncate text-xs text-muted-foreground">
            {entry.error ? (
              <span className="text-destructive">{entry.error}</span>
            ) : (
              formatBytes(entry.file.size)
            )}
          </p>
        )}
      </div>
      <span className={cn("flex shrink-0 items-center gap-1.5 text-xs font-medium", className)}>
        <Icon aria-hidden className={cn("size-4", isActive(entry) && "animate-spin")} />
        {statusLabel(entry, percent)}
      </span>
    </li>
  )
}

/**
 * A preview of the chosen file. The object URL lives as long as the image element; a file the
 * browser can't show (such as a rejected non-GIF) falls back to a file icon.
 */
function Thumbnail({ file }: { file: File }) {
  const [broken, setBroken] = useState(false)
  const showFile = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img) return
      const url = URL.createObjectURL(file)
      img.src = url
      return () => URL.revokeObjectURL(url)
    },
    [file],
  )
  const box = "size-10 shrink-0 rounded-md bg-muted"
  if (broken) {
    return (
      <span className={cn(box, "flex items-center justify-center text-muted-foreground")}>
        <FileIcon aria-hidden className="size-4" />
      </span>
    )
  }
  return (
    <img
      ref={showFile}
      alt=""
      onError={() => setBroken(true)}
      className={cn(box, "object-cover")}
    />
  )
}

function statusLabel(entry: UploadEntry, percent: number): string {
  switch (entry.status) {
    case "queued":
      return "Waiting"
    case "uploading":
      return `${percent}%`
    case "processing":
      return "Processing…"
    case "uploaded":
      return "Uploaded"
    case "failed":
      return "Failed"
  }
}

const statusIcon: Record<UploadStatus, { icon: LucideIcon; className: string }> = {
  queued: { icon: ClockIcon, className: "text-muted-foreground" },
  uploading: { icon: Loader2Icon, className: "text-muted-foreground tabular-nums" },
  processing: { icon: Loader2Icon, className: "text-muted-foreground" },
  uploaded: { icon: CircleCheckIcon, className: "text-success" },
  failed: { icon: CircleAlertIcon, className: "text-destructive" },
}
