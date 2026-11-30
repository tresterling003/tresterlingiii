# RaiderRecruit project roadmap

RaiderRecruit is built in controlled phases. Each phase ends with a review before the next begins.

| Phase | Focus | Status |
|---|---|---|
| **1. Application foundation** | Branding and design system, layouts, navigation, student and coordinator dashboards, onboarding, athlete profile, roles, demo accounts, schema foundation | **Complete** |
| 2. Recruiting roadmap | Grade-specific checklists, task instructions and resources, individual assignments, deadlines, progress tracking, coordinator assignment management, approvals | **Mostly built**: check-off plan, coordinator assignments with targeting and completion. Submissions/approvals planned |
| 3. Recruiting contact tracker | Add schools and coaches, contact history, pipeline, all 12 statuses, manual communication logging, follow-up scheduling, duplicate prevention | **In development**: add school with live coach lookup, duplicate prevention, switch/remove, email logging with follow-ups. Status editing planned |
| 4. Notification system | Notification center, announcements, targeted notifications, automatic reminders, scheduled delivery, approved email and web push, preferences and quiet hours | **Mostly built**: announcements, targeted notifications, inbox. Scheduled reminders planned; email/push blocked on an approved provider |
| 5. College discovery | Verified college database, search and filters, explained recommendations, coach directory, questionnaires | **Built**: per-school staff lookup from official sites, coach-curated College Database, College Finder. Recommendations planned |
| 6. Email Center | Template library, personalized generation, batch preparation, approval workflow, approved sending, history | **In development** — everything except direct sending is built (sandbox mode); sending is blocked pending a district-approved integration |
| 7. Exposure tools | Highlight Lab, Social Media Center, shareable athlete pages (after approval), recruiting education | **Partly built**: Highlight Lab with coach film reviews, Resources. Social Media planned; public pages blocked on approval |
| 8. Camps and calendar | Camp discovery and tracking, recruiting calendar, registration reminders | **Built**: coach-posted camps with RSVPs, calendar agenda |
| 9. Advanced management | Eligibility, scholarships, visits, offers, commitments, analytics, reports, parent portal | **Partly built**: Reports and export, Pipeline, Eligibility page, assistant coach access. Parent portal planned |
| 10. Testing and deployment | Security, permission, accessibility, mobile and performance testing; district approval; production deployment; PWA installation | **Live mode deployed** (needs the database connected); installable web app done. Accessibility/performance audits and district approval pending |

## Recommended next steps

1. **Connect the database** (Vercel → Storage → Neon free) and set `RR_SETUP_CODE`. The app is ready for the team the moment that's done.
2. **District single sign-on**, if the district wants it, can replace the app's own accounts later without changing the pages.
3. **Scheduled reminders** (e.g. a daily job for overdue follow-ups and registration deadlines).
4. **Social Media Center** and tracker status editing.

## Decisions needed from the district

- Approval to store student recruiting information in the app (Neon Postgres via Vercel, or a district-hosted PostgreSQL)
- Identity provider for single sign-on, if wanted (Google Workspace, Microsoft 365, or other)
- Email provider and policy for athlete-to-coach email (Phase 6)
- Approval process for public athlete pages (Phase 7)
- Official school branding assets
