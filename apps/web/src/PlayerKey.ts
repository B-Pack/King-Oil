import type { Colour, Report } from '@king/protocol'

export const marks: Record<Colour, string> = {
  red: '●',
  blue: '◆',
  yellow: '▲',
  white: '■',
  green: '★',
  purple: '✚',
  orange: '⬟',
  teal: '▼',
  pink: '♥',
  charcoal: '✖',
  lime: '◉',
  sky: '⬢',
}

export const inkOn = (colour: Colour) =>
  ['red', 'blue', 'green', 'purple', 'teal', 'charcoal'].includes(colour) ? '#fffdf5' : '#142d29'

export function effectLabel(value: number, unit: string) {
  const amount = value.toLocaleString('en-US')
  return unit.startsWith('$') ? '$' + amount + unit.slice(1) : amount + unit
}

export const reasonLabels: Record<Report['reason'], string> = {
  bank: 'Bank exhausted',
  solvent: 'Last solvent company',
  rounds: 'Round limit reached',
  minutes: 'Time limit reached',
  worth: 'Net worth target reached',
  production: 'Production target reached',
}
