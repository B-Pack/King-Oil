import { createContext } from 'react'

// Only coordinates are saved. Never use a game credential or an account token.
export const ViewSeat = createContext<string | null>(null)
export const ViewScope = createContext('')

export function savedView(key: string, length: number): number[] | undefined {
  if (!key) return
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (
      Array.isArray(data) &&
      data.length === length &&
      data.every((x) => Number.isFinite(x) && Math.abs(x) <= 30000)
    )
      return data
  } catch {
    // Private browsing and unavailable storage still allow navigation.
  }
}

export function saveView(key: string, values: number[]) {
  if (!key) return
  try {
    localStorage.setItem(key, JSON.stringify(values))
  } catch {
    // Keep using the current pose when storage is full.
  }
}
