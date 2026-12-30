# Kinshi MCP

[![CI](https://github.com/alonge-dev/kinshi-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/alonge-dev/kinshi-mcp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-315742)](LICENSE)

Ask your agent which bills are coming up, what changed in your spending or how much you have left in a budget. Kinshi gives it read-only access to the accounts and permissions you approve.

[Connect an agent](https://www.kinshi.app/agents) · [Watch setup](https://www.kinshi.app/agents#watch) · [Tool reference](https://www.kinshi.app/agents/docs) · [Manage access](https://www.kinshi.app/agents/manage)

## Connect an existing agent

The hosted Streamable HTTP endpoint is `https://www.kinshi.app/api/mcp`. Claude, Codex and Antigravity can connect directly. No API key or local server is required.

Copy this prompt into your agent.

> Connect Kinshi at https://www.kinshi.app/api/mcp using your native Streamable HTTP MCP connector. Check for an existing connection before changing settings. Guide me through browser sign-in and account selection. Keep passwords and approval codes out of chat. After I approve, run only kinshi_status and tell me my permissions, expiry and remaining credits. Wait for my first question before making a paid read.

For the native commands and client-specific sign-in instructions, see the [setup skill](skills/kinshi-setup/SKILL.md). If you're new to Kinshi, create your account and link a bank with Plaid in the browser. Check the requesting app and return destination before approving. Start with a single account. Add transaction access for spending questions.

| Try asking | Permission |
| --- | --- |
| What is the available balance in checking? | Accounts |
| Show my last five posted purchases. | Transactions |
| How much did I spend last month, grouped by currency? | Transactions |
| Which subscriptions might renew next week? | Recurring |
| What are my budget limits? | Budgets |

## Run the Node.js client

Use Node.js 22 or later, npm and a local browser on the same machine. Review the source first. This repository contains a small client library built on the official MCP SDK, two runnable examples, two agent skills and a tool catalog. Kinshi hosts the financial service. There is no npm release to install.

```sh
git clone https://github.com/alonge-dev/kinshi-mcp.git
cd kinshi-mcp
npm ci --ignore-scripts
npm run check
npm run tools
npm run status
```

The first three commands after cloning prepare and check the local client. The catalog command prints the bundled [tool schemas](docs/tools.json) without a connection. The status example prints a sign-in URL for your local browser. Review it privately and approve one account. A successful run prints the available tools, scopes, expiry and credit balance. Status is free.

For a **one-credit** read, run the next command and select **Transactions and spending** when prompted.

```sh
npm run transactions
```

The example prints up to five posted transactions from the default 30-day window in your terminal. Keep that output out of shared logs. The example never follows another page on its own. Each example uses a new, in-memory grant and requests revocation on exit. After an interruption or failed revocation, disconnect the example in [Agent access](https://www.kinshi.app/agents/manage).

## Build your own integration

From a module at the root of this checkout, use the same helper as the examples.

```js
import { withKinshi, callKinshi } from './src/index.mjs'

const status = await withKinshi(['accounts:read'], async client => {
  return callKinshi(client, 'kinshi_status')
})
console.log(status.credits)
```

[Client guide](docs/client.md) · [Status example](examples/status.mjs) · [Transactions example](examples/transactions.mjs) · [Live schemas](https://www.kinshi.app/agents/tools.json)

| Tool | Required scope | Credits |
| --- | --- | ---: |
| `kinshi_status` | `accounts:read` | 0 |
| `kinshi_list_accounts` | `accounts:read` | 1 |
| `kinshi_list_transactions` | `transactions:read` | 1 |
| `kinshi_cash_flow` | `transactions:read` | 1 |
| `kinshi_list_recurring` | `recurring:read` | 1 |
| `kinshi_list_budgets` | `budgets:read` | 1 |

Request `accounts:read` on every connection. Budget limits cover all active Kinshi budgets. Progress additionally requires transaction access and uses only the selected accounts. A grant expires after 30 days or earlier if revoked. Removing the connector locally does not revoke access in Kinshi.

Each Kinshi user starts with 25 credits. Each successful financial page costs one credit, including empty pages. Failures are free. The five financial tools have `readOnlyHint: false` because they debit credits. They cannot modify financial accounts or move money. Reads can trigger an automatic refill if the owner authorized one. Only the owner can buy credits or change billing settings. [Current prices and controls](https://www.kinshi.app/agents/docs#billing)

## Add the skills

Copy the appropriate folder into the skills directory supported by your client, preserving its name and `SKILL.md`. Review each skill before installing it. A skill is guidance and cannot grant access.

- [kinshi-setup](skills/kinshi-setup/SKILL.md) guides connection, sign-in and disconnection.
- [kinshi](skills/kinshi/SKILL.md) helps an agent choose tools, interpret results and ask before spending credits.

## Support and contributions

See [troubleshooting](docs/client.md#troubleshooting), [contributing](CONTRIBUTING.md) and [security reporting](SECURITY.md). Use fictional data in issues and pull requests. For account support, contact [Kinshi](https://www.kinshi.app/contact).

[MIT](LICENSE) covers this repository. The hosted service is subject to [Kinshi’s terms](https://www.kinshi.app/terms) and [privacy policy](https://www.kinshi.app/privacy).
