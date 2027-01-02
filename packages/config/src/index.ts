export type Point = [number, number]
export interface Plot {
  id: number
  price: number
  label: Point
  polygon: Point[]
}
export interface Site {
  region?: number
  id: string
  plot: number
  x: number
  y: number
  ring: number
  slot: number
}
export interface Edge {
  a: number
  b: number
  from: Point
  to: Point
  anchors: Point[]
}
export { plots, sites, edges, rim, mapRevision, normalize, contains, radii } from './map'
export const startingCash = 80000
export const supply = 692000
export const bands = { shallow: 3, medium: 2, deep: 1, dry: 0 } as const
export const colours = {
  red: '#ce3929',
  blue: '#2364ac',
  yellow: '#f9be21',
  white: '#fff9e7',
  green: '#17723b',
  purple: '#7b43ad',
  orange: '#ed7624',
  teal: '#008480',
  pink: '#e05597',
  charcoal: '#252338',
  lime: '#a5ce32',
  sky: '#5bc6f0',
} as const
export * from './rules'
export const ordinal = (n: number) => n + (['th', 'st', 'nd', 'rd'][n] ?? 'th')
export const drillingOdds = { easy: 57.7, medium: 51.7, hard: 45.5 } as const

export * from './options'
export * from './board'
export * from './regional'
export * from './propertyFlows'
