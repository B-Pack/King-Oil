import { useEffect, useState } from 'react'

export const catalogue = [
  {
    id: 618214,
    title: 'Dark Western',
    category: 'Modern country',
    artist: '',
    slug: 'modern-country-dark-western',
  },
  {
    id: 636460,
    title: 'American Western Country',
    category: 'USA',
    artist: '',
    slug: 'usa-american-western-country',
  },
  {
    id: 350098,
    title: 'American Western Country',
    category: 'Folk',
    artist: '',
    slug: 'folk-american-western-country',
  },
  {
    id: 314736,
    title: 'Western Upbeat',
    category: 'Acoustic group',
    artist: '',
    slug: 'acoustic-group-western-upbeat',
  },
  {
    id: 149423,
    title: 'Dark Western',
    category: 'Modern country',
    artist: 'Roybushband',
    slug: 'modern-country-dark-western',
  },
]
export type Track = (typeof catalogue)[number]
type Recording = { id: number; file: Blob; artist: string }

// Store only locally selected audio. Never use a page link as a media source.
function library(change?: Recording | number): Promise<Recording[]> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('king-oil:soundtrack', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('tracks', { keyPath: 'id' })
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('tracks', change === undefined ? 'readonly' : 'readwrite')
      const store = tx.objectStore('tracks')
      if (typeof change === 'number') store.delete(change)
      else if (change) store.put(change)
      const rows = store.getAll()
      tx.oncomplete = () => resolve(rows.result)
      tx.onabort = () => reject(tx.error)
      db.close()
    }
  })
}

function playable(file: File) {
  return new Promise<void>((resolve, reject) => {
    if (!file.size || file.size > 32 * 1024 * 1024 || !/\.(mp3|wav)$/i.test(file.name)) {
      reject(Error('Choose an MP3 or WAV file up to 32 MB.'))
      return
    }
    const probe = new Audio()
    const address = URL.createObjectURL(file)
    function finish(valid: boolean) {
      clearTimeout(timer)
      probe.oncanplay = probe.onerror = null
      probe.removeAttribute('src')
      probe.load()
      URL.revokeObjectURL(address)
      if (valid) resolve()
      else reject(Error('This browser could not play that file.'))
    }
    const timer = setTimeout(() => finish(false), 10000)
    probe.oncanplay = () => finish(true)
    probe.onerror = () => finish(false)
    probe.preload = 'auto'
    probe.src = address
  })
}

export function useSoundtrack() {
  const [rows, setRows] = useState<Recording[]>([])
  const [selected, select] = useState<number>()
  const [busy, setBusy] = useState(true)
  const [error, tell] = useState('')
  useEffect(() => {
    let live = true
    library()
      .then((saved) => {
        if (live) setRows(saved)
      })
      .catch(() => {
        if (live) tell('Device storage is unavailable. The built-in music still works.')
      })
      .finally(() => {
        if (live) setBusy(false)
      })
    return () => {
      live = false
    }
  }, [])
  async function change(id: number, file?: File, artist = '') {
    setBusy(true)
    tell('')
    try {
      if (file) await playable(file)
      const saved = await library(file ? { id, file, artist: artist.trim() } : id)
      // Preserve object identity so adding another song doesn't restart playback.
      setRows(saved.map((row) => (row.id === id ? row : (rows.find((old) => old.id === row.id) ?? row))))
      if (!file && selected === id) select(undefined)
      return true
    } catch (e) {
      tell(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : 'Could not update the playlist. Check this browser’s storage.',
      )
      return false
    } finally {
      setBusy(false)
    }
  }
  const playlist = catalogue.flatMap((track) => {
    const row = rows.find((r) => r.id === track.id)
    return row ? [{ ...track, ...row }] : []
  })
  const current = playlist.find((track) => track.id === selected) ?? playlist[0]
  function next() {
    if (current) select(playlist[(playlist.indexOf(current) + 1) % playlist.length].id)
  }
  return { current, playlist, next, select, busy, error, change, clearError: () => tell('') }
}
export type Soundtrack = ReturnType<typeof useSoundtrack>
