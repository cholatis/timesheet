import * as React from "react"

/**
 * Subscribes to a CSS media query. Returns false until mounted, so server and
 * first client render agree.
 *
 * Use this when a responsive layout must render ONE branch rather than both -
 * e.g. a form whose two layouts would otherwise duplicate every input `id` in
 * the DOM and break `label[for]` associations.
 */
export function useMediaQuery(query: string) {
  const [matches, setMatches] = React.useState(false)

  React.useEffect(() => {
    const list = window.matchMedia(query)
    const onChange = () => setMatches(list.matches)

    onChange()
    list.addEventListener("change", onChange)

    return () => list.removeEventListener("change", onChange)
  }, [query])

  return matches
}
