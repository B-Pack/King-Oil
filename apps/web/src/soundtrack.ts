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
export type Playback = { shuffle: boolean; repeatOne: boolean }
export type Soundtrack = Playback & {
  current: Track
  select: (track: Track) => void
  next: () => void
  previous: () => void
  toggle: (option: keyof Playback) => void
}
export function trackAt(seconds: number) {
  return catalogue.findLast((track) => seconds >= track.start) ?? catalogue[0]
}

const key = 'king-oil:playlist'
export function playback(): Playback {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}')
    return { shuffle: value?.shuffle === true, repeatOne: value?.repeatOne === true }
  } catch {
    return { shuffle: false, repeatOne: false }
  }
}

export function savePlayback(options: Playback) {
  try {
    localStorage.setItem(key, JSON.stringify(options))
  } catch {
    /* Private browsing. */
  }
}

// Shuffle without replacement. Going back retraces the actual listening history.
export class Playlist {
  current = catalogue[0]
  private bag = catalogue.slice(1)
  private history: Track[] = []
  private forward: Track[] = []
  select(track: Track) {
    if (track === this.current) return track
    this.history.push(this.current)
    if (this.history.length > 100) this.history.shift()
    this.forward = []
    this.bag = this.bag.filter((t) => t !== track)
    return (this.current = track)
  }
  previous() {
    const track = this.history.pop() ?? catalogue.at(catalogue.indexOf(this.current) - 1)!
    this.bag = this.bag.filter((t) => t !== track)
    this.forward.push(this.current)
    if (this.forward.length > 100) this.forward.shift()
    return (this.current = track)
  }
  resetOrder() {
    this.forward = []
    this.bag = catalogue.filter((t) => t !== this.current)
  }
  next(shuffle: boolean) {
    const future = this.forward.pop()
    if (future) {
      this.history.push(this.current)
      return (this.current = future)
    }
    if (!shuffle) return this.select(catalogue[(catalogue.indexOf(this.current) + 1) % catalogue.length])
    if (!this.bag.length) this.resetOrder()
    return this.select(this.bag[Math.floor(Math.random() * this.bag.length)])
  }
}
