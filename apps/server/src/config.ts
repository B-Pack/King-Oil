export function databasePath(env: NodeJS.ProcessEnv) {
  return env.DATABASE_PATH?.trim() || env.DB_PATH?.trim() || '.local/king.sqlite'
}

export function socketConfig(env: NodeJS.ProcessEnv) {
  const production = env.NODE_ENV === 'production'
  const allowed = env.ALLOWED_ORIGINS?.trim()
  const origins = (allowed ? allowed.split(',') : [env.PUBLIC_WEB_URL || ''])
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      const url = new URL(value)
      if (
        !['http:', 'https:'].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.hostname.includes('*')
      )
        throw new Error('Expected exact HTTP(S) origins.')
      if (allowed && (url.pathname !== '/' || url.search || url.hash))
        throw new Error('ALLOWED_ORIGINS entries cannot include paths, queries or fragments.')
      return url.origin
    })
  if (production && !origins.length) throw new Error('Production needs ALLOWED_ORIGINS or PUBLIC_WEB_URL.')
  const path = env.SOCKET_PATH?.trim() || '/socket.io/'
  if (!/^\/(?:[\w.-]+\/)*[\w.-]+\/?$/.test(path) || path.split('/').some((s) => s === '.' || s === '..'))
    throw new Error('SOCKET_PATH must be an absolute URL path.')
  return { production, origins, socketPath: path.endsWith('/') ? path : path + '/' }
}
