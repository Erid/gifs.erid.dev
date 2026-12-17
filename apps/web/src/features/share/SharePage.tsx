import { DownloadIcon, ExternalLinkIcon, TriangleAlertIcon, UnlinkIcon } from "lucide-react"
import type { ReactNode } from "react"
import { useParams } from "react-router"
import { describeError } from "../../api/describe-error"
import { BrandLink } from "@/components/BrandLink"
import { StateMessage } from "@/components/StateMessage"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useSharedGif, type SharedGif } from "./use-shared-gif"

/**
 * The page a public link opens, for anyone, signed in or not: the GIF, its name and tags, and
 * links to open or download it. Dead links (unknown, revoked or deleted) say so.
 */
export function SharePage() {
  const { token = "" } = useParams()
  const sharedGif = useSharedGif(token)

  return (
    <ShareLayout>
      {sharedGif.isPending ? (
        <LoadingCard />
      ) : sharedGif.error ? (
        <StateMessage
          role="alert"
          tone="destructive"
          icon={<TriangleAlertIcon />}
          title="This GIF couldn’t be loaded."
          description={describeError(sharedGif.error)}
          action={
            <Button variant="outline" onClick={() => void sharedGif.refetch()}>
              Try again
            </Button>
          }
        />
      ) : sharedGif.data ? (
        <SharedGifCard gif={sharedGif.data} />
      ) : (
        <DeadLink />
      )}
    </ShareLayout>
  )
}

function ShareLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 py-3">
          <BrandLink />
        </div>
      </header>
      <main className="grid flex-1 place-items-center p-4">{children}</main>
    </div>
  )
}

function LoadingCard() {
  return (
    <div aria-label="Loading the GIF" aria-busy="true" className={cardClass}>
      <Skeleton className="aspect-video rounded-none" />
      <div className="space-y-3 p-5">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-8 w-48" />
      </div>
    </div>
  )
}

function SharedGifCard({ gif }: { gif: SharedGif }) {
  const size = gif.width && gif.height ? { width: gif.width, height: gif.height } : {}
  return (
    <figure className={cardClass}>
      <img
        src={gif.imageUrl}
        alt={gif.name}
        {...size}
        className="block h-auto max-h-[75dvh] w-full bg-muted object-contain"
      />
      <figcaption className="space-y-3 p-5">
        <h1 className="text-lg font-semibold [overflow-wrap:anywhere]">{gif.name}</h1>
        {gif.tags.length > 0 && (
          <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
            {gif.tags.map((tag) => (
              <li key={tag}>
                <Badge variant="secondary">{tag}</Badge>
              </li>
            ))}
          </ul>
        )}
        <p className="flex flex-wrap gap-2">
          <a href={gif.imageUrl} className={buttonVariants({ size: "lg" })}>
            <ExternalLinkIcon aria-hidden />
            Open image
          </a>
          {/* The API sends this one as an attachment named after the GIF: browsers ignore the
              `download` attribute on another origin's links. */}
          <a href={gif.downloadUrl} className={buttonVariants({ variant: "outline", size: "lg" })}>
            <DownloadIcon aria-hidden />
            Download
          </a>
        </p>
      </figcaption>
    </figure>
  )
}

function DeadLink() {
  return (
    <StateMessage
      heading="h1"
      icon={<UnlinkIcon />}
      title="This link doesn’t work anymore"
      description="The GIF may have been deleted, or its owner stopped sharing it."
    />
  )
}

/** A fixed width, so small GIFs scale up instead of shrinking the card. */
const cardClass = "w-full max-w-2xl overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
