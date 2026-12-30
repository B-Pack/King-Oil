import { useState } from 'react'
import {
  ExternalLink,
  ListMusic,
  Radio,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
} from 'lucide-react'
import { catalogue, type Soundtrack, type Track } from './soundtrack'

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

export function AudioSettings({
  levels,
  change,
  muted,
  soundtrack,
}: ReturnType<typeof useLevels> & { muted: boolean; soundtrack: Soundtrack }) {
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
      {muted && <small>Muted on this device. Unmute to hear your mix.</small>}
      <Playlist soundtrack={soundtrack} />
    </div>
  )
}

function TrackLink({ track }: { track: Track }) {
  return (
    <a
      href={'https://pixabay.com/music/' + track.slug + '-' + track.id + '/'}
      target="_blank"
      rel="noopener noreferrer"
    >
      {track.title} <ExternalLink size={13} aria-hidden />
    </a>
  )
}

function Playlist({ soundtrack }: { soundtrack: Soundtrack }) {
  const { current, next, select } = soundtrack
  return (
    <div className="ko-playlist">
      <div className="ko-playing">
        <ListMusic size={21} aria-hidden />
        <div aria-live="polite">
          <TrackLink track={current} />
          <small>
            {current.artist} · {catalogue.indexOf(current) + 1} of {catalogue.length}
          </small>
        </div>
      </div>
      <div className="ko-transport" role="group" aria-label="Playback controls">
        <button
          type="button"
          title="Shuffle"
          aria-label="Shuffle"
          aria-pressed={soundtrack.shuffle}
          onClick={() => soundtrack.toggle('shuffle')}
        >
          <Shuffle size={18} />
        </button>
        <button
          type="button"
          title="Previous track"
          aria-label="Previous track"
          onClick={soundtrack.previous}
        >
          <SkipBack size={18} />
        </button>
        <button type="button" title="Next track" onClick={next} aria-label="Next track">
          <SkipForward size={18} />
        </button>
        <button
          type="button"
          title="Repeat current track"
          aria-label="Repeat current track"
          aria-pressed={soundtrack.repeatOne}
          onClick={() => soundtrack.toggle('repeatOne')}
        >
          <Repeat1 size={18} />
        </button>
      </div>
      <details>
        <summary>
          Western playlist{' '}
          <span>{soundtrack.repeatOne ? 'Repeat one' : soundtrack.shuffle ? 'Shuffle' : 'Repeat all'}</span>
        </summary>
        <ol>
          {catalogue.map((track) => (
            <li key={track.id} aria-current={current === track ? 'true' : undefined}>
              <div>
                <TrackLink track={track} />
                <small>{track.artist}</small>
              </div>
              {current !== track && (
                <button
                  type="button"
                  aria-label={'Select ' + track.title + ' by ' + track.artist}
                  onClick={() => select(track)}
                >
                  Select
                </button>
              )}
            </li>
          ))}
        </ol>
        <small>Dry well sound · Slips Air Release V1 by Freesound_Community</small>
      </details>
    </div>
  )
}
