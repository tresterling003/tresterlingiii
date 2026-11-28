# RaiderRecruit development log

## 2026-11-28 — Phase 1: Application foundation

### Setup
- Created `raiderrecruit/` as a new, self-contained app alongside the existing projects in this repository. No existing project was modified apart from a row in the repository root README.
- Stack: Next.js 16.4 (App Router, Turbopack), React 19.3, TypeScript 5.9, Tailwind CSS 4.3, Lucide, Zod 4. Fonts are self-hosted with Fontsource.
- Pinned TypeScript to 5.9 rather than 7.x because Next.js's type checker relies on the classic compiler API.
- Read Next.js 16's bundled docs before coding. Relevant changes: async `params`, the `proxy.ts` rename, global `LayoutProps`/`PageProps` types, and the pre-paint theme script pattern. `next dev` also writes `AGENTS.md`, which points AI agents to those docs; it is kept.

### Built
- Design system: semantic color tokens (light and dark), checked for WCAG AA contrast; Barlow Condensed display type with Inter body text; components for buttons, panels, badges, forms, meters, a progress ring, sheets, toasts, a segmented control and stat tiles.
- Temporary wordmark (chevron mark plus condensed type). It is explicitly not a school logo; branding is configurable in `src/config/branding.ts`.
- Sign-in screen with a disabled school-account button and three demo accounts.
- Console gate (role check), app shell, collapsible sidebar, mobile bottom navigation with a "More" sheet, theme toggle, notification bell, user menu, and a persistent demo-mode strip.
- Student dashboard, multi-step onboarding, editable profile, tracker preview, notification center and settings.
- Coordinator dashboard, athletes list, individual athlete record (with measurement verification and audit logging), pipeline / assignments / announcements / notification-center previews, and settings (branding, audit log, connected services).
- Domain logic: grade and stage from graduation year (the school year rolls over Aug 1), season windows, profile completion, the next-actions engine, tracker summaries and duplicate detection, and program statistics.
- Fictional seed data: 24 athletes, about 70 sample contacts across 16 invented schools, assignments, deadlines, camps, announcements and notifications. All dates are relative to today. Every email address uses the reserved `.example` domain.
- Database schema: 22 tables, row-level security on every table, security-definer helper functions, column-level grants, a review-guard trigger and an append-only audit log.

### Tested
- `npm run typecheck`: clean.
- `npm test`: 23/23 unit tests passed.
- `npm run db:check`: 36/36 RLS policy checks passed. Covers athlete isolation, academic privacy, no self-verification, the duplicate-school rule, notification dedupe, cross-program isolation, coach and parent scopes, the append-only audit log, and denying signed-out requests.
- `npm run build`: succeeded, 31 routes.
- `npm run test:e2e`: 21/21 browser checks passed against the production server, including mobile (375px) overflow checks and no uncaught page errors.
- Visual review of screenshots: sign-in (desktop and mobile), both dashboards, profile, tracker, roadmap, onboarding, dark mode, and the mobile coordinator view.

### Issues found and fixed during testing
- Empty link and measurement fields showed blank instead of "Not added".
- The "Soon" priority badge clashed with the "Soon" (coming soon) navigation tag; it is now labeled "Priority".
- Usable previews (tracker, pipeline) are now tagged "Preview" in the sidebar instead of "Soon".
- A brand-new athlete was greeted as "Good morning, New"; the dashboard now shows "Welcome to RaiderRecruit" until a name is entered.
- The mobile demo strip wrapped, and stat-tile and quick-tool labels truncated.
- A camp registration deadline appeared twice in the coordinator's upcoming list.
- Sidebar labels truncated next to their status tags (sidebar widened to 272px).
- SQL: a column-level `REVOKE` doesn't override a table-level grant, so `athletes` now re-grants UPDATE only on editable columns. Assignment review fields are guarded by a trigger, because column grants apply per role, not per user.

### Known limitations
- Demo data lives in browser storage. It isn't secure, isn't synced across devices, and anyone using the browser can edit it.
- Authorization in demo mode runs only in the browser. Server-side enforcement arrives with the database connection.
- The collapsible sidebar, visibility-choice saving, notification category filters, and tracker search, filters and sorting are implemented but not covered by automated tests.
- A strict Content-Security-Policy with nonces is deferred to Phase 10. The inline theme script would need a nonce.
- Charts use a single hue; a texture fallback for forced-colors and print modes is not implemented yet.

### Shareable preview
- Vercel deployment was blocked because the saved Vercel token is invalid. Added `npm run build:preview`, which builds a single-file version of the demo (Vite with shims for `next/link` and `next/navigation`, and hash routing), and published it as a claude.ai artifact.
- The demo store now falls back to in-memory storage when `localStorage` is blocked (sandboxed frames, some private-browsing modes).
- Tested in a browser: direct load, hash deep links surviving a reload, back navigation, the coordinator's athlete record deep link, and onboarding inside a sandboxed frame with storage blocked.
