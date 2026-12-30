import { useEffect, useRef, useState } from 'react'
import type { Snapshot } from '@king/protocol'
import { clips, cues, newTrade } from './cues'
import { now } from './session'
import source from './effects.mp3'
import radio from './oilfield-radio.mp3'
import type { Levels } from './AudioSettings'
import { strikePoint } from './plunger'
import { trackAt, catalogue, type Track } from './soundtrack'

function createMixer(ctx: AudioContext, onTrack: (track: Track) => void) {
  const effects = ctx.createGain()
  effects.connect(ctx.destination)
  const music = ctx.createGain()
  // Keep temporary cue fades separate from the user's music slider.
  const duck = ctx.createGain()
  music.connect(duck).connect(ctx.destination)
  function balance(until = 0) {
    const at = ctx.currentTime
    duck.gain.cancelScheduledValues(at)
    if (until > at && effects.gain.value > 0) {
      duck.gain.setTargetAtTime(0.45, at, 0.025)
      duck.gain.setTargetAtTime(1, until, 0.14)
    } else {
      duck.gain.setTargetAtTime(1, at, 0.1)
    }
  }
  let player: HTMLAudioElement | undefined
  let selected = catalogue[0]
  function select(track: Track) {
    selected = track
    onTrack(track)
    if (player) player.currentTime = track.start
  }
  // Route both through Web Audio so the sliders also work on mobile Safari.
  function sync(levels: Levels) {
    if (!levels.effects && effects.gain.value) balance()
    effects.gain.value = levels.effects / 100
    music.gain.value = levels.music / 100
    if (!levels.music || document.hidden) {
      player?.pause()
      return
    }
    if (!player) {
      const element = new Audio()
      ctx.createMediaElementSource(element).connect(music)
      element.loop = true
      element.ontimeupdate = () => {
        const playing = trackAt(element.currentTime)
        if (selected !== playing) {
          selected = playing
          onTrack(playing)
        }
      }
      element.src = radio
      if (selected.start) element.currentTime = selected.start
      player = element
    }
    if (player.paused)
      void player.play().catch(() => {
        // The next local gesture can retry if autoplay was blocked.
      })
  }
  function dispose() {
    player?.pause()
    if (player) player.ontimeupdate = null
    player?.removeAttribute('src')
    player?.load()
    void ctx.close().catch(() => {})
  }
  return { ctx, effects, sync, balance, dispose, select }
}

// One context per page. Audio is optional and never gates a game command.
export function useEffects(
  room: Snapshot | null,
  muted: boolean,
  reduced: boolean,
  duration: number,
  skipped: number,
  levels: Levels,
) {
  const audio = useRef<ReturnType<typeof createMixer> | null>(null)
  const [current, setCurrent] = useState(catalogue[0])
  const music = !muted && !room?.paused ? levels.music : 0
  const effects = muted ? 0 : levels.effects
  const latest = useRef({ effects, music })
  useEffect(() => {
    latest.current = { effects, music }
    audio.current?.sync(latest.current)
  }, [effects, music])
  const buffer = useRef<Promise<AudioBuffer> | null>(null)
  const playing = useRef(new Set<AudioBufferSourceNode>())
  const sequence = useRef(0)
  const previous = useRef<Snapshot | null>(null)
  const stop = () => {
    sequence.current++
    for (const sound of playing.current) sound.stop()
    playing.current.clear()
    audio.current?.balance()
  }
  useEffect(() => {
    if (!window.AudioContext) return
    function unlock() {
      try {
        const mixer = (audio.current ??= createMixer(new AudioContext(), setCurrent))
        const { ctx } = mixer
        if (ctx.state !== 'running') void ctx.resume().catch(() => {})
        mixer.sync(latest.current)
        if (!buffer.current) {
          buffer.current = fetch(source)
            .then((r) => r.arrayBuffer())
            .then((b) => ctx.decodeAudioData(b))
          void buffer.current.catch(() => {
            buffer.current = null
          })
        }
      } catch {
        /* Audio can be unavailable on a locked device. */
      }
    }
    const hide = () => {
      if (document.hidden) stop()
      audio.current?.sync(latest.current)
    }
    const inputs = ['pointerdown', 'touchend', 'keydown']
    for (const event of inputs) window.addEventListener(event, unlock, { passive: true })
    document.addEventListener('visibilitychange', hide)
    return () => {
      stop()
      for (const event of inputs) window.removeEventListener(event, unlock)
      document.removeEventListener('visibilitychange', hide)
      audio.current?.dispose()
      audio.current = null
      buffer.current = null
    }
  }, [])
  useEffect(() => {
    const last = previous.current
    previous.current = room
    if (
      !room ||
      room.paused ||
      room.skipping ||
      muted ||
      document.hidden ||
      (room.hold?.kind === 'drill' && room.hold.at === skipped)
    ) {
      stop()
      return
    }
    const fresh = last?.code !== room.code
    if (!fresh && last.revision === room.revision) return
    const entry = room.activity?.at(-1)
    const trade = newTrade(room, last)
    const inLobby = room.phase === 'lobby'
    if (inLobby && (!fresh || room.viewer || room.revision > 1)) return
    if (!trade && !inLobby && !room.hold && entry?.revision !== room.revision) return
    if (!fresh && room.hold && last.hold?.at === room.hold.at && last.hold.kind === room.hold.kind) return
    const at = trade || inLobby ? now() : (room.hold?.at ?? entry?.at)
    if (!at || now() - at > 1200 || (fresh && !inLobby && room.hold?.kind !== 'drawOrder')) return
    stop()
    if (
      !trade &&
      document.querySelector('[data-browsing="true"]') &&
      !document.querySelector('.mobile-board,.solo.split')
    )
      return
    const mixer = audio.current
    const pending = buffer.current
    const key = sequence.current
    if (!mixer || !pending) return
    const { ctx } = mixer
    void pending
      .then((data) => {
        if (key !== sequence.current || ctx.state !== 'running') return
        let quietUntil = 0
        for (const { clip, delay, rate } of cues(room, duration, reduced)) {
          const [offset, total] = clips[clip]
          const time = delay - (now() - at) / 1000
          const missed = Math.max(0, -time - 0.09) * rate
          const length = clip === 'drill' ? Math.min(total, ((duration * strikePoint) / 1000) * rate) : total
          if (missed >= length) continue
          const sound = ctx.createBufferSource()
          const gain = ctx.createGain()
          sound.buffer = data
          sound.playbackRate.value = rate
          const start = ctx.currentTime + Math.max(0, time)
          const end = start + (length - missed) / rate
          const level = clip === 'drill' || clip === 'bell' ? 0.22 : 0.42
          gain.gain.setValueAtTime(level, start)
          gain.gain.setValueAtTime(level, Math.max(start, end - 0.05))
          gain.gain.linearRampToValueAtTime(0, end)
          sound.connect(gain).connect(mixer.effects)
          sound.onended = () => {
            playing.current.delete(sound)
            sound.disconnect()
            gain.disconnect()
          }
          sound.start(start, offset + missed, length - missed)
          sound.stop(end)
          playing.current.add(sound)
          if (['drill', 'oil', 'air', 'bid', 'gavel', 'bell'].includes(clip))
            quietUntil = Math.max(quietUntil, end)
        }
        if (quietUntil) mixer.balance(quietUntil)
      })
      .catch(() => {})
  }, [room, muted, skipped, reduced, duration])
  const select = (track: Track) => audio.current?.select(track)
  return {
    current,
    select,
    next: () => select(catalogue[(catalogue.indexOf(current) + 1) % catalogue.length]),
  }
}
