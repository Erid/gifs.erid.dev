import { lazy, useState, type ComponentType } from "react"

/**
 * Screens whose code is fetched when needed, or ahead of time with `preload`. Code that is already
 * here renders at once. React's `lazy()` alone would still show the loading page first, for about
 * 300 ms, as it always waits on first use and React avoids brief flashes of a fallback.
 */
export function onDemand<Module>(load: () => Promise<Module>) {
  let loaded: Module | undefined

  async function fetchModule() {
    loaded ??= await load()
    return loaded
  }

  return {
    /** Fetches the code ahead of time. If that fails, the screen asks for it again when opened. */
    preload() {
      fetchModule().catch(() => {})
    },

    /** One component of the module. Render it inside a `LazyScreen`. */
    screen(pick: (module: Module) => ComponentType) {
      const Lazy = lazy(async () => ({ default: pick(await fetchModule()) }))

      return function OnDemandScreen() {
        // Chosen once: switching component later would remount the screen and lose its state.
        const [Screen] = useState(() => (loaded ? pick(loaded) : Lazy))
        return <Screen />
      }
    },
  }
}
