## Summary

Describe the change and which issue (if any) it resolves.

Fixes #(issue)

## Type of Change

- [ ] Bug fix
- [ ] New feature
- [ ] Localization / Twitch DOM selector update
- [ ] Documentation / repository maintenance

## Checklist

- [ ] `npm run lint` passes with no TypeScript errors
- [ ] `npm run build` succeeds cleanly
- [ ] Tested the exported MV3 extension unpacked in `chrome://extensions` on real Twitch tabs (if extension behavior changed)
- [ ] No direct `fetch` or `XMLHttpRequest` calls to `twitch.tv` or `gql.twitch.tv` were introduced
- [ ] Existing timer/cooldown safety floors (`20m` refresh, `60m` checkup, `5m` inventory sweep, `60s` redirect cooldown, `30s` claim cooldown) remain intact
- [ ] No external analytics, telemetry, or tracking added
