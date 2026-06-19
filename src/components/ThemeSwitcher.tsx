'use client'

import { useTheme } from 'next-themes'
import { useEffect, useRef, useState } from 'react'

const THEMES = [
  { key: 'indigo', color: '#4f46e5' },
  { key: 'violet', color: '#7c3aed' },
  { key: 'blue',   color: '#2563eb' },
  { key: 'green',  color: '#059669' },
  { key: 'yellow', color: '#d97706' },
  { key: 'orange', color: '#ea580c' },
  { key: 'red',    color: '#dc2626' },
  { key: 'rose',   color: '#e11d48' },
  { key: 'dark',   color: '#374151' },
  { key: 'light',  color: '#e2e8f0', border: true },
]

export default function ThemeSwitcher() {
  const { theme, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => setMounted(true), [])

  // Close on outside click
  useEffect(() => {
    if (!open) return
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  if (!mounted) return null

  const current = THEMES.find((t) => t.key === theme) ?? THEMES[0]

  return (
    <div ref={ref} className="relative px-4 pb-4">
      {/* Popup — renders above the trigger */}
      {open && (
        <div className="absolute bottom-full left-4 mb-2 p-2 bg-gray-800 border border-gray-700 rounded-xl shadow-xl flex gap-1.5 flex-wrap w-[152px]">
          {THEMES.map((t) => (
            <button
              key={t.key}
              title={t.key}
              onClick={() => { setTheme(t.key); setOpen(false) }}
              style={{ backgroundColor: t.color }}
              className={`w-8 h-8 rounded-lg transition-all hover:scale-110 ${t.border ? 'border border-gray-400' : ''} ${theme === t.key ? 'ring-2 ring-white ring-offset-1 ring-offset-gray-800 scale-110' : ''}`}
            />
          ))}
        </div>
      )}

      {/* Trigger — single dot showing current theme */}
      <button
        onClick={() => setOpen((o) => !o)}
        style={{ backgroundColor: current.color }}
        className={`w-6 h-6 rounded-full transition-all hover:scale-110 ${current.border ? 'border border-gray-400' : ''} ${open ? 'ring-2 ring-white ring-offset-1 ring-offset-gray-900' : ''}`}
        title="Change theme"
      />
    </div>
  )
}
