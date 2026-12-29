import { useEffect, useState } from 'react'
import { Check, Copy, Radio, Tv, Users, X } from 'lucide-react'
import { open, useSession } from './session'
import './watch.css'

export function WatchEntry() {
  const [code, setCode] = useState('')
  const busy = useSession((s) => s.busy)
  return (
    <form
      className="paper join watch-entry"
      onSubmit={(e) => {
        e.preventDefault()
        open({ type: 'watch', code })
      }}
    >
      <div className="smallbrand">KING OIL</div>
      <h1>Watch a game</h1>
      <p>
        Ask the host for the eight-character TV code. You can follow the table without taking a player seat.
      </p>
      <label>
        TV code
        <input
          name="code"
          maxLength={8}
          pattern="[A-Z2-9]{8}"
          value={code}
          autoComplete="off"
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ''))}
          placeholder="ABCD2345"
          required
        />
      </label>
      <button data-testid="open-watch" className="cta" disabled={busy || code.length !== 8}>
        <Tv />
        {busy ? 'Connecting…' : 'Watch game'}
      </button>
      <a className="plain" href="#/">
        Back to home
      </a>
    </form>
  )
}

export function TableLinks({
  code,
  count,
  invite,
  restricted,
}: {
  restricted?: boolean
  code: string
  count: number
  invite?: () => void
}) {
  const [show, setShow] = useState(false)
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [qr, setQr] = useState('')
  useEffect(() => {
    if (!show) return
    let current = true
    async function setup() {
      const url = new URL(location.href)
      const host = import.meta.env.VITE_SERVER_URL
        ? null
        : await fetch('/health')
            .then((r) => r.json())
            .then((h) => h.lanOrigin)
            .catch(() => null)
      if (host) url.host = new URL(host).host
      url.hash = '/watch/' + code
      if (!current) return
      setLink(url.href)
      const { default: QR } = await import('qrcode')
      const src = await QR.toDataURL(url.href, {
        width: 320,
        margin: 2,
        color: { dark: '#163c31', light: '#fffcf0' },
      })
      if (current) setQr(src)
    }
    void setup().catch(() => {})
    return () => {
      current = false
    }
  }, [show, code])
  return (
    <>
      <div className="table-links">
        <button
          type="button"
          aria-expanded={show}
          data-testid="share-tv"
          onClick={() => {
            setShow(!show)
            setCopied(false)
          }}
        >
          <Tv size={17} /> {show ? 'Hide TV code' : 'Share TV'}{' '}
          <span data-testid="viewer-count" title="Spectators">
            <Radio size={15} />
            {count}
          </span>
        </button>
        {invite && (
          <button data-testid="lobby-friends" onClick={invite}>
            <Users size={17} />
            Invite friends
          </button>
        )}
      </div>
      {show && (
        <div className="share-tv">
          <button aria-label="Hide TV code" onClick={() => setShow(false)}>
            <X size={17} />
          </button>
          {qr && <img width="98" height="98" src={qr} alt="Scan to watch" />}
          <div>
            <span>Watch only · TV code</span>
            {invite && !restricted && <small>Lobby TVs also show the player invitation.</small>}
            <b data-testid="watch-code">{code}</b>
            {link && (
              <button
                className="watch-copy"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link)
                    setCopied(true)
                  } catch {
                    window.prompt('Copy the watch link', link)
                  }
                }}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? 'Copied' : 'Copy link'}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}
