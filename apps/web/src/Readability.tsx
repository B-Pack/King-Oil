import { useLayoutEffect, useState } from 'react'
import { Check } from 'lucide-react'
import './readability.css'

const defaults = 'king-oil:display'
function read(key: string) {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? localStorage.getItem(defaults) ?? '{}')
    return { large: value?.large === true, contrast: value?.contrast === true }
  } catch {
    return { large: false, contrast: false }
  }
}

export function useReadability(seat: string | null) {
  const key = seat ? defaults + ':' + seat : defaults
  const [prefs, set] = useState(() => read(key))
  useLayoutEffect(() => set(read(key)), [key])
  useLayoutEffect(() => {
    const root = document.documentElement
    root.toggleAttribute('data-large-text', prefs.large)
    root.toggleAttribute('data-strong-colours', prefs.contrast)
  }, [prefs])
  return (['large', 'contrast'] as const).map((option) => (
    <button
      key={option}
      className="toggle"
      role="switch"
      aria-checked={prefs[option]}
      onClick={() => {
        const next = { ...prefs, [option]: !prefs[option] }
        set(next)
        try {
          localStorage.setItem(key, JSON.stringify(next))
        } catch {
          // A blocked preference store must not prevent using the controls.
        }
      }}
    >
      {option === 'large' ? 'Larger text' : 'Larger, high-contrast colours'}
      <span>{prefs[option] && <Check size={15} />}</span>
    </button>
  ))
}
