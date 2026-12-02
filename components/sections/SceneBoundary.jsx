'use client'

import { Component } from 'react'

// If WebGL is unavailable or the 3D chunk fails, the page keeps working with a still backdrop.
export default class SceneBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err) {
    console.warn('3D tower disabled:', err?.message)
    this.props.onFail?.()
  }
  render() {
    return this.state.failed ? this.props.fallback ?? <div className="stage__fallback" aria-hidden="true" /> : this.props.children
  }
}
