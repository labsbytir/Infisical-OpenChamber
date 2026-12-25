# Infisical-OpenChamber

- Use pnpm only. Run `pnpm check` and `pnpm exec openchamber-guest-check` before committing or reinstalling.
- Never edit `~/.config/openchamber/environment.json` or other OpenChamber internals. The Host API has no environment-variable write method; use Settings or runtime injection instead.
- Never request or display Infisical secret values. The panel lists metadata only; values typed by the user go straight to `host.request`.
- Keep the integration `apiOrigin` at `https://app.infisical.com` unless the user explicitly moves to another instance.
- Keep `.opencode/codebase-index.json` set to Ollama embeddings.
- OpenChamber loads the built `panel/main.js`, not TypeScript. Rebuild before testing an install.
- Read `README.md` before changing the panel's contract or manifest.
- No credentials or `.env` values belong in this repository.
