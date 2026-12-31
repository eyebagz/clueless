# Release checklist and verification

The supplied checklist mixes app features with host configuration, legal review and optional product choices. This release is for a single owner. No public deployment has taken place.

| Checklist section | Included in this package | Remaining work or exclusions |
|---|---|---|
| 1. Legal | Privacy, retention, storage preferences, opt-in and rejection, local access and deletion, terms, acceptable use, credits, help, accessibility and feedback | The owner must supply their real contact details and review the actual host, log retention, lawful basis and intended audience before a public launch. No compliance certification. No company, checkout, shipping or returns workflow. |
| 2. Security | CSP, output escaping, local assets, request limits, session expiry and revocation, origin checks, environment-only pairing secret, headers and private API | Configure the HTTPS proxy, host MFA, alerts, patches and real security review. No public accounts, password database or public submission endpoint. There are no production npm dependencies. |
| 3. Data | IndexedDB, recovery snapshots, manual export/import, optional private SQLite sync, optimistic version checks, online retry and server revision history | Provision persistent storage and independent encrypted backups. Sync requires the companion server. No multi-user account isolation, public storage bucket or continuous sync while closed. Local retention depends on browser storage. |
| 4. Uploads | Multi-file queue, drag and drop, skip/cancel, thumbnail comparison, 12 MB per new photo, raster signatures, decode checks, canvas resize and re-encoding, manual cutouts, symmetrical crop and progress | Complex scenes may require manual cleanup. No external malware scanner. Existing uploads are not reprocessed automatically. |
| 5. Accessibility | Keyboard controls, skip link, focus outlines, headings, labels, reduced motion, status messages and text lists | Manual eraser remains pointer based. Screen-reader, full contrast and WCAG review across every state and theme are outstanding. |
| 6. Mobile | Responsive layout, safe areas, touch canvas, navigation swipes, optional vibration | Real-device tests remain. Haptics and share support vary by device. |
| 7. UX | Guided help, Studio recovery, undo/redo, deletion prompts, filters, empty states, keyboard shortcuts and six themes | No dedicated interactive onboarding tour or skeleton animation. Autosave is for the active canvas, not unsaved upload forms. |
| 8. Errors | 403, 404, 500, offline and maintenance documents, connection status, reload, retry, permission and storage feedback | Configure host error routing. Feedback downloads a message for manual delivery. No remote telemetry or email service. |
| 9. Performance | Image resizing, lazy loading, search debounce, 24-item closet pages, versioned offline assets, font preload and local scripts | Source files remain readable. Enable compression and tune caching on the host. The app still reads the entire collection at startup. Measure large collections, slow devices and real Core Web Vitals after deployment. |
| 10. Search | Page titles, description, social preview and noindex | Private use is the default. No sitemap, canonical domain, search registration or analytics. Robots directives are not access control. |
| 11. Branding | Hanger icon, app icons, wordmark, social image, footer, help, feedback and changelog | Supply a domain, operator identity and support channel. No third-party asset licence or new public redistribution licence assumed. |
| 12. PWA | Optional versioned offline cache, app manifest, maskable icon, standalone display, install control where available and update prompt | Requires HTTPS or loopback. No push campaigns, notification subscriptions or closed-app sync. |
| 13. Files | Static site, companion Node server, SQLite schema, private configuration template, build helper, security notes and rollback instructions | No invented CNAME, public licence grant or provider-specific RLS file. |
| 14. Compatibility | Chromium viewport and automation checks described below | Edge, Firefox, Safari, iPhone, Android, Samsung Internet, private mode, disabled cookies/storage, zoom, throttled networks and physical device testing remain. |
| 15. Deployment | Local integration tests, link checks, recovery procedure and archive validation | Live DNS, TLS, headers, production data, external monitoring, full audits and final live smoke testing are outstanding. |

## Local verification

A Chromium run checked the closet at 320, 390, 768 and 1280 CSS pixels for horizontal page overflow. It exercised opt-in, photo queue and crop, JSON export, local erase, restore, pairing and transfer between two isolated browser profiles, and offline reload. The second profile declined optional storage. Automated axe checks on the opening closet and add-item dialog reported no violations in those states. A separate test checked local HTML asset paths, unpaired denial, stale write rejection and session revocation on server deletion. These checks do not establish security, accessibility or legal compliance.

## Before going live

- Back up real data before moving from an existing origin. Use a fresh test profile for destructive checks.
- Confirm the host only serves the public directory, never the environment file, database, server or downloaded backups.
- Configure HTTPS, response headers, storage permissions, retention, recovery and support details.
- Test camera photos, touch and keyboard navigation, sharing, install, cache updates, opt-out, sync conflicts and restore on target devices.
- Run Lighthouse and security and accessibility reviews against the actual deployed origin. Check broken paths, HTTP status codes, redirects and the public preview there.
