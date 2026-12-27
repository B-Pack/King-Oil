import { regionalDraw } from '@king/config'
import type { Seat, Snapshot } from '@king/protocol'

export function RegionNotice({
  room,
  viewer,
  compact = false,
}: {
  room: Snapshot
  viewer?: Seat
  compact?: boolean
}) {
  const info = regionalDraw(room, viewer)
  if (!info) return null
  return (
    <div
      className={'region-notice' + (compact ? ' region-brief' : '')}
      role="status"
      data-testid={compact ? 'regional-banner' : 'regional-draw'}
    >
      <strong>{info.headline}</strong>
      <b>{info.range}</b>
      {compact ? (
        <span>{info.duration}</span>
      ) : (
        <>
          <span>{info.why}</span>
          <span>{info.scope}</span>
          <span>{info.duration}</span>
        </>
      )}
    </div>
  )
}
