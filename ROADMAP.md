# Roadmap

Planned improvements for **DropGuard for Twitch**, keeping everything local, lightweight, and respectful of Twitch rate limits.

## Completed in v1.5.3

- **Reliable Drop Claiming & Inventory Recovery**: Fixes leaf reward-card and game-link resolution (eliminating generic key collisions), scopes section/card checks so earlier `"Claimed"` headings or sibling `< 100%` items never block ready Claim buttons, broadens multi-language and background-safe Claim detection, wakes sleeping `/drops/inventory` tabs reliably with a live DOM observer (while keeping auto-open opt-in), and migrates/recovers stale Claim Ledger locks cleanly.

## Completed in v1.5.2

- **False Pause & Hydration Fix**: Prevents active Drops tabs from falsely pausing when a newly started game hasn't appeared in Inventory yet, while `/drops/inventory` or `?filter=drops` background tabs are still hydrating, or when `/drops/campaigns` has collapsed accordions.

## Completed in v1.5.1

- **Auto-Resume Locked Tabs on Browser Restart**: Optional setting (enabled by default) that preserves locked tabs across browser shutdowns, remaps restored Chrome tabs to their new IDs or reopens active streams on startup, and reschedules alarms while respecting manual pauses and Quiet Hours.

## Completed in v1.5.0

- **GitHub Update Watcher**: Automatically watch public GitHub Releases daily (or check manually on demand), alert once per new version (respecting Quiet Hours), and show direct `.zip` download and release-notes links in the popup, built-in dashboard, and studio live view.
- **Anti-Bait Active Drops Verification**: Reject fake custom `#DropsEnabled` tags by requiring Twitch's `?filter=drops` category directory, verifying against `/drops/campaigns` and official on-page Drops callouts, auto-parking empty Drops directories, and adding an 8-minute watch-time no-progress watchdog.

## Completed in v1.4.1

- **Low-Resource Tab Unloading & Lite Stream Mode**: Actively discard background parked tabs and idle inventory tabs with `chrome.tabs.discard()`, run Lite Stream Mode CSS on locked streams (collapsing chat when Points & `@mentions` are off), and pause dashboard polling while hidden.

## Completed in v1.4.0

- **Watch-Time & Drops Summary**: Show simple local stats in the built-in dashboard, including drops claimed, Channel Points chests grabbed, redirects recovered, and estimated hours saved per game.
- **Quiet Hours / Sleep Schedule**: Automatically park locked tabs or silence notifications during chosen hours overnight.

## Completed in v1.3.3

- **Persistent Settings Across Updates**: Keep manually saved settings safe across reloads, updates, and reinstalls using dedicated local user overrides plus a best-effort `chrome.storage.sync` backup.

## Completed in v1.3.2

- **Affiliates & Partners Only (Lowest Viewers)**: Filter Drops searches to Twitch Affiliates and Partners sorted by lowest viewer count using on-page DOM signals (Subscribe, Channel Points, Bits, Verified badge) with rate-limited skips and safe fallback.

## Completed in v1.3.1

- **Campaign Expiration Alerts**: Flag drops ending soon (for example under 6, 12, 24, or 48 hours left) and optionally prioritize those tabs before limited-time rewards expire.

## Completed in v1.3.0

- **Automatic Game Rotation Queue**: Set a priority list of games and a max number of open tabs so when one game finishes and parks, DropGuard opens and starts the next game automatically.
- **Preferred Streamers List (Per Game)**: Pin favorite streamers to try first when they are live with Drops, plus an optional channel blocklist to skip.

## Completed in v1.2.0

- **Auto-Skip Subscription-Only / Gift-Sub Campaigns**: Detects and filters out paid "Support a Streamer" (sub / gift-sub) campaigns on the Twitch inventory page so DropGuard never confuses them with free watch-time drops or keeps tabs open for them.
- **Smart Stall Detection**: Watches locked active video playback (`currentTime`) and Twitch player error overlays, gently nudging frozen streams first and switching to another live channel through the rate-limited recovery cooldown only when playback stays stuck.

## Planned

- **Extension Toolbar Badge & "Pause All / Resume All"**: Show a live badge count on the DropGuard toolbar icon (active tabs, `Zz` during Quiet Hours, or `!` when an unlinked account or expiring drop needs attention), plus a one-click **Pause All / Resume All** toggle in the popup and dashboard.
- **Background Autoplay Guard**: Detect when Chrome's autoplay policy blocks an unmuted `<video>` (`1%` volume) inside newly reopened background tabs on startup and apply a Chrome-safe playback fallback or one-time alert so tabs don't stall at `0%` progress.
- **One-Click "Lock / Queue Discovered Campaigns"**: Add **Lock Tab** and **Add to Queue** buttons directly next to active campaigns scanned from `/drops/campaigns` and `/drops/inventory` inside the **Drops & Claims** view.
- **Channel-Restricted Campaign Support**: Read participating creator links when `/drops/campaigns` is open and automatically prioritize eligible channels for campaigns limited to specific streamers.
- **Auto-Close Finished Tabs Option**: Let users choose between parking completed tabs on the category page (low RAM) or automatically closing them once all claimable drops are claimed.
- **Direct "Link Account" Shortcut**: Capture the game account-linking prompt URL for unlinked rewards in Inventory and surface a direct link button inside the dashboard.

If this extension gets recognised enough, i might upload it to Chrome Web Store and make future updates automatic.
