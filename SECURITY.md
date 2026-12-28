# Security Policy

## Supported Versions

Security and privacy fixes are applied to the latest release of **DropGuard for Twitch**.

| Version | Supported |
| ------- | --------- |
| 1.5.x   | Yes       |
| < 1.5.0 | No        |

## Privacy & Architecture Scope

DropGuard runs 100% locally inside your browser:
- Zero external analytics, telemetry, user accounts, or tracking servers.
- Zero direct Twitch API or GraphQL fetches (`twitch.tv` / `gql.twitch.tv`)—the extension only interacts with open Twitch tabs you control.
- Read-only `api.github.com` requests occur only when **GitHub Update Watcher** checks public release metadata.

## Reporting a Vulnerability

Please **do not** open a public GitHub Issue for security or privacy vulnerabilities.

Instead, report issues privately using GitHub's **Security → Advisories → Report a vulnerability** button on this repository (`Amelek13/DropGuard`). Please include:
- A clear description of the issue and potential impact
- Exact steps to reproduce (or proof-of-concept extension behavior)
- Your Chrome version and DropGuard version
