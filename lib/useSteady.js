'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/*
  Hover state that doesn't flicker. A new value shows at once; clearing waits a moment, so
  moving the mouse across neighbouring objects (or the small gaps between them) never makes a
  label blink off and on. Accepts a value or an updater function, like a useState setter.
*/
export default function useSteady(initial = null, delay = 220) {
  const [value, setValue] = useState(initial)
  const cur = useRef(initial)
  const timer = useRef()
  useEffect(() => () => clearTimeout(timer.current), [])
  const set = useCallback(
    (next) => {
      const n = typeof next === 'function' ? next(cur.current) : next
      clearTimeout(timer.current)
      if (n == null) {
        timer.current = setTimeout(() => {
          cur.current = null
          setValue(null)
        }, delay)
      } else {
        cur.current = n
        setValue(n)
      }
    },
    [delay]
  )
  return [value, set]
}
