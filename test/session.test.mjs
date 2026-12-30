// SPDX-License-Identifier: MIT
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { createHash } from 'node:crypto'
import { withKinshi, callKinshi } from '../src/index.mjs'
import { sameOriginFetch } from '../src/connection.mjs'

// Local synthetic authorization server and stateless MCP endpoint.
// No Kinshi account, browser, persistent secrets or paid requests.
async function fixture(t, { decline = false, failRevoke = false } = {}) {
  const calls = []
  let origin, callback, challenge
  const server = createServer(async (req, res) => {
    const json = (value, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(value))
    }
    const raw = []
    for await (const chunk of req) raw.push(chunk)
    const data = Buffer.concat(raw).toString()
    switch (req.url) {
      case '/.well-known/oauth-protected-resource/api/mcp':
      case '/.well-known/oauth-protected-resource':
        return json({ resource: origin + '/api/mcp', authorization_servers: [origin] })
      case '/.well-known/oauth-authorization-server':
        return json({
          issuer: origin, authorization_endpoint: origin + '/oauth/authorize',
          token_endpoint: origin + '/oauth/token', registration_endpoint: origin + '/oauth/register',
          response_types_supported: ['code'], code_challenge_methods_supported: ['S256'],
          token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['accounts:read'],
        })
      case '/oauth/register': {
        calls.push('register')
        const registration = JSON.parse(data)
        callback = registration.redirect_uris[0]
        assert.match(callback, /^http:\/\/127\.0\.0\.1:\d+\/callback$/)
        assert.equal(registration.token_endpoint_auth_method, 'none')
        return json({ ...registration, client_id: 'example-client' }, 201)
      }
      case '/oauth/token': {
        calls.push('exchange')
        const body = new URLSearchParams(data)
        assert.equal(body.get('grant_type'), 'authorization_code')
        assert.equal(body.get('redirect_uri'), callback)
        assert.equal(body.get('code'), 'example')
        assert.equal(body.get('resource'), origin + '/api/mcp')
        assert.equal(createHash('sha256').update(body.get('code_verifier')).digest('base64url'), challenge)
        return json({ access_token: 'example-access', refresh_token: 'example-refresh', token_type: 'Bearer' })
      }
      case '/oauth/revoke': {
        calls.push('revoke')
        const body = new URLSearchParams(data)
        assert.equal(body.get('token'), 'example-refresh')
        assert.equal(body.get('client_id'), 'example-client')
        res.writeHead(failRevoke ? 503 : 200).end()
        return
      }
      case '/redirect':
        res.writeHead(302, { Location: origin + '/unwanted' }).end()
        return
      case '/unwanted':
        calls.push('followed')
        return json({})
      case '/api/mcp': {
        assert.equal(req.headers.authorization, 'Bearer example-access')
        if (req.method !== 'POST') return res.writeHead(405).end()
        const { method, params, id } = JSON.parse(data)
        if (method.startsWith('notifications/')) return res.writeHead(202).end()
        calls.push(method)
        const reply = result => json({ jsonrpc: '2.0', id, result })
        if (method === 'initialize') return reply({
          protocolVersion: params.protocolVersion, capabilities: { tools: {} },
          serverInfo: { name: 'fixture', version: '1.0' },
        })
        assert.equal(method, 'tools/call')
        assert.equal(params.name, 'kinshi_status')
        return reply({ content: [], structuredContent: { credits: 25 } })
      }
      default:
        return json({}, 404)
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  origin = 'http://127.0.0.1:' + server.address().port
  t.after(() => { server.close(); server.closeAllConnections() })
  async function onAuthorize(target) {
    calls.push('authorize')
    const q = target.searchParams
    assert.equal(target.origin, origin)
    assert.equal(q.get('scope'), 'accounts:read')
    assert.equal(q.get('redirect_uri'), callback)
    assert.equal(q.get('code_challenge_method'), 'S256')
    challenge = q.get('code_challenge')
    const dest = new URL(callback)
    dest.searchParams.set('iss', origin)
    dest.searchParams.set('state', q.get('state'))
    dest.searchParams.set(decline ? 'error' : 'code', decline ? 'access_denied' : 'example')
    const result = await fetch(dest)
    assert.equal(await result.text(), decline ? 'Access declined.' : 'Return to your terminal.')
  }
  return { origin, calls, options: { url: origin + '/api/mcp', onAuthorize } }
}

test('OAuth, PKCE, one status call and automatic grant revocation', async t => {
  const { options, calls } = await fixture(t)
  const status = await withKinshi(['accounts:read'], client => callKinshi(client, 'kinshi_status'), options)
  assert.equal(status.credits, 25)
  assert.deepEqual(calls, ['register', 'authorize', 'exchange', 'initialize', 'tools/call', 'revoke'])
})
test('declining in the browser consumes no credit and makes no token request', async t => {
  const { options, calls } = await fixture(t, { decline: true })
  await assert.rejects(withKinshi(['accounts:read'], () => assert.fail(), options), { code: 'canceled' })
  assert.deepEqual(calls, ['register', 'authorize'])
})
for (const failRevoke of [false, true]) {
  test('callback error is preserved when cleanup ' + (failRevoke ? 'fails' : 'succeeds'), async t => {
    const { options, calls } = await fixture(t, { failRevoke })
    const warning = t.mock.method(console, 'error', () => {})
    await assert.rejects(withKinshi(['accounts:read'], async () => { throw Error('example') }, options), /example/)
    assert.equal(calls.at(-1), 'revoke')
    assert.equal(warning.mock.callCount(), failRevoke ? 1 : 0)
  })
}
test('request handling rejects redirects and credentials and propagates cancellation', async t => {
  const { origin, calls } = await fixture(t)
  const send = sameOriginFetch(origin)
  await assert.rejects(send(new Request(origin + '/redirect')))
  assert.deepEqual(calls, [])
  await assert.rejects(send(origin.replace('http://', 'http://user@')), /Unexpected origin/)
  await assert.rejects(send(origin, { signal: AbortSignal.abort() }), { name: 'AbortError' })
})
