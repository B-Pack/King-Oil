import { expect, it } from 'vitest'
import { presetConfig, regionalDraw, regionalText, regionalTint, regionOf } from '@king/config'
import { apply, openRoom, type Context } from '@king/engine'
import { playerColours, type EventId } from '@king/protocol'
import { snapshot } from './wire'

function regionalTable() {
  const config = presetConfig('tycoon')
  const ctx: Context = {
    at: 10000,
    connected: new Set(playerColours),
    random: () => 0,
    drill: () => {
      throw Error('Unexpected drilling')
    },
  }
  let game = openRoom('REGION', false, config).game
  for (const id of playerColours) {
    game = apply(game, id, { type: 'join', name: id, colour: id }, ctx).game
    game = apply(game, id, { type: 'ready', ready: true }, ctx).game
  }
  game = apply(game, 'red', { type: 'start' }, ctx).game
  game.phase = 'draw'
  game.turn = 1
  game.active = 'red'
  game.hold = null
  game.seats.forEach((s, i) => (s.plots = [i + 1]))
  game.seats[0].plots = [27, 1]
  game.seats[1].plots = [36]
  game.seats[2].plots = [19]
  game.seats[3].plots = [37]
  for (const [i, outcome] of [
    [1, 'deep'],
    [2, 'dry'],
    [3, 'medium'],
  ] as const) {
    const s = game.seats[i]
    game.strikes.push({ siteId: s.plots[0] + '-01', seatId: s.id, outcome, cost: 6000, at: ctx.at })
  }
  const draw = (id: EventId) => {
    game.cursor = game.deck.findIndex((c) => c.event === id)
    game = apply(game, 'red', { type: 'draw' }, ctx).game
  }
  function read(i: number) {
    const room = snapshot(game, { actor: game.seats[i].id }, ctx.connected, [], 0, false)
    return { room, notice: regionalDraw(room, room.seats[i]) }
  }
  return {
    get game() {
      return game
    },
    read,
    draw,
    ack() {
      game = apply(game, 'red', { type: 'continue' }, ctx).game
    },
  }
}

it.each(['shortage', 'moratorium'] as const)(
  'projects %s using the first holding and public ownership on a 12-seat table',
  (id) => {
    const f = regionalTable()
    f.draw(id)
    const drawer = f.read(0)
    const affected = f.read(1)
    expect(drawer.notice?.range).toBe('Region 2 — plots 19–36')
    expect(drawer.notice?.why).toContain('Your first property, plot 27')
    expect(drawer.notice?.impact).toBe(id === 'shortage' ? '+25% production royalties' : 'Drilling suspended')
    expect(affected.notice?.headline).toBe(drawer.notice?.headline)
    expect(affected.notice?.scope).toContain('including competitors')
    expect(affected.notice?.duration).toContain('through turn 12')
    expect(!!f.read(2).notice).toBe(id === 'moratorium')
    expect(f.read(3).notice).toBeUndefined()
    const log = f.read(3).room.activity!.at(-1)!.text
    for (const text of [
      'Region 2 — plots 19–36',
      affected.notice!.headline,
      affected.notice!.duration,
      affected.notice!.scope,
      affected.notice!.why,
    ])
      expect(log).toContain(text)
    expect(regionalTint(drawer.room, 18)).toBeUndefined()
    expect(regionalTint(drawer.room, 19)).toBeTruthy()
    expect(regionalTint(drawer.room, 36)).toBeTruthy()
    expect(regionalTint(drawer.room, 37)).toBeUndefined()
    f.ack()
    expect(f.read(0).notice).toBeUndefined()
    expect(regionalTint(f.game, 27)).toBeTruthy()
    f.draw(id)
    expect(f.game.modifiers).toHaveLength(1)
    expect(f.read(1).notice?.range).toBe(drawer.notice?.range)
  },
)

it('clips partial ranges, uses the configured value and explains a landless draw', () => {
  const f = regionalTable()
  f.game.seats[0].plots = []
  f.draw('moratorium')
  expect(f.read(0).notice?.why).toContain('Region 1')
  expect(regionalText({ id: 'shortage', region: regionOf(37), through: 9, value: 15 }, 42)).toMatchObject({
    range: 'Region 3 — plots 37–42',
    impact: '+15% production royalties',
  })
})
