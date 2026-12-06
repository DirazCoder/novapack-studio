# `.novaapp` Examples — Working Code Cookbook

Runnable recipes for NovaByte OS (NBOSP) `.novaapp` apps. Each example gives
the relevant manifest fields, code, and common failure behavior. Exact
signatures and current limits are in [`api-reference.md`](api-reference.md).

**Audience:** `.novaapp` developers. Sibling documents: [`guide.md`](guide.md) (app journey and manifest format), [`build.md`](build.md) (packaging, signing, and distribution), [`permissions.md`](permissions.md) (permission catalog and prompt behavior), and [`api-reference.md`](api-reference.md) (every channel, facade method, and rate limit). This file is a cookbook — it links out instead of duplicating reference tables.

**Two rules that hold everywhere:**

1. Facade choice: prefer `window.novaOS.*` (v2, frozen, normalized results); use `window.nova.*` for v1-only surfaces (`files`, `appearance`, `overlay`, `contextMenu`, `wallpaper`, `home`, `browser`, `ipc`); use `nova.ipc(type, payload)` only for channels with no facade method. Full mapping in [`api-reference.md` §1](api-reference.md).
2. There is no `window.nova.ready` callback. The `nova:ready` handshake fires automatically before your scripts run; read the launch snapshot with `await novaOS.ready.get()` → `{ appId, permissions, optionalPermissions, osVersion, securityPatch, username }`.

---

## Startup ordering — register queued-event handlers first

Alarms, inbound shares, and push messages can be queued while the app is
closed. The host flushes queued events immediately after the `nova:ready`
response, so install listeners synchronously before awaiting unrelated setup:

```js
const stopAlarm = window.novaOS.alarms.onAlarm(handleAlarm);
const stopShare = window.novaOS.share.onInbound(handleShare);
const stopPush = window.novaOS.push.onMessage(handlePush);

function handleAlarm(event) { console.log('alarm', event.name); }
function handleShare(share) { console.log('share', share.sourceAppId); }
function handlePush(message) { console.log('push', message.id); }
async function loadAppState(info) { console.log('starting', info.appId); }

async function start() {
  const info = await window.novaOS.ready.get();
  await loadAppState(info);
}

void start();
```

Likewise, await `nova.ipc.provide(endpoint, handler)` before advertising the
provider as ready to other apps. A caller made before the provider registers
is not held for later delivery.

## 1. Hello world — from folder to running app

**Goal.** Build, install, and launch a minimal app.

**Permissions.** `device:notifications` (low risk — auto-granted, no dialog), `clipboard:read` (high risk, optional — never prompted at launch).

### Project layout

Use this folder layout as the source project:

```text
my-apps/
└── hello/
    ├── manifest.json
    ├── index.html
    └── app.js
```

Example manifest:

```json
{
  "id": "com.example.hello",
  "name": "Hello",
  "version": "1.0.0",
  "entry": "index.html",
  "description": "Smallest verified NovaByte app",
  "author": "Example Co",
  "permissions": ["device:notifications"],
  "optionalPermissions": ["clipboard:read"],
  "permissionReasons": {
    "device:notifications": "Tell you when a saved note is ready.",
    "clipboard:read": "Read text when you choose Paste."
  }
}
```

Required fields are `id`, `name`, `version`, and `entry`; use a reverse-domain
app id such as `com.example.hello`.

### `com.example.hello/index.html`

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <script type="module" src="app.js"></script>
    <title>Hello</title>
  </head>
  <body><p id="greeting">Starting</p></body>
</html>
```

### `com.example.hello/app.js`

```js
// window.nova / window.novaOS are injected before this file runs — no
// import, no handshake needed. Re-read the launch snapshot if you want it:
const info = await window.novaOS.ready.get();
// Returns the launch snapshot documented in api-reference.md §4.12.

await window.novaOS.storage.set('greeting', 'hello');
const value = await window.novaOS.storage.get('greeting'); // 'hello'
document.getElementById('greeting').textContent = value;
```

### Build and install

Export the project as a `.novaapp` using the workflow in
[`build.md`](build.md). Install the exported package by dropping it onto
**App Manager**, choosing **Install** in App Manager, or using the Files app.

### What the user sees

- **First launch:** `device:notifications` is low risk and may be silently granted. `clipboard:read` is optional, so request it when the user chooses Paste (Example 12).
- A window titled "Hello" showing "hello".
- The app appears in the launcher. Its trust status depends on the signing key
  and whether that key is trusted by this OS installation.

### Failure modes

| Symptom | Typical message |
|---|---|
| Missing manifest field | `Missing required field: id` (or another required field) |
| Invalid app id | `Invalid app ID "<id>". Must be reverse domain format.` |
| Non-semver version | Warning; use `x.y.z` for releases |
| Wrong file selected | `Please select a valid .novaapp package.` |
| Invalid package JSON | `Package is not valid JSON.` |
| Package content flagged | Review the generated files, especially active markup and development-time bundles; do not try to bypass the scanner |
| Programmatic install returns `SCANNER_UNAVAILABLE` or `SCAN_FAILED` | The scanner could not complete, so the unattended install fails closed; resolve the runtime issue before retrying |

### Shared-library manifest and import

Declare a third-party library in the app manifest, using its publisher's
signer name and the SHA-256 hash of the `.novalib` package. Replace the
example id, signer, hash, and export with the values from the library package:

```json
{
  "uses": [
    {
      "id": "com.example.format",
      "signer": "Example Publisher",
      "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    }
  ]
}
```

After launch, wait for the loader and import only names listed in the library's
`exports`:

```js
await NovaLibraries.ready;
const { formatDate } = await NovaLibraries.import('com.example.format');
```

Importing code does not add permissions to the app. The library must match the
declared signer and package hash; see [`build.md`](build.md#embed-and-pin-a-library-in-an-app).

---

## 2. Storing data — key-value storage with quotas

**Goal.** Persist small structured state per app, watch the quota, and handle the two `STORAGE_FULL` cases.

**Permissions.** None. Storage is always scoped to your app.

### Code

```js
const s = window.novaOS.storage;

await s.set('greeting', 'hello');            // mutation → undefined
await s.set('prefs', { theme: 'dark' });     // any JSON value
const v = await s.get('greeting');           // 'hello' (or null when absent)
const keys = await s.keys();               // ['greeting', 'prefs'] (ordered)
const { usage, budget } = await s.usage(); // bytes; budget = your 256 MiB default
await s.remove('greeting');
await s.clear();                           // wipes ONLY this app's namespace
```

Raw-channel equivalents (identical store, unnormalized results):

```js
await nova.ipc('nova:storage:set', { key: 'greeting', value: 'hello' });
const { value } = await nova.ipc('nova:storage:get', { key: 'greeting' });
```

### Quota behavior

- **Storage budget: 256 MiB per app by default.** The OS may configure it.
- **Per-value cap: 5 MiB (5,242,880 bytes)** — a larger value rejects with `STORAGE_FULL`.
- Storage quota failures reject with `STORAGE_FULL`; handle the error rather
  than assuming a write succeeded.

### What the user sees

Storage is silent. Users can review app storage usage in Settings.

### Failure modes

| Cause | Error |
|---|---|
| Key outside `/^[\w\-. ]+$/` (e.g. `'a/b'`) | `INVALID_ARGS: Invalid storage key`  |
| Value with cycles / non-JSON | `INVALID_ARGS: Value is not JSON-serializable: ${e.message}` |
| Single value > 5 MiB | `STORAGE_FULL: Value exceeds 5242880 byte limit` |
| Namespace > 256 MiB (or user > 2 GiB) | `STORAGE_FULL: Storage quota exceeded` / `Account storage quota exceeded` |

A storage service failure makes `get` reject with `STORAGE_READ_FAILED`, so catch it separately from the `null` you get for a missing key. Don't treat a rejected read as "empty" and write defaults over the top of data that may still be there.

For anything bigger than key/value or for file-shaped data, use Example 3 or Example 17.

---

## 3. Reading and writing files — app-private data vs user-picked files

**Goal.** Save app state as files, and import/export real user documents through the picker.

**Permissions.** None for your own `/data/` tree. User-picked files are granted by the pick itself. Shared media needs `fs:read:images|video|audio`; broad shared access needs `fs:access` (manual, Settings-only).

### App-private paths — the `appdata:/` root

```js
const fs = window.novaOS.fs;

// appdata:/ maps to /data/<your-app-id>/ — pass paths relative to that root.
await fs.appdata.write('notes/todo.txt', 'hello');
const rec = await fs.appdata.read('notes/todo.txt');
const dir = await fs.appdata.list('notes');
await fs.appdata.remove('notes/todo.txt');
```

Raw `nova:fs:*` paths start at `/data/` and are scoped to your app: `/data/notes.txt` becomes `/data/<your-app-id>/notes.txt`. Two rules:

- Always write `/data/` **with the trailing slash**; never embed your own app id — your app can access only its own private subtree.
- Your app root is pre-populated with `files/ cache/ databases/ shared_prefs/` subfolders — organizational only.

### User-picked files — picker returns a scoped token

```js
// OPEN: user-mediated, no permission. accept ≤ 20 MIME and/or '.ext' entries.
const opened = await window.nova.files.open();
if (!opened.cancelled) {
  const f = opened.file;               // { id, name, path, mimeType, size, content }
  // Host-path binary files come back as base64 with f.encoding === 'base64';
  // VFS picks must be text or the open call rejects with UNSUPPORTED_TYPE.
  // f.id is a picked-file token: usable with nova:fs:* for THIS sandbox's
  // lifetime — read/write only that file using raw payloads { id } and
  // { id, content }; novaOS.fs.read/write take path strings instead.
}

// SAVE: the user chooses the destination; you supply the bytes.
const saved = await window.nova.files.save({
  title: 'Export notes',
  filename: 'notes.txt',
  mimeType: 'text/plain',
  content: 'Exported content',
});
if (!saved.cancelled) console.log('Saved to', saved.file.path);
```

The v2 facade covers both families: `novaOS.dialog.pickOpen({ accept, multiple: true })` (multi-select ≤ 25 files → `files:{id:string,name:string,content:string,encoding?:'base64',mimeType:string,size:number,path:string}[]` plus the first/legacy `file:{id:string,name:string,content:string,encoding?:'base64',mimeType:string,size:number,path:string}`) and `novaOS.dialog.pickSave({ suggestedName: 'out.txt' })`.

Use `novaOS.dialog.pickSave({ suggestedName: 'out.txt' })`. The underlying styled and system dialog channels accept `suggestedName`; `defaultName` is passed through but is not the save-dialog field read by the implementation.

### The modify / rename / move caveat on shared files

A picked **shared** file (one you don't own) is usable, but every destructive mutation — overwrite, rename, move, or delete — requires user confirmation each time. If confirmation is unavailable, the call fails with `UNAVAILABLE: User confirmation is required to overwrite a shared file`. Your own `/data/` files never prompt. `fs:access` holders skip the prompts but still never see another app's private tree.

```js
// Write back to a user-opened file using the picked id:
await nova.ipc('nova:fs:write', { id: opened.file.id, content: 'Updated' });
```

### What the user sees

- Own-data reads/writes: silent.
- Pickers: a real system dialog; the app only ever receives what the user picked.
- Shared-file mutations: a confirm dialog naming the operation.

### Failure modes

| Cause | Error |
|---|---|
| `accept` malformed | `INVALID_ARGS: accept must be a string or a string[] of at most 20 MIME types and/or file extensions `  |
| Picked file > 10 MB (10,000,000 bytes) | `FILE_TOO_LARGE`  |
| Non-text file through `nova:files:open` | `UNSUPPORTED_TYPE: Selected file is not available as text`  |
| Multi-select > 25 | `LIMIT_REACHED`  |
| Reading another app's `/data` | `NOT_FOUND` (ownership enforced. |
| Deleting a filesystem root | `PROTECTED_LOCATION: System filesystem roots cannot be deleted`  |
| Reading shared image without `fs:read:images` | `PERMISSION_DENIED` (per-media gate. |

---

## 4. Notifications — channels, tags, actions, rate limits

**Goal.** Post user-visible notifications through declared channels, update them in place, and receive action-button taps.

**Permissions.** `device:notifications` (low risk, auto-granted) — covers every notifications channel.

### Manifest — declare channels up front

```json
{
  "id": "com.example.chat",
  "name": "Chat",
  "version": "1.0.0",
  "entry": "index.html",
  "permissions": ["device:notifications"],
  "notifications": {
    "channels": [
      { "id": "messages", "name": "New messages", "importance": "high",
        "description": "One-to-one and group chats" },
      { "id": "sync", "name": "Sync status", "importance": "low" }
    ]
  }
}
```

Manifest channels are created before the first post. Or create one at runtime:
`await novaOS.notifications.createChannel('messages', 'New messages', 'high')`
→ `{ created, channel: { id, name, importance } }`. Importance is one of
`none | low | default | high` and is locked at creation; only the user can
mute a channel.

### Posting, tag updates, progress

```js
const n = window.novaOS.notifications;

const r1 = await n.post({
  title: 'Ada', body: 'Lunch at 1?', channelId: 'messages',
  tag: 'conv-42',
  actions: [{ id: 'reply', label: 'Reply' }, { id: 'mute', label: 'Mute' }],
});
// → { success: true, posted: true, updated: false, id: string, importance: string }

// Same tag updates IN PLACE (keeps position; omitted actions/progress are
// inherited — only explicit actions:[] or progress:null clears them):
await n.post({
  channelId: 'messages', tag: 'conv-42',
  title: 'Ada', body: '3 new messages',
  progress: { value: 25, max: 200 },   // or { indeterminate: true }
});

const done = await n.consumeActions();
// → { success: true, actions: [ { appId, notifId, tag, actionId, label,
//                                title, clickedAt } ] }   (drains exactly once)
```

Notification actions are pull-only: tapping a button opens your app and queues the tap. Call `consumeActions` on launch and when the app regains focus.

### Rate limits

- **10 new posts per minute** per app → `RATE_LIMITED: Max 10 notifications per minute`.
- **60 tag updates per minute** (a separate limit for tagged updates) → `RATE_LIMITED: Max 60 notification updates per minute`.

### What the user sees

- `high` importance displays a longer toast; `default` displays a shorter toast; `low` is panel-only. The notification panel retains recent entries.
- Muting your channel in the panel means posts resolve `{ success: true, posted: false, reason: 'CHANNEL_MUTED', importance }` — not an error.

### Failure modes

| Cause | Error |
|---|---|
| Post to undeclared/unknown channel | `INVALID_ARGS: Unknown notification channel 'x' — create it first (nova:notifications:createChannel) or declare notifications.channels in the manifest`  |
| 11th new post in a minute | `RATE_LIMITED: Max 10 notifications per minute` |
| Bad channel id at creation | `INVALID_ARGS: channel id must match ^[a-zA-Z0-9_-]+$ and be <= 64 chars` |
| > 32 channels | `LIMIT_REACHED: Max 32 channels per app` |
| Channel name missing | `INVALID_ARGS: channel requires a non-empty name (<= 60 chars)` |
| No grant | `PERMISSION_DENIED: device:notifications permission required` |

Clamps: title ≤ 120, body ≤ 500, action label ≤ 40 chars, 3 actions per notification.

---

## 5. Networking — fetch, WebSocket, and the internal/external split

**Goal.** Call HTTP APIs and hold WebSocket connections, with the right `net:*` grants.

**Permissions.** `net:external` (public HTTPS/WSS — auto-granted), `net:internal` (localhost, private ranges, `api.novabyte.internal`, `.local`-style names — prompted; internal HTTP/WS may be used), `net:websocket` (public WSS — auto-granted).

### Plain `fetch` is intercepted

The OS mediates `fetch` and XHR requests; you do not need to call `nova:net:fetch` directly:



Classification is by hostname: `localhost`, `api.novabyte.internal`, RFC1918/loopback/link-local IPv4 and IPv6 → internal; everything else → external. One exception: fetching **your own bundled files** (same-origin under `/api/apps/serve/<sandboxId>/`) bypasses the bridge entirely and needs no `net:*` grant. Bridged responses are capped at **8 MiB while streaming** and each request times out after **15 s**; request bodies use the `httpBodyBytes` budget (16 MiB default). Bundled files are served locally.

### WebSocket

```js
// Requires net:websocket (+ net:internal for private/first-party hosts)
const ws = await window.novaOS.net.websocket('wss://socket.example.com/feed');
// Handle: { wsId, readyState, onMessage(cb), onError(cb), onClose(cb),
//           send(data), close(code, reason) }

ws.onMessage((msg) => console.log('frame', msg.data));   // push: { wsId, data }
await ws.send({ op: 'subscribe', channel: 'prices' });
await ws.close(1000, 'done');          // defaults {code:1000, reason:'done'}
```

External WebSocket connections require `wss://`; `ws://` is allowed only for internal destinations with `net:internal`. URLs with embedded credentials are rejected outright; cloud-metadata literals (`169.254.169.254`, `fd00:ec2::254`) are invalid destinations on both surfaces.

### What the user sees

Nothing for auto-granted `net:external`/`net:websocket`. `net:internal` produces a standard permission dialog when first needed.

### Failure modes

| Cause | Error |
|---|---|
| Missing `net:internal` on private host | `PERMISSION_DENIED: net:internal permission required for private or first-party WebSocket destinations`  |
| Missing `net:websocket` grant | `PERMISSION_DENIED` |
| Non-HTTP(S) URL | `INVALID_ARGS: Only http and https URLs are allowed` |
| Plain HTTP to a public destination | `INVALID_ARGS: HTTPS is required for external network requests` |
| Plain WS to a public destination | `INVALID_ARGS: WSS is required for external WebSocket connections` |
| Metadata host | `INVALID_ARGS: Cloud metadata endpoints are not reachable from apps` |
| Bad method | `INVALID_ARGS: Method not allowed: TRACE` |
| Request body > 16 MiB | `PAYLOAD_TOO_LARGE: Binary request body exceeds the 16 MiB limit`  |
| Response body > 8 MiB | `PAYLOAD_TOO_LARGE` |
| Fetch exceeds 15 s | `TIMEOUT` |
| WebSocket does not open within 10 s | `TIMEOUT` |
| More than 4 app sockets or 30 sends/s | `RESOURCE_LIMIT` / `RATE_LIMITED` |
| Frame exceeds 1 MiB | `PAYLOAD_TOO_LARGE` for outbound sends; oversized inbound frames close the socket |
| Proxy failure (external branch) | `NETWORK_ERROR`  |
| send on closed/unknown socket | `INVALID_STATE` / `NOT_FOUND: WebSocket connection not found`  |

Incoming WebSocket frame checks happen after Chromium delivers the frame, so the 1 MiB cap does not bound native socket buffering.

---

## 6. Named alarms — scheduled moments

**Goal.** Run something at a future time or on a coarse period, in a live app.

**Permissions.** `system:schedule` (System / Medium).

### Code

```js
const a = window.novaOS.alarms;

async function syncData() {
  // Keep the task short; alarms are delivered to a live app.
}

await a.create({ name: 'reminder', when: Date.now() + 60_000 }); // one-shot
await a.create({ name: 'sync', periodMinutes: 30 });               // periodic
const all = await a.getAll(); // [{ name, when, periodMinutes, scheduledTime }]

const off = a.onAlarm((fire) => {
  if (fire.name === 'sync') {
    void syncData();
  }
});

await a.clear('reminder');      // → undefined; raw channel returns `{cleared}`
```

### Rules that bite

- **15-minute floor** on `periodMinutes`.
- Exactly one of `when` (future epoch ms, ≤ 1 year out) or `periodMinutes` — `INVALID_ARGS` quoting the violated constraint.
- Names: 1–64 chars, `/^[\w.:\-]+$/`; re-creating a name replaces it (no budget burn); **max 32 alarms** → `RATE_LIMITED: Max 32 alarms per app`.
- **Alarms never wake a closed app.** Periodic alarms skip missed cycles while
  closed; one-shot alarms can be queued and delivered after the next
  `nova:ready`. Alarms schedule *moments*; the background scheduler runs
  *code* — if you need work while closed, see Example 7.

### What the user sees

Nothing — alarm delivery is an in-app push (`nova:background:alarm`), not a notification. Post via Example 4 if the user should see something.

---

## 7. Background execution — Tier 1 wakes and Tier 2 stay-alive

**Goal.** Do periodic work while closed (Tier 1), or keep a live process after the window closes (Tier 2).

**Permissions.** Tier 1 `system:background` (Medium). Tier 2 `system:background:live` (High). Tier 3 `system:autostart` (High, boot-list + grant, no runtime API).

### Tier 1 — scheduled wake

The OS periodically wakes eligible apps for short background work. Keep each
task brief and call `wakeDone` when it finishes:

```js
async function doQuickSync(wokeAt) {
  // Perform a short sync; respect the supplied deadline.
}

const stopListening = window.novaOS.background.onWake(async ({ wokeAt }) => {
  try {
    await doQuickSync(wokeAt);
  } finally {
    await window.novaOS.background.wakeDone();
  }
});
```

The wake does not grant other permissions. For example, posting a notification
still requires `device:notifications`.

### Tier 2 — stay alive after close

Holding the grant is not enough; the app opts in **per session**:

```js
// Requires system:background:live
const { enabled } = await window.novaOS.background.stayAlive();   // → {enabled:true}
await window.novaOS.background.stayAlive(false);                    // opt back out
// v1: window.nova.stayAliveInBackground / (false)
```

Once opted in, closing the window reparents the webview into a hidden host container with all live state (sockets, subscriptions) intact, for the OS-page lifetime — no time limit.

### What the user sees

- Tier 1: no visible window while the background task runs.
- Tier 2: a one-time toast, then a **pinned, non-dismissible notification with a Terminate button** — and a Terminate action so the user can stop it. Reopening from the launcher reattaches the same process and clears the pin; closing again re-backgrounds without a second `stayAlive` call.

### Failure modes

| Cause | Error |
|---|---|
| `stayAlive` without `system:background:live` | `PERMISSION_DENIED`  |
| Ineligible wake (disabled app, revoked grant, unknown id) | honest `false` from the scheduler — nothing reaches your app  |

---

## 8. Push delivery — server-to-app messages

**Goal.** Let your backend wake your app with messages, including while it is closed.

**Permissions.** `push:receive` (System / Medium).

### App side

```js
const p = window.novaOS.push;

const { token, endpoint, subscribed } = await p.register();
// token: 'nps_<32 hex>' (idempotent per install), endpoint: '/api/push/publish'
// Hand `token` to YOUR backend. If subscribed === false (offline), retry.

const off = p.onMessage((message) => {
  // message: { appId, id, title?, body?, data?, sentAt, queued? }
  if (message.queued) drainAfterRelaunch(message.data);
});

await p.unregister(); // revokes the token and drops the queue
```

### Backend side

```bash
curl -X POST https://<os-host>/api/push/publish \
  -H 'content-type: application/json' \
  -d "{\"token\":\"$PUSH_TOKEN\",\"title\":\"New message\",\"body\":\"Ada says hi\",\"data\":{\"conversationId\":\"c-42\"},\"id\":\"msg-7\"}"
```

The endpoint is untrusted by design; possession of the token is the capability.
Its global per-IP rate limit is **100 requests per 15 minutes by default**
(configurable with `RATE_LIMIT_MAX_REQUESTS` and `RATE_LIMIT_WINDOW_MS`); excess
requests receive HTTP `429`. Success is `200 {delivered:true}`; offline is
`202 {delivered:false, reason:'device-offline'}`; an unknown token is
`404 {delivered:false, reason:'unknown-token'}`; malformed fields return `400`
with reasons `invalid-token|invalid-title|invalid-body|invalid-id|invalid-data|data-too-large`.

### Delivery ladder (re-checked on every message)

| App state | What happens |
|---|---|
| Running (window or Tier-2 keep-alive) | `nova:push:message` push — immediate |
| Closed, holds `system:background` | Queued (≤ 8) + Tier-1 wake requested; flushes right after the woken ready handshake |
| Closed, message has title/body | OS displays a notification **attributed to your app** (same sanitizer + your 10/min notification budget) and queues the data |
| Closed, data-only | Queued (≤ 8), delivered after next `nova:ready` with `queued: true` |
| Revoked / disabled / uninstalled | Dropped at the door |

Message caps at the publish endpoint: `title` ≤ 200, `body` ≤ 2000, `data` a
JSON object whose serialized UTF-8 encoding is ≤ 4096 bytes, and `id` ≤ 64 chars.

The server stores up to 64 pending messages per token for seven days in SQLite. The OS acknowledges a message after accepting it into its delivery ladder; until then the server retries it on reconnect and periodically on a live stream. This is at-least-once delivery: a message can be repeated if the acknowledgement is lost. Apps should use their own `id` for deduplication. No per-day publish-volume budget is implemented. The enforced limits are the payload field caps above and the server's global `/api/*` rate limiter.

### What the user sees

Nothing until a message with `title`/`body` lands while the app is closed — then an OS notification in your app's name. The server mailbox is bounded to 64 pending messages per token and seven days; entries beyond those limits expire or are dropped. It is not an unlimited or permanent archive. For must-not-lose data, push a pointer and fetch over your own channel.

---

## 9. App-to-app IPC — providers, callers, broadcasts

**Goal.** Two of your apps (or cooperating third-party apps) exchange data through host-brokered endpoints and broadcasts.

**Permissions.** `apps:communicate` (High) on **both** sides. Declare endpoints and broadcast actions in the manifest before use.

### Provider — `com.example.contacts`

```json
{
  "id": "com.example.contacts",
  "permissions": ["apps:communicate"],
  "ipc": {
    "exports": ["provider:com.example.contacts.lookup"],
    "receives": ["com.example.notes.changed"]
  }
}
```

```js
const stop = await window.nova.ipc.provide(
  'provider:com.example.contacts.lookup',
  async ({ endpoint, sourceAppId, data }) => {
    if (data?.query !== 'Ada') return null;
    return { id: 'contact-1', name: 'Ada' };
  }
);
// stop unregisters.
```

### Caller — any other app holding `apps:communicate`

```js
const response = await window.nova.ipc.call(
  'com.example.contacts',
  'provider:com.example.contacts.lookup',
  { query: 'Ada' }
);
console.log(response.result);   // provider's return value, spread onto the response
```

### Broadcast

```js
const off = await window.nova.ipc.onBroadcast(
  'com.example.notes.changed',
  ({ sourceAppId, data }) => refreshNote(data.noteId)
);
await window.nova.ipc.broadcast('com.example.notes.changed', { noteId: 'note-1' });
// → { delivered: <count of matching live subscribers> }
```

### Rules

- Endpoint names use `service:` or `provider:` followed by lowercase letters, digits, dots, underscores, or hyphens; actions use lowercase letters, digits, dots, underscores, colons, or hyphens.
- Requests time out after **25 seconds**.
- Payloads are limited to the configured IPC payload budget (256 KB by default).
- Rate limit: **20 calls per minute** per app for invokes and broadcasts separately.
- The provider app must be running and have registered the endpoint.
- Sandbox closure cancels in-flight calls: `'An app sandbox closed before the IPC request completed'`.

### What the user sees

Nothing — this is app-to-app plumbing. Treat request and response data as untrusted on both sides; providers return only the minimum needed.

### Failure modes

| Cause | Error |
|---|---|
| Either side lacks the grant | `PERMISSION_DENIED: apps:communicate permission required` |
| Endpoint not in provider's `manifest.ipc.exports` | `NOT_FOUND: Target app does not export this endpoint`  |
| Provider installed but not running | `UNAVAILABLE: Target endpoint is not running`  |
| 21st call in a minute | `RATE_LIMITED: Max 20 app IPC calls per minute` |
| 21st broadcast in a minute | `RATE_LIMITED: Max 20 app broadcasts per minute`  |
| Payload over budget | `PAYLOAD_TOO_LARGE: IPC payload exceeds the 256 KB limit` |
| Provider never replies | `REMOTE_ERROR: Target app did not respond before the IPC timeout` |
| Registering an undeclared endpoint | `PERMISSION_DENIED: Endpoint is not declared in manifest.ipc.exports` |

---

## 10. Share target — receiving shares from other apps

**Goal.** Appear in the OS share sheet and receive shared text, URLs, or files, even while closed.

**Permissions.** `system:share-target` (System / Medium).

### Manifest + code

```json
{
  "shareTarget": { "mimeTypes": ["text/plain", "text/uri-list"] }
}
```

```js
const off = window.novaOS.share.onInbound(async (share) => {
  // share.file contains {id, name, mimeType, size}; use the raw channel to read by id.
  if (share.file) {
    const file = await window.nova.ipc('nova:fs:read', { id: share.file.id });
    importFile(file.data, file.encoding);
  } else {
    importSnippet(share.text ?? share.url);
  }
});
```

MIME patterns accept `type/*` and `*/*` wildcards; ≤ 20 patterns, no duplicates. Outbound side needs no permission: `await nova.share({ title, text, url, fileId })` opens the sheet (≤ 5 sheets/min; provide text, a URL, or a readable `fileId`; `url` must be credential-free HTTP(S)).

### Delivery semantics

- Delivery is **user-mediated**: the other app opens the sheet, the OS lists at most **6 matching targets**, and the user's pick is the consent.
- A live sandbox gets the `nova:share:inbound` push immediately; a closed target has the entry **queued (max 8)** and delivered right after its next launch with `queued: true`. The pick may open your window; the push never starts an app by itself.
- Text is clamped to `title` ≤ 120 / `text` ≤ 4000 chars. Files are limited to 25 MiB and offered only to MIME-matching targets. The OS copies a selected file into the recipient app's private storage and sends its `{id, name, mimeType, size}` descriptor. Read the file by id through the raw `nova:fs:read` channel; the recipient app controls how long it keeps the copy.

### What the user sees

Your app's name (and icon) in the share sheet, listed as "Send to \<Your App\>". After picking, your app opens with the shared content.

---

## 11. Secrets — small encrypted credentials

**Goal.** Store API tokens/passwords encrypted at rest, isolated per app.

**Permissions.** `secrets:store` (Data / Medium).

### Code

```js
const sec = window.novaOS.secrets;

await sec.set('api-token', 'dN0tARealToken');        // → undefined
const token = await sec.get('api-token');             // plaintext | null
const labels = await sec.keys();                    // your key names, sorted
await sec.delete('api-token');
```

Secrets are encrypted at rest and isolated per app.

### Rules

- Budgets: **64 secrets per app, 8 KB (8192 bytes) per value, and 128-character keys**.
- **Secrets are excluded from data export/backup envelopes** — a backup can never carry credentials (Example 17). Encrypt it yourself if you truly need it portable.
- Secrets cannot be read by other apps. Invalid stored data is handled as a missing value.
- If the master key can't persist (locked-down FS), `set` still works but saving fails; handle the error without assuming the secret was persisted.

### Failure modes

| Cause | Error |
|---|---|
| 65th secret | `RATE_LIMITED` — message contains `Max 64`  |
| Value > 8192 UTF-8 bytes | `INVALID_ARGS` — message contains `8192 bytes`  |
| Key empty / 129 chars / untrimmed / control chars | `INVALID_ARGS`  |
| No grant | `PERMISSION_DENIED: secrets:store permission required`  |

By default, secrets are deleted on uninstall. An app may retain them by
declaring `stores.secrets.onUninstall: "keep"`; retained secrets remain scoped
to the signing owner and are not inherited by a differently signed install.
See [`guide.md`](guide.md) §10.

---

## 12. Small surfaces — clipboard, badge, wallpaper, appearance, locale, window

**Goal.** One verified snippet per utility surface. All are complete; none needs a manifest beyond the named permission.

```js
// Clipboard — write auto-granted (clipboard:write), read needs clipboard:read (high)
await window.novaOS.clipboard.writeText('copied');
const text = await window.novaOS.clipboard.readText(); // string | null
// Write with no system clipboard → CLIPBOARD_UNAVAILABLE; a failed read
// falls back to the last value this OS instance wrote. Raw: nova:clipboard:read/write

// Taskbar badge — system:badge; 0–999 or {text} 1–4 chars; 30/min; session-only
await window.novaOS.badge.set(3);
await window.novaOS.badge.set({ text: 'new' });
await window.novaOS.badge.clear();

// Wallpaper — NO permission; two allowlisted settings keys (system:settings exempt)
await window.novaOS.settings.set('wallpaperId', 'stock-teal');        // preset id only
await window.novaOS.settings.set('customWallpaper', dataUrl);         // image URL/data:
await window.nova.wallpaper.set('wallpaperId', 'stock-purple');       // legacy bridge
// Presets: stock-blue|dark|light|green|purple|red|gray|teal. Kiosk policy
// prohibitWallpaperChange → POLICY_BLOCKED. wallpaperId takes a PRESET id,
// Non-image values are rejected with INVALID_ARGS.

// Appearance — get/onChange need no permission; set is allowlisted, 10/min
const look = await window.nova.appearance.get();
const off = await window.nova.appearance.onChange((a) => renderTheme(a.theme));
await window.nova.appearance.set({ theme: 'nord', accentColor: '#5e81ac',
                                   reduceMotion: true });
// Themes: nova-dark|nova-light|nord|dracula|catppuccin|tokyo-night|gruvbox.
// theme is an OS id, NOT a light/dark token — map it, don't assign it raw.

// Locale — no permission by design (same facts a web page gets)
const { locale, region, timeZone, firstDayOfWeek } = await window.novaOS.locale.get();

// Window controls — no permission
await window.novaOS.window.setTitle('My App — Editing');
await window.novaOS.window.resize(1200, 800);
await window.novaOS.window.maximize();    // also close, minimize
const ws = await window.novaOS.window.getState();
// → { id, x, y, width, height, maximized, minimized }
```

Failure modes worth catching: badge over 30/min → `RATE_LIMITED: Max 30 badge updates per minute`; appearance 11th change/min → `RATE_LIMITED: Max 10 appearance updates per minute`; unknown appearance field or theme → `INVALID_ARGS`; wallpaper under `prohibitWallpaperChange` → `POLICY_BLOCKED`.

---

## 13. Registry — typed app configuration

**Goal.** Store typed, user-inspectable configuration in the OS registry and react to changes.

**Permissions.** `registry.read` (Low) for get/stat/list/export/watch; `registry.write` (Medium) for set/remove/import.

### Code

```js
const reg = window.novaOS.registry;

// Your supported home: the DEFAULT write scope every scope-less manifest gets:
// Default HKNU write scope for this app:
await reg.set('HKNU/software/com.example.player/volume', 80, 'REG_DWORD');
await reg.set('HKNU/software/com.example.player/library', { paths: ['/x'] }); // auto REG_JSON
const vol = await reg.get('HKNU/software/com.example.player/volume');         // 80 | undefined

// Your machine-scoped subtree (also writable with plain registry.write):
await reg.set('HKNA/com.example.player/lastPlaylist', { tracks: [1, 7, 9] });
const stat = await reg.stat('HKNA/com.example.player/lastPlaylist'); // { found, type, data }
const listing = await reg.list('HKNA/com.example.player');           // { path, keys, values }

// Watch — prefix-filtered sugar over the nova:reg:changed event
const off = await reg.watch('HKNA/com.example.player', (change) => {
  // change: { path, type, value, appId, source }
});

await reg.remove('HKNA/com.example.player/lastPlaylist');           // non-empty key → recursive:true
```

### Hive rules and quotas

- Writable with plain `registry.write`: your `HKNA/<appId>/**` subtree and your default `HKNU/software/<appId>/` slice. `HKNU` elsewhere needs `registry.system` (Critical); `HKNS` is system-apps-only; `HKNS/security` needs `registry.system` even to read; `HKND` needs Developer Mode.
- A manifest `registryScopes: { write: ['HKNU/software/com.example.notes'] }` (≤ 32 prefixes) unlocks the selected HKNU prefix; declaring the field **replaces** the default scope (even an empty object opts out).
- `HKCU` is an alias for `HKNU`; a bare key path addresses the key's `(default)` value.
- Engine quotas: path depth 16, name length 64, **value size 256 KB**  → `QUOTA_EXCEEDED`.
- Writes are audited with your app id as actor.

### What the user sees

Nothing directly; NovaReg (Developer Mode) shows your `HKNA`/`HKNU/software` subtrees with friendly names.

### Failure modes

`PERMISSION_DENIED` for a missing permission or out-of-scope path; `INVALID_ARGS` (malformed path, e.g. `BOGUS/x` or trailing slash); `SUBTREE_NOT_EMPTY` (deleting a non-empty key without `recursive: true`); `QUOTA_EXCEEDED` (oversized value); `NOT_FOUND`; per-key ACL denials surface as `PERMISSION_DENIED: key ACL denies read|write`.

---

## 14. Default apps and file-open intents

**Goal.** Let the user open files of your declared types with your app, and consume the resulting open intent.

**Permissions.** None — `handles` is a discovery and selection declaration, not a permission. Launching other apps requires `system:app-launch`.

### Manifest

```json
{
  "handles": {
    "extensions": [".webp", ".heic"],
    "mimeTypes": ["image/heic", "image/webp"],
    "protocols": [],
    "roles": []
  }
}
```

All four keys are optional and independent; arrays ≤ 100 strings; `roles` supports exactly `home`. Extensions include the leading dot; matching is case-insensitive; MIME wildcards like `image/*` are supported.

### Receiving a file open intent

When the user opens a matching file through the desktop, **Open with**, or a per-type default, the launch options carry a `fileIntent` and the host grants access to that file only. The handler is checked against your current declaration at launch:

```js
const launchOptions = await window.nova.app.getLaunchOptions();
const intent = launchOptions.fileIntent;
// intent: { action: 'open', file: { id, name, mimeType } }
if (intent?.action === 'open') {
  const file = await nova.ipc('nova:fs:read', { id: intent.file.id });   // file.data
  await nova.ipc('nova:fs:write', { id: intent.file.id, content: 'Updated' });
}
// Or the facade route: const opts = await nova.app.getLaunchOptions();
```

File-intent access is limited to the selected file id; it does not grant directory listing or access to sibling files. Cross-app launches cannot supply a file intent: file access must come from a user-selection flow.

A sandboxed file manager can show the OS chooser itself: `await nova.openWith(fileId)` → `{ cancelled, success, appId, windowId, defaultSaved }`; foreign file ids → `NOT_FOUND`.

### What the user sees

Your app appears in Settings → Default Apps and in **Open with** menus for matching files. If offered, the chooser can save a per-file-type default.

---

## 15. Calendar, contacts, mail — shared provider snippets

**Goal.** One working call per surface. All three read/write the **same shared data** the built-in apps use; this is shared data, not a per-app store.

```js
// Calendar — calendar:read / calendar:write / calendar:delete
const events = await window.novaOS.calendar.list();
await window.novaOS.calendar.save({
  id: 'standup-1', title: 'Standup', date: '2026-07-20',
  color: '#3fb950',   // optional; must be one of the 8 preset colors
});
const removed = await window.novaOS.calendar.remove('standup-1');  // boolean

// Contacts — contacts:read / contacts:write / contacts:delete
const contacts = await window.novaOS.contacts.list();
await window.novaOS.contacts.save({ id: 'c1', name: 'Jane Doe', email: 'jane@example.com' });
await window.novaOS.contacts.remove('c1');   // false when absent

// Mail — mail:read / mail:write / mail:send / mail:delete
// Acts on the host Email app's ONE connected session (account-global).
const acct = await window.nova.mail.account();     // { restored, type, host, user }
const { data } = await window.nova.mail.messages({ folder: 'INBOX', page: 1, limit: 20 });
await window.nova.mail.send({
  to: 'someone@example.com', subject: 'Hello', text: 'Hi there',
  smtpHost: 'smtp.example.com', smtpPort: 587,   // smtpHost is MANDATORY
});
```

Calendar `color` presets (frozen.: `#58a6ff #3fb950 #d29922 #f85149 #bc8cff #ff7b72 #79c0ff #56d364` — any other value silently falls back to `#58a6ff`.

Failure modes: calendar event without title or `YYYY-MM-DD` date → `INVALID_EVENT: Event must have a title and a YYYY-MM-DD date`; contact without a name → `INVALID_CONTACT: Contact must have at least a name`; mail with nothing connected → `UNAVAILABLE: No email account connected — open the Email app and connect an account first`; missing `smtpHost` → `INVALID_ARGS: smtpHost is required — the server has no way to infer it from the connected IMAP/POP3/EWS account (they are frequently different hosts)`; `mail.connect({ssl:false})` → `INVALID_ARGS: Plaintext connections are not supported`.

---

## 16. Nested webview — an in-app browser view

**Goal.** Embed a host-managed browser view (site viewports, OAuth pages, help content).

**Permissions.** Double gate: manifest `"allowNestedWebview": true` **and** a live `sandbox:nested-webview` grant; plus `net:external` (and `net:internal` for private destinations). The opt-in alone exposes the API surface, but every host call still enforces the grant .

### Manifest

```json
{
  "id": "com.example.browser",
  "allowNestedWebview": true,
  "permissions": ["sandbox:nested-webview", "net:external"]
}
```

### Code

```html
<div id="browser-viewport" style="height: 600px"></div>
```

```js
const view = await window.nova.browser.createView({
  container: document.getElementById('browser-viewport'),  // required Element
  url: 'https://example.com',
  pollingInterval: 1000,   // 0 or 250–10000 ms
});

view.addEventListener('url-change', (e) => { address.value = e.detail.url; });
view.addEventListener('title-change', async (e) => {
  document.title = e.detail.title;  // Updates the host document, not the app title bar.
  try {
    await window.novaOS.window.setTitle(e.detail.title);
  } catch (error) {
    status.textContent = `Title update failed: ${error.message}`;
  }
});
view.addEventListener('state-change', (e) => {
  backBtn.disabled = !e.detail.canGoBack;
});
view.addEventListener('navigation-error', (e) => {
  status.textContent = e.detail.errorDescription || 'Navigation failed';
});

await view.navigate('https://example.org/docs');
await view.back();  await view.reload();
await view.destroy();
```

`window.nova.browser` is available only when the manifest opts in. Creating or using a view requires the live `sandbox:nested-webview` grant; navigation also requires the appropriate network permission. Handle `PERMISSION_DENIED` and navigation errors in your UI.

What the user sees: a live page inside your app's content area, bounded to it, with your chrome around it.

---

## 17. Data export / backup / restore — portable envelopes

**Goal.** Move your app's key/value namespace (Example 2 store) between installs and versions.

**Permissions.** `data:export` (Low) for export/import subsets; `data:backup` (Low) for full snapshots.

### Code

```js
const d = window.novaOS.data;

// Subset export (requires data:export)
const { envelope } = await d.export({ prefix: 'recipes.' });
const { envelope: selectedEnvelope } = await d.export({ keys: ['recipes.pancakes'] });
await d.import(envelope);   // MERGE only — never deletes keys it doesn't contain

// Full backup (requires data:backup)
const { envelope: snapshot } = await d.backup();
const result = await d.restore(snapshot, { clearFirst: true });
// → { success: true, restoredKeys: 2, cleared: true, failedKeys: [] }
```

Envelope shape — versioned, checksummed, **pinned to your app id**:

```json
{
  "novaDataEnvelope": 1,
  "format": 1,
  "kind": "backup",
  "appId": "com.example.myapp",
  "capturedAt": "2026-11-04T12:00:00.000Z",
  "storage": { "recipes.pancakes": "1 cup flour, 2 eggs" },
  "counts": { "keys": 1, "bytes": 42 },
  "checksum": "<sha256 hex over key-sorted serialization of storage>"
}
```

Validation rules: kind must match the channel (`restore` wants `backup`, `import` wants `export`) → `INVALID_ARGS`; an envelope whose `appId` isn't you → `POLICY_BLOCKED: envelope belongs to a different app — envelopes only restore into their own app`; checksum mismatch → `INVALID_ARGS: envelope checksum mismatch — the data is corrupt or was modified` (nothing is written); values over the 5 MiB per-value cap are reported per-key in `failedKeys` instead of failing the call. Export requires a selector and caps `keys` at 1000. The OS never stores envelopes for you — persist them via `nova.files.save` or your own export flow.

What the user sees: whatever file flow you build around it. Secrets are never included (Example 11).

---

## 18. Dev workflow — build, install, inspect

Build the project as a `.novaapp` using [`build.md`](build.md). Install that
package through App Manager, launch it, and check the app console for errors.
For trust and release guidance, see [`build.md`](build.md). For
troubleshooting, see [`guide.md`](guide.md) §11.

If a feature fails, check the relevant permission and manifest opt-in, verify
the method and argument shapes in [`api-reference.md`](api-reference.md), and
handle the returned error in the app. Test granted, denied, and revoked
permission states before distributing the package.

## Cross-reference

Manifest fields: [`guide.md`](guide.md) · Building, package trust, and third-party libraries: [`build.md`](build.md) · every channel, facade method, and consolidated rate-limit table: [`api-reference.md`](api-reference.md) §§5–7 · permission catalog and prompt behavior: [`permissions.md`](permissions.md).
