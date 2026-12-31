# Security

This is a single-owner app. Use a separate browser profile and a dedicated HTTPS origin. Anyone who can use the profile can access local data. Server storage is not end-to-end encrypted. Protect the database directory and backups with OS permissions and disk encryption. Use a private reporting channel with the site owner. Do not attach photos, credentials or exports to public issues. The feedback form only creates a local file.

The private API uses a server-side pairing secret, short request deadlines, random expiring sessions, hashed session identifiers, HttpOnly SameSite cookies, origin checks, request limits, parameterised SQLite statements and revision checks. No public database access, cross-origin API or shared service key is needed. SQL row policies are unnecessary for this private SQLite store. Pairing failures produce minimal server warnings. Configure log retention and additional abuse controls on the host.

Use a supported patched Node version, limit access to the proxy, apply the supplied headers and test HTTPS and backups before use. Rotate the pairing key and remove session rows if access is compromised. Treat imports as sensitive. File checks are format checks, not antivirus scanning.
