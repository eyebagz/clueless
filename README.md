# CLUELESS • launch package

Use the **clueless** directory as the public site. The sibling server folder, documentation, backups, build script and environment settings must stay outside the public directory. No build is required to run the included version.

## Transfer by PIN

Open Settings & backups on both devices. Transfer includes saved clothes, photos, favourites, outfits and drafts. Save in-progress canvas work first. Wishlist, preferences and pairing credentials stay on their original device.

- On the private server described below, pair the sending device first. Create PIN temporarily sends a snapshot of the current closet to that server. Enter the eight digits on the other device using the same private site. No pairing is needed for receiving. The code expires after ten minutes, five incorrect guesses, cancellation, replacement, server restart or one successful retrieval. Previewing consumes the PIN. The transfer limit is 64 MiB. This is a copy, not ongoing pairing.
- On Live Server or static hosting, use Save locked file on HTTPS or localhost. Move the .clueless file to the destination and communicate the twelve digits separately. Open locked file, choose the file and enter its PIN. This encrypted file is reusable and limited to 100 MiB. The PIN cannot be recovered. Keep ordinary backups separately.
- Add to closet preserves existing entries with matching IDs. Replace closet replaces all clothes and saved looks after confirmation. Paired devices sync imported changes. Export a backup before replacing. To include wishlist records use Export backup and Import backup instead.

## Local and static use

Open the top-level index.html with VS Code Live Server. It forwards to clueless/ automatically. For local development only, keep private server files and secrets outside any served folder. The first visit shows a privacy dialog. Use Settings to change your choices. Keep your previous site address, port and browser to retain existing items. Before changing an installation, export a backup. Moving to a different web origin requires an export and import. Backups are plain JSON containing personal data.

For a static host publish just clueless. Use HTTPS. The _headers file is for hosts that support this format. Configure equivalent response headers elsewhere. GitHub Pages alone cannot run the optional server. Keep noindex for personal use. No public sitemap, domain record or search analytics is enabled. Set the absolute social image address only after choosing a public URL. On hosts using nested 404 routes configure a root-relative error document path.

## Private cross-device option

Run the included Node server with a persistent private volume, a dedicated origin and an HTTPS reverse proxy. Use Node 24 with node:sqlite available. No npm packages are needed. Run one server process per database. Never publish the pairing key, database, backup JSON or environment file.

1. Copy server/.env.example to server/.env outside the public directory. Set ORIGIN to the exact HTTPS origin with no trailing slash. For local testing use http://127.0.0.1:8787. Set DATA_DIR to an absolute private directory outside the site. Set PAIR_KEY to a long random secret generated locally, e.g. with openssl rand -hex 32.
2. From this package directory run node --env-file=server/.env server/server.cjs. The server listens on loopback. Preserve the original Host header and redirect HTTP to HTTPS at the reverse proxy. Disable caching for /api/ and allow up to 64 MiB requests. Keep hosts and runtime patched. Enable MFA on the hosting account.
3. Open the site served by this server. In Settings → Private sync, pair your primary device first, then additional trusted devices using the same key. Check that the first save finished. Every paired device controls the same collection. The secret stays server-side except when you enter it for pairing. Never hard-code it in the website.
4. The browser polls while open and retries on reconnect. Full snapshots up to 64 MiB sync, including clothing, outfits and wishlist. A Studio work in progress stays local until saved as a draft. Conflicts require choosing a whole version. Export both first. There is no background upload after closing the browser. Session cookies expire after 30 days. Disconnect while online to revoke access. If a key leaks, rotate it, revoke stored sessions and restart.

## Backup, recovery and rollback

Each device retains the previous committed snapshot and a daily checkpoint on a subsequent change after 24 hours. Export to independent storage regularly. Restore under Settings. The server retains four recent revisions in closet.sqlite on the same disk. For offsite backups use an encrypted volume snapshot or SQLite's backup command. To recover a retained revision, stop the service, copy the database, inspect SELECT version, created FROM saves ORDER BY version DESC and export the chosen data wrapped as {"format":"clueless-1","data": ...} to a private file. Import locally and confirm the chosen copy during sync. Revoke sessions after server recovery. Wipe server data before clearing each device if erasing everything. Host backups need separate deletion.

For rollback preserve a private copy of the previous release and the database before replacing code. Redeploy that release, clear only the app cache/service worker if needed, verify the expected origin and restore from the backup if needed. Do not clear all browser data as a troubleshooting step.

## Updating

Run python3 build.py after changing site files to refresh the offline cache version. The app shows an update prompt when a newer worker is waiting. Test the release under its final URL. See LAUNCH.md for implementation boundaries and checks that require a live host.
