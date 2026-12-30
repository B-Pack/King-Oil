import { useState } from 'react'
import { ExternalLink, ListMusic, Radio, SkipForward, Volume2 } from 'lucide-react'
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
  const { current, playlist, next, select, change, busy, error } = soundtrack
  const [adding, open] = useState<number>()
  return (
    <div className="ko-playlist">
      <div className="ko-playing">
        <ListMusic size={21} aria-hidden />
        {current ? (
          <>
            <div>
              <TrackLink track={current} />
              <small>
                {current.artist} · {current.id}
              </small>
            </div>
            {playlist.length > 1 && (
              <button type="button" onClick={next} aria-label="Next track">
                <SkipForward size={18} />
              </button>
            )}
          </>
        ) : (
          <div>
            <a href="https://opengameart.org/content/richer" target="_blank" rel="noopener noreferrer">
              Richer
            </a>{' '}
            &amp;{' '}
            <a href="https://opengameart.org/content/country" target="_blank" rel="noopener noreferrer">
              Country
            </a>
            <small>Alex McCulloch · CC0</small>
          </div>
        )}
      </div>
      <details>
        <summary>
          Western playlist{' '}
          <span>
            {playlist.length} / {catalogue.length}
          </span>
        </summary>
        <p>
          Add your MP3 or WAV copies to replace the built-in music. Added songs loop in the order below and
          stay on this device.
        </p>
        <ol>
          {catalogue.map((track) => {
            const saved = playlist.find((row) => row.id === track.id)
            const artist = saved?.artist || track.artist
            return (
              <li key={track.id} aria-current={current?.id === track.id ? 'true' : undefined}>
                <div>
                  <TrackLink track={track} />
                  <small>
                    {artist && artist + ' · '}
                    {track.category} · {track.id}
                  </small>
                </div>
                {saved ? (
                  <div className="ko-actions">
                    {current?.id !== track.id && (
                      <button
                        type="button"
                        aria-label={'Select ' + track.id}
                        onClick={() => select(track.id)}
                      >
                        Select
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={'Remove ' + track.id}
                      onClick={() => void change(track.id)}
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    aria-expanded={adding === track.id}
                    aria-label={(adding === track.id ? 'Cancel ' : 'Add ') + track.id}
                    onClick={() => {
                      soundtrack.clearError()
                      open(adding === track.id ? undefined : track.id)
                    }}
                  >
                    {adding === track.id ? 'Cancel' : 'Add'}
                  </button>
                )}
                {adding === track.id && !saved && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault()
                      const data = new FormData(e.currentTarget)
                      const file = data.get('file')
                      const artist = String(data.get('artist') ?? '').trim()
                      if (file instanceof File && artist && (await change(track.id, file, artist)))
                        open(undefined)
                    }}
                  >
                    <label>
                      Artist
                      <input
                        name="artist"
                        defaultValue={track.artist}
                        placeholder="Artist on Pixabay"
                        maxLength={80}
                        required
                        pattern=".*\S.*"
                      />
                    </label>
                    <label>
                      Audio file · up to 32 MB
                      <input name="file" type="file" required accept=".mp3,.wav" />
                    </label>
                    {error && <p role="alert">{error}</p>}
                    <button disabled={busy} type="submit">
                      Save track
                    </button>
                  </form>
                )}
              </li>
            )
          })}
        </ol>
        {!adding && error && <p role="alert">{error}</p>}
      </details>
    </div>
  )
}
