# DropGuard for Twitch

Automated multi-tab Twitch Drops & Channel Points Chrome extension (Manifest V3) with a built-in live dashboard.

## Features (v1.6.5)

- **Duplicate & Multi-Day Drop Claim Fix**: Uniquely identifies rewards by campaign title and tile slot so campaigns with repeated reward names across tiers or days (such as `"Common"`, `"Rare"`, and `"Legendary"` crates) claim every ready drop cleanly without key collisions, including box-art-only category links.

- **One-Click "Lock / Queue Discovered Campaigns"**: Lock a tab or toggle **+ Queue / Queued ✓** right next to any campaign scanned from `/drops/inventory` or **Discovered open campaigns** (`/drops/campaigns`) inside both the built-in dashboard and studio live view, with a one-click **Scan /drops/campaigns** trigger.
- **Channel-Restricted Campaign Support**: Reads participating creator links whenever `/drops/campaigns` is open, stores eligible channels per game, automatically filters/prioritizes eligible creators in category directories, and shows `· ★ Campaign creator` on the in-page banner.
- **Auto-Close Finished Tabs Option**: Choose in Settings/Options/Dashboard between parking finished tabs on the lightweight category page (low RAM) or automatically closing finished tabs once all claimable drops are claimed, immediately advancing your rotation queue.
- **Direct "Link Account" Shortcut**: Captures game account-linking URLs directly from `/drops/inventory` (with Twitch Connections fallback) and displays a clickable **Link account ↗** button under **Account linking needed** in both dashboards.
- **Extension Toolbar Badge & "Pause All / Resume All"**: Live toolbar badge on the DropGuard icon showing active tab count, `Zz` during Quiet Hours, or `!` / `<n>!` when unlinked drops, expiring campaigns, or autoplay-blocked tabs need attention, plus a one-click **Pause All / Resume All** toggle across the popup, built-in dashboard, and studio live view.
- **Background Autoplay Guard**: Detects when Chrome blocks unmuted (`1%` volume) `<video>` playback in background or newly reopened startup tabs, applies a safe muted-playback and Twitch play-button fallback, sends a one-time clickable notification if Chrome still blocks playback, and clears the alert automatically once video plays or you interact with the tab.

- **Auto-Resume Locked Tabs on Browser Restart**: Preserves active locked tabs across browser restarts (optional in Settings, enabled by default). Automatically remaps Chrome's restored/discarded tabs to their new tab IDs or reopens missing active locked streams while respecting manual pauses and Quiet Hours.
- **GitHub Update Watcher**: Checks public GitHub Releases daily (or manually on demand) against your configured repository (default `Amelek13/DropGuard`), displays an update banner in the popup, built-in dashboard, and studio live view with direct `.zip` download & release links, and sends one desktop notification per new release (respecting Quiet Hours).
- **Anti-Bait Active Drops Verification & Queue Empty-Game Skip**: Prevents fake `#DropsEnabled` tags and uncampaigned games (like War Thunder when no campaign is live) from leaving empty tabs open. Enforces Twitch's server-side `?filter=drops` category view, verifies against open `/drops/campaigns` (including collapsed accordions) and official on-page Twitch Drops callouts, caches verified empty games for the checkup window, auto-closes speculative queue-opened tabs when empty, and includes an 8-minute no-progress inventory watchdog (zero extra Twitch API requests).
- **Low-Resource Optimizations**: Actively unloads (discards) background parked tabs and the idle `/drops/inventory` tab between sweeps via `chrome.tabs.discard()`, runs **Lite Stream Mode** on locked active streams (disables CSS animations & hides heavy below-the-player panels; collapses chat when Channel Points and `@mentions` are both off), and pauses dashboard polling while hidden.
- **Watch-Time & Drops Summary**: Tracks local farming totals inside the built-in dashboard and studio live view — estimated hours saved, drops claimed, Channel Points bonus chests grabbed, and redirects recovered — with a per-game breakdown (zero extra requests).
- **Quiet Hours / Sleep Schedule**: Set local overnight hours to silence notifications automatically or park locked tabs to sleep until morning while respecting manual pauses.
- **Multi-Tab Game Locking**: Keep separate Twitch tabs locked to different games with active Drops. Resists raids, streamer category switches, and offline channels by switching back to a live Drops stream for that game.
- **Campaign Expiration Alerts**: Reads campaign end times directly from your scanned `/drops/inventory` page (zero extra requests), flags open drops ending soon (under 6/12/24/48 hours) with a one-time alert and dashboard banner, and optionally prioritizes expiring games in your rotation queue.
- **Automatic Game Rotation Queue**: Opt-in priority queue of games with a configurable max number of simultaneous active tabs (1–6). When one game completes and parks, DropGuard opens or resumes the next queued game automatically while respecting manual pauses and a 60s launch cooldown.
- **Preferred Streamers List (Per Game)**: Pin favorite channels per game to try first (in your listed order) whenever they are live with Drops, plus an optional per-game blocklist to always skip.
- **Language-Agnostic Drops Detection**: Matches Twitch's canonical `DropsEnabled` tag ID as well as localized labels. Lets you choose your preferred Drop-tag language in Settings (default: `DropsEnabled`).
- **Built-In Live Dashboard**: Runs locally inside Chrome (`dashboard.html`) with zero external hosting needed — control locked/unlocked tabs, view scanned Twitch inventory campaigns, inspect the Claim Protection Log, follow live activity, and sync settings immediately.
- **Protected Auto-Claiming**:
  - **Claim Lock** prevents simultaneous claim attempts on the same reward across tabs.
  - **30-second Cooldown** per reward after any attempt, with automatic recovery for transient confirmation timeouts and accurate per-reward identity keys.
  - **Wall-clock confirmation check** verifies Twitch updated the reward's status even in throttled background tabs before recording it as claimed or notifying you.
  - **Sleeping Inventory wake-up & live DOM observer** detects ready Claim buttons across languages, wakes discarded Inventory tabs reliably on `tabs.onUpdated`, and never blocks active Claim buttons behind sibling cards or prior `"Claimed"` headings.
  - **Skips Subscription / Gift-Sub campaigns** ("Support a Streamer" paid campaigns) so DropGuard only tracks free watch-time drops.
- **Smart Stall Detection**: Detects frozen `<video>` playback (`currentTime` not advancing) and Twitch player error overlays on locked tabs, gently nudging/retrying first and switching channels via the rate-limited cooldown only when playback stays stuck.
- **Single Inventory Tab**: Reuses one `/drops/inventory` tab instead of repeatedly opening new tabs. **Auto-open Inventory tab if closed** defaults to off (with a 30-minute cooldown if enabled).
- **Auto-Claim Channel Points**: Claims bonus Channel Points chests automatically on both locked and unlocked Twitch streams.
- **Chat `@mention` Alerts**: Watches live chat on open Twitch channel tabs for `@mentions` of your logged-in Twitch username (auto-detected with an optional manual override in Settings) and sends clickable browser notifications that focus that chat tab.
- **Low-Memory Parked Mode**: When all claimable drops for a locked game are claimed (or when paused manually), the tab moves off the heavy stream player onto the lightweight game category page (`?filter=drops`), stops preview video buffering and observers, allows idle tab discard, and resumes automatically when new drops appear or you click **Start stream** / **Resume**.
- **Audio, Quality & Tab Identification**:
  - Mutes the Chrome tab itself while keeping the Twitch player unmuted at a 1% minimum floor (raising volume manually is never locked).
  - Prefers 160p quality to save bandwidth, can prioritize 160p streams with the fewest viewers, and can filter for **Twitch Affiliates & Partners with lowest viewers** using on-page Subscribe, Channel Points, Bits, and Verified cues (zero extra requests).
  - Replaces the favicon on locked Twitch tabs with the DropGuard icon (restores Twitch's icon on unlock).

## Install the Chrome Extension

1. Run the studio app below and click **Download Extension (.zip)**.
2. Unzip the folder somewhere permanent on your computer.
3. Open `chrome://extensions` in Chrome.
4. Enable **Developer mode** (top-right toggle).
5. Click **Load unpacked** and select the unzipped folder.
6. Click the **DropGuard** extension icon in Chrome, lock your Twitch tabs, and click **Dashboard** to open the built-in live dashboard.

## Run This Studio Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Updating After Changes

When the GitHub Update Watcher alerts you (or when updating manually), download the latest release `.zip`, replace the contents of your unpacked folder, and click the reload icon for **DropGuard for Twitch** in `chrome://extensions`. Manually changed settings are saved in `dropguard_user_settings` and backed up via `chrome.storage.sync`, so your preferences carry over automatically across updates and reinstalls. (Chrome prevents unpacked extensions from silently overwriting their own files on disk.)

## Privacy & Permissions

DropGuard runs entirely inside your browser with **no external servers, accounts, analytics, or tracking**. All locked tab state, claimed history, claim locks, local stats, and settings stay in `chrome.storage.local` (with a best-effort settings backup in `chrome.storage.sync`).

- **`tabs`**: Manage locked Twitch tabs, mute tab audio, detect inventory tabs, and focus a tab when you click a notification.
- **`storage`**: Persist your settings, locked game rules, cooldowns, local stats, and claim logs (plus a best-effort Chrome sync settings backup).
- **`alarms`**: Schedule periodic recovery, inventory checks, cooldown cleanup, and optional daily GitHub release checks while the service worker is idle.
- **`notifications`**: Show optional browser alerts for claimed drops, chat `@mentions`, and new GitHub releases.
- **`scripting`**: Attach DropGuard helpers to already-open Twitch tabs and optional local studio tabs.
- **Rate-limit protection**: DropGuard makes no direct Twitch API/GQL calls—it only interacts with open Twitch tabs, locks minimum timer floors so they can only be raised (20m refresh with jitter, 60m checkup, 5m inventory sweep), adds a 60s redirect cooldown (with 5m burst backoff), and pauses polling when tabs are parked.
- **Host permissions**:
  - `https://www.twitch.tv/*` for Drops matching, playback/mute control, Channel Points, and chat `@mention` monitoring.
  - `https://api.github.com/*` strictly for optional read-only checks of public GitHub Releases metadata when Update Watcher is enabled.
  - `http://localhost:3000/*` and `http://127.0.0.1:3000/*` strictly for optional live sync when running this studio app locally. The extension's built-in `dashboard.html` works natively inside Chrome without needing the local studio server.

## Roadmap & Changelog

See [ROADMAP.md](./ROADMAP.md) for planned features and [CHANGELOG.md](./CHANGELOG.md) for release notes.

## Support Development

DropGuard is 100% free and open source with zero ads or tracking. If it saves you time farming Twitch Drops, you can support ongoing development on the [Support page](./SUPPORT.md).

## Disclaimer

DropGuard is an independent open-source project and is not affiliated with, endorsed by, or sponsored by Twitch Interactive, Inc.

## License

Released under the [MIT License](./LICENSE) — Copyright © 2026 Amelek13.

