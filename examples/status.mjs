// SPDX-License-Identifier: MIT
import { KinshiError, withKinshi, callKinshi } from '../src/index.mjs'

await withKinshi(['accounts:read'], async client => {
  const { tools } = await client.listTools()
  const { scopes, expiresAt, credits } = await callKinshi(client, 'kinshi_status')
  console.log({ tools: tools.map(t => t.name), scopes, expiresAt, credits })
}).catch(error => {
  console.error(error instanceof KinshiError ? error.message : 'Could not connect. Check your approval and try again.')
  process.exitCode = 1
})
