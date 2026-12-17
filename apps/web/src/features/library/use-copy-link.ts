import { toast } from "sonner"
import { useShareLink } from "../../api/gif-mutations"
import { describeError } from "../../api/describe-error"
import type { GifItem } from "@/api/gif-queries"

/**
 * Creates the GIF's public link if needed (the request is idempotent) and copies it. If the
 * browser refuses clipboard access, the link is shown so it can be copied by hand.
 */
export function useCopyLink(userId: string) {
  const share = useShareLink(userId)

  return async function copyLink(gif: GifItem) {
    let url: string
    try {
      url = await share.mutateAsync(gif.id)
    } catch (error) {
      toast.error("Couldn’t create a link", { description: describeError(error) })
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Link copied", { description: gif.name })
    } catch {
      toast.info("Copy this link", { description: url, duration: 15_000 })
    }
  }
}
