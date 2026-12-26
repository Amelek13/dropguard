# DropGuard for Twitch

Automated multi-tab Twitch Drops & Channel Points Chrome extension (Manifest V3) with a built-in live dashboard.

## Features (v1.1.1)

- **Multi-Tab Game Locking**: Keep separate Twitch tabs locked to different games with active Drops. Resists raids, streamer category switches, and offline channels by switching back to a live Drops stream for that game.
- **Language-Agnostic Drops Detection**: Matches Twitch's canonical `DropsEnabled` tag ID as well as localized labels, prioritizing `DropsAktiverat` then `DropsEnabled`.
- **Built-In Live Dashboard**: Runs locally inside Chrome (`dashboard.html`) with zero external hosting needed — control locked/unlocked tabs, view scanned Twitch inventory campaigns, inspect the Claim Protection Log, follow live activity, and sync settings immediately.
- **Protected Auto-Claiming**:
  - **Claim Lock** prevents simultaneous claim attempts on the same reward across tabs.
  - **30-second Cooldown** per reward after any attempt.
  - **Confirmation check** verifies Twitch updated the reward's status before recording it as claimed or notifying you.
  - **Skips old/unclaimable/missed drops** (expired, ended, missed, disabled, link-required, or repeated failed confirmations).
- **Single Inventory Tab**: Reuses one `/drops/inventory` tab instead of repeatedly opening new tabs. **Auto-open Inventory tab if closed** defaults to off (with a 30-minute cooldown if enabled).
- **Auto-Claim Channel Points**: Claims bonus Channel Points chests automatically on both locked and unlocked Twitch streams.
- **Chat `@mention` Alerts**: Watches live chat on open Twitch channel tabs for `@mentions` of your logged-in Twitch username (auto-detected with an optional manual override in Settings) and sends clickable browser notifications that focus that chat tab.
- **Low-Memory Parked Mode**: When all claimable drops for a locked game are claimed (or when paused manually), the tab moves off the heavy stream player onto the lightweight game category page (`?filter=drops`), stops preview video buffering and observers, allows idle tab discard, and resumes automatically when new drops appear or you click **Start stream** / **Resume**.
- **Audio, Quality & Tab Identification**:
  - Mutes the Chrome tab itself while keeping the Twitch player unmuted at a 1% minimum floor (raising volume manually is never locked).
  - Prefers 160p quality to save bandwidth.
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

Re-download **Download Extension (.zip)**, replace the contents of your unpacked folder, and click the reload icon for **DropGuard for Twitch** in `chrome://extensions`.

## Privacy & Permissions

DropGuard runs entirely inside your browser with **no external servers, accounts, analytics, or tracking**. All locked tab state, claimed history, claim locks, and settings stay locally in `chrome.storage.local`.

- **`tabs`**: Manage locked Twitch tabs, mute tab audio, detect inventory tabs, and focus a tab when you click a notification.
- **`storage`**: Persist your settings, locked game rules, cooldowns, and claim logs locally.
- **`alarms`**: Schedule periodic recovery, inventory checks, and cooldown cleanup while the service worker is idle.
- **`notifications`**: Show optional browser alerts for claimed drops and chat `@mentions`.
- **`scripting`**: Attach DropGuard helpers to already-open Twitch tabs and optional local studio tabs.
- **Rate-limit protection**: DropGuard makes no direct API/GQL calls—it only interacts with open Twitch tabs, enforces safe minimum intervals (10m refresh with jitter, 15m checkup, 5m inventory sweep), adds a 60s redirect cooldown (with 5m burst backoff), and pauses polling when tabs are parked.
- **Host permissions**:
  - `https://www.twitch.tv/*` for Drops matching, playback/mute control, Channel Points, and chat `@mention` monitoring.
  - `http://localhost:3000/*` and `http://127.0.0.1:3000/*` strictly for optional live sync when running this studio app locally. The extension's built-in `dashboard.html` works natively inside Chrome without needing the local studio server.

## Changelog

See [CHANGELOG.md](./CHANGELOG.md) for release notes.

## License

Released under the [MIT License](./LICENSE) — Copyright © 2026 Amelek13.

