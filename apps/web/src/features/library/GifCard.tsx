import { EllipsisIcon, Link2Icon, PencilIcon, Trash2Icon } from "lucide-react"
import { useEffect, useRef, type CSSProperties } from "react"
import { Link, useLocation } from "react-router"
import { gifContentUrl, type GifItem } from "@/api/gif-queries"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { formatBytes } from "@/lib/format"
import { returnFocusOf } from "./library-outlet"

export type GifCardProps = {
  gif: GifItem
  onCopyLink: (gif: GifItem) => void
  onDelete: (gif: GifItem) => void
}

/**
 * One GIF in the library. The card links to the editor, keeping the current search, and takes
 * focus back when the editor closes. Quick actions sit beside the link (buttons can't be inside
 * one), and show on hover, on keyboard focus and always on touch screens.
 */
export function GifCard({ gif, onCopyLink, onDelete }: GifCardProps) {
  const { search, state } = useLocation()
  const link = useRef<HTMLAnchorElement>(null)
  const returningHere = returnFocusOf(state).focusGifId === gif.id
  const editor = { pathname: `/gifs/${gif.id}`, search }

  useEffect(() => {
    if (returningHere) link.current?.focus()
  }, [returningHere])

  return (
    <li className={cardClass} style={rowSizing(aspectRatio(gif))}>
      <Link
        ref={link}
        to={editor}
        data-gif-id={gif.id}
        className="block overflow-hidden rounded-xl border bg-card shadow-xs transition-shadow outline-none hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <div className="relative bg-muted" style={{ aspectRatio: aspectRatio(gif) }}>
          {/* Decorative: the link is named by the text below. */}
          <img
            src={gifContentUrl(gif.id)}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
          />
          {gif.isShared && (
            <Badge variant="secondary" className="absolute top-2 left-2 shadow-sm">
              <Link2Icon aria-hidden />
              Shared
            </Badge>
          )}
        </div>
        <div className="space-y-0.5 px-3 py-2">
          <p className="truncate text-sm font-medium" title={gif.name}>
            {gif.name}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {formatBytes(gif.sizeBytes)}
            {gif.tags.length > 0 && (
              <span title={gif.tags.join(", ")}> · {gif.tags.join(" · ")}</span>
            )}
          </p>
        </div>
      </Link>

      <div className="absolute top-2 right-2 flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 has-data-popup-open:opacity-100 pointer-coarse:opacity-100">
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label={`Copy link to ${gif.name}`}
          title="Copy link"
          className="shadow-sm"
          onClick={() => onCopyLink(gif)}
        >
          <Link2Icon aria-hidden />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="secondary"
                size="icon-sm"
                aria-label={`More actions for ${gif.name}`}
                title="More actions"
                className="shadow-sm"
              >
                <EllipsisIcon aria-hidden />
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuItem render={<Link to={editor} />}>
              <PencilIcon aria-hidden />
              Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => onDelete(gif)}>
              <Trash2Icon aria-hidden />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  )
}

/**
 * The browser skips layout and paint for cards off screen, so a large library scrolls smoothly
 * without virtualizing the justified rows. Until a card first renders, it reserves a row's height
 * plus the text lines. After that, `auto` remembers its real height. The clip margin keeps the
 * hover shadow and focus ring visible, because `content-visibility` clips painting to the card.
 */
const cardClass =
  "group relative min-w-0 [content-visibility:auto] [contain-intrinsic-block-size:auto_calc(var(--row-height)+3.5rem)] [overflow-clip-margin:0.5rem]"

/**
 * Width over height, kept within 1:2 and 5:2 so a panorama or a sliver can't take over a row.
 * GIFs uploaded before sizes were recorded show as squares.
 */
export function aspectRatio(gif: Pick<GifItem, "width" | "height">): number {
  if (!gif.width || !gif.height) return 1
  return Math.min(2.5, Math.max(0.5, gif.width / gif.height))
}

/**
 * Justified rows: each card starts at a width proportional to its aspect ratio and grows by the
 * same proportion, so every card in a row ends up the same height and the order stays
 * left-to-right, newest first.
 */
export function rowSizing(ratio: number): CSSProperties {
  return { flexGrow: ratio, flexBasis: `calc(${ratio} * var(--row-height))` }
}
