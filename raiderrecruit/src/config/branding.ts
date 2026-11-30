/**
 * School branding configuration.
 *
 * The Raiders logo (app icon and the mark next to "RaiderRecruit") was
 * supplied by the program: src/assets/raider-mark.png, src/app/icon.png,
 * src/app/apple-icon.png and public/icon-*.png. To replace the whole
 * wordmark with an image, set `logoSrc`; colors live in src/app/globals.css.
 */
export const branding = {
  appName: "RaiderRecruit",
  schoolName: "Sunnyvale High School",
  programName: "Sunnyvale High School Football",
  location: "Sunnyvale, Texas",
  tagline: "Get Prepared. Get Evaluated. Get Recruited.",
  /** Path to an approved logo in /public. null = use the temporary wordmark. */
  logoSrc: null as string | null,
  /** Time zone used for dates and deadlines. */
  timeZone: "America/Chicago",
  /**
   * Approximate town-center coordinates, reserved for "distance from
   * Sunnyvale" filters in the College and Camp Finders (Phase 5 / 8).
   */
  homeCoordinates: { lat: 32.796, lng: -96.561 },
} as const;
