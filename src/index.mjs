// SPDX-License-Identifier: MIT
import { randomBytes } from 'node:crypto'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { auth } from '@modelcontextprotocol/sdk/client/auth.js'
import { endpoint, listenForCode, sameOriginFetch } from './connection.mjs'

export class KinshiError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

async function revoke(fetchFn, origin, tokens, registration) {
  if (!tokens) return
  try {
    // Kinshi revokes the entire grant for either token. Prefer the refresh
    // token so cleanup also works after the access token has expired.
    const hint = tokens.refresh_token ? 'refresh_token' : 'access_token'
    if (registration?.client_id && tokens[hint]) {
      const response = await fetchFn(new URL('/oauth/revoke', origin), {
        method: 'POST',
        body: new URLSearchParams({
          token: tokens[hint], token_type_hint: hint, client_id: registration.client_id,
        }),
      })
      if (response.ok) return
    }
  } catch { /* Preserve the original result and never print OAuth responses. */ }
  console.error('Disconnect this example at https://www.kinshi.app/agents/manage')
}

const allowed = new Set(['accounts:read', 'transactions:read', 'recurring:read', 'budgets:read'])
const showLink = url => console.error('Open this link in your browser to approve access:\n' + url.href)

/**
 * @template T
 * @param {string[]} scopes
 * @param {(client: Client) => Promise<T>} run
 * @param {{url?: string, onAuthorize?: (url: URL) => void | Promise<void>}} [options]
 * @returns {Promise<T>}
 * Connect for one operation. The callback receives the official SDK Client.
 * Keep the authorization URL local. Do not persist the client or tokens.
 */
export async function withKinshi(scopes, run, {
  url = process.env.KINSHI_MCP_URL, onAuthorize = showLink,
} = {}) {
  if (typeof run !== 'function' || typeof onAuthorize !== 'function') throw TypeError('Expected callback functions.')
  if (!Array.isArray(scopes) || !scopes.includes('accounts:read') || scopes.some(s => !allowed.has(s))) {
    throw Error('Include accounts:read and only supported Kinshi scopes.')
  }
  const serverUrl = endpoint(url)
  const fetchFn = sameOriginFetch(serverUrl.origin)
  const state = randomBytes(32).toString('hex')
  const client = new Client({ name: 'kinshi-example', version: '0.1.0' })
  const callback = await listenForCode(serverUrl.origin, state)
  let registration, tokens, verifier
  const provider = {
    redirectUrl: callback.redirectUrl,
    clientMetadata: {
      client_name: 'Kinshi example client',
      redirect_uris: [callback.redirectUrl.href],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    },
    state: () => state,
    clientInformation: () => registration,
    saveClientInformation: value => { registration = value },
    tokens: () => tokens,
    saveTokens: value => { tokens = value },
    codeVerifier: () => verifier,
    saveCodeVerifier: value => { verifier = value },
    redirectToAuthorization(target) {
      if (target.origin !== serverUrl.origin || target.pathname !== '/oauth/authorize' ||
          target.username || target.password) throw Error('Unexpected authorization URL.')
      return onAuthorize(target)
    },
  }
  try {
    const options = { serverUrl, scope: [...new Set(scopes)].join(' '), fetchFn }
    if (await auth(provider, options) !== 'REDIRECT') throw Error('Expected browser approval.')
    const authorizationCode = await callback.returned
    callback.close()
    if (!authorizationCode) throw new KinshiError('canceled', 'Approval canceled or timed out. No lookup was made.')
    if (await auth(provider, { ...options, authorizationCode }) !== 'AUTHORIZED') throw Error('Could not connect.')
    if (!tokens?.access_token || !registration?.client_id) throw Error('Incomplete OAuth response.')
    await client.connect(new StreamableHTTPClientTransport(serverUrl, {
      fetch: fetchFn,
      requestInit: { headers: { Authorization: 'Bearer ' + tokens.access_token } },
    }))
    return await run(client)
  } finally {
    callback.close()
    await client.close().catch(() => {})
    await revoke(fetchFn, serverUrl.origin, tokens, registration)
  }
}

/** Execute exactly one request. Never automatically retry a billable page. */
export async function callKinshi(client, name, args = {}) {
  const result = await client.callTool({ name, arguments: args })
  if (result.isError || !result.structuredContent) {
    if (result.structuredContent?.code === 'insufficient_credits') {
      throw new KinshiError('insufficient_credits', 'Out of credits. Visit https://www.kinshi.app/agents/manage')
    }
    throw new KinshiError('tool_error', 'Kinshi could not complete that call. Check permissions and activity before retrying.')
  }
  return result.structuredContent
}
