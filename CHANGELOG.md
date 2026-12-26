# Changelog

All notable changes to **DropGuard for Twitch** are documented here.

## v1.1.1

- **Rate-limit & anti-block protection**: Removed unused `https://gql.twitch.tv/*` host permission (zero direct API/GQL fetches), added a 60-second per-tab redirect cooldown with 5-minute backoff after 6 redirects in 10 minutes, enforced safe minimum alarm floors (10m refresh with random tab jitter, 15m checkup, 5m inventory sweep), stopped heartbeats from resetting active refresh alarms, and slowed DOM polling intervals (15s main check, 8s Channel Points cooldown, 6s directory launch cooldown).
- **Autoplay & stability fixes**: Fixed Chrome autoplay unmute warnings on newly opened streams (`navigator.userActivation` check + muted fallback until first click) and added clean teardown for reloaded extension contexts.

## v1.1.0

- **Single reusable Inventory tab**: Tracks and reuses one `/drops/inventory` tab instead of repeatedly opening new tabs. Defaults **Auto-open Inventory tab if closed** to off, with a 30-minute cooldown when enabled.
- **Chat `@mention` alerts**: Watches live chat on open Twitch channel tabs (locked and unlocked) for `@mentions` of your logged-in Twitch username, with automatic detection and an optional manual override in Settings. Clicking a notification focuses that tab.
- **Public release cleanup**: Removed private preview host URLs from the extension manifest and background bridge so only `twitch.tv`, `gql.twitch.tv`, and local studio addresses (`localhost:3000` / `127.0.0.1:3000`) are matched.

## v1.0.9

- **Low-memory parked mode**: Completed or manually paused locked tabs navigate off the heavy stream player to `/directory/category/<game>?filter=drops`, stop preview video buffering and DOM observers, pause polling, and allow Chrome idle tab discarding until new drops appear or you resume manually.

## v1.0.8

- **Built-in local dashboard**: Bundled `dashboard.html`, `dashboard.css`, and `dashboard.js` directly inside the Chrome extension for zero-hosting, live tab control, campaign inspection, Claim Protection Log, and settings sync.
- **Locked tab icon**: Replaces the favicon on locked Twitch tabs with the DropGuard icon and restores Twitch's original icon on unlock.

## v1.0.6

- **Claim protections**: Added cross-tab **Claim Lock**, persistent **30-second Cooldown** per reward, and **Confirmation** status polling before recording or notifying.
- **Skip unclaimable drops**: Avoids expired, ended, missed, disabled, and link-required drops, and stops retrying after 3 unconfirmed attempts.

## v1.0.5

- Improved unlocked-tab injection for automatic Channel Points claiming on already-open Twitch tabs.
- Refined campaign parsing (`In Progress` vs `Claimed`) for reliable auto-pause when all claimable drops are complete.

## v1.0.3

- Updated audio handling to use a 1% minimum floor while muting the Chrome tab itself, so manually raising player volume is never overridden.

## v1.0.1

- Added async directory stream launching, `?filter=drops` fallback matching, and a player hydration grace period.

## v1.0.0

- Initial release with multi-tab game locking, raid/category/offline recovery, language-agnostic `DropsEnabled` matching (`DropsAktiverat` prioritized), 160p quality preference, Chrome tab muting, and Channel Points auto-claiming.
