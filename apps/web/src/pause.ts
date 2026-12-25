import type { Command, Reply, Snapshot } from '@king/protocol'

type Table = Pick<Snapshot, 'code' | 'phase' | 'revision' | 'viewer' | 'paused'>

// A fast computer can commit its next move while a pause is in flight. The
// server sends the fresh snapshot before acknowledging a stale request.
// Only the explicit intent to pause survives that change, never a toggle.
export function retryPause(
  code: string,
  request: Command,
  reply: Reply,
  current: Table | null,
): Command | undefined {
  if (
    request.action.type !== 'pause' ||
    !request.action.paused ||
    reply.ok ||
    reply.revision === undefined ||
    reply.revision <= request.revision ||
    !current ||
    current.code !== code ||
    current.revision < reply.revision ||
    current.viewer ||
    current.paused ||
    current.phase === 'finished' ||
    current.phase === 'lobby'
  )
    return
  return { ...request, revision: current.revision }
}
