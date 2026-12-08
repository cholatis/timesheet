import { useSyncExternalStore } from "react"

const subscribe = () => () => {}

/** True after client mount, false during SSR, without a setState-in-effect.
 * Use to defer theme-dependent rendering until hydration (avoids a mismatch). */
export function useMounted() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
}
