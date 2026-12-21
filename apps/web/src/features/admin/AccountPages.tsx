import { Button } from "@/components/ui/button"
import { ACCOUNTS_PER_PAGE } from "./use-accounts"

type AccountPagesProps = {
  page: number
  total: number
  isLoading: boolean
  onPageChange: (page: number) => void
}

/** Which accounts are shown out of how many, with Previous and Next when there are more. */
export function AccountPages({ page, total, isLoading, onPageChange }: AccountPagesProps) {
  const pages = pageCount(total)
  const first = (page - 1) * ACCOUNTS_PER_PAGE + 1
  const last = Math.min(page * ACCOUNTS_PER_PAGE, total)

  return (
    <nav aria-label="Account pages" className="flex min-h-8 items-center justify-between gap-3">
      <p role="status" className="text-sm text-muted-foreground">
        {isLoading ? "Loading…" : `${first}–${last} of ${total}`}
      </p>
      {pages > 1 && (
        <div className="flex gap-2">
          <PageButton
            isDisabled={isLoading || page <= 1}
            onClick={() => onPageChange(page - 1)}
            label="Previous"
          />
          <PageButton
            isDisabled={isLoading || page >= pages}
            onClick={() => onPageChange(page + 1)}
            label="Next"
          />
        </div>
      )}
    </nav>
  )
}

/** The number of pages, at least one. */
export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / ACCOUNTS_PER_PAGE))
}

type PageButtonProps = { label: string; isDisabled: boolean; onClick: () => void }

/** aria-disabled rather than disabled, so a keyboard user keeps focus while a page loads. */
function PageButton({ label, isDisabled, onClick }: PageButtonProps) {
  return (
    <Button
      variant="outline"
      aria-disabled={isDisabled}
      className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
      onClick={() => !isDisabled && onClick()}
    >
      {label}
    </Button>
  )
}
