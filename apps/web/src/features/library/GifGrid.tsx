import { ImagePlusIcon, SearchXIcon, TriangleAlertIcon, UploadIcon } from "lucide-react"
import type { ReactNode } from "react"
import { describeError } from "../../api/describe-error"
import type { GifItem } from "../../api/gifs"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { GifCard, rowSizing, type GifCardProps } from "./GifCard"

type GifGridProps = {
  gifs: GifItem[] | undefined
  isPending: boolean
  error: Error | null
  onRetry: () => void
  /** The active search; empty for the whole library. */
  search: string
  /** True while results for a new search load and the previous ones are still shown. */
  isUpdating: boolean
  onClearSearch: () => void
  /** Opens the file picker, offered when the library is empty. */
  onUpload: () => void
} & Pick<GifCardProps, "onCopyLink" | "onDelete">

/** The user's GIFs, with distinct loading, failure, empty-library and no-match states. */
export function GifGrid(props: GifGridProps) {
  const { gifs, isPending, error, onRetry, search, isUpdating, onClearSearch, onUpload } = props

  if (isPending) {
    return (
      <ul aria-label="Loading your GIFs" aria-busy="true" className={rowsClass}>
        {SKELETON_RATIOS.map((ratio, index) => (
          <li key={index} style={rowSizing(ratio)}>
            <Skeleton className="rounded-xl" style={{ aspectRatio: ratio }} />
            <Skeleton className="mt-2 h-4 w-2/3" />
          </li>
        ))}
        <RowFiller />
      </ul>
    )
  }

  if (error) {
    return (
      <StateMessage
        role="alert"
        tone="destructive"
        icon={<TriangleAlertIcon />}
        title="Your GIFs couldn’t be loaded."
        description={describeError(error)}
        action={
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    )
  }

  if (gifs?.length === 0 && search) {
    return (
      <StateMessage
        label="Search results"
        icon={<SearchXIcon />}
        title={`No GIFs match “${search}”`}
        description="Names and tags are searched."
        action={
          <Button variant="outline" onClick={onClearSearch}>
            Clear search
          </Button>
        }
      />
    )
  }

  if (!gifs || gifs.length === 0) {
    return (
      <StateMessage
        label="Your GIFs"
        dashed
        icon={<ImagePlusIcon />}
        title="No GIFs yet"
        description="Drop GIFs anywhere on this page, or choose them from your device. Up to 10 MB each."
        action={
          <Button onClick={onUpload}>
            <UploadIcon aria-hidden />
            Choose GIFs
          </Button>
        }
      />
    )
  }

  return (
    <ul
      aria-label="Your GIFs"
      aria-busy={isUpdating}
      // Dims only the pictures, so the names keep their contrast while new results load.
      className={cn(rowsClass, "[&_img]:transition-opacity", isUpdating && "[&_img]:opacity-50")}
    >
      {gifs.map((gif) => (
        <GifCard key={gif.id} gif={gif} onCopyLink={props.onCopyLink} onDelete={props.onDelete} />
      ))}
      <RowFiller />
    </ul>
  )
}

/** Justified rows (see `rowSizing`). The row height is the size cards start from. */
const rowsClass = "flex flex-wrap gap-4 [--row-height:9rem] sm:[--row-height:12rem]"

/** Varied shapes, so the loading state looks like a library rather than a grid of squares. */
const SKELETON_RATIOS = [1, 1.5, 0.75, 1.33, 1, 1.78, 0.8, 1.2]

/** Takes the spare width in the last row, so its few cards keep their size instead of stretching. */
function RowFiller() {
  return <li aria-hidden className="grow-[10] basis-0" />
}

type StateMessageProps = {
  icon: ReactNode
  title: string
  description: string
  action: ReactNode
  /** Names the region; alerts are announced instead. */
  label?: string
  role?: "alert"
  tone?: "default" | "destructive"
  /** A dashed outline invites dropping files. */
  dashed?: boolean
}

function StateMessage(props: StateMessageProps) {
  const { icon, title, description, action, label, role, tone = "default", dashed } = props
  const Heading = role === "alert" ? "p" : "h2"
  return (
    <section
      aria-label={label}
      role={role}
      className={cn(
        "flex flex-col items-center rounded-2xl border bg-card px-6 py-16 text-center",
        dashed && "border-2 border-dashed",
        tone === "destructive" && "border-destructive/30 bg-destructive/5",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "mb-4 flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground [&_svg]:size-6",
          tone === "destructive" && "bg-destructive/10 text-destructive",
        )}
      >
        {icon}
      </span>
      <Heading className="text-lg font-semibold">{title}</Heading>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      <div className="mt-5">{action}</div>
    </section>
  )
}
