import process from 'node:process'
import console from 'node:console'
// Copied to the root of the offline edition by pnpm pack:offline.
import { createGameServer } from './server/src/table.mjs'
import { join } from 'node:path'
import { homedir } from 'node:os'

const port = 3074
const address = '127.0.0.1'
const url = 'http://' + address + ':' + port
const database = join(homedir(), '.king-oil', 'shared-table.sqlite')
const game = createGameServer(database, { production: false, origins: [url], socketPath: '/socket.io/' })
game.http.on('error', (err) => {
  console.error(
    err.code === 'EADDRINUSE' ? 'Port 3074 is busy. Check whether King Oil is already running.' : err.message,
  )
  process.exitCode = 1
  void game.close()
})
game.http.listen(port, address, () =>
  console.log(
    'Open ' + url + ' in your browser. Leave this window open while playing. Press Ctrl+C to stop.',
  ),
)
process.once('SIGINT', () => void game.close())
process.once('SIGTERM', () => void game.close())
