// SPDX-License-Identifier: MIT
import { KinshiError, withKinshi, callKinshi } from '../src/index.mjs'

await withKinshi(['accounts:read', 'transactions:read'], async client => {
  const { tools } = await client.listTools()
  const name = 'kinshi_list_transactions'
  if (!tools.some(tool => tool.name === name)) {
    console.log('Transaction permission was not granted. No credits used.')
    return
  }
  const data = await callKinshi(client, name, { pending: false, limit: 5 })
  console.table(data.items.map(({ date, merchant, amount, currency, direction }) =>
    ({ date, merchant, amount, currency, direction })))
  console.log({ warnings: data.warnings, creditsRemaining: data.creditsRemaining })
  // Each additional page costs another credit. Ask before following nextCursor.
}).catch(error => {
  console.error(error instanceof KinshiError ? error.message : 'Could not complete the lookup. Check credit activity before retrying.')
  process.exitCode = 1
})
