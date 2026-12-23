import { useState, useEffect } from 'react'

export const storageKey = (slug: string) => 'inkd.saved.' + slug

// Browser storage is optional. The current page should still work if the reader blocks it.
export function readPreference(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // The hook keeps the change for this visit.
  }
}

const clampSize = (n: number) => Math.max(-2, Math.min(4, n))
export function usePreferences(slug: string) {
  const key = storageKey(slug)
  const [size, setSize] = useState(0)
  const [dark, setDark] = useState(false)
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    function sync() {
      setSize(clampSize(Number(readPreference('inkd.size')) || 0))
      setDark(readPreference('inkd.theme') === 'dark')
      setSaved(readPreference(key) === '1')
    }
    sync()
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])
  function resize(delta: number) {
    const next = clampSize(size + delta)
    setSize(next)
    writePreference('inkd.size', String(next))
  }
  function toggleTheme() {
    setDark(!dark)
    writePreference('inkd.theme', dark ? 'light' : 'dark')
  }
  function toggleSaved() {
    setSaved(!saved)
    writePreference(key, saved ? '0' : '1')
  }
  return { size, resize, dark, toggleTheme, saved, toggleSaved }
}
