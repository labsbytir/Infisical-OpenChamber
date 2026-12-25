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
- **Bundled Infisical skill**: while the extension is on, agents get a skill for Infisical MCP tools, pushing saved secrets into Infisical, and injecting Infisical values into commands without printing them.

## Environment variables

The panel can write user-level environment variables into OpenChamber's documented store, `~/.config/openchamber/environment.json`, through the extension Files API. The manifest declares that exact path, and OpenChamber shows it in the install permission dialog.

- A secret already in the file is badged `env` in the list.
- **Set as env var** reads that secret's value from Infisical and merges it into `user.variables`, preserving every other entry, including saved secrets and project entries.
- **Remove from env vars** deletes only that name from `user.variables`.
- Writes are atomic (the host writes a temporary file and renames it), and the file is never overwritten with invalid content: an unreadable or unexpected file stops the write.

Restart OpenCode from OpenChamber's Settings after a change so it picks up the new variables. For one command without persisting anything, use runtime injection with `infisical secrets-manager run -- <command>` instead.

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
   - **Project ID**: the default Infisical project to manage.
   - **Environment slug**: defaults to `dev`.
   - **Folder path**: defaults to `/`.
   - **Projects JSON** (optional): route several OpenChamber projects to different Infisical projects, e.g. `[{"match":"/Users/you/work","label":"work","projectId":"<id>","environment":"prod","secretPath":"/"}]`. The panel lists the OpenChamber projects from the host API (`onProjects`), follows the current project directory (`onDirectory`), and picks the longest matching `match` directory prefix; the default Project ID is the fallback. The toolbar's **Infisical project** select overrides routing manually, and **Environment** switches the Infisical environment (`dev`/`staging`/`prod`/…) for the active project.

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
