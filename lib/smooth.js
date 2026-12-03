import Lenis from 'lenis'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { prefersReducedMotion } from './store'

gsap.registerPlugin(ScrollTrigger)

let lenis = null

export function initSmoothScroll() {
  if (prefersReducedMotion) return () => {}
  lenis = new Lenis({ lerp: 0.1, smoothWheel: true })
  lenis.on('scroll', ScrollTrigger.update)
  const tick = (time) => lenis.raf(time * 1000)
  gsap.ticker.add(tick)
  gsap.ticker.lagSmoothing(0)
  return () => {
    gsap.ticker.remove(tick)
    lenis.destroy()
    lenis = null
  }
}

export function scrollToId(id) {
  const el = document.getElementById(id)
  if (!el) return
  if (lenis) lenis.scrollTo(el, { offset: 0, duration: 1.4 })
  else el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' })
}

export { gsap, ScrollTrigger }

// Instant jump (used behind the transition curtain).
export function jumpToId(id) {
  const el = document.getElementById(id)
  if (!el) return
  if (lenis) lenis.scrollTo(el, { immediate: true, force: true })
  else window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY)
}

// Freeze page scrolling while a full-screen view is open; returns the undo.
export function lockScroll() {
  const root = document.documentElement
  const prev = root.style.overflow
  root.style.overflow = 'hidden'
  lenis?.stop()
  return () => {
    root.style.overflow = prev
    lenis?.start()
  }
}
