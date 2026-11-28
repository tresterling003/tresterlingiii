/**
 * School branding configuration.
 *
 * RaiderRecruit ships with a TEMPORARY wordmark. When the district approves
 * official branding, set `logoSrc` to an approved asset in /public and adjust
 * the colors in src/app/globals.css (semantic tokens) — no component changes
 * are needed.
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
