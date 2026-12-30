import { create } from 'zustand'
import type { RematchPass } from '@king/protocol'

const key = 'king-oil:rematch'

// Only this tab keeps the shortcut. Never treat data read from storage as
// an arbitrary Access request, even before the server checks the pass.
export const useRematchPass = create<RematchPass | null>(() => {
  try {
    const pass = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (typeof pass?.code === 'string' && typeof pass.token === 'string')
      return { type: 'rematch', code: pass.code, token: pass.token }
  } catch {
    // An unavailable or corrupt cache must not block play.
  }
  return null
})

export function rememberPass(pass: RematchPass | null) {
  useRematchPass.setState(pass, true)
  try {
    if (pass) sessionStorage.setItem(key, JSON.stringify(pass))
    else sessionStorage.removeItem(key)
  } catch {
    // The in-memory offer still works until refresh.
  }
}
