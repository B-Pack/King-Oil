// Chapter offsets in seconds in the continuous, level-matched oilfield-radio mix.
export const catalogue = [
  {
    id: 618214,
    title: 'Dark Western',
    artist: 'The_Mountain',
    start: 0,
    slug: 'modern-country-dark-western',
  },
  {
    id: 636460,
    title: 'American Western Country',
    artist: 'Monume',
    start: 128.7,
    slug: 'usa-american-western-country',
  },
  {
    id: 350098,
    title: 'American Western Country',
    artist: 'TuneTank',
    start: 256.4,
    slug: 'folk-american-western-country',
  },
  {
    id: 314736,
    title: 'Western Upbeat',
    artist: 'VinceMcGill',
    start: 411.4,
    slug: 'acoustic-group-western-upbeat',
  },
  {
    id: 149423,
    title: 'Dark Western',
    artist: 'Roybushband',
    start: 524.7,
    slug: 'modern-country-dark-western',
  },
]
export type Track = (typeof catalogue)[number]
export type Soundtrack = { current: Track; select: (track: Track) => void; next: () => void }
export function trackAt(seconds: number) {
  return catalogue.findLast((track) => seconds >= track.start) ?? catalogue[0]
}
