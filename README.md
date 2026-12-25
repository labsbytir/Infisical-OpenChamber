# Infisical-OpenChamber

An [OpenChamber](https://openchamber.dev) extension that brings [Infisical](https://infisical.com) secrets into the OpenChamber panel rail.

It lists the secrets of an Infisical project, creates and updates their values, deletes them with a two-step confirmation, and shows connection and refresh status. Secret values are never displayed.

## Features

- **Panel on the rail** with the Infisical logo, connection state, secret count, last refresh, and request errors.
- **Connect screen** that points to the account card in Settings → Integrations when no token is connected.
- **Environment switch** to browse `dev`, `staging`, `prod`, or the configured environment.
- **Metadata-only listing** (`viewSecretValue=false`): names, paths, versions, and update dates.
- **Create, update, delete** secrets in the configured project, environment, and folder.
- **Copy name**, **attach to chat**, or **send to chat for environment work**.
- **Token kept by OpenChamber**: the page never receives the Infisical token.

## Environment variables

OpenChamber's extension API has no method for writing environment variables. The supported paths are:

- **Settings → General → Environment variables** for values OpenCode should always have.
- **Runtime injection** for one command, for example `infisical secrets-manager run -- <command>`.

The panel's **Send to chat for env** button prepares that request in the chat so an agent can guide the step through OpenChamber's private secret card. The extension never edits `environment.json`.

## Install

1. Build the panel:

   ```bash
   pnpm install
   pnpm check
   ```

2. In OpenChamber, open **Settings → Extensions** and add the absolute path of this folder, or install from the Git URL. Every push to `main` packages the extension and attaches the zip to the GitHub release for the current version.
3. Approve the permissions. The extension appears on the panel rail.
4. Open **Settings → Integrations → Infisical** and connect an **API token**: an Infisical access token (machine identity Token Auth or a user token).
5. Open **Settings → Extensions → Infisical** and set:
   - **Project ID**: the Infisical project to manage.
   - **Environment slug**: defaults to `dev`.
   - **Folder path**: defaults to `/`.

The token is stored by OpenChamber and is attached to requests by the host. It never reaches the extension page.

## Security

- The panel never requests secret values.
- Values typed into the create/update fields go only to Infisical through `host.request`; they are not logged, attached, or sent to the model.
- Deleting a secret requires pressing the destructive button twice.
- The integration's `apiOrigin` is fixed to `https://app.infisical.com`; the page cannot call another origin.
- No credentials belong in this repository. Keep `.env` files local; they are gitignored.

## Development

```bash
pnpm install
pnpm check
pnpm exec openchamber-guest-check
```

OpenChamber loads the built `panel/main.js`, not TypeScript. Rebuild before reinstalling the folder.

Project layout:

| Path               | Purpose                                   |
| ------------------ | ----------------------------------------- |
| `package.json`     | npm metadata and the OpenChamber manifest |
| `panel/index.html` | Panel entry                               |
| `panel/main.ts`    | Panel source                              |
| `panel/main.js`    | Built IIFE bundle loaded by OpenChamber   |

## Branding

The Infisical name and logo belong to Infisical, Inc. They are used here only to identify the service this extension connects to. This extension is not affiliated with or endorsed by Infisical.

## License

No license has been chosen yet. Add one before distributing the extension.
