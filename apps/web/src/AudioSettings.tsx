import { useState } from 'react'
import { Radio, Volume2 } from 'lucide-react'

const key = 'king-oil:audio'
export type Levels = { effects: number; music: number }

function read(): Partial<Levels> {
  const volume = (n: unknown) =>
    typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 100 ? n : undefined
  try {
    const stored = JSON.parse(localStorage.getItem(key) || '{}')
    return { effects: volume(stored?.effects), music: volume(stored?.music) }
  } catch {
    return {}
  }
}

export function useLevels(companion: boolean) {
  const [saved, set] = useState(read)
  // Changing effects alone should not enable a second soundtrack on a phone.
  const levels = { effects: saved.effects ?? 100, music: saved.music ?? (companion ? 0 : 20) }
  function change(channel: keyof Levels, value: number) {
    const next = { ...saved, [channel]: value }
    set(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // Keep the live mix even when local storage is full.
    }
  }
  return { levels, change }
}

export function AudioSettings({ levels, change, muted }: ReturnType<typeof useLevels> & { muted: boolean }) {
  return (
    <div className="ko-mixer" role="group" aria-label="Audio on this device">
      {(['effects', 'music'] as const).map((channel) => {
        const label = channel === 'effects' ? 'Sound effects' : 'Background music'
        const Icon = channel === 'effects' ? Volume2 : Radio
        return (
          <label key={channel}>
            <Icon size={18} aria-hidden />
            {label}
            <b>{levels[channel]}%</b>
            <input
              type="range"
              min={0}
              max={100}
              aria-label={label}
              aria-valuetext={levels[channel] + '%'}
              value={levels[channel]}
              onChange={(e) => change(channel, e.currentTarget.valueAsNumber)}
            />
          </label>
        )
      })}
      <small>
        {muted ? 'Muted on this device. Unmute to hear your mix.' : 'Richer & Country · Alex McCulloch · CC0'}
      </small>
    </div>
  )
}
