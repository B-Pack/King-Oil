import { expect, it } from 'vitest'
import { catalogue, Playlist, secondsLeft, trackAt } from './soundtrack'

it('shuffles a full set before repeating and retraces both directions', () => {
  const queue = new Playlist()
  const heard = [queue.current, ...catalogue.slice(1).map(() => queue.next(true))]
  expect(new Set(heard)).toEqual(new Set(catalogue))
  expect(queue.previous()).toBe(heard[3])
  expect(queue.previous()).toBe(heard[2])
  expect(queue.next(true)).toBe(heard[3])
  expect(queue.next(true)).toBe(heard[4])
  expect(queue.next(true)).not.toBe(heard[4])
})
it('wraps at either end and starts a new branch on direct selection', () => {
  const queue = new Playlist()
  expect(queue.previous()).toBe(catalogue.at(-1))
  expect(queue.next(false)).toBe(catalogue[0])
  queue.select(catalogue[2])
  queue.previous()
  queue.select(catalogue[4])
  expect(queue.next(false)).toBe(catalogue[0])
})

it('keeps a seek just before a chapter from consuming an extra shuffle choice', () => {
  for (const track of catalogue.slice(1)) {
    const time = track.start - 0.025
    expect(trackAt(time, track)).toBe(track)
    expect(secondsLeft(track, time, 644)).toBeGreaterThan(100)
  }
  expect(secondsLeft(catalogue[0], 128.71, 644)).toBeLessThan(0)
  expect(secondsLeft(catalogue.at(-1)!, 0.08, 644)).toBe(0)
})
