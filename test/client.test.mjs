// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { endpoint, listenForCode, sameOriginFetch } from '../src/connection.mjs'
import { callKinshi, withKinshi } from '../src/index.mjs'

const origin = 'https://www.kinshi.app'
test('only Kinshi and named local development servers are supported', () => {
  assert.equal(endpoint().href, origin + '/api/mcp')
  for (const host of ['localhost', '127.0.0.1']) {
    const url = 'http://' + host + ':3359/api/mcp'
    assert.equal(endpoint(url).href, url)
  }
  for (const url of ['https://example.com/api/mcp', 'http://localhost.example.com:8000/api/mcp',
    'http://localhost:8888/other', origin + '/api/mcp?key=test', 'http://127.0.0.1:0/api/mcp']) {
    assert.throws(() => endpoint(url))
  }
})
test('discovery and transport refuse unrelated origins', async () => {
  await assert.rejects(sameOriginFetch(origin)('https://example.invalid/'), /Unexpected origin/)
})
test('rejects unsupported permissions before connecting', async () => {
  for (const scopes of [[], ['transactions:read'], ['accounts:read', 'write']]) {
    await assert.rejects(withKinshi(scopes, () => assert.fail()), /supported Kinshi scopes/)
  }
})
test('the callback consumes one response for the expected state and issuer', async t => {
  const local = await listenForCode(origin, 'current')
  t.after(() => local.close())
  const valid = '?iss=' + origin + '&state=current&code=sample'
  const request = (query, method) => fetch(local.redirectUrl + query, { method })
  for (const q of [valid + '&state=again', valid + '&code=second', valid + '&error=declined',
    valid.replace('current', 'different'), valid.replace(origin, 'https://example.invalid'), '?state=current']) {
    assert.equal((await request(q)).status, 400)
  }
  assert.equal((await request(valid, 'POST')).status, 400)
  const ok = await request(valid)
  assert.equal(ok.status, 200)
  assert.equal(ok.headers.get('cache-control'), 'no-store')
  assert.equal(await local.returned, 'sample')
  assert.equal((await request(valid)).status, 400)
})
test('declining and timing out return no code', async t => {
  const local = await listenForCode(origin, 'current')
  t.after(() => local.close())
  await fetch(local.redirectUrl + '?state=current&iss=' + origin + '&error=access_denied')
  assert.equal(await local.returned, null)
  const expired = await listenForCode(origin, 'current', 10)
  t.after(() => expired.close())
  assert.equal(await expired.returned, null)
})
test('one call returns one structured page without following the cursor', async () => {
  const page = { items: [], nextCursor: 'sample', creditsRemaining: 24 }
  const calls = []
  const fake = { callTool: async request => { calls.push(request); return { structuredContent: page } } }
  assert.deepEqual(await callKinshi(fake, 'kinshi_list_transactions', { limit: 5 }), page)
  assert.deepEqual(calls, [{ name: 'kinshi_list_transactions', arguments: { limit: 5 } }])
})
test('no implicit retry or private error body on tool failure', async () => {
  let count = 0
  const fake = { callTool: async () => {
    count++
    return { isError: true, structuredContent: { message: 'private' } }
  } }
  await assert.rejects(callKinshi(fake, 'kinshi_list_accounts'), error => !error.message.includes('private'))
  assert.equal(count, 1)
})
test('catalog names, scopes and prices match the documented table', async () => {
  const { tools } = JSON.parse(await readFile(new URL('../docs/tools.json', import.meta.url), 'utf8'))
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8')
  assert.equal(new Set(tools.map(t => t.name)).size, 6)
  for (const { name, scope, cost, inputSchema, annotations } of tools) {
    assert.equal(cost, name === 'kinshi_status' ? 0 : 1)
    assert.equal(inputSchema.type, 'object')
    assert.equal(annotations.readOnlyHint, cost === 0)
    if (cost) assert.equal(annotations.idempotentHint, false)
    assert(readme.includes('| `' + name + '` | `' + scope + '` | ' + cost + ' |'))
  }
})
test('missing structured data and depleted wallets return distinct safe errors', async () => {
  const run = r => callKinshi({ callTool: async () => r }, 'kinshi_status')
  await assert.rejects(run({ content: [] }), { code: 'tool_error' })
  await assert.rejects(run({ isError: true, structuredContent: { code: 'insufficient_credits' } }), { code: 'insufficient_credits' })
})
