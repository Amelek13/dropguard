export const SUPPORT_CONFIG = {
  githubRepoUrl: 'https://github.com/Amelek13/DropGuard',
  // Timeless, brand-neutral support URL you control on GitHub.
  // Change SUPPORT.md anytime (or switch to https://amelek13.github.io/support/ if using GitHub Pages across all your apps)
  // without breaking calls to action inside already-downloaded extension releases.
  supportUrl: 'https://github.com/Amelek13/DropGuard/blob/main/SUPPORT.md',
} as const;

export function getPrimaryDonationUrl(): string {
  return SUPPORT_CONFIG.supportUrl;
}
