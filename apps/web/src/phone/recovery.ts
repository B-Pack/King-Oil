import { useEffect, useMemo, useRef, useState } from 'react'
import type { Snapshot } from '@king/protocol'

type Feed = Pick<Snapshot, 'revision' | 'turn' | 'activity' | 'ledger'> & { seats: readonly unknown[] }
type Window = { after: number; through: number; fromTurn: number; toTurn: number; read: boolean }
type Progress = { revision: number; turn: number; away?: Window }

// Only numeric positions and dismissal state live on the device. Never cache
// a snapshot, balance, offer, token or any text from the activity log.
export function decodeProgress(value: string | null): Progress | undefined {
  if (!value) return
  try {
    const { revision, turn, away } = JSON.parse(value)
    const valid = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
    if (!valid(turn) || !valid(revision)) return
    const result: Progress = { revision, turn }
    if (away) {
      const { after, through, fromTurn, toTurn, read } = away
      if (
        [after, through, fromTurn, toTurn].every(valid) &&
        after < through &&
        through <= revision &&
        fromTurn <= toTurn &&
        toTurn <= turn &&
        typeof read === 'boolean'
      )
        result.away = { after, through, fromTurn, toTurn, read }
    }
    return result
  } catch {
    return
  }
}

function inWindow({ after, through }: Window) {
  return ({ revision }: { revision: number }) => revision > after && revision <= through
}

// Mirror the public controller feed's retention bound. Cash uses the complete
// personal ledger even if the oldest board changes have already expired.
function truncated(room: Feed, gap: Window) {
  return gap.fromTurn < room.turn - Math.max(5, room.seats.length)
}
export function progressAt(room: Feed, prior: Progress | undefined, returning: boolean): Progress {
  const { revision, turn } = room
  if (!prior || prior.revision > revision || prior.turn > turn) return { revision, turn }
  if (prior.revision === revision) return prior
  if (returning) {
    const gap = { after: prior.revision, through: revision, fromTurn: prior.turn, toTurn: turn, read: false }
    const changed = inWindow(gap)
    if (room.activity?.some(changed) || room.ledger.some(changed) || truncated(room, gap))
      return { revision, turn, away: gap }
  }
  return { revision, turn, away: prior.away }
}

export function awaySummary(room: Feed, gap: Window) {
  const changed = inWindow(gap)
  const rows = (room.activity ?? []).filter(changed)
  const transfers = room.ledger
    .filter(changed)
    .map(({ turn, category, counterparty, amount, plot, fromPlot, count, rate, wells }) => ({
      ...(fromPlot && { route: { plot, fromPlot, count, rate, wells } }),
      turn,
      category,
      other: counterparty ?? 'bank',
      amount,
    }))
  let received = 0,
    paid = 0
  for (const { amount } of transfers) {
    if (amount > 0) received += amount
    else paid -= amount
  }
  return { ...gap, rows, transfers, received, paid, partial: truncated(room, gap) }
}
export type AwaySummary = ReturnType<typeof awaySummary>

function write(key: string, progress: Progress) {
  try {
    localStorage.setItem(key, JSON.stringify(progress))
  } catch {
    /* Use the in-memory position. */
  }
}

export function useRecovery(room: Snapshot, seat: string, connected: boolean) {
  const key = room.passPlay || room.viewer ? undefined : 'king-oil:progress:' + room.code + ':' + seat
  const [visible, setVisible] = useState(() => !document.hidden)
  const [record, setRecord] = useState<{ key: string; progress: Progress }>()
  const returning = useRef(true)
  useEffect(() => {
    const change = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  const prior = record?.key === key ? record?.progress : undefined
  useEffect(() => {
    if (!key) return
    if (room.phase === 'finished') {
      try {
        localStorage.removeItem(key)
      } catch {
        /* Storage is optional. */
      }
      return
    }
    if (!visible || !connected) {
      returning.current = true
      return
    }
    let start = prior
    if (!start) {
      try {
        start = decodeProgress(localStorage.getItem(key))
      } catch {
        /* First view. */
      }
    }
    const progress = progressAt(room, start, returning.current || !prior)
    returning.current = false
    if (progress === prior) return
    write(key, progress)
    setRecord({ key, progress })
  }, [key, visible, connected, room, prior])
  function dismiss() {
    if (!key || !prior?.away || prior.away.read) return
    const progress = { ...prior, away: { ...prior.away, read: true } }
    setRecord({ key, progress })
    write(key, progress)
  }
  const gap = prior?.away
  const away = useMemo(
    () => (gap && room.phase !== 'finished' ? awaySummary(room, gap) : undefined),
    [room, gap],
  )
  return { away, dismiss }
}
