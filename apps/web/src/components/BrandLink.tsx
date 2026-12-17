import { Link } from "react-router"
import { LogoMark } from "@/components/LogoMark"

/** The logo and name at the start of every header, leading to the library. */
export function BrandLink() {
  return (
    <Link
      to="/"
      className="flex w-fit items-center gap-2 rounded-md font-heading text-lg font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <LogoMark />
      GIF Share
    </Link>
  )
}
