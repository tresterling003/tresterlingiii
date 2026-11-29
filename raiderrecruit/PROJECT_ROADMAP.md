# RaiderRecruit project roadmap

RaiderRecruit is built in controlled phases. Each phase ends with a review before the next begins.

| Phase | Focus | Status |
|---|---|---|
| **1. Application foundation** | Branding and design system, layouts, navigation, student and coordinator dashboards, onboarding, athlete profile, roles, demo accounts, schema foundation | **Complete — awaiting review** |
| 2. Recruiting roadmap | Grade-specific checklists, task instructions and resources, individual assignments, deadlines, progress tracking, coordinator assignment management, approvals | Planned (next) |
| 3. Recruiting contact tracker | Add schools and coaches, contact history, pipeline, all 12 statuses, manual communication logging, follow-up scheduling, duplicate prevention | **In development**: add school with live coach lookup, duplicate prevention, switch/remove, email logging with follow-ups. Status editing planned |
| 4. Notification system | Notification center, announcements, targeted notifications, automatic reminders, scheduled delivery, approved email and web push, preferences and quiet hours | Planned (in-app demo exists) |
| 5. College discovery | Verified college database, search and filters, explained recommendations, coach directory, questionnaires | **Started**: per-school lookup of the current staff from official athletics sites, with sources and dates |
| 6. Email Center | Template library, personalized generation, batch preparation, approval workflow, approved sending, history | **In development** — everything except direct sending is built (sandbox mode); sending is blocked pending a district-approved integration |
| 7. Exposure tools | Highlight Lab, Social Media Center, shareable athlete pages (after approval), recruiting education | Planned |
| 8. Camps and calendar | Camp discovery and tracking, recruiting calendar, registration reminders | Planned |
| 9. Advanced management | Eligibility, scholarships, visits, offers, commitments, analytics, reports, parent portal | Planned |
| 10. Testing and deployment | Security, permission, accessibility, mobile and performance testing; district approval; production deployment; PWA installation | Planned |

## Recommended next step (Phase 2)

1. **Connect authentication and the database** (Supabase or district equivalent) behind the existing `src/lib/data/actions.ts` interface: migrations, server actions, session-based route protection in `proxy.ts`, and the `can()` checks running server-side. This step needs the district's decision on the identity provider.
2. **Make the roadmap interactive.** Move milestones into `roadmap_tasks` with instructions, resources, source links and verification dates. Add check-off, submissions and coordinator approval.
3. **Coordinator assignment management.** Create, target and schedule assignments, and track completion.

If the district needs more time on infrastructure, Phase 2's roadmap UI can be built against the demo store first, using the same action interface.

## Decisions needed from the district

- Identity provider for student and staff sign-in (Google Workspace, Microsoft 365, or other)
- Database hosting (Supabase or district-hosted PostgreSQL) and data-governance approval
- Email provider and policy for athlete-to-coach email (Phase 6)
- Approval process for public athlete pages (Phase 7)
- Official school branding assets
