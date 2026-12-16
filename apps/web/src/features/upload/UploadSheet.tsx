import { useId, useState } from "react"
import { isActive, isFinished, type UploadEntry } from "./upload-queue"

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

  return (
    <section
      aria-label="Uploads"
      className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-xl rounded-t-xl border border-b-0 border-border bg-card shadow-lg sm:right-4 sm:left-auto sm:mx-0"
    >
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-2 text-sm font-semibold"
        >
          <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
          Uploads · {active} active{failed > 0 ? ` · ${failed} failed` : ""}
        </button>
        <button
          type="button"
          onClick={onClearFinished}
          disabled={!hasFinished}
          className="rounded-md px-2 py-1 text-sm font-medium text-primary hover:bg-accent disabled:text-muted-foreground/60 disabled:hover:bg-transparent"
        >
          Clear finished
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {active} uploads active, {failed} failed.
      </p>
      {expanded && (
        <ul
          id={listId}
          className="max-h-64 divide-y divide-border overflow-y-auto border-t border-border"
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
  return (
    <li className="space-y-1 px-4 py-2 text-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="truncate font-medium">{entry.file.name}</span>
        <span className={statusClass[entry.status]}>{statusLabel(entry, percent)}</span>
      </div>
      {entry.status === "uploading" && (
        <div
          role="progressbar"
          aria-label={`Uploading ${entry.file.name}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
        </div>
      )}
      {entry.error && <p className="text-destructive">{entry.error}</p>}
    </li>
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

const statusClass: Record<UploadEntry["status"], string> = {
  queued: "shrink-0 text-muted-foreground",
  uploading: "shrink-0 text-muted-foreground tabular-nums",
  processing: "shrink-0 text-muted-foreground",
  uploaded: "shrink-0 font-medium text-success",
  failed: "shrink-0 font-medium text-destructive",
}
