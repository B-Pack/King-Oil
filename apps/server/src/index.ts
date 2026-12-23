import { databasePath, socketConfig } from './config'
import { createGameServer } from './server'

const { HOST = '0.0.0.0', PORT = '3000' } = process.env
const server = createGameServer(databasePath(process.env), socketConfig(process.env))
server.http.listen(Number(PORT), HOST, () => {
  console.log(`King Oil listening on ${HOST}:${PORT}`)
})
let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  await server.close()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
