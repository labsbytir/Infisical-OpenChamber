---
name: infisical
description: >
  Use Infisical for secrets inside OpenChamber. Covers the Infisical MCP
  servers, reading and writing project secrets, sharing links, syncing
  OpenChamber saved secrets into Infisical, and injecting Infisical secrets
  into a command's environment. Use for any Infisical task, secret sync,
  environment variable setup, machine identity, or shared-secret link.
argument-hint: "[setup|push|pull|sharing]"
---

# Infisical in OpenChamber

Infisical is the source of truth for secrets. OpenChamber holds the credentials to reach it, and agent conversations never contain secret values.

## Rules

- Never print, echo, log, or paste a secret value, client secret, access token, or `.env` content into chat or a file.
- Ask for secrets only through OpenChamber's private secret card (`secret.run` / `secret.request`), never in chat text.
- Read values only inside the command that needs them. Prefer names and metadata for inspection.
- Do not read `.env` files or credential files directly. The extension panel may read `~/.config/openchamber/environment.json` through its approved Files permission; the agent should not.
- Confirm before deleting a secret or a sharing link, or before rotating a credential.
- Use Infisical Cloud US (`https://app.infisical.com`) unless the user names another instance.

## Connections

| Server           | URL                                 | Auth              | Use for                                   |
| ---------------- | ----------------------------------- | ----------------- | ----------------------------------------- |
| `infisical-docs` | `https://infisical.com/docs/mcp`    | None              | Searching current Infisical documentation |
| `infisical`      | `https://app.infisical.com/api/mcp` | OAuth as the user | Project secrets and cross-project imports |

The official `infisical` server signs in as the user. Its access level is chosen at authorization: **Describe Only**, **Read Only**, or **Full Access** for Secrets Management.

A separate Secret Sharing connector may also be installed. It exposes `list-shared-secrets`, `access-shared-secret`, `create-shared-secret`, and `delete-shared-secret`. Its address and token come from its own deployment; never hardcode them in this repository.

One-time setup in OpenChamber:

1. **Settings → MCP**, add each server with **Personal** scope. Keep OAuth on for `infisical`, then sign in and choose the access level deliberately.
2. **Settings → General → Environment variables**: for the sync script below, add `INFISICAL_TOKEN` and `INFISICAL_PROJECT_ID`, optionally `INFISICAL_ENVIRONMENT` (default `dev`) and `INFISICAL_SECRET_PATH` (default `/`). Restart OpenCode with the button Settings provides.
3. Start a new chat so the MCP tools load.

Do not put values in project config, `opencode.json`, source, or chat. OpenChamber hides environment values after saving and cannot show them again.

## Which tool for what

- **Project secrets (normal work):** use the official `infisical` MCP tools, such as `secrets-management.list-projects`, `list-secrets`, `get-secret`, `create-secret`, `update-secret`, and `delete-secret`. Read values only when the task needs them, and do not repeat them in the reply.
- **Sharing links:** use the sharing connector when it is installed. Links are immutable after creation; to change a value, create a new link. Accessing a link returns its value to the client and model and may consume a limited view, so do not retry it blindly. Deleting a link is destructive.
- **Documentation:** use `infisical-docs` when behavior or field names are uncertain.

## Sync OpenChamber saved secrets into Infisical

OpenChamber saved secrets are readable only by a confirmed `secret.run` card. Ask which saved names to push (at most 8 per card), then call `secret.run` with those names as `inputs`, the sync script as the program, and `push` plus the names as arguments. For example:

```json
{
	"program": "node",
	"args": ["<skill-dir>/scripts/infisical-sync.mjs", "push", "OPENAI_API_KEY", "STRIPE_KEY"],
	"inputs": [
		{ "env": "OPENAI_API_KEY", "label": "OpenAI API key" },
		{ "env": "STRIPE_KEY", "label": "Stripe secret key" }
	]
}
```

The command also needs `INFISICAL_TOKEN` and `INFISICAL_PROJECT_ID` in its environment (add them to the inputs if they are saved secrets, or rely on OpenChamber environment variables). The script creates missing secrets and updates existing ones, printing only each name and `created` or `updated`. Never add a flag that prints values.

## Sync Infisical into the environment

- **For one command (recommended):** run `node <skill-dir>/scripts/infisical-sync.mjs run -- <command>`. It fetches the environment's secrets and starts the command with them, without printing them.
- **For a shell session:** `eval "$(infisical secrets-manager secrets export --format=dotenv-eval)"` when the Infisical CLI is installed.
- **For permanent OpenChamber environment variables:** use the Infisical extension panel's **Set as env var** action, which writes user-level variables through the extension's approved Files permission, or have the user enter values in **Settings → General → Environment variables** and restart OpenCode. Never print the values.
- **For a project's own `.env` file:** the user should run the export command themselves so the agent never sees the values.

The script requires `INFISICAL_TOKEN` and `INFISICAL_PROJECT_ID`, and reads `INFISICAL_ENVIRONMENT`, `INFISICAL_SECRET_PATH`, and `INFISICAL_HOST_URL` when set.

## Sharing links through the connector

When the sharing connector is available:

- `list-shared-secrets`: metadata only; lists links created by the connector identity.
- `access-shared-secret`: needs an ID, plus a password when the link is password-protected. Warn that it exposes the value to the model and may consume a view.
- `create-shared-secret`: set `expiresIn` (5 minutes to 30 days), optional `maxViews`, `accessType`, password, and emails. External emails require a password and `accessType: anyone`.
- `delete-shared-secret`: only with explicit confirmation.

A new machine identity does not automatically see links created by other users. Organization, email, password, expiry, and view limits still apply.

## Rotation and revocation

- Revoke a leaked token in Infisical, then replace it in OpenChamber's environment variables and redeploy any Worker that stores it.
- Token Auth tokens cannot be renewed automatically. Rotate before the token's expiry.
- To disconnect a sharing connector, revoke its access token in Infisical, rotate its connector token, and remove the MCP entry.

## Verify without leaking

List names, counts, or HTTP statuses. For example, run `infisical-sync.mjs names` or call the MCP list tools. Never verify by printing a value.
