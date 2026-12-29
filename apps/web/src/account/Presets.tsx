import { useEffect, useRef, useState } from 'react'
import { Cloud, RefreshCw, Trash2 } from 'lucide-react'
import { validateSetup } from '@king/config'
import { accountPresetLimit, type GameSetup, type SavedSetup } from '@king/protocol'
import { accountToken, post } from './index'

interface Props {
  token: string
  setup: GameSetup
  load: (setup: GameSetup) => void
  invalid: boolean
}

export function AccountPresets({ token, setup, load, invalid }: Props) {
  const [list, setList] = useState<SavedSetup[]>()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, tell] = useState('')
  const [error, fail] = useState('')
  const pending = useRef<AbortController | null>(null)
  const current = list?.find((p) => p.name === name.trim())
  async function request(action: object, note = '') {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    fail('')
    tell('')
    try {
      const result = await post<{ presets: SavedSetup[] }>('presets', action, token, controller.signal)
      if (controller.signal.aborted || accountToken() !== token) return
      setList(result.presets)
      tell(note)
    } catch (e) {
      if (!controller.signal.aborted) fail(e instanceof Error ? e.message : 'Could not reach your presets.')
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  useEffect(() => {
    void request({ type: 'list' })
    return () => pending.current?.abort()
  }, [token])
  function open(p: SavedSetup) {
    try {
      load(validateSetup(p.setup))
      setName(p.name)
      fail('')
      tell('Loaded. Review the settings before applying.')
    } catch {
      fail('This setup needs a different game version.')
    }
  }
  return (
    <section className="account-presets" aria-label="Account presets">
      <div className="opt-buttons">
        <b>Saved to your account</b>
        <button
          aria-label="Refresh account presets"
          disabled={busy}
          onClick={() => request({ type: 'list' })}
        >
          <RefreshCw size={17} />
        </button>
      </div>
      {list?.map((p) => {
        const title = p.name || 'Last applied settings'
        return (
          <div className="opt-buttons" key={p.revision}>
            <button className="preset-load" disabled={busy} onClick={() => open(p)}>
              <strong>{title}</strong>
              <small>
                {!p.name && 'Auto · '}
                {p.setup.config.preset} · {p.setup.config.maxPlayers} max ·{' '}
                {new Date(p.updated).toLocaleDateString()}
              </small>
            </button>
            <button
              disabled={busy}
              aria-label={'Delete account preset ' + title}
              onClick={() => {
                if (window.confirm('Delete “' + title + '” from your account on all devices?'))
                  void request(
                    { type: 'delete', name: p.name, revision: p.revision },
                    'Removed from your account.',
                  )
              }}
            >
              <Trash2 size={17} />
            </button>
          </div>
        )
      })}
      <label>
        Account preset name
        <input
          maxLength={36}
          value={name}
          placeholder="Family night"
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <button
        className="preset-save"
        disabled={!list || busy || invalid || !name.trim()}
        onClick={() => {
          if (current && !window.confirm('Replace “' + current.name + '” on all devices?')) return
          void request(
            { type: 'save', name: name.trim(), setup, revision: current?.revision },
            'Saved to your account.',
          )
        }}
      >
        <Cloud size={18} />
        {current && name.trim() ? 'Replace account preset' : 'Save to account'}
      </button>
      <small>
        {list && list.filter((p) => p.name).length + ' of ' + accountPresetLimit + ' named presets · '}
        Includes any seed you enter. Only your account can load it.
      </small>
      {error && (
        <p role="alert" className="opt-warning">
          {error}
        </p>
      )}
      {(message || busy) && <p role="status">{busy ? 'Updating presets…' : message}</p>}
    </section>
  )
}
