import { createContext, useContext, useEffect, useState, type ReactNode } from "react"

export type Theme = "light" | "dark" | "system"

type ThemeState = {
  /** The person's choice. */
  theme: Theme
  /** What is on screen: the choice, or the system preference when the choice is "system". */
  resolvedTheme: "light" | "dark"
  setTheme: (theme: Theme) => void
}

/**
 * Read by the inline script in index.html too, so both agree on the saved choice. Keeps the
 * pre-Loopshelf name, so themes people already saved still apply.
 */
export const THEME_STORAGE_KEY = "gif-share-theme"

const ThemeContext = createContext<ThemeState | null>(null)

/**
 * Light, dark or system theme, saved in localStorage (a display preference, not private data).
 * Toggles the `dark` class on <html>, which switches the tokens in index.css. The inline script
 * in index.html applies the same rule before the first paint.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(readSavedTheme)
  const prefersDark = usePrefersDark()
  const resolvedTheme = theme === "system" ? (prefersDark ? "dark" : "light") : theme

  useEffect(() => {
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark")
  }, [resolvedTheme])

  function setTheme(next: Theme) {
    setThemeState(next)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // Storage can be blocked; the choice then lasts until the page reloads.
    }
  }

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

/** The current theme. Outside a provider (in tests), the system theme in light mode. */
export function useTheme(): ThemeState {
  return useContext(ThemeContext) ?? { theme: "system", resolvedTheme: "light", setTheme: noop }
}

function readSavedTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === "light" || saved === "dark" || saved === "system") return saved
  } catch {
    // Fall through to the default.
  }
  return "system"
}

/** Follows the operating system's dark-mode setting as it changes. */
function usePrefersDark(): boolean {
  const query = "(prefers-color-scheme: dark)"
  // No `matchMedia` on the server: the inline script in index.html has set the class already.
  const [prefersDark, setPrefersDark] = useState(
    () => typeof matchMedia === "function" && matchMedia(query).matches,
  )
  useEffect(() => {
    const media = matchMedia(query)
    const onChange = () => setPrefersDark(media.matches)
    media.addEventListener("change", onChange)
    return () => media.removeEventListener("change", onChange)
  }, [])
  return prefersDark
}

function noop() {}
