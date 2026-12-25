# Infisical extension for OpenChamber

A rail panel that lists an Infisical project's secrets, creates and updates their values, deletes them with a two-step confirmation, and shows connection/sync status. It is an OpenChamber extension, not an OpenCode plugin.

## What it can and cannot do

Can:

- List secret names and metadata; values are never requested or displayed.
- Create a secret, update its value, delete it, copy its name, attach it to the chat, or send it to the chat for environment-variable work.
- Show connection state, secret count, last refresh time, and request errors.

Cannot:

- Write OpenChamber environment variables. The documented Host API has no environment-variable method; **Settings → General → Environment variables** (or runtime injection with `infisical run`) is the supported path. The panel's **Send to chat for env** button prepares the request in the chat so the agent can guide that step through the secret card. It never edits `environment.json`.

## Install

1. Build: `pnpm install && pnpm check`.
2. In OpenChamber, open **Settings → Extensions** and add the absolute path of this folder.
3. Approve the permissions. The panel appears on the rail.
4. Open **Settings → Integrations → Infisical** and fill in:
   - **API token**: an Infisical access token (machine identity Token Auth or a user token).
   - **Project ID**: the Infisical project to manage.
   - **Environment slug**: defaults to `dev`.
   - **Folder path**: defaults to `/`.

The token stays in OpenChamber and never reaches the extension page.

## Security notes

- The panel never reads secret values (`viewSecretValue=false`).
- Values typed into the create/update fields go only to Infisical through `host.request`; they are not logged, attached, or sent to the model.
- Delete requires pressing the destructive button twice.
- The integration's `apiOrigin` is locked to `https://app.infisical.com`; the page cannot call another origin.

## Development

```bash
pnpm install
pnpm check        # typecheck + IIFE bundle
pnpm exec openchamber-guest-check
```

The installable files are `package.json`, `panel/index.html`, and the built `panel/main.js`. OpenChamber never compiles TypeScript, so rebuild before reinstalling.
