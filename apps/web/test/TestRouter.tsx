import { createContext, useContext, useState, type ReactNode } from "react"
import { createMemoryRouter, RouterProvider, type InitialEntry } from "react-router"

type TestRouterProps = {
  /** The history to start with, oldest first; the last entry is the current page. */
  initialEntries: InitialEntry[]
  children: ReactNode
}

/**
 * An in-memory version of the app's router (main.tsx), for tests and stories that show the editor:
 * it holds back navigation while there are unsaved edits, which `MemoryRouter` doesn't support.
 */
export function TestRouter({ initialEntries, children }: TestRouterProps) {
  const [router] = useState(() =>
    createMemoryRouter([{ path: "*", element: <RouterChildren /> }], { initialEntries }),
  )
  return (
    <ChildrenContext value={children}>
      <RouterProvider router={router} />
    </ChildrenContext>
  )
}

// The router keeps the element it was created with, so the current children come by context.
const ChildrenContext = createContext<ReactNode>(null)

function RouterChildren() {
  return useContext(ChildrenContext)
}
