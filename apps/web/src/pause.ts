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

// A slow WebGL frame can span several fast bot commits. Each retry must
// follow a confirmed newer revision. Never queue a pause for a later visit.
export async function settlePause(
  code: string,
  request: Command,
  reply: Reply,
  latest: () => Table | null,
  submit: (command: Command) => Promise<Reply>,
): Promise<Reply> {
  const until = performance.now() + 5000
  for (let attempt = 0; attempt < 6 && performance.now() < until; attempt++) {
    const retry = retryPause(code, request, reply, latest())
    if (!retry) break
    request = retry
    reply = await submit(request)
  }
  return reply
}
