import { useEffect, useState } from 'react'
import { ChevronDown, Download } from 'lucide-react'
import './install.css'

interface InstallPrompt extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// The browser can offer installation long before Settings opens.
let pending: InstallPrompt | undefined
let installed =
  window.matchMedia('(display-mode: standalone)').matches ||
  ('standalone' in navigator && navigator.standalone === true)

export function registerApp() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    pending = event as InstallPrompt
  })
  window.addEventListener('appinstalled', () => {
    pending = undefined
    installed = true
  })
  if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
    const base = new URL(import.meta.env.BASE_URL, document.baseURI)
    // A missing cache or an unsupported worker must never prevent online play.
    void navigator.serviceWorker
      .register(new URL('sw.js', base), { updateViaCache: 'none' })
      .then(() => navigator.serviceWorker.ready)
      .then(({ active }) => {
        if (window.matchMedia('(min-width: 721px)').matches) active?.postMessage('cache-board')
      })
      .catch(() => {})
  }
}

function instructions() {
  if (!window.isSecureContext) return 'Open the HTTPS site or localhost to install on this device.'
  if (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
    return 'Open King Oil in Safari. Tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.'
  if (/Android/.test(navigator.userAgent))
    return 'In Chrome, open the menu and choose Add to Home screen, then Install.'
  if (/Safari/.test(navigator.userAgent) && !/Chrome|Chromium/.test(navigator.userAgent))
    return 'In Safari, choose File, then Add to Dock.'
  return 'Look for Install King Oil in your browser menu or address bar. If it’s missing, try Chrome or Edge.'
}

export function InstallApp() {
  const [ready, setReady] = useState(!!pending)
  const [done, setDone] = useState(installed)
  const [show, setShow] = useState(false)
  useEffect(() => {
    const offer = () => {
      setShow(false)
      setReady(true)
    }
    const complete = () => {
      setReady(false)
      setDone(true)
    }
    window.addEventListener('beforeinstallprompt', offer)
    window.addEventListener('appinstalled', complete)
    return () => {
      window.removeEventListener('beforeinstallprompt', offer)
      window.removeEventListener('appinstalled', complete)
    }
  }, [])
  async function install() {
    if (!pending) {
      setShow(!show)
      return
    }
    // Each native prompt is single-use, including when dismissed.
    const invitation = pending
    pending = undefined
    setReady(false)
    setShow(false)
    try {
      await invitation.prompt()
      if ((await invitation.userChoice).outcome === 'accepted') setDone(true)
    } catch {
      setShow(true)
    }
  }
  return (
    <div className="install-app" data-testid="install-app">
      <button
        type="button"
        onClick={install}
        aria-expanded={ready ? undefined : show}
        aria-controls={ready ? undefined : 'installation-help'}
      >
        <img src={import.meta.env.BASE_URL + 'icons/king-oil-192.png'} alt="" width="38" height="38" />
        {done ? 'King Oil installed' : 'Install King Oil'}
        {ready ? <Download size={19} /> : <ChevronDown size={19} />}
      </button>
      <p hidden={!show} id="installation-help">
        {done
          ? 'Launch from your device’s app icon. The rulebook opens offline. To play, connect to a running game server.'
          : instructions()}
      </p>
    </div>
  )
}
