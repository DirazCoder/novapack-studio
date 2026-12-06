# Multi-user accounts and sessions

This is an implementation reference for NovaByte OS's host-side multi-user
system, based on the current server and SessionManager source. It is not a
third-party app API contract; app developers should use the documented facades
in [`api-reference.md`](api-reference.md).

## 1. Account, session, and guest are different things

- An **account** is a persistent identity in `users.db`. Its stable identifier
  is `uid`; its normalized username is also used to locate its on-disk files.
- An authenticated **session** is a time-limited server record in `sessions.db`
  tied to one account. A user can have more than one tracked session.
- A **guest** is a temporary local desktop scope, not an account and not an
  authenticated server session. It has no account `uid` or server bearer
  token, and its user data is mounted as volatile.

The client-side `SessionManager` switches the mounted account scope after
successful account authentication, or through the separately gated guest
flow. It coordinates each account's registry hives, filesystem root, app data,
permissions, and desktop state.

## 2. Persistent account record

The account table is created by
[`users-db.js`](../NBOSP/server/security/users-db.js). Its stored columns are:

| Column | Meaning |
|---|---|
| `uid` | Primary key; generated UUID and stable account identifier. |
| `username` | Required, unique case-insensitively; normalized to lowercase. Valid values match `^[a-z0-9][a-z0-9._-]{2,31}$` (3–32 characters). |
| `display_name` | Required display label; defaults to the username. User-facing edits are trimmed and limited to 64 characters. |
| `avatar` | Optional text value, limited to 512 characters. |
| `role` | One of `owner`, `admin`, or `standard`. The owner is protected; first-boot setup creates it, and the legacy migration can import the previous single-user account as owner. |
| `status` | `active` or `disabled`. Disabled accounts cannot authenticate. |
| `locked` | Persistent account-level lock flag, set by an administrator or the account lockout ladder. Separate from a session's `lockedAt` marker and from the in-memory timed failed-login lockout. |
| `pin_hash`, `pin_salt`, `pin_kdf` | PIN verifier, random salt, and KDF parameters; the PIN itself is not stored. |
| `pin_len` | PIN length, constrained to 4–6 digits. |
| `pass_hash`, `pass_salt`, `pass_kdf` | Nullable passphrase verifier, salt, and KDF parameters. |
| `quota_bytes` | Per-account storage quota. Defaults to 2 GiB; configurable from 1 GiB through 32 GiB. |
| `must_change_pin` | Boolean flag requiring the account to replace a temporary/reset PIN before normal use. |
| `temp_pin_hash`, `temp_pin_salt`, `temp_pin_kdf` | Nullable verifier fields for a temporary reset PIN. |
| `temp_pin_expires` | Temporary PIN expiry time in Unix milliseconds; `0` when no temporary PIN is active. |
| `created_at`, `updated_at` | Account creation and most recent account update times in Unix milliseconds. |
| `last_login_at` | Most recent successful login time in Unix milliseconds, or `NULL` before a successful login. |

New PIN and passphrase verifiers use Node's `scrypt` implementation. The
database also supports importing the legacy PBKDF2-SHA256 credential format;
successful verification upgrades a legacy PIN verifier to scrypt. WebAuthn
credential descriptors are stored separately and associated with `uid`.

Credential hashes, salts, KDF parameters, temporary PIN material, WebAuthn
private secrets, and session tokens must not be included in account API
responses, logs, examples, or app-visible data. The server's public and admin
user projections deliberately omit credential material.

### 2.1 Public account projection

The login picker uses the following shape, produced by `toPublicUser()`:

```json
{
  "uid": "1ce41f8c-0000-4000-8000-000000000001",
  "displayName": "Ada Lovelace",
  "username": "ada",
  "avatar": null,
  "role": "admin",
  "roleLabel": "Admin",
  "status": "active",
  "locked": false,
  "pinLength": 4,
  "hasPassphrase": true,
  "hasBiometric": false,
  "mustChangePin": false
}
```

This is a shape example; the `uid` is illustrative. The `username` property is
omitted from `GET /api/auth/users` when the `showUsernamesOnPicker` policy is
off. That endpoint lists only active accounts. Its `data.policies` contains
the picker-facing `guestAccess` and `showUsernames` flags.

`hasPassphrase` and `hasBiometric` are capability indicators, not credential
data. `locked` is the account-level administrative lock; it is not the current
session's lock state.

### 2.2 Admin account projection

The admin account API adds these fields to the public projection:

| Field | Meaning |
|---|---|
| `createdAt`, `updatedAt`, `lastLoginAt` | Corresponding timestamps in Unix milliseconds. `lastLoginAt` may be `null`. |
| `quotaBytes` | Account storage quota in bytes. |
| `credentialKdf` | `scrypt`, `pbkdf2(legacy)`, or `null`; it does not expose a hash or salt. |
| `trackedSessions` | Number of session IDs currently present in the account-to-session map. This is not a count of only active or only suspended sessions. |

`GET /api/auth/admin/users` includes active and disabled accounts. It requires
an authenticated administrator-role session and re-checks the current account
role on every request.

## 3. Account-associated records and files

The runtime data directory contains separate `users.db` and `sessions.db`
files. `users.db` also holds:

- `webauthn_credentials`: credential ID, account `uid`, public key, algorithm,
  optional label, signature counter, and creation/last-used timestamps.
- `session_map`: tracked `sid` → `uid` relationships and creation timestamps.
  The full Express session records live separately in `sessions.db`.
- `user_events`: account/security audit events.
- `policies`: machine-wide account and picker policies.
- `permission_seals`: integrity metadata associated with per-account grants.

An account's filesystem root is `<machine-home>/users/<username>/`, with
standard folders directly inside it. The `.apps/` directory contains that
account's per-app data; registry user hives are stored under the account's
`registry/` directory. The username is lowercase and validated before it is
used as the storage segment. The login-time migration handles older layouts
keyed by `uid` or with a nested `home/` directory.

## 4. Authenticated server session

The server creates a new Express session ID after successful PIN, passphrase,
or WebAuthn authentication. Its session row is stored in `sessions.db`; its
account association is tracked in `users.db`'s `session_map`.

The server-side session object contains these application fields:

| Field | Meaning |
|---|---|
| `uid` | Authenticated account UUID. |
| `uname` | Account username at login. |
| `role` | Account role at login; authorization middleware re-reads the current role from the account record. |
| `loginAt` | Login time in Unix milliseconds. |
| `suspended` | Whether the session is parked during a user switch. |
| `lockedAt` | Lock time in Unix milliseconds, or `null` when unlocked. |
| `user` | Compatibility identity object: `{id, uid, role, uname}`. Its `role` is `admin` for owner/admin accounts and `user` for standard accounts. |
| `lastIp`, `lastUserAgent` | Client connection metadata recorded when the session is established. |
| `mustChangePin` | Whether the current session must complete the forced PIN-change flow. |
| `csrfToken` | CSRF token associated with the session. |

The session cookie is named `connect.sid`, is HTTP-only, uses `SameSite=Lax`,
and is `Secure` when `HTTPS=true`. Its configured maximum age is 24 hours;
expired SQLite session rows are swept every 15 minutes. `SESSION_SECRET` is
required by the server to sign session cookies.

### 4.1 Session ID and login response

The login response includes `{sessionId, csrfToken, user}` inside `data`, plus
`mustChangePin` and the authentication `via` value. The host
`SessionManager` keeps the session ID (used as the bearer credential) and CSRF
token in host memory. They are not part of `SessionManager.state()` and must
not be passed to third-party apps.

The session introspection endpoint returns:

```json
{
  "success": true,
  "data": {
    "authenticated": true,
    "sessionId": "<private-session-id>",
    "suspended": false,
    "locked": false,
    "loginAt": 1796500000000,
    "user": {
      "uid": "1ce41f8c-0000-4000-8000-000000000001",
      "displayName": "Ada Lovelace",
      "username": "ada",
      "avatar": null,
      "role": "admin",
      "roleLabel": "Admin",
      "status": "active",
      "locked": false,
      "pinLength": 4,
      "hasPassphrase": true,
      "hasBiometric": false,
      "mustChangePin": false
    }
  }
}
```

When there is no authenticated account session, the same endpoint returns
`{ "success": true, "data": { "authenticated": false } }`. Treat the
`sessionId` in the authenticated response as a secret even though this
introspection endpoint is used by host code.

### 4.2 Host SessionManager state

`SessionManager.state()` returns a reduced host-side view, not the server
session record:

```json
{
  "status": "active",
  "uid": "1ce41f8c-0000-4000-8000-000000000001",
  "uname": "ada",
  "displayName": "Ada Lovelace",
  "role": "admin",
  "isAdmin": true,
  "mustChangePin": false,
  "via": "pin"
}
```

The host's internal state additionally keeps the bearer token and CSRF token;
the public state projection omits both.

## 5. Session lifecycle and states

`SessionManager` uses these `status` values:

| State | Meaning |
|---|---|
| `loggedout` | No signed-in account is mounted. The login picker or first-boot setup may be shown. |
| `active` | An authenticated account session is mounted and usable. |
| `locked` | The authenticated session remains alive, but protected routes refuse it until the user re-verifies. |
| `suspended` | The authenticated server session is parked during account switching and requires re-verification before it resumes. |
| `guest` | A policy-permitted guest desktop is mounted without a persistent account or authenticated server session. |

Locking sets `lockedAt`; it does not destroy the session. Suspending sets
`suspended`; the host parks that session's bearer/CSRF pair in memory so it
can later resume it. The default policy permits one suspended session per
account. Logout flushes account state, tears down its mounted scope, destroys
the server session, and returns to the picker.

Relevant lifecycle events emitted by the host service are:
`session:changed`, `session:locked`, `session:unlocked`,
`session:suspended`, `session:resumed`, and `session:loggedout`. Event details
are status notifications, not a way to obtain session credentials.

## 6. Guest scope

A guest has no `users.db` row, `uid`, login timestamp, or server session ID.
The host state uses `uid: null`, `uname: "Guest"`, `displayName: "Guest"`,
`role: "guest"`, and `status: "guest"`. Guest access is controlled by the
machine `guestAccess` policy.

On the native filesystem, a guest uses a generated directory beneath
`~/.local/share/novabyte/guest/`, rather than an account directory under
`users/`. Registry hives and the mounted guest tree are volatile; guest
registry state is not flushed as a persistent account. When the guest session
ends, the host requests cleanup of guest-owned installed app files.

## 7. Source of truth

The details above are implemented by:

- [`users-db.js`](../NBOSP/server/security/users-db.js) — account schema,
  validators, projections, credential handling, and account/session mapping.
- [`auth-routes.js`](../NBOSP/server/security/auth-routes.js) — login,
  introspection, lock, suspend, reverify, and account-management responses.
- [`middleware.js`](../NBOSP/server/middleware.js) — SQLite session store and
  cookie configuration.
- [`service.js`](../NBOSP/js/apps/session/service.js) — host session state,
  account switching, guest login, and mount/teardown sequence.
- [`native-backend.js`](../NBOSP/js/libraries/os.fs-native-backend/native-backend.js)
  and [`user-hives.js`](../NBOSP/js/libraries/os.registry-user-hives/user-hives.js)
  — per-account filesystem and registry storage.
