import type { Snapshot } from '@king/protocol'

// One original Sound recording sheet, trimmed into isolated effects. Values
// are [offset, length] in seconds. There's 150 ms of silence between cues.
export const clips = {
  spin: [0.0, 2.41],
  card: [2.56, 0.34],
  deed: [3.05, 0.29],
  cash: [3.49, 1.2],
  cap: [4.84, 0.28],
  pipe: [5.27, 0.49],
  bid: [5.91, 0.55],
  gavel: [6.61, 0.28],
  trade: [7.04, 0.3],
  bust: [7.49, 0.53],
  bell: [8.17, 0.68],
  drill: [9.0, 2.68],
  oil: [11.83, 1.92],
  fire: [13.9, 1.78],
} as const
export type SoundCue = { clip: keyof typeof clips; delay: number; rate: number }

export function newTrade(room: Snapshot, previous: Snapshot | null) {
  return (
    !!room.tradeNotice &&
    previous?.code === room.code &&
    (room.tradeNotice.from !== previous.tradeNotice?.from || room.tradeNotice.to !== previous.tradeNotice?.to)
  )
}

// Only an already revealed strike can select the oil or dry effect. The rig
// switches from plunging to the result at the midpoint of its animation.
export function cues(room: Snapshot, duration: number, reduced: boolean): SoundCue[] {
  const sounds: SoundCue[] = []
  const add = (clip: SoundCue['clip'], delay = 0, rate = 1) => sounds.push({ clip, delay, rate })
  if (room.paused || room.skipping) return sounds
  if (room.tradeNotice) {
    add('trade')
    add('bell', 0.16, 1.25)
    return sounds
  }
  const entry = room.activity?.at(-1)
  const bankrupt = entry?.kind === 'bankruptcy'
  if (bankrupt) add('bust')
  if (room.phase === 'finished') add('bell', bankrupt ? 0.52 : 0)
  else if (room.phase === 'lobby') add('spin', 0, 1.2)
  else if (room.hold) {
    switch (room.hold.kind) {
      case 'drawOrder':
        if (!reduced) add('spin')
        add('bell', reduced ? 0 : 2.52)
        break
      case 'card':
        add('card')
        if (room.card?.kind === 'fire') add('fire', 0.28)
        else if (entry?.payments.length) add('cash', 0.29)
        break
      case 'land':
        add('deed')
        add('cash', 0.22)
        break
      case 'gift':
      case 'agreement':
      case 'sale':
        add('trade')
        add('cash', 0.23)
        break
      case 'fire':
        add('fire', 0, 1.15)
        break
      case 'drill': {
        const strike = room.strikes.at(-1)
        if (!strike) break
        if (!reduced) add('drill', 0, duration < 3000 ? 1.35 : 1.08)
        add(
          strike.outcome === 'dry' ? 'cap' : 'oil',
          reduced ? 0 : duration / 2000,
          duration < 3000 ? 1.45 : 1,
        )
        break
      }
      case 'refinery':
      case 'pipe':
        add('pipe', reduced ? 0 : 0.26)
        break
      case 'retire':
        add('gavel')
        break
      case 'lot':
        add('gavel')
        add('cash', 0.25)
        break
      case 'payment':
      case 'fee':
        add('cash')
        break
    }
  } else if (!bankrupt && entry?.revision === room.revision) {
    if (entry.kind === 'bid') add('bid')
    else if (entry.kind === 'timeout') add('bust')
    else if (entry.payments.length) add('cash')
    else if (entry.kind === 'pass' || entry.kind === 'declare') add('trade')
  }
  return sounds
}
