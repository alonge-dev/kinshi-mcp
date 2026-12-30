---
name: kinshi-setup
description: Connect or reconnect Kinshi to a local MCP client. Use for onboarding, sign-in, bank linking, permissions, credits or disconnection.
license: MIT
---

# Connect Kinshi

Use Streamable HTTP at https://www.kinshi.app/api/mcp. This endpoint supports OAuth, dynamic client registration and S256 PKCE. Check for an existing kinshi entry. Keep other servers and settings intact. Ask before changing an existing connection. Never put secrets in config or chat.

The public Claude Code client ID below identifies a preregistered loopback client. It is not a secret and grants no access by itself. Other clients can register dynamically.

1. Choose the native integration for the current host.
   - Claude Code — run `claude mcp add --transport http --scope user --client-id 6f5c0814-bc22-40cc-a4c8-f7e3f085812c kinshi https://www.kinshi.app/api/mcp`. In /mcp, select kinshi and authenticate. Claude users can also add the URL in Settings → Connectors → Add custom connector.
   - Codex — run `codex mcp add kinshi --url https://www.kinshi.app/api/mcp`. If it does not launch sign-in, run `codex mcp login kinshi`.
   - Antigravity CLI — run `agy mcp add --type http kinshi https://www.kinshi.app/api/mcp`. In the app, add a custom MCP server with this serverUrl. Refresh, choose kinshi and Authenticate. In the CLI, open /mcp, select kinshi and choose Authenticate. After approval the user copies the Google callback code directly into the dedicated CLI authorization field, never into chat.
   - Other clients — use their remote MCP settings and OAuth. Never use a proxy or paste an access token into an assistant.
2. Ask the person to open their client's authorization link in a full browser. They should check the Kinshi domain, client name and callback destination. They sign in or create a Kinshi account, verify their email if needed, and connect a bank with Plaid if needed. Never enter or request credentials, verification codes, callback URLs or card details. The user selects accounts and any additional permissions and clicks Allow access. Do not automate approval.
3. Refresh the client or start a new session if necessary. Call kinshi_status for free. Explain approved scopes, expiry and credits. Do not run a paid check without a user request. For missing permissions, explain the minimum needed and offer to reconnect.
4. Manage or revoke at https://www.kinshi.app/agents/manage. One financial call costs one credit per successful page. Stop on insufficient credits. Only the owner can authorize billing. If the owner enabled auto-refill, agent reads can trigger a card charge at the chosen threshold. Removing client configuration alone does not revoke the grant.

Reference https://www.kinshi.app/agents/docs
