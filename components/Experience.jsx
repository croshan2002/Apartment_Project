'use client'

import { useCallback, useEffect, useState } from 'react'
import Nav from './sections/Nav'
import Explorer from './sections/Explorer'
import Info from './sections/Info'
import Faq from './sections/Faq'
import Footer from './sections/Footer'
import { initSmoothScroll } from '@/lib/smooth'

const COLOURS = { light: '#eef0f2', dark: '#101114' }

export default function Experience() {
  const [theme, setTheme] = useState('light')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOURS[t])
    setTheme(t)
    setMounted(true)
    return initSmoothScroll()
  }, [])

  const toggleTheme = useCallback(() => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('parkline-theme-v2', next)
    } catch {
      /* private mode */
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOURS[next])
    setTheme(next)
  }, [])

  return (
    <>
      <Nav onToggleTheme={toggleTheme} theme={mounted ? theme : null} />
      <main id="main">
        <Explorer theme={theme} mounted={mounted} />
        <Info />
        <Faq />
      </main>
      <Footer />
    </>
  )
}
