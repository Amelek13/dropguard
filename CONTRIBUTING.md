# Contributing to DropGuard

Contributions, bug fixes, and localization improvements for Twitch Drops detection are welcome!

## Local Development

```bash
npm install
npm run dev
```

Run checks before opening a Pull Request:

```bash
npm run lint
npm run build
```

## Core Guidelines

Please make sure all changes respect DropGuard's design constraints:
1. **No direct Twitch API / GQL fetches**: Never add `fetch` or `XMLHttpRequest` calls to `twitch.tv` or `gql.twitch.tv`. All Drops, Campaigns, and Inventory verification must work strictly through DOM inspection on open Twitch tabs.
2. **Respect rate-limit & cooldown floors**: Do not lower the minimum timer floors (`20m` keep-alive refresh, `60m` completed checkup, `5m` inventory sweep, `60s` per-tab redirect cooldown) or bypass the Claim Lock / 30s claim cooldown.
3. **Keep everything local & private**: No tracking, analytics, telemetry, or external backend servers.
4. **Test the exported extension**: Export the `.zip` from the local studio (`npm run dev`), load it unpacked in `chrome://extensions`, and verify changes on real Twitch tabs.
