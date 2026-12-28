import { useEffect, useState } from 'react'

// Read the release embedded in the loaded page, even when the PWA is offline.
export function Versions() {
  const frontend = document.querySelector<HTMLMetaElement>('meta[name="king-oil-version"]')?.content
  const [attempt, retry] = useState(0)
  const [server, setServer] = useState<string | null>()
  useEffect(() => {
    const request = new AbortController()
    let current = true
    const timer = setTimeout(() => request.abort(), 5000)
    const origin = import.meta.env.VITE_SERVER_URL || location.origin
    void fetch(new URL('/version', origin), {
      cache: 'no-store',
      credentials: 'omit',
      signal: request.signal,
    })
      .then(async (response) => {
        if (!response.ok) return null
        const data: unknown = await response.json()
        return data &&
          typeof data === 'object' &&
          'version' in data &&
          typeof data.version === 'string' &&
          /^\d+\.\d+\.\d+([+-][\w.-]+)?$/.test(data.version)
          ? data.version
          : null
      })
      .catch(() => null)
      .then((version) => {
        clearTimeout(timer)
        if (current) setServer(version)
      })
    return () => {
      current = false
      clearTimeout(timer)
      request.abort()
    }
  }, [attempt])

  const mismatch = frontend && server && frontend !== server
  return (
    <section aria-label="Game versions" className="ko-versions">
      <div>
        <small data-testid="frontend-version">
          Frontend <b>{frontend ? 'v' + frontend : 'Unknown'}</b>
        </small>
        <small data-testid="server-version" role="status">
          Server <b>{server === undefined ? 'Checking…' : server ? 'v' + server : 'Unavailable'}</b>
        </small>
      </div>
      {server === null && <small>Couldn’t reach the server version. Your game is unchanged.</small>}
      {mismatch && <small>Versions differ. A release may be in progress. Refresh after your game.</small>}
      {(mismatch || server === null) && (
        <button
          className="plain"
          onClick={() => {
            setServer(undefined)
            retry((n) => n + 1)
          }}
        >
          Check server again
        </button>
      )}
    </section>
  )
}
