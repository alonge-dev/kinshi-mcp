// SPDX-License-Identifier: MIT
import { createServer } from 'node:http'
import { once } from 'node:events'

const production = 'https://www.kinshi.app/api/mcp'

export function endpoint(value = production) {
  if (value !== production && !/^http:\/\/(localhost|127\.0\.0\.1):[1-9]\d{0,4}\/api\/mcp$/.test(value)) {
    throw Error('Use the Kinshi endpoint or a loopback development server.')
  }
  return new URL(value)
}

// Apply the same destination rule to OAuth discovery, registration, token
// exchange, MCP and revocation. Never forward a body or header on a redirect.
export function sameOriginFetch(origin) {
  return async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.origin !== origin || url.username || url.password) throw Error('Unexpected origin.')
    const deadline = AbortSignal.timeout(30_000)
    const previous = init.signal ?? (input instanceof Request ? input.signal : undefined)
    const signal = previous ? AbortSignal.any([deadline, previous]) : deadline
    return fetch(input, { ...init, redirect: 'error', signal })
  }
}

// Native loopback OAuth. Listen on one ephemeral local port. A stray request
// (including a favicon) must not consume the pending authorization.
export async function listenForCode(origin, state, timeout = 300_000) {
  let finish, timer, redirectUrl, done = false
  const returned = new Promise(resolve => { finish = resolve })
  function settle(value) {
    done = true
    clearTimeout(timer)
    finish(value)
  }
  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    let url
    try { url = new URL(req.url, redirectUrl) } catch { /* rejected below */ }
    const q = url?.searchParams
    if (!redirectUrl || done || req.method !== 'GET' || req.headers.host !== redirectUrl.host ||
        url?.origin !== redirectUrl.origin || url.pathname !== '/callback' ||
        q.getAll('state').length !== 1 || q.get('state') !== state ||
        q.getAll('iss').length !== 1 || q.get('iss') !== origin ||
        q.getAll('code').length > 1 || (q.has('error') && q.has('code')) ||
        (!q.get('code') && !q.get('error'))) {
      res.writeHead(400).end('Unexpected callback.')
      return
    }
    const code = q.get('code')
    done = true
    res.end(code ? 'Return to your terminal.' : 'Access declined.', () => settle(code))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  redirectUrl = new URL('http://127.0.0.1:' + server.address().port + '/callback')
  timer = setTimeout(() => settle(null), timeout)
  return {
    redirectUrl, returned,
    close() {
      if (!server.listening) return
      settle(null)
      server.close()
      server.closeAllConnections()
    },
  }
}
