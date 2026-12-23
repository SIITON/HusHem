import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { createApp } from '../src/app.js'
export function temp() {
  const dir = mkdtempSync(join(tmpdir(), 'hemma-test-'))
  return { dir, clean: () => rmSync(dir, { recursive: true, force: true }) }
}
export async function serve(dir, env = {}, options = {}, port = 0) {
  const runtime = createApp(dir, env, options)
  const server = runtime.app.listen(port, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const send = async (path, body, method = body ? 'PUT' : 'GET', headers = {}) => {
    const res = await fetch(url + '/api/' + path, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
    return {
      status: res.status,
      data: res.status === 304 ? null : await res.json(),
      headers: res.headers,
    }
  }
  return {
    ...runtime,
    port: server.address().port,
    url,
    send,
    async stop() {
      await new Promise((resolve) => {
        server.close(resolve)
        server.closeAllConnections()
      })
      await runtime.close()
    },
  }
}
