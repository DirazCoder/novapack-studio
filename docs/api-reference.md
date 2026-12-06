# NovaByte OS `.novaapp` API Reference

Complete reference for the app-facing IPC surface of NovaByte OS (NBOSP): every `nova:*` channel, the `window.nova` (v1) facade, the `window.novaOS` (v2) facade, pushed events, rate limits, quotas, error codes, and legacy compatibility.

**Audience:** `.novaapp` developers. Sibling documents: [`guide.md`](guide.md) (app flow and manifest), [`build.md`](build.md) (packaging/signing), [`permissions.md`](permissions.md) (permission catalog, prompts, runtime requests), [`examples.md`](examples.md) (recipes).

---

## 1. How to use this reference

Prefer `window.novaOS` (v2) when it offers the method you need. `window.nova`
(v1) remains supported and includes some v1-only features, such as appearance,
files, overlays, wallpaper, Home, and browser views. Use `nova.ipc(type,
payload)` only for documented channels without a facade method. All three
routes use the same permission checks and limits.

`novaOS.capabilities.has(name)` checks whether an API is available in the
runtime; it does not check the user's permission grant. See
[`permissions.md`](permissions.md) for permissions and consent behavior.

## 2. Calling conventions

Facade methods return promises unless a method's table says otherwise. A
successful call resolves with the method's documented value. On failure, the
promise rejects with an `Error` that has a `code` and `message`. Some
user-mediated APIs resolve with a cancellation result instead of rejecting.

### 2.1 Calling an API

```js
try {
 const value = await window.novaOS.storage.get('greeting');
 console.log(value);
} catch (error) {
 console.error(error.code, error.message);
}
```

Use the facade method documented in §§3–4. A channel call has the form
`nova.ipc('nova:<family>:<action>', payload)`; its payload and result are
listed in §5.

### 2.2 Errors

Common error codes include `PERMISSION_DENIED`, `INVALID_ARGS`, `NOT_FOUND`,
`UNAVAILABLE`, `RATE_LIMITED`, `LIMIT_REACHED`, and `TIMEOUT`. Exact errors are
listed with the relevant API in §§3–5 and summarized in §8.

### 2.3 Ready state

The OS initializes the app bridge before the entry page's scripts run. Read
the launch snapshot with `novaOS.ready.get()` (v2) or `nova.app.getInfo()` (v1):

```js
const info = await window.novaOS.ready.get();
console.log(info.appId, info.permissions, info.osVersion);
```

The snapshot is not a promise that every declared permission is currently
granted. Check the result of a runtime permission request before using a
protected feature. Queued alarm, share, and push events may be delivered
after the ready state is available.

### 2.4 Timeouts

Ordinary requests have a default timeout of about 60 seconds. Interactive
operations can take longer while the user responds. Network requests time out
after 15 seconds; WebSocket connections have a 10-second open timeout; and
app-to-app calls wait up to 25 seconds for a response. Handle timeouts as
normal failures and let the user retry where appropriate.

### 2.5 Payload limits

App-to-app IPC payloads are limited to 256 KiB by default. Network request
bodies and app storage have separate limits; see §7 and the relevant API
entries. Over-limit requests reject with an error such as `PAYLOAD_TOO_LARGE`
or `STORAGE_FULL`.

### 2.6 Permission denials

A call that needs a missing or revoked permission rejects with
`PERMISSION_DENIED`. Other checks may also reject the call—for example, a
file may be outside the app's allowed scope or a network destination may
require a different permission. Check the permission description and the
specific API entry for additional gates.

### 2.7 App globals

| Global | Purpose |
|---|---|
| `window.novaOS` | Current v2 facade. |
| `window.nova` | Supported v1 facade and v1-only APIs. |
| `fetch`, `XMLHttpRequest`, `WebSocket` | Network APIs mediated by the OS and subject to network permissions. |

Use documented APIs; private bridge globals and implementation details are
not app contracts.

### 2.8 Facade values versus raw IPC responses

Facade methods that call an IPC channel without projecting its result resolve
with that channel's complete response object, including `success`, exactly as
listed in §5. The methods below are the exceptions: their facade result is
transformed or locally produced. This distinction applies to both v1 and v2;
the raw channel contract remains unchanged.

For the shorthand below, `JsonValue` means `string | number | boolean | null |
JsonValue[] | {[key:string]:JsonValue}`, `JsonObject` means
`{[key:string]:JsonValue}`, and `DataEnvelope` means
`{novaDataEnvelope:1,format:1,kind:'backup'|'export',appId:string,capturedAt:string,storage:{[key:string]:JsonValue},counts:{keys:number,bytes:number},checksum:string}`.

| Facade method | Facade result (raw channel result is still in §5) |
|---|---|
| `novaOS.capabilities.has(name)` | Local `boolean`; no IPC response. |
| `nova.ipc.provide(endpoint,handler)` | Promise resolving to `off: () => Promise<{success:boolean}>`; calling it unregisters the endpoint. |
| `nova.ipc.onBroadcast(action,cb)` | Promise resolving to `off: () => Promise<{success:boolean,action:string}>`; calling it unsubscribes when the last listener is removed. |
| `nova.app.getLaunchOptions()` | `JsonObject`, a deep JSON clone of the launch-options object; local, no IPC response. |
| `nova.app.onLaunch(cb)`, `nova.app.onStateChange(cb)`, `nova.overlay.onEvent(cb)` | `off: () => void`; callbacks receive respectively `{options:JsonObject,reason:'launch'}`, `{visible:boolean,focused:boolean}`, and `{overlayId:string,type:'click'\|'input'\|'change'\|'submit'\|'keydown',action:string|null,field:string|null,value?:string,checked?:boolean,key?:string}`. |
| `nova.appearance.onChange(cb)` | Promise resolving to `off: () => void`; callback receives the raw response's `appearance` value. |
| `nova.onEvent(name, cb)` | First listener resolves the raw `{success:boolean,subscribed:string}` subscription response; subsequent listeners resolve `{success:true,subscribed:string}` without an IPC call. It does not return an `off` function. |
| `nova.onBackgroundWake(cb)` | `undefined`; callback receives `{wokeAt:string,deadlineMs:number}`. |
| `nova.websocket(url, protocols?)`, `novaOS.net.websocket(url, protocols?)` | Socket handle `{wsId:string,readyState:number,onMessage:(cb)=>void,onError:(cb)=>void,onClose:(cb)=>void,send:(data:JsonValue)=>Promise<{success:true}>,close:(code?:number,reason?:string)=>Promise<{success:true}>}`. |
| `nova.getUserMedia(constraints)`, `novaOS.media.getUserMedia(constraints)` | Browser `MediaStream`, not an IPC response. |
| `nova.browser.createView(options)` | `NovaBrowserView` instance; `nova.browser.download(options)` returns `{success:true}` or `{success:false,cancelled:true}`. |
| `novaOS.storage.get(key)` | `JsonValue` directly, or `null` if absent. |
| `novaOS.storage.set(key,value)`, `novaOS.storage.remove(key)`, `novaOS.storage.clear()` | `undefined`; the raw `{success:boolean}` is not returned. |
| `novaOS.storage.keys()` | `string[]`, from raw `keys`; malformed/missing values normalize to `[]`. |
| `novaOS.storage.usage()` | `{usage:number,budget:number}`; each non-finite or missing host value normalizes to `0`. |
| `novaOS.fs.watch(path,cb)` | `{watcherId:string,path:string,unwatch:()=>Promise<void>}`; `fs.unwatch` resolves `undefined`. Other `fs` methods return the complete raw channel result. |
| `novaOS.media.checkCamera()`, `novaOS.media.checkMicrophone()` | `true` after the corresponding permission check succeeds. `media.query()` retains the raw response. |
| `novaOS.clipboard.readText()` | Text string or `null`, extracted from raw `text`; `writeText()` resolves `undefined`. |
| `novaOS.notifications.cancelAll()`, `novaOS.notifications.clear()` | `undefined`; other notification methods retain raw responses. |
| `novaOS.window.close/minimize/maximize/setTitle/resize()` | `undefined`; `window.getState()` returns `{id:string,x:number,y:number,width:number,height:number,maximized:boolean,minimized:boolean}`. |
| `novaOS.locale.get()` | `{locale:string,region:string|null,timeZone:string|null,firstDayOfWeek:'monday'\|'sunday'}` with normalized defaults. |
| `novaOS.badge.set/clear()` | `undefined`. |
| `novaOS.secrets.set/delete()` | `undefined`; `get()` returns `string|null`; `keys()` returns `string[]` (malformed/missing values normalize to `[]`). |
| `novaOS.share.onInbound(cb)`, `novaOS.alarms.onAlarm(cb)`, `novaOS.push.onMessage(cb)`, `novaOS.background.onWake(cb)` | `off: () => void`. |
| `novaOS.alarms.getAll()` | Alarm record array `{name:string,when:number|null,periodMinutes:number|null,scheduledTime:number}[]`; malformed or missing host arrays normalize to `[]`. `alarms.clear()` resolves `undefined`. |
| `novaOS.push.register()` | Raw registration result object (or `{}` only if the IPC result is falsy); `unregister()` resolves `undefined`. |
| `novaOS.settings.get(key)` | `JsonValue` directly, or `undefined` if absent; `set()` resolves `undefined`. |
| `novaOS.ready.get()` | `{appId:string|null,permissions:string[],optionalPermissions:string[],osVersion:string|null,securityPatch:string|null,username:string|null}`. |
| `novaOS.events.on(name,cb)`, `novaOS.registry.watch(path,cb)` | Promise resolving to `off: () => Promise<void>`. `events.subscribe()` retains the raw response; `events.unsubscribe()` resolves `undefined`. |
| `novaOS.geolocation.getCurrentPosition(options?)` | `{coords:{latitude:number,longitude:number,altitude:number|null,accuracy:number,altitudeAccuracy:number|null,heading:number|null,speed:number|null},timestamp:number}`. |
| `novaOS.calendar.list()`, `novaOS.contacts.list()` | Event array `{id:string,title:string,date:string,timeStart:string,timeEnd:string,desc:string,color:string}[]` and contact array `{id:string,name:string,email:string,phone:string,notes:string}[]`; malformed or missing host arrays normalize to `[]`. |
| `novaOS.calendar.save(event)`, `novaOS.contacts.save(contact)` | The saved event/contact record directly, extracted from raw `event`/`contact`. |
| `novaOS.calendar.remove(id)`, `novaOS.contacts.remove(id)` | Boolean `removed`, extracted from the raw response. |
| `novaOS.background.stayAlive(enabled?)` | `{enabled:boolean}`. `wakeDone()` resolves `undefined`. |
| `novaOS.permissions.request(permission,reason?)` | Boolean `granted`; `checkRateLimited()` retains the raw response. |
| `novaOS.registry.get(path)` | `JsonValue` directly, or `undefined` if absent; `stat/list/set/remove/export/import` retain the raw response. |

Methods not listed in this table are raw-response passthroughs. A method that
returns a callback handle or local value without calling IPC is explicitly
identified above; raw response schemas and callback payloads are documented in
the relevant facade entry or §5–§6.

### Payload keys and extra-key behavior

The payload shown for a `nova.ipc(channel, payload)` call is the complete
top-level payload object. Paths such as `payload.options.timeout` identify
nested fields explicitly; a facade argument name does not imply a same-named
wrapper in the raw payload. The `Payload` column in §5 lists the keys the
handler reads. For all channels and facade methods in §§3–5, unlisted
top-level keys are ignored by the handler and are not forwarded, unless a
specific exception below says otherwise. Unknown keys are not automatically
rejected with `INVALID_ARGS`; that error is emitted only under the validation
conditions stated for the method/channel. Nested objects can have stricter
rules than their containing payload.

An optional property omitted by the caller is `undefined` at the handler;
the stated default or fallback applies only where the contract names one.
Numbers are JavaScript `number` values, strings are UTF-16 JavaScript strings
unless a limit explicitly says UTF-8 bytes, and time values use the unit
explicitly named (epoch milliseconds where stated). A clamp, coercion,
ignored value, or validation error is listed per field in §5; there is no
implicit range or unit conversion.

| Method/channel | Exact payload mapping and key behavior |
|---|---|
| `novaOS.geolocation.getCurrentPosition(options)` / `nova:device:geolocation` | The facade sends `{options: options || {}}`; the raw handler reads only top-level `payload.options`, then reads `timeout`, `enableHighAccuracy`, and `maximumAge` inside it. Top-level `{timeout: ...}` is not an alias and is ignored. On Linux, `options` must be a non-array object; `timeout` if present must be a finite non-negative JavaScript `number` in milliseconds (omitted defaults to 30000 ms, fractions round up, maximum 30000 ms, zero returns `TIMEOUT` with `Geolocation request timed out`), and `enableHighAccuracy` if present must be a boolean. `maximumAge` is an optional number in milliseconds, but Linux accepts it without validation and does not apply it; unknown option keys are also ignored. Non-Linux passes the nested options object unchanged to the browser provider, which applies supported PositionOptions and owns its validation/defaults. |
| `nova.appearance.set(appearance)` / `nova:appearance:set` | The facade sends an object with nested `appearance`; the raw handler reads `payload.appearance` only. `appearance` must be a non-empty object. Its optional fields are `theme:string` (one of the seven documented theme ids), `accentColor:string|null` (`#rrggbb` or null), and `highContrast`, `reduceMotion`, `transparentSurfaces:boolean`; omitted fields are unchanged. Unknown keys inside `appearance` return `INVALID_ARGS`; extra keys beside `appearance` are ignored. |
| `nova.calendar.save(event)` / `nova:calendar:write` | The facade sends top-level `{event: object}`; only `payload.event` is read. Required `title:string` must remain non-empty after trimming; required `date:string` must match `YYYY-MM-DD` (the handler checks this shape, not calendar validity). Optional `id:string` is used only when non-empty, otherwise an id is generated; `timeStart`, `timeEnd`, and `desc` accept strings and otherwise default to `''`; `color:string` is retained only from the documented color list, otherwise defaults to `#58a6ff`. No field is length-clamped. Unknown event keys are stripped; extra keys beside `event` are ignored. |
| `nova.contacts.save(contact)` / `nova:contacts:write` | The facade sends top-level `{contact: object}`; only `payload.contact` is read. Required `name:string` must remain non-empty after trimming. Optional `id:string` is used only when non-empty, otherwise an id is generated; `email`, `phone`, and `notes` accept strings and otherwise default to `''`. No field is length-clamped. Unknown contact keys are stripped; extra keys beside `contact` are ignored. |
| `nova.admin.auditQuery(filters)` / `nova:admin:audit` | The facade sends the filter object itself as the raw payload; there is no `filters` wrapper. The handler forwards only `userId`, `action`, `resource`, `ipAddress`, `success`, `startDate`, `endDate`, `level`, `limit`, and `offset` as query parameters, stringifying non-null values. Other keys are ignored. |
| `nova.admin.systemSet(settings)` / `novaOS.admin.systemSet(settings)` / `nova:admin:system` | The set facade sends `{action:'set',settings}`; the handler reads `payload.settings` and forwards that nested object as the backend request body. The get facade sends `{action:'get'}`. Other top-level keys are ignored. The backend, not this IPC handler, validates setting names and values. |
| `nova.apps.install(pkg)` / `nova:app:install` | The facade sends `{package: object}`; the raw handler reads `payload.package`. Extra keys beside `package` are ignored. The package itself must be a non-null object. `manifest.id`, `manifest.name`, and `manifest.version` must be truthy (the IPC handler does not require specific JS types); `manifest.entry` and `files[manifest.entry]` must be strings. Every own `files` value is scanned and must be a string. `integrity` must be truthy and pass verification; trust/signature validation is also required. Extra package-level keys are ignored; extra manifest keys are spread into the registered app record; all file-map entries are retained subject to scanning and verification. See §5.9 for errors. |
| `nova.apps.openDefaultAppsSettings(category)` / `nova:app:openDefaultAppsSettings` | The facade sends `{category: category || null}`; the handler reads top-level `payload.category` only when it is a string. There is no `options` wrapper. An unrecognized category is passed only as a Settings UI highlight hint and ignored there, not rejected; other keys are ignored. |
| `nova.mail.connect(account)` / `nova:mail:session` | The facade sends `{action:'connect',account: account || {}}`; account fields are nested under `payload.account`. The handler consumes `type`, `host`, `user`, `pass`, `port`, and `ssl`; other account and top-level keys are ignored. Required credentials must be truthy and are stringified before forwarding; `port` is forwarded unchanged; omitted `ssl` defaults to `true`, and a falsy supplied `ssl` returns `INVALID_ARGS`. |
| `nova.mail.send(msg)` / `nova:mail:send` | The facade sends `msg || {}` directly as the raw payload; `to`, `cc`, `bcc`, `subject`, `text`, `html`, `smtpHost`, and `smtpPort` are top-level, not nested under `msg`. The handler forwards only those fields (mapping `smtpHost` to backend `host` and `smtpPort` to `port`); other keys are ignored. |
| `nova.share(data)` / `novaOS.app.share(data)` / `nova:share` | The facade sends the data object itself as the payload; `text`, `url`, `fileId`, and `title` are top-level, not nested under `data`. `text` defaults to `''`; `title` defaults to the app name (or `Share`) and is truncated to 120 characters. The handler retains only these share fields; extra keys are dropped. |
| `novaOS.media.query(options)` / `nova:media:query` | The facade passes `options || {}` as the raw payload; `type`, `offset`, and `limit` are top-level, not nested under `options`. Other keys are ignored. |
| `novaOS.dialog.pickOpen(options)` / `novaOS.dialog.pickSave(options)` | The facade shallow-copies the options object, removes only `style`, and sends the remaining keys at the payload top level. `style:'system'` selects `nova:dialog:*`; every other style selects `nova:sysdialog:*`. The selected handler consumes its documented fields; unknown keys are ignored. The `partition` option has no effect. |
| `nova.data.restore(envelope, options)` / `novaOS.data.restore(envelope, options)` / `nova:data:restore` | The facade sends top-level `{envelope, ...options}` (the options copy can override the `envelope` key); `clearFirst` is top-level. There is no nested `options` property. Other keys are ignored. |
| `nova:nested-webview` | The request is a flat action payload; only action-specific fields listed in §5.29 are read. The `partition` element attribute is copied into the create request but the host does not apply or forward it. Attempts to set/remove `partition` after creation return `PERMISSION_DENIED`. Unknown action-specific keys are ignored unless that action validates an allowlist (for example, unsupported appearance keys return `INVALID_ARGS`; nested-view command names are allowlisted). |
| `nova.ipc.call` / `nova:ipc:invoke`, `nova.ipc.broadcast` / `nova:ipc:broadcast` | `data` is a top-level payload field whose JSON value is delivered to the provider/subscribers after the documented serialization and byte-budget checks. Object keys inside `data` are user data and are preserved; other top-level payload keys are ignored. |
| `novaOS.settings.set(key,value)` / `nova:settings:set`, `nova.wallpaper.set(key,value)` / `nova:wallpaper:set` | `key` and `value` are top-level payload fields; `value` is passed to the settings service as the setting value. The handler does not forward unrelated payload keys. Wallpaper values have the per-key type checks and policy behavior in §5.18. |
| `novaOS.registry.set(path,value,type)` / `nova:reg:set`, `novaOS.registry.import(path,data)` / `nova:reg:import` | `value` and `data` are top-level JSON values, not wrapper objects; their nested JSON keys are registry data and are preserved subject to the registry schema/depth/size/ACL checks. Other payload keys are ignored. |
| `novaOS.push.register()` / `nova:push:register` | The facade sends `{}`. The raw handler does not read any payload fields; caller-supplied keys, including `token`, are ignored. A valid existing token is reused from host-owned state; otherwise the host generates one. |

These mappings do not change the field-level validation in §5. In particular,
`maximumAge` is known to browsers but unapplied by the Linux geolocation
provider; `category` is a non-validating Settings UI hint; nested webview
`partition` is ignored; and the `appearance` object rejects unsupported
properties rather than silently dropping them.

### 2.9 Choosing between overlapping APIs

| Need | Prefer | Choose the alternative when |
|---|---|---|
| Structured app values | `novaOS.storage` | Use `novaOS.fs.appdata` for files, directories, or binary content; `novaOS.registry` when you specifically need typed hierarchical values under Registry scope/ACL rules; `novaOS.secrets` for small sensitive strings. Secrets are encrypted at rest when persisted, excluded from export/backup, and limited to 64 keys and 8 KiB per value. The raw `nova:secrets:set` response can report `persisted:false` (session-only); the v2 facade resolves `undefined`, so use the raw channel if the persistence result matters. |
| Let the user choose a file | `novaOS.dialog.pickOpen/pickSave` | `nova.files.open/save` are the v1 scoped-picker APIs and retain their legacy return shapes. `nova:download` is for bytes the app already has: it decodes `base64Data` and writes it through a save dialog; it is not a file picker. |
| Show a notification | `novaOS.notifications.show` for a simple one-off | Use `notifications.post` when the app needs a declared channel, tag-based in-place updates, actions, or progress. A post needs an existing channel: declare it in the manifest or await `createChannel` first. Recreating a channel returns `created:false`; its name/description can update, but its importance stays as originally created. |
| Change appearance | `nova.appearance.set` for the public appearance subset | `novaOS.settings.set` is for its writable settings allowlist and normally requires `system:settings`. Wallpaper-only `nova.wallpaper.set` is a v1 alias; it has no permission gate, but system policy can still reject it. |
| Run work later or after close | `novaOS.alarms` for scheduled moments delivered to a live app | Alarms do not start a closed app. Use `novaOS.background.onWake` / `wakeDone()` or an NXF background unit for scheduler-started work; `stayAlive()` only keeps the current live session after close and needs `system:background:live`; `system:autostart` is user-controlled in App Manager. NXF `units` declare entry points and per-unit permission ceilings; they do not themselves schedule or keep a process alive. |
| List OS accounts | Raw `nova:admin:users` with `action:'accounts.list'` | `nova.admin.usersList()` is the legacy active-session list, not an account list. The account action requires `admin:users`, machine admin mode, and an admin-role session, and returns account records under `data.users`. |

### 2.10 Ordering, teardown, and visible UI effects

Respect these ordering and lifecycle boundaries:

- Register `alarms.onAlarm`, `share.onInbound`, and `push.onMessage`
  synchronously during startup, before awaiting unrelated initialization.
  The host sends the `nova:ready` response and then flushes queued events;
  listeners installed after an `await` can miss that flush.
- A provider must finish `nova.ipc.provide(endpoint, handler)` registration
  before another app calls that endpoint. Do not treat IPC requests as a
  durable queue for a provider that is not running.
- Create a notification channel before posting to it, unless the channel is
  already declared in the manifest. Await channel creation before the first
  post.
- Repeated `push.register()` calls reuse the install's stable token. Push
  delivery is at-least-once; deduplicate messages by their `id`.
- If either the source or target sandbox closes before an app-to-app IPC call
  completes, it rejects with `REMOTE_ERROR` (`An app sandbox closed before
  the IPC request completed`). Teardown also closes the sandbox's sockets and
  discards its picked-file grants. A picked-file `id` is not a durable token:
  reopen or re-pick after relaunch. Do not assume a fetch result will be
  delivered after teardown or that a request already sent to a server was
  rolled back.

OS-facing methods are best-effort: a missing window-manager/window state can
leave the host UI unchanged even when a window-control call resolves
successfully. `window.setTitle()` changes the OS title bar, not
`document.title`; a frameless window has no title bar to show it. `resize()`
changes the host window and unmaximizes it. `minimize()`, `maximize()`, and
`close()` operate on the OS window; close normally destroys the sandbox, but
the current session remains alive only after both a `system:background:live`
grant and a prior `stayAlive()` opt-in. `badge.set()` updates the taskbar
badge for a live app and is cleared when its sandbox is destroyed.
`wallpaper.set()` can be blocked by the `prohibitWallpaperChange` system
policy. `app.share()` explicitly opens the OS share sheet and resolves with
the user's selected action or a cancellation result. None of these methods
changes a browser page's own title or geometry.

---

## 3. `window.nova` v1 facade — method reference

`window.nova` is the supported v1 facade. `window.novaOS` is the newer v2
facade; use v2 when it provides the feature you need. Both expose documented
methods that return promises unless a method is specifically described
otherwise. The return-value and error details below apply to the documented
facades and channels.
Features without a v1 equivalent are marked in their sections.

### 3.0 Quick index

| Key | Members | Section |
|---|---|---|
| `ipc` | `ipc`, `provide`, `call`, `broadcast`, `onBroadcast` | §3.1 |
| `files` | `open`, `save` | §3.4 |
| `share` | `share(data)` | §5.8 |
| `data` | `export`, `import`, `backup`, `restore` | §3.14 |
| `appearance` | `get`, `set`, `onChange` | §3.15 |
| `contextMenu` | `show`, `hide` | §3.16 |
| `overlay` | `show`, `hide`, `onEvent` | §3.16 |
| `app` | `getInfo`, `launch`, `getLaunchOptions`, `onLaunch`, `onStateChange` | §3.2 |
| `home` | `openDefaultAppsSettings`, `apps.list`, `apps.launch` | §3.17 |
| `wallpaper` | `set` | §3.18 |
| `vpn` | `registerProvider`, `removeProvider`, `getStatus` | §3.6 |
| `calendar` | `list`, `save`, `remove` | §3.19 |
| `contacts` | `list`, `save`, `remove` | §3.19 |
| `apps` | `list`, `launch`, `install`, `uninstall`, `openDefaultAppsSettings` | §3.20 |
| `admin` | `auditQuery`, `systemGet`, `systemSet`, `usersList`, `usersRevoke`, `appsList` | §3.21 |
| `mail` | 14 methods (§3.22) | §3.22 |
| `browser` | `createView`, `download` | §3.23 |
| `requestPermission` | function | §3.10 |
| `openUrl` | function | §3.6 |
| `openWith` | function | §5.8 |
| `onEvent` | function | §3.11 |
| `onBackgroundWake` | function | §3.12 |
| `backgroundWakeDone` | function | §3.12 |
| `stayAliveInBackground` | function | §3.12 |
| `websocket` | function | §3.6 |
| `getUserMedia` | function | §3.13 |

`nova.vpn.registerProvider(config)` stores a restricted WireGuard profile for the calling app; only the user can activate it from Settings → VPN. See [`permissions.md`](permissions.md#vpnprovider--risk-critical--category-network) for the `vpn:provider` consent and limits.

### 3.1 Core / raw bridge

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.ipc(type, payload)` | Raw channel call; timeout 60 s (10 min for interactive channels) | `UNKNOWN_API` for unregistered types; TypeError on timeout |
| `nova.ipc.provide(endpoint, handler)` | Register a `service:`/`provider:` endpoint; resolves `off` | Rejects TypeError (handler not fn / already registered); `PERMISSION_DENIED` (no `apps:communicate` or undeclared endpoint), `ALREADY_REGISTERED`; endpoint must be declared in `manifest.ipc.exports` |
| `nova.ipc.call(targetAppId, endpoint, data)` | Call another app's endpoint; resolves with the provider's object fields at the response top level and the original provider value in `response.result` (never nested as `response.result.result`); primitive and `null` values are in `response.result` | `RATE_LIMITED` 20/min; `PAYLOAD_TOO_LARGE` > 256 KB; `NOT_FOUND`, `UNAVAILABLE`, `REMOTE_ERROR`/timeout (§5) |
| `nova.ipc.broadcast(action, data)` | Fire-and-deliver to subscribed apps; resolves `{delivered}` | `RATE_LIMITED` `Max 20 app broadcasts per minute`; action must match `^[a-z0-9][a-z0-9._:-]{0,127}$` |
| `nova.ipc.onBroadcast(action, callback)` | Register broadcast listener; resolves `off`; last `off` unsubscribes | Rejects TypeError (callback not fn); action must be declared in `manifest.ipc.receives` else `PERMISSION_DENIED` |

### 3.2 App info / lifecycle

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.app.getInfo` | Raw `nova:ready` response: `{success:boolean,appId:string|null,permissions:string[],optionalPermissions:string[],osVersion:string|null,securityPatch:string|null,username:string|null}` (username is null unless system app) | none |
| `nova.app.launch(appId, options)` | Cross-app launch; resolves `{success:boolean,windowId:string|null}` | `system:app-launch` OR `system:apps`; **30/min**; `fileIntent`/`fileId`/`folderId` stripped from options (§5) |
| `nova.app.getLaunchOptions` | Deep JSON clone of `window.__NOVA_APP_OPTIONS__` | never rejects except JSON clone errors |
| `nova.app.onLaunch(cb)` | Registers launch listener; fires `cb({options, reason:'launch'})` on next microtask; returns `off` | **throws** TypeError if cb not fn |
| `nova.app.onStateChange(cb)` | `{visible:boolean,focused:boolean}` immediately + on `visibilitychange`/`focus`/`blur`; returns `off` | **throws** TypeError if cb not fn |

### 3.3 Storage / key-value

**No v1 surface.** Use `novaOS.storage.*` (§4.2).

### 3.4 Filesystem

**No general v1 filesystem surface:** v1 exposes only the file open/save pickers. It has no filesystem read, write, list, stat, watch, rename, move, mkdir, or media-query methods.

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.files.open(options)` | Open a user-selected file (VFS or host path); resolves `{cancelled:false, file:{id,name,content,mimeType,size,path,encoding?}}`; cancel resolves `{cancelled:true}`; picked id gets scoped access | **Interactive (10-min timeout)**; `accept` ≤ 20 entries or ≤ 512-char string; content ≤ **10 MB**; VFS picks must be text; host-path binary content is base64 with `encoding:'base64'`; errors `INVALID_ARGS`, `UNSUPPORTED_TYPE`, `FILE_TOO_LARGE`, `PICKER_ERROR` (§5) |
| `nova.files.save(options)` | Save content to a user-chosen destination; resolves `{cancelled:false, file}` or `{cancelled:true}`; updates an existing file or creates one | **Interactive**; `content` must be a string ≤ 10 MB; errors `INVALID_ARGS`, `PICKER_ERROR`, `UNAVAILABLE` (§5) |

Scoped media reads, watch, rename, move, mkdir, and media queries are v2/raw only (§4.3, §4.4, §5).

### 3.5 Dialogs

**No standalone v1 dialog methods** — the OS-styled pickers are `novaOS.dialog.pickOpen/pickSave` (§4.9); v1 `nova.files.*` uses the scoped variants. Raw channels `nova:dialog:open|save` and `nova:sysdialog:open|save` are documented in §5.

### 3.6 Networking

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.openUrl(url)` | Open a credential-free HTTP(S) URL in the OS default browser; resolves `{success:true,windowId:string}` | No permission (consent = browser window); `INVALID_ARGS` for non-http(s) or credentialed URLs; `UNAVAILABLE` (§5) |
| `nova.websocket(url, protocols)` | Open a host-owned socket; resolves a handle `{wsId, readyState, onMessage(cb), onError(cb), onClose(cb), send(data), close(code, reason)}` | `net:websocket` (+ `net:internal` for private/first-party hosts); ws/wss only, no embedded credentials (`INVALID_ARGS` for invalid URL/protocol); 4 sockets/app, 1 MiB frames, 30 sends/s/app, 10 s open timeout. Incoming frame checks occur after Chromium delivers the frame. |
| `nova.vpn.registerProvider(config)` | Register this app's restricted WireGuard profile. | `vpn:provider`; config ≤16 KiB; only one active provider; IPv4 app-proxy traffic |
| `nova.vpn.removeProvider()` | Remove this app's registered profile. | `vpn:provider` |
| `nova.vpn.getStatus()` | `{registered:boolean, active:boolean}` for this app's profile. | `vpn:provider` |
| `fetch` / `XMLHttpRequest` / `WebSocket` / `navigator.sendBeacon` | Network APIs are mediated by OS permissions and checked per destination. Requests to the app's own hosted content may use native fetch. | `net:internal` or `net:external` as appropriate; 15-second fetch timeout; 8 MiB response limit; 16 MiB default request-body limit; synchronous XHR is unsupported |

Network requests support GET, POST, PUT, PATCH, DELETE, HEAD, and OPTIONS. Synchronous XHR is rejected. `sendBeacon` reports whether the request was queued, not whether the server received it.

For a connection-refused request, Chromium `fetch` rejects with `{name:"TypeError",message:"Failed to fetch"}`. A refused `WebSocket` emits an `error` event whose constructor is `Event`, with `message:null` and `readyState:3`, then a `close` event `{code:1006,reason:"",wasClean:false,readyState:3}`. These are Chromium-native outcomes, not NovaByte error codes.

### 3.7 Notifications

**No v1 surface.** Use `novaOS.notifications.*` (§4.6) or the documented channels in §5.17.

### 3.8 Clipboard

**No v1 surface.** Use `novaOS.clipboard.readText/writeText` (§4.5).

### 3.9 Window controls

**No v1 surface.** Use `novaOS.window.*` (§4.8). (`nova.app.launch` is the only window-adjacent v1 call.)

### 3.10 Permissions

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.requestPermission(permission, reason?)` | Shows the OS permission dialog; resolves raw `{granted:boolean}` | Prompt rate limit: **3 per 60 s burst**, cooldown 5 s → 15 min backoff (§7); permanent by default (`permanent !== false`) |

### 3.11 Events (OS → app)

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.onEvent(eventName, callback)` | Stacks listeners per name over **one** host subscription; the returned Promise resolves `{success, subscribed}` for 2nd+ listeners (no host call) | Returns a **Promise that can reject unhandled** if the host refuses (`PERMISSION_DENIED`, `INVALID_ARGS` not-in-allowlist, `ALREADY_SUBSCRIBED` from another surface); no `off` — use `novaOS.events.on` if you need teardown |

Subscribable names and their gates: see §6.2 and §5 (events row).

### 3.12 Background wake / stay-alive

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.onBackgroundWake(callback)` | Registers a Tier-1 wake handler; receives `{wokeAt, deadlineMs}`; **returns `undefined`** (no Promise, no `off`, no callback validation) | fires only in scheduler-started sandboxes; 10 s deadline then teardown |
| `nova.backgroundWakeDone` | Signal early wake completion; resolves raw `{success:boolean}` | no permission (scheduler pre-verified `system:background`) |
| `nova.stayAliveInBackground(enabled?)` | Tier-2 opt-in for this session (`enabled !== false`, default true); resolves raw `{success:boolean,enabled:boolean}` | `system:background:live`; session-only, never persisted — re-opt-in every launch |

### 3.13 getUserMedia (camera / microphone)

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.getUserMedia(constraints)` | App-level grant check first, then the **real** `navigator.mediaDevices.getUserMedia(constraints)` in the guest document; resolves a `MediaStream` | Rejects `TypeError` with message `getUserMedia requires at least one of video/audio in constraints` if neither video nor audio is requested; rejects `PERMISSION_DENIED` if the needed device grant is missing; after the app-level grant, Chromium `DOMException` name/message from the real media request are forwarded unchanged; the browser-level `permissionrequest` gate runs separately (media branch = camera OR microphone, ANY-of) |

The permission check is separate from the media stream, which is returned directly to the app.

The native `navigator.mediaDevices.getUserMedia` rejects empty constraints with `{name:"TypeError",message:"Failed to execute 'getUserMedia' on 'MediaDevices': At least one of audio and video must be requested",code:null}`. When no camera device is available, `{video:true}` rejects with `{name:"NotFoundError",message:"Requested device not found",code:8}`. These native messages are distinct from the facade's synchronous input validation above; device availability can change the camera-request result.

### 3.14 Data portability

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.data.export(options)` | Raw `{success:boolean,envelope:DataEnvelope}` — checksummed export envelope for `{keys:string[]}` (≤ 1000) or `{prefix:string}` | `data:export`; `INVALID_ARGS` if no selector |
| `nova.data.import(envelope)` | Raw `{success:boolean,importedKeys:number,failedKeys:{key:string,reason:string}[]}` — merges keys and never deletes absent keys | `data:export`; `POLICY_BLOCKED` for another app's envelope; `INVALID_ARGS` on checksum/kind mismatch |
| `nova.data.backup` | `{success, envelope}` — full own-namespace snapshot | `data:backup` |
| `nova.data.restore(envelope, options?)` | Raw `{success:boolean,restoredKeys:number,cleared:boolean,failedKeys:{key:string,reason:string}[]}`; `options.clearFirst === true` wipes own namespace first | `data:backup`; per-key over-cap failures are listed in `failedKeys` |

Envelope shape: `DataEnvelope` as defined in §2.8. `counts.bytes` is the UTF-8 byte count of the serialized keys and values; `checksum` is a SHA-256 hex digest over the key-sorted serialized storage entries. Envelopes can only be imported by the app that created them.

### 3.15 Appearance

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.appearance.get` | `{theme:string,accentColor:string|null,highContrast:boolean,reduceMotion:boolean,transparentSurfaces:boolean}` | no permission |
| `nova.appearance.set(appearance)` | Set allowlisted fields | **10/min**; `INVALID_ARGS` (bad field/value); `POLICY_BLOCKED` |
| `nova.appearance.onChange(cb)` | Registers change listener; fires immediately with current appearance; resolves `off`; last `off` → `nova:appearance:unsubscribe` | Rejects TypeError (not fn / already subscribed); one subscription per sandbox (`ALREADY_SUBSCRIBED` at host) |

### 3.16 Context menu / overlay (host-rendered UI)

Both require the nested-webview manifest opt-in and a live `sandbox:nested-webview` grant.

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.contextMenu.show(x, y, items)` | Host-rendered menu at host-screen coords (unclamped); resolves `{cancelled, index}` | **Interactive**; 1–100 items; label ≤ 120, icon ≤ 64, shortcut ≤ 32; `INVALID_ARGS`, `UNAVAILABLE` |
| `nova.contextMenu.hide` | Close any open menu | `{success, wasOpen}` |
| `nova.overlay.show(options)` | Host-rendered overlay iframe (`allow-same-origin` only, scripts blocked, DOMPurify-sanitized); resolves `{success, overlayId}` | html ≤ 100 000 chars, css ≤ 50 000; render timeout 15 s; `INVALID_ARGS`, `SANITIZE_FAILED`, `RENDER_FAILED`, `CANCELLED` |
| `nova.overlay.hide` | Close overlay | `{success, wasOpen}` |
| `nova.overlay.onEvent(cb)` | Register overlay interaction listener; returns `off` | **throws** TypeError if cb not fn; events only for `click/input/change/submit/keydown` on `[data-nova-action]`/`[data-nova-field]` (action/field ≤ 100, value ≤ 4096, key ≤ 64) |

### 3.17 Home surface (default Home app only)

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.home.openDefaultAppsSettings` | Open Settings → Default Apps (highlights `home`) | caller must be the currently selected Home app; **12/min** |
| `nova.home.apps.list` | Raw `{success:boolean,apps:{id:string,name:string,version:string,iconUrl:string|null,description:string,categories:string[],system:boolean}[],fullAccess:boolean}` — without `system:apps` only Settings and App Manager are listed | Home-caller check |
| `nova.home.apps.launch(appId)` | Launch from Home (no options passed) | Home-caller; Settings/AppManager always launchable, other targets need `system:app-launch`; **30/min** |

### 3.18 Wallpaper

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.wallpaper.set(key, value)` | `key` must be `wallpaperId` (preset id, or null/'' to clear) or `customWallpaper` (image URL/data URL string, or null/'' to clear) | No permission (documented exemption); `INVALID_ARGS`; `POLICY_BLOCKED` if `prohibitWallpaperChange` |

### 3.19 Calendar / contacts (shared OS stores)

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.calendar.list` | Raw `{success:boolean,events:{id:string,title:string,date:string,timeStart:string,timeEnd:string,desc:string,color:string}[]}` in the **shared** store | `calendar:read` |
| `nova.calendar.save(event)` | Raw `{success:boolean,event:{id:string,title:string,date:string,timeStart:string,timeEnd:string,desc:string,color:string}}`; upsert by id, assigned host-side on create | `calendar:write`; `INVALID_EVENT` |
| `nova.calendar.remove(id)` | Raw `{success:boolean,removed:boolean}` | `calendar:delete`; `INVALID_ID` |
| `nova.contacts.list` | Raw `{success:boolean,contacts:{id:string,name:string,email:string,phone:string,notes:string}[]}` in the shared store | `contacts:read` |
| `nova.contacts.save(contact)` | Raw `{success:boolean,contact:{id:string,name:string,email:string,phone:string,notes:string}}`; upsert by id | `contacts:write`; `INVALID_CONTACT` |
| `nova.contacts.remove(id)` | Raw `{success:boolean,removed:boolean}` | `contacts:delete`; `INVALID_ID` |

### 3.20 App management

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.apps.list` | Raw `{success:boolean,apps:{id:string,name:string,version:string,icon:string|null,iconUrl:string|null,description:string,categories:string[],verified:boolean,system:boolean,signer:string|null,manifest?:{system:boolean},source:string,builtin:boolean,devOnly:boolean}[]}`; app manifest is reduced to `{system:boolean}` | `system:apps` |
| `nova.apps.launch(appId, options)` | Duplicate of `nova.app.launch` | see §3.2 |
| `nova.apps.install(pkg)` | Install a **parsed package object** `{manifest, files, signature, integrity}`; unattended path fails closed | `system:apps`; `INVALID_PACKAGE`, `MALICIOUS_PACKAGE`, `SCANNER_UNAVAILABLE`, `SCAN_FAILED`, `UNVERIFIED`, `TAMPERED`, `UNTRUSTED`, `ALREADY_INSTALLED` (§5) |
| `nova.apps.uninstall(appId)` | Uninstall with full state cleanup | `system:apps`; cannot self-uninstall; `NOT_UNINSTALLABLE` for built-ins |
| `nova.apps.openDefaultAppsSettings(category?)` | Deep-link Settings → Default Apps; `category` is a UI highlight hint only | `system:apps`; **12/min** |

### 3.21 Admin

All `admin:*` channels carry a **dual gate**: the per-app permission AND the machine's local admin mode flag (set in Settings). Granting the permission does not itself enable admin mode.

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.admin.auditQuery(filters)` | Raw audit response with typed logs, pagination, and statistics; exact shape in §5.28 | `admin:audit` + administrative eligibility |
| `nova.admin.systemGet` | Raw `{success:boolean,settings:{passwordMinLength:number,passwordRequireUppercase:boolean,passwordRequireLowercase:boolean,passwordRequireNumbers:boolean,passwordRequireSpecial:boolean,maxLoginAttempts:number,lockoutDuration:number,sessionTimeout:number,maxConcurrentSessions:number,requireReauthForSensitive:boolean,enableIPBlocking:boolean,enableIPWhitelist:boolean,trustedProxies:string[],rateLimitEnabled:boolean,rateLimitWindow:number,rateLimitMax:number,auditRetentionDays:number,auditLogApiCalls:boolean,auditLogDataAccess:boolean,enableSuspiciousDetection:boolean,csrfEnabled:boolean,tfaRequired:boolean,tfaMethods:string[],_meta?:{editable:string[]}}}` | `admin:system` + admin mode |
| `nova.admin.systemSet(settings)` | Raw `{success:boolean,updated:string[]}` | `INVALID_ARGS` if settings object missing |
| `nova.admin.usersList` | Raw legacy sessions list; account action records and full nested shapes are in §5.28 | `admin:users` + admin **role** session |
| `nova.admin.usersRevoke(sessionId)` | Raw `{success:true,revoked:true}` | `INVALID_ARGS` without sessionId |
| `nova.admin.appsList` | Raw app permission audit; exact app fields in §5.28 | `admin:apps` + admin mode |

### 3.22 Mail (reuses the host Email app session)

Mail APIs require an account connected in the Email app; otherwise calls fail with `UNAVAILABLE`.

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.mail.connect(account)` | `{success:true,action:'connect',data:{ok:true,type:string,user:string,host:string,folders:{path:string,name:string}[]}}`; input `{type:string,host:string,user:string,pass:string,port?:number|string,ssl?:boolean}`; `ssl` forced true | `mail:write`; `INVALID_ARGS` |
| `nova.mail.disconnect` | `{success:true,action:'disconnect',data:{ok:true}}` | `mail:write` |
| `nova.mail.restore` | `{success:true,action:'restore',data:{ok:true,restored:true,type:string,host:string,user:string}|{ok:true,restored:false}}` | `mail:write` |
| `nova.mail.account` | Raw account response in §5.27 | `mail:read` |
| `nova.mail.folders` | Raw `{success:true,action:'folders',data:{folders:{path:string,name:string}[]}}` | `mail:read` |
| `nova.mail.messages(opts)` | Raw paged-message response in §5.27 (`folder` defaults to `INBOX`) | `mail:read` |
| `nova.mail.message(uid, folder?)` | Raw single-message response in §5.27 | `INVALID_ARGS` without uid |
| `nova.mail.search(query, folder?)` | Raw search response in §5.27 | `INVALID_ARGS` without query |
| `nova.mail.preview(html)` | Raw `{success:true,action:'preview',token:string}` | `mail:write`; `INVALID_ARGS` without html |
| `nova.mail.markRead(uids, folder?)` | Raw `{success:true,action:'batch',op:'read'}` | `INVALID_ARGS` without `uids:string[]` |
| `nova.mail.move(uids, dest, folder?)` | Raw `{success:true,action:'batch',op:'move'}` | `INVALID_ARGS` without dest |
| `nova.mail.send(msg)` | Raw `{success:true,messageId:string}`; input `{to:string,cc?:string,bcc?:string,subject?:string,text?:string,html?:string,smtpHost:string,smtpPort?:number}` | `mail:send`; `INVALID_ARGS` |
| `nova.mail.remove(uids, folder?)` | Raw `{success:true,deleted:number}` (delete is only reachable through `mail:delete`) | `mail:delete`; `INVALID_ARGS` |
| `nova.mail.openLink(url)` | Raw open result in §5.8 | hard-pinned to `com.nbosp.email` (system-signed) — other apps get `PERMISSION_DENIED` |

### 3.23 Browser view — `nova.browser.*` (nested-webview opt-in only)

The browser view API is available only when the app opts in with `allowNestedWebview: true` or declares `sandbox:nested-webview`.

| Method | Behavior / returns | Limits / errors |
|---|---|---|
| `nova.browser.createView(options)` | Create a browser view in `options.container` and optionally open `options.url`; resolves a `NovaBrowserView` | **throws** TypeError (no container Element); `pollingInterval` default 1000, must be 0 or 250–10000 ms else RangeError; requires the live `sandbox:nested-webview` grant |
| `nova.browser.download(options)` | Fetch `options.url`, convert blob → data URL, hand to the OS save dialog; filename defaults `download` | **throws** TypeError (no URL); non-2xx → Error `Download request failed with HTTP <status>`; then `nova:download` rules (§5) |

#### NovaBrowserView

`NovaBrowserView` extends `EventTarget`, so standard `addEventListener` and
`removeEventListener` are supported. `on(type, listener)` is a convenience
wrapper that registers through `addEventListener` and returns an unsubscribe
function. Use the standard methods for DOM-style code, or `on` when you want
the returned `off` function. Both receive `CustomEvent`s; read payloads from
`event.detail`.

| Event | `event.detail` |
|---|---|
| `navigation-start`, `navigation-redirect`, `navigation-commit`, `navigation-error`, `close`, `crash` | `{url:string,isTopLevel:boolean,reason:string,errorCode:number|null,errorDescription:string}` |
| `navigation-complete`, `state-change` | `{url:string,title:string,loading:boolean,canGoBack:boolean|null,canGoForward:boolean|null}` |
| `url-change` | `{url:string,previousUrl:string}` |
| `title-change` | `{title:string,previousTitle:string}` |
| `new-window` | `{url:string,disposition:number|'',width:number|null,height:number|null,window:{attach:(view:NovaBrowserView)=>void,discard:()=>void}|null}`; a host disposition of `0` normalizes to `''` |
| `download-request` | `{url:string}` |
| `annotation-export` | `{dataUrl:string}`; only image data URLs no longer than 2,000,000 characters are emitted |
| `contextmenu` | `{clientX:number,clientY:number,linkUrl:string,linkText:string,imageUrl:string,imageAlt:string,selectedText:string,pageUrl:string,pageTitle:string}` |
| `state-error` | `{error:Error}` |
| `destroy` | `{}` |

Methods:

| Method | Behavior |
|---|---|
| `refreshState` / `getState` | refresh the view state |
| `navigate(url)` | navigate to a URL |
| `back` / `forward` | move through the page history |
| `reload` / `stop` | reload / stop loading |
| `find(text, options)` / `stopFinding(action)` | find text on the page; `find` resolves to Chromium's callback result forwarded unchanged by the host, without normalizing its property names |
| `clearData` | clear the view's stored data |
| `setZoom(factor)` / `setZoomMode(mode)` | zoom controls |
| `setUserAgent(ua)` | user-agent override |
| `setOverlayActive(bool)` | show or hide the view overlay |
| `setAnnotationLayer(opts)` / `updateAnnotationLayer(opts)` / `setAnnotationActive(bool)` / `clearAnnotationLayer` / `undoAnnotationLayer` / `exportAnnotationLayer` | annotation layer family; export payloads validated to `data:image/` and ≤ 2 000 000 chars |
| `executeScript(code)` | run script in the nested guest |
| `on(type, listener)` | subscribe to the CustomEvents listed above |
| `destroy` | tear the view down (`destroy` event emitted) |

Navigation requires the matching `net:internal` or `net:external` permission for its destination and rejects URLs containing credentials.
`navigate(url)` rejects with `TypeError` for a missing or blank URL and with
`Error` if called after the view is destroyed. `executeScript(code)` rejects
with `TypeError` for a missing, blank, or non-string script. Errors from the
initial navigation are rethrown by `createView`; later navigation failures
are reported through `navigation-error`. Its `errorCode` and
`errorDescription` fields are Chromium-native values, not NovaByte error codes;
the raw `<webview>` reports a refused connection as `loadabort` with
`reason:"ERR_CONNECTION_REFUSED"` and `code:-102`. This is the raw Chromium
event, not the facade payload. The `NovaBrowserView` adapter copies `reason`
but reads `errorCode` (not raw `code`) and `errorDescription`; for this failure
its `navigation-error` detail has `errorCode:null` and
`errorDescription:""`.

#### NovaNestedWebview — custom element `<nova-nested-webview>`

Use the documented `<nova-nested-webview>` element or `nova.browser.createView()` to create a nested view. Options and navigation are subject to the nested-webview and network permissions.

Element methods include: `getURL`, `navigate`, `executeScript`, `insertCSS`, `reload`, `back`, `forward`, `stop`, `canGoBack`, `canGoForward`, `find`, `stopFinding`, `setUserAgentOverride`, `setZoom`, `setZoomMode`, `clearData`, `setOverlayActive`, and the annotation command family. Removing the element destroys the view.

Apps without the nested-webview opt-in cannot create active nested views. Use the documented API and handle permission errors.
`NovaBrowserView` has no `setTitle` method; its `title` property is read from
the guest page. Setting `document.title` in the host app changes only that
document's title; it does not update the NovaByte app window's title bar. To
reflect a guest title in the title bar, call
`window.novaOS.window.setTitle(event.detail.title)` from a `title-change`
listener. The window title is capped at 200 characters; this is separate from
the view's `title` property.

The `<nova-nested-webview>` element dispatches plain `Event` objects. Read forwarded properties directly from the event; these events are not `CustomEvent`s and do not use `event.detail`. Every host event includes `proxyId:string` and `eventName:string`; other listed properties are copied only when present:

| `eventName` | Additional event properties |
|---|---|
| `loadstart`, `loadredirect`, `loadcommit`, `loadstop`, `contentload`, `loadabort`, `loaderror`, `close`, `crashed`, `exit`, `did-fail-load`, `enter-html-full-screen`, `leave-html-full-screen`, `unresponsive`, `responsive` | optional `url:string`, `isTopLevel:boolean`, `reason:string`, `errorCode:number`, `errorDescription:string`, `validatedURL:string`, `targetUrl:string`, `disposition:number`, `windowOpenDisposition:number`, `initialWidth:number`, `initialHeight:number`, `message:string`, `permission:string`, `request:{url:string}`, `popupId:string`; each event carries only the fields supplied by Chromium |
| `permissionrequest` | optional `permission:string`, `request:{url?:string,allow:function,deny:function}`; the element shim reconstructs `allow` and `deny` as no-op functions |
| `newwindow` | optional `targetUrl:string`, `windowOpenDisposition:number`, `initialWidth:number`, `initialHeight:number`, `popupId:string`; the element shim adds `window:{attach:function,discard:function}` |
| `navigation-blocked` | `url:string`, `reason:"Network permission required"` |
| `contextmenu` | `clientX:number`, `clientY:number`, `viewportWidth:number`, `viewportHeight:number`, `linkUrl:string`, `linkText:string`, `imageUrl:string`, `imageAlt:string`, `selectedText:string`, `pageUrl:string`, `pageTitle:string`; string values are at most 2,000 characters, while source `linkText` is at most 120 and source `selectedText` at most 500 |
| `annotation-export` | `dataUrl:string`, beginning `data:image/` and at most 2,000,000 characters |
| `consolemessage` | optional `message:string`; internal annotation-export and browser-context-menu marker messages are consumed and not dispatched |

The host event forwarder copies only the properties listed above; it does not
forward arbitrary Chromium event properties. In particular, Chromium's raw
`loadabort.code` is not forwarded by `<nova-nested-webview>`; use
`reason:string` for the network failure description.

`partition` is copied from element attributes into the create request but ignored by the host; attempts to set or remove it after creation are rejected with `PERMISSION_DENIED`. No nested-view event or method sets the app window title.

---

## 4. `window.novaOS` v2 facade — namespace reference

`window.novaOS` exposes the documented v2 namespaces. Use the method-specific return shapes below; methods reject with documented errors when a request fails.
The top-level facade is frozen and exposes `apiVersion: 2`; its capability
names report runtime surface availability, not permission grants.

Notable deliberate design points:

- `storage.get(missing)` resolves `null`; `settings.get(unset)` resolves `undefined`.
- Each method's return shape is listed in its namespace table; methods documented as resolving `undefined` do so on success, and host errors still reject.
- `novaOS` has **no** `appearance`, `fs.shared.write`, `dialog list`, `permissions list`, or `net.fetch` members — appearance and the raw fetch override stay v1/global (§3.15, §3.6).

### 4.0 Namespace quick index

| Namespace | Section | Namespace | Section |
|---|---|---|---|
| `capabilities` | §4.1 | `share` | §4.11 |
| `storage` | §4.2 | `alarms` | §4.11 |
| `fs` | §4.3 | `push` | §4.11 |
| `media` | §4.4 | `settings` | §4.12 |
| `clipboard` | §4.5 | `ready` | §4.12 |
| `notifications` | §4.6 | `events` | §4.12 |
| `locale`, `badge`, `secrets` | §4.7 | `geolocation` | §4.12 |
| `window` | §4.8 | `calendar` | §4.13 |
| `dialog` | §4.9 | `contacts` | §4.13 |
| `app`, `data` | §4.10 | `mail`, `admin` | §4.14 |
| `background`, `permissions` | §4.15 | `net` | §4.16 |
| `registry` | §4.17 | `vpn` | §4.18 |

### 4.1 `capabilities`

| Method | Channel | Returns |
|---|---|---|
| `capabilities.has(name)` | — | `boolean` — true iff the runtime ships the surface (`hasOwnProperty` and `=== true`). **Not** a permission check. |

Available capability names: `storage.v2`, `fs.v2`, `clipboard.v2`, `notifications.v2`, `window.v2`, `dialogs.v2`, `app.v2`, `data.v2`, `locale.v1`, `badge.v1`, `fsWatch.v1`, `alarms.v1`, `secrets.v1`, `shareTarget.v1`, `push.v1`, `settings.v2`, `ready.v2`, `events.v2`, `geolocation.v2`, `media.v2`, `calendar.v2`, `contacts.v2`, `mail.v2`, `admin.v2`, `background.v2`, `permissions.v2`, `net.v2`, `registry.v1`, `vpn.v1`.

### 4.2 `storage` — per-app key-value store

Storage is isolated to the calling app; apps cannot address another app’s namespace.

| Method | Returns | Errors / limits |
|---|---|---|
| `storage.get(key)` | stored value, or `null` when absent; a storage-service failure rejects, so it is distinguishable from a missing key | `INVALID_ARGS` `Invalid storage key`; `STORAGE_READ_FAILED` `Could not read app storage: <reason>` |
| `storage.set(key, value)` | `undefined` | `INVALID_ARGS` (bad key / not JSON-serializable); `STORAGE_FULL` (value > **5 MiB**, quota **256 MiB/app**, **2 GiB/user**); `STORAGE_QUOTA_UNAVAILABLE` (active account quota cannot be verified) |
| `storage.remove(key)` | `undefined` | `INVALID_ARGS`, `ERROR` |
| `storage.clear` | `undefined` (clears this app's stored values) | `ERROR` |
| `storage.keys` | `string[]` (default `[]`); raw channel response is `{success:boolean,keys:string[]}` | `ERROR` |
| `storage.usage` | `{usage, budget}` — own app only | `ERROR` |

Key rules: `/^[\w\-. ]+$/` (letters, digits, underscore, dash, dot, and space; slashes and colons are not allowed).

### 4.3 `fs` — scoped filesystem

Filesystem roots are scoped to the calling app: `appdata:<path>` always resolves into **this app's** `/data/<appId>/` subtree (no syntax names another app's subtree); `shared:` and `media:` address the shared tree under the same permission rules; raw absolute paths beginning `/data/` are rewritten to the caller's own `/data/<appId>/` segment. App-owned paths need **no grant**; shared-tree access needs `fs:access`, a user-picked file, or a matching media grant.

| Method | Returns (raw handler shape) | Errors |
|---|---|---|
| `fs.read(path)` | file `{success:boolean,data:string,encoding?:'utf8'\|'base64',mimeType:string,name:string,size:number,id:string,path:string,modified:number,created:number}`; folder `{success:boolean,isFolder:true,name:string,id:string,path:string,children:{id:string,name:string,type:'file'\|'folder',mimeType:string,size:number,modified:number,created:number}[]}` | `NOT_FOUND`, `PERMISSION_DENIED` |
| `fs.write(path, content)` | `{success:boolean,id:string,path:string}` (create); `{success:boolean}` (update) | `INVALID_ARGS`, `PERMISSION_DENIED`, `INVALID_OPERATION` (folder), `NOT_FOUND`, `UNAVAILABLE` |
| `fs.list(path)` | `{success:boolean,path:string,files:{id:string,name:string,type:'file'\|'folder',mimeType:string,size:number,modified:number,created:number}[]}` | `NOT_FOUND`, `INVALID_OPERATION`, `PERMISSION_DENIED` |
| `fs.stat(path)` | `{success:boolean,stat:{id:string,name:string,type:'file'\|'folder',mimeType:string,size:number,path:string,parentId:string|null,created:number,modified:number,accessed:number,permissions:{read:boolean,write:boolean,execute:boolean},sha256:string|null,tags:string[]}}` | `NOT_FOUND`, `PERMISSION_DENIED` |
| `fs.mkdir(path, name)` | `{success:boolean,id:string,path:string}` (own-subtree ancestors auto-created) | `INVALID_ARGS`, `PERMISSION_DENIED`, `NOT_FOUND` |
| `fs.rename(path, name)` | `{success:boolean,name:string}`; confirm-cancel resolves `{cancelled:true}` | `NOT_FOUND`, `PERMISSION_DENIED`, `UNAVAILABLE`, `INVALID_ARGS` |
| `fs.move(path, destPath)` | `{success:boolean,path:string}` (dest parent must be app-owned or granted); confirm-cancel resolves `{cancelled:true}` | `NOT_FOUND`, `PERMISSION_DENIED` |
| `fs.remove(path)` | `{success:true}` | `NOT_FOUND`, `PROTECTED_LOCATION`, `PERMISSION_DENIED`, `UNAVAILABLE` (confirm unavailable); confirm-cancel resolves `{cancelled:true}` |
| `fs.watch(path, callback)` | `{watcherId:string,path:string,unwatch:()=>Promise<void>}`; callback gets `{watcherId:string,path:string,kind:'changed'\|'created'\|'deleted',timestamp:string}` | `fs:watch` grant plus read access to the path; TypeError if callback is not a function; `RATE_LIMITED` at 8 watchers/app; events coalesced/debounced, 60 pushes/min |
| `fs.unwatch(watcherId)` | `undefined` (idempotent; foreign/unknown ids resolve `cleared:false`) | No permission required |
| `fs.appdata.list(path)` | as `fs.list` | as `fs.list` |
| `fs.appdata.read(path)` | as `fs.read` | as `fs.read` |
| `fs.appdata.write(path, content)` | as `fs.write` | as `fs.write` |
| `fs.appdata.remove(path)` | as `fs.remove` | as `fs.remove` |
| `fs.shared.list(path)` | as `fs.list` (shared tree) | as `fs.list`; paths resolving into `/data` are refused |
| `fs.shared.read(path)` | as `fs.read` | as `fs.read` |

Non-string `content` is JSON-serialized; values that cannot be serialized reject with `INVALID_ARGS`. File-watch delivery is best-effort, so poll when missed updates would matter.

`fs.appdata.*(path)` methods take a path relative to this app's data root
(for example, `'notes/todo.txt'`); the helper adds the `appdata:/` prefix.
The general `fs.*` methods instead take a full path string. To address a
user-picked file by id, use the raw `nova:fs:read` or `nova:fs:write` channel
with `{id:string}` because the facade methods accept paths and send
`{path:string}`.

`fs.read` decodes Buffer-backed text (including clean UTF-8 with an unknown MIME type) as UTF-8. Buffer-backed binary files return base64 in `data` and set `encoding: "base64"`.

### 4.4 `media`

| Method | Returns | Errors / limits |
|---|---|---|
| `media.query(options)` | Raw `{success:boolean,files:{id:string,name:string,type:'image'\|'audio'\|'video',mimeType:string,size:number,created:number,modified:number,path:string}[]}` — indexed shared media metadata (read bytes with `fs.read` under per-file media grants) | `type` defaults to `'all'` and must be `all\|image\|audio\|video`; `offset` must be a non-negative safe integer; `limit` must be a positive safe integer and is capped at 500 (default 100); needs `fs:metadata`, `fs:access`, or a matching media grant; `INVALID_ARGS`, `PERMISSION_DENIED`, `UNAVAILABLE` |
| `media.checkCamera` | `true` | rejects `PERMISSION_DENIED` without `device:camera` |
| `media.checkMicrophone` | `true` | rejects `PERMISSION_DENIED` without `device:microphone` |
| `media.getUserMedia(constraints)` | `MediaStream` | rejects TypeError (no video/audio); `PERMISSION_DENIED`; browser gate runs separately (ANY-of camera/mic) |

The media facade exposes a single `query` method for enumerating supported shared media.

### 4.5 `clipboard`

| Method | Returns | Errors / limits |
|---|---|---|
| `clipboard.readText` | text, or `null` when nothing readable | `clipboard:read`; falls back to the host's last written value when the browser clipboard fails |
| `clipboard.writeText(text)` | `undefined` | `clipboard:write`; `text ?? ''` (0/false preserved); falls back to the host clipboard if Chromium denies clipboard access, then to `execCommand`; `CLIPBOARD_UNAVAILABLE` if all write paths fail; history capped at 30 |

### 4.6 `notifications`

Same gates/limits as the channels: `device:notifications`; **10 new/min, 60 tagged-update/min**; 32 channels/app.

| Method | Returns | Errors / limits |
|---|---|---|
| `notifications.show(options)` | `{success:true}` | Title ≤ 120 (default `Notification`), body ≤ 500, type ∈ `info\|success\|warning\|error`, icon from a 22-id allowlist; `RATE_LIMITED` `Max 10 notifications per minute` |
| `notifications.post(options)` | `{success, posted, updated, id, importance}` | channel must exist (create first or declare `notifications.channels` in the manifest); a repeated tag updates that app's existing notification in place; muted channel resolves `{success:true, posted:false, reason:'CHANNEL_MUTED', importance}`; tag ≤ 64; ≤ 3 actions (id slug ≤ 40, label ≤ 40); `progress` value 0..max, maximum 100000; omitted `actions`/`progress` inherit field-wise (explicit `[]`/`null` clears) |
| `notifications.createChannel(id, name, importance)` | `{success, created, channel:{id,name,importance}}` | id 1–64 chars `^[a-zA-Z0-9_-]+$`; name ≤ 60 non-empty; an existing id returns `created:false` and updates its name/description, but importance stays locked at creation (`none` maps to `default`; only user muting reaches `none`); 32-channel cap `LIMIT_REACHED` `Max 32 channels per app`; raw IPC also accepts `description?:string` (≤ 200 chars) |
| `notifications.cancel(id)` | `{success, removed}`; the facade accepts a notification id only | `INVALID_ARGS` `either tag or id is required` |
| `notifications.cancelAll` | `undefined` | — |
| `notifications.clear` | `undefined` (clears this app's notifications) | — |
| `notifications.consumeActions` | Raw `{success:boolean,actions:{appId:string,notifId:string,tag:string|null,actionId:string,label:string,title:string,clickedAt:number}[]}` — **pull-only**; action clicks are queued (≤ 20 pending/app) and drain here | — |

### 4.7 `locale` / `badge` / `secrets`

| Method | Returns | Errors / limits |
|---|---|---|
| `locale.get` | normalized `{locale:string,region:string|null,timeZone:string|null,firstDayOfWeek:'monday'\|'sunday'}`; locale defaults to `'en-US'`, nullable strings to `null`, and any value other than `'sunday'` normalizes to `'monday'` | No permission (coarse formatting facts only) |
| `badge.set(value)` | `undefined`; a number is sent as top-level `{count:number}`, otherwise the supplied object is passed through as the raw payload (for example `{text:string}`) | `system:badge`; **30/min** `Max 30 badge updates per minute`; count must be finite and 0–999 (floored, not clamped; 0 = clear); text must be a string that trims to 1–4 characters; other raw keys are ignored |
| `badge.clear` | `undefined` | `system:badge`; raw `{success:boolean,cleared:boolean}` |
| `secrets.set(key, value)` | `undefined` | `secrets:store`; key is 1–128 characters with no control characters; value is a string ≤ **8192 UTF-8 bytes** (`INVALID_ARGS` `secret value is limited to 8192 bytes`); **64 secrets/app** (`RATE_LIMITED` `Max 64 secrets per app`; replacement at cap is allowed); AES-256-GCM at rest |
| `secrets.get(key)` | plaintext, or `null` (absent/tampered — auth failure returns null, never garbage) | `secrets:store` |
| `secrets.delete(key)` | `undefined` | `secrets:store` |
| `secrets.keys` | `string[]` sorted key array (own app only); malformed or missing host arrays normalize to `[]` | `secrets:store` |

Secrets are excluded from data export and backup.

### 4.8 `window`

| Method | Returns | Errors / limits |
|---|---|---|
| `window.close()` | `undefined` (best-effort, always success) | none |
| `window.minimize()` | `undefined` (best-effort, always success) | none |
| `window.maximize()` | `undefined` (best-effort, always success) | none |
| `window.setTitle(title)` | `undefined` | title stringified and capped at **200 chars** |
| `window.resize(width, height)` | `undefined` (unmaximizes) | Each dimension is parsed with base-10 `parseInt`; invalid or below 100 falls back to 800/600, with no upper bound |
| `window.getState` | `{id:string,x:number,y:number,width:number,height:number,maximized:boolean,minimized:boolean}` | `NOT_FOUND` `Window not found` |

### 4.9 `dialog` — unified pickers

| Method | Returns | Errors / limits |
|---|---|---|
| `dialog.pickOpen(options)` | Raw single `{success:boolean,file:{id:string,name:string,content:string,encoding?:'base64',mimeType:string,size:number,path:string}}` or multi `{success:boolean,files:{id:string,name:string,content:string,encoding?:'base64',mimeType:string,size:number,path:string}[]}`; cancel resolves `{cancelled:true}` | **user-mediated, no permission gate**; interactive 10-min timeout; accept ≤ 20 entries (≤ 64 chars each) or one ≤ 512-char string; multi ≤ 25 files (`LIMIT_REACHED`); read cap **10 MB** (`FILE_TOO_LARGE`); `INVALID_ARGS`, `PERMISSION_DENIED`, `DIALOG_ERROR`, `PICKER_ERROR` |
| `dialog.pickSave(options)` | Raw `{success:boolean,file:{id:string,name:string,mimeType:string,size:number,path:string}}`; cancel resolves `{cancelled:true}` | same shape; `suggestedName` ≤ 255; content ≤ 10 MB; overwriting a non-owned VFS file needs user confirm (`UNAVAILABLE` when confirm is unavailable); `WRITE_ERROR` |

Both styles only ever hand the app what the user actively chose — that is the boundary, hence no permission.

### 4.10 `app` / `data`

| Method | Returns | Errors / limits |
|---|---|---|
| `app.info` | Raw `{id:string,name:string,version:string,icon:string|null,type:string,permissions:string[],optionalPermissions:string[]}` (own manifest facts) | `UNAVAILABLE` `No app context` |
| `app.list` | Raw `{success:boolean,apps:{id:string,name:string,version:string,icon:string|null,iconUrl:string|null,description:string,categories:string[],verified:boolean,system:boolean,signer:string|null,manifest?:{system:boolean},source:string,builtin:boolean,devOnly:boolean}[]}` | `system:apps` |
| `app.launch(appId, options?)` | Raw `{success:boolean,windowId:string|null}` | ANY-of `system:app-launch`/`system:apps`; 30/min; file intents stripped |
| `app.openUrl(url)` | Raw `{success:true,windowId:string}` | no permission; http(s), credential-free |
| `app.share(data)` | action result (§5) | no permission; **5 sheets/min**; text ≤ 4000, title ≤ 120 |
| `app.openWith(fileId)` | chooser result | fileId ≤ 200 chars; file must be granted/resolvable |
| `data.export(options)` | `{success, envelope}` | `data:export`; `keys` ≤ 1000 |
| `data.import(envelope)` | `{success:boolean,importedKeys:number,failedKeys:{key:string,reason:string}[]}` | `data:export`; merge-only; `POLICY_BLOCKED` foreign envelope |
| `data.backup` | `{success, envelope}` | `data:backup` |
| `data.restore(envelope, options?)` | `{success:boolean,restoredKeys:number,cleared:boolean,failedKeys:{key:string,reason:string}[]}` | `data:backup`; checksum mismatch → `INVALID_ARGS` |

### 4.11 `share` / `alarms` / `push`

| Method | Returns | Errors / limits |
|---|---|---|
| `share.onInbound(cb)` | `off`; callback receives `{title:string,text:string,url:string,file?:{id:string,name:string,mimeType:string,size:number},sourceAppId:string|null,firedAt:string,queued?:true}` | rejects TypeError; requires `system:share-target` grant + manifest `shareTarget` to receive; host re-checks on delivery |
| `alarms.create(options)` | `{success:boolean,replaced:boolean,alarm:{name:string,when:number|null,periodMinutes:number|null,scheduledTime:number}}` | `system:schedule`; name 1–64 chars `^[\w.:\-]+$`; **exactly one** of `when` (future epoch-ms, ≤ 1 year out) or `periodMinutes` (≥ **15**); 32/app (`RATE_LIMITED` `Max 32 alarms per app`); same-name create replaces |
| `alarms.clear(name)` | `undefined` (raw `{success, cleared}`) | `system:schedule` |
| `alarms.getAll` | `{name:string,when:number|null,periodMinutes:number|null,scheduledTime:number}[]` (own app only; raw `{success:boolean,alarms:{name:string,when:number|null,periodMinutes:number|null,scheduledTime:number}[]}` is unwrapped; malformed or missing host arrays normalize to `[]`) | `system:schedule` |
| `alarms.onAlarm(cb)` | `off`; callback receives `{name:string,alarm:{name:string,when:number|null,periodMinutes:number|null,scheduledTime:number},firedAt:string,queued?:true}`; timestamps are epoch milliseconds in `alarm`, ISO 8601 in `firedAt` | rejects TypeError; fires in live sandboxes; one-shots missed while closed are queued (≤ 8, newest kept) and delivered after the next `nova:ready` |
| `push.register` | `{success, token, endpoint:'/api/push/publish', queued?, replaced?, subscribed}` — token is stable per install (`nps_` + 32 hex); repeated registration reuses it | `push:receive`; token generation fails closed without CSPRNG |
| `push.unregister` | `undefined` (drops token AND queue) | `push:receive` |
| `push.onMessage(cb)` | `off`; callback receives `{appId:string,id:string,title:string,body:string,data:string|number|boolean|null|{[key:string]:string|number|boolean|null|{[nestedKey:string]:string|number|boolean|null}|(string|number|boolean|null)[]}|(string|number|boolean|null)[],sentAt:string,queued?:true}`; absent title/body/data normalize to `''`, `''`, and `null`; `sentAt` is ISO 8601 | rejects TypeError; inbound budgets: title ≤ 200, body ≤ 2000, serialized data ≤ 4096 UTF-8 bytes, id ≤ 64, host queue ≤ 8 |

### 4.12 `settings` / `ready` / `events` / `geolocation`

| Method | Returns | Errors / limits |
|---|---|---|
| `settings.get(key)` | Stored `JsonValue`, or **`undefined`** when unset | `system:info`; key must be in the 29-key readable allowlist else `PERMISSION_DENIED` `Settings key '<key>' is not readable by apps` |
| `settings.set(key, value)` | `undefined` | `system:settings` (wallpaper keys exempt); writable allowlist (readable minus `osVersion`/`devMode`); `POLICY_BLOCKED` for wallpaper policy |
| `ready.get` | `{appId:string|null,permissions:string[],optionalPermissions:string[],osVersion:string|null,securityPatch:string|null,username:string|null}` (username null unless system app); raw response also has `success:boolean` | none |
| `events.on(name, cb)` | Promise<off>; host unsubscribes when the last listener for the name goes (and no v1 listener holds it) | see §6.2 for names/gates; rejects the host error on refusal (local listener rolled back) |
| `events.subscribe(name)` | raw | rejects `ALREADY_SUBSCRIBED` if `on`/v1 already subscribed the name |
| `events.unsubscribe(name)` | `undefined` | none (own-sandbox only) |
| `geolocation.getCurrentPosition(options?)` | `{coords:{latitude:number,longitude:number,altitude:number|null,accuracy:number,altitudeAccuracy:number|null,heading:number|null,speed:number|null},timestamp:number}` | `device:geolocation`; see the platform-specific options and timeout behavior in §5.24; Linux uses GeoClue/BeaconDB and accepts city-level IP fixes when Wi-Fi is unavailable; **no watchPosition by design** |

Readable settings keys (29, case-sensitive): `_hiddenDevIconPositions`,
`accentColor`, `autoLock`, `browserPartitionId`, `clockFormat`, `cursorSize`,
`customWallpaper`, `debugOverlayVisible`, `desktopGridSpacing`,
`desktopIconPositions`, `desktopIconSize`, `devMode`, `filesViewOnly`,
`highContrast`, `osVersion`, `pinnedApps`, `prohibitWallpaperChange`,
`reduceMotion`, `region`, `removeTransparency`, `showDesktopIcons`,
`showTaskbarClock`, `taskbarAutoHide`, `taskbarPosition`, `taskbarSize`,
`theme`, `timezone`, `username`, `wallpaperId`.

### 4.13 `calendar` / `contacts`

| Method | Returns | Errors |
|---|---|---|
| `calendar.list` | `{id:string,title:string,date:string,timeStart:string,timeEnd:string,desc:string,color:string}[]` — raw response `{success:boolean,events:{id:string,title:string,date:string,timeStart:string,timeEnd:string,desc:string,color:string}[]}` is unwrapped (shared store); malformed or missing host arrays normalize to `[]` | `calendar:read` |
| `calendar.save(event)` | Saved event `{id:string,title:string,date:string,timeStart:string,timeEnd:string,desc:string,color:string}` — extracted from raw `{success:boolean,event:{id:string,title:string,date:string,timeStart:string,timeEnd:string,desc:string,color:string}}` | `calendar:write`; `INVALID_EVENT` `Event must have a title and a YYYY-MM-DD date` |
| `calendar.remove(id)` | `boolean` — extracted from raw `{success:boolean,removed:boolean}` | `calendar:delete`; `INVALID_ID` |
| `contacts.list` | `{id:string,name:string,email:string,phone:string,notes:string}[]` — raw response `{success:boolean,contacts:{id:string,name:string,email:string,phone:string,notes:string}[]}` is unwrapped (shared store); malformed or missing host arrays normalize to `[]` | `contacts:read` |
| `contacts.save(contact)` | Saved contact `{id:string,name:string,email:string,phone:string,notes:string}` — extracted from raw `{success:boolean,contact:{id:string,name:string,email:string,phone:string,notes:string}}` | `contacts:write`; `INVALID_CONTACT` `Contact must have at least a name` |
| `contacts.remove(id)` | `boolean` — extracted from raw `{success:boolean,removed:boolean}` | `contacts:delete`; `INVALID_ID` |

### 4.14 `mail` / `admin`

These namespaces follow the same behavior as their v1 counterparts (§3.21 and §3.22).

| Method | Contract |
|---|---|
| `mail.connect`, `mail.disconnect`, `mail.restore`, `mail.account`, `mail.folders`, `mail.messages`, `mail.message`, `mail.search`, `mail.preview`, `mail.markRead`, `mail.move`, `mail.send`, `mail.remove`, `mail.openLink` | Same payloads, results, errors, and permission gates as the corresponding `nova.mail.*` methods in §3.22. |
| `admin.auditQuery`, `admin.systemGet`, `admin.systemSet`, `admin.usersList`, `admin.usersRevoke`, `admin.appsList` | Same payloads, results, errors, and gates as the corresponding `nova.admin.*` methods in §3.21. |

### 4.15 `background` / `permissions`

| Method | Returns | Errors / limits |
|---|---|---|
| `background.stayAlive(enabled?)` | `{enabled}` | `system:background:live`; session-only |
| `background.wakeDone` | `undefined` | none (scheduler pre-verified) |
| `background.onWake(cb)` | `off`; fires only in wake-cycle sandboxes; payload `{wokeAt, deadlineMs}` | rejects TypeError |
| `permissions.request(permission, reason?)` | **boolean** granted | prompt rate limit 3/60 s + 5 s→15 min cooldown (§7) |
| `permissions.checkRateLimited(permission)` | Raw `{limited:false}` or `{limited:true,retryAfterMs:number}` | none (peek only; never prompts) |

### 4.16 `net`

| Method | Returns | Errors / limits |
|---|---|---|
| `net.websocket(url, protocols?)` | handle `{wsId, readyState, onMessage(cb), onError(cb), onClose(cb), send(data), close(code, reason)}` — callbacks validated (throw TypeError), own listener registry independent of v1's | `net:websocket`; internal destinations additionally need `net:internal`; ws/wss only (`INVALID_ARGS` for invalid URL/protocol); credentials in URL rejected; 4 sockets/app, frames ≤1 MiB, 30 sends/s/app; open timeout 10 s |

### 4.17 `registry` — NovaByte Registry

Registry access is limited by hive and permission. Apps may write to their own `HKNA/<appId>/` subtree; broader system-wide or user-wide access requires additional permissions. See [`permissions.md`](permissions.md) before using the registry API.

| Method | Returns | Errors / limits |
|---|---|---|
| `registry.get(path)` | stored value, or `undefined` when absent (bare key path = key default) | `registry.read`; the registry feature must be available |
| `registry.stat(path)` | Raw `{found:boolean,path:string,type?:string,data?:JsonValue,lastModified?:number,expanded?:string}` | `registry.read` |
| `registry.set(path, value, type?)` | Raw `{success:boolean,path:string,type:string}` | `registry.write`; `INVALID_ARGS` (`value is required (null is only valid for REG_JSON)`); depth ≤ 16, name ≤ 64, value ≤ 256 KB (`QUOTA_EXCEEDED`); `INVALID_VALUE` |
| `registry.remove(path, options?)` | Raw `{success:boolean,path:string,removed:string}`; `options` is an optional object whose `recursive` property is boolean. The facade sends that property as top-level `{recursive:boolean}` alongside `{path:string}`. | `registry.write`; keys need `recursive:true` else `SUBTREE_NOT_EMPTY` |
| `registry.list(path)` | Raw `{path:string,keys:string[],values:{[name:string]:{type:string,data:JsonValue,lastModified:number,expanded?:string}},link?:string}`; value paths list as leaves | `registry.read`; `NOT_FOUND` `no such key: <path>` |
| `registry.export(path)` | Raw `{path:string,data:JsonValue}` | `registry.read` |
| `registry.import(path, data)` | Raw `{success:boolean,path:string,merged:number}` | `registry.write`; `INVALID_ARGS` (`import needs a target key path`) |
| `registry.watch(path, cb)` | Promise<off>; callback receives `{path:string,type:string|null,value:JsonValue,appId?:string,source?:string}` | requires `registry.read` |

Types: `REG_SZ`, `REG_DWORD`, `REG_QWORD`, `REG_BOOL`, `REG_JSON`, `REG_BINARY`, `REG_MULTI_SZ` (explicit-only), `REG_EXPAND_SZ`, `REG_LINK`; auto-detection for untyped values; The `HKCU` alias refers to the current user hive.

### 4.18 `vpn` — user-controlled WireGuard provider

| Method | Returns | Errors / limits |
|---|---|---|
| `vpn.registerProvider(config)` | `{registered:true, providerId}` | `vpn:provider`; restricted WireGuard profile, ≤16 KiB; profile is stored but not activated |
| `vpn.removeProvider` | `{removed, providerId?}` | `vpn:provider`; removes this app's profile and disconnects it if active |
| `vpn.getStatus` | `{registered, active}` for the calling app | `vpn:provider` |

---

## 5. Raw channel reference

The following tables document the raw `nova:*` channel contracts, including channels that also have facade methods. Prefer a facade when one is available; use the raw channel when you need its documented payload or response behavior.

- **Facade** — the v1/v2 method(s) that wrap the channel.
- **Permission** — permission required by the app-facing API. Additional feature requirements are listed under errors and notes.
- **Rate limit** — per-app sliding 60 s window unless noted.
- **Payload** / **Response** — request/response field shapes (defaults and clamps stated).
- **Errors** — error codes the handler can emit (messages in §8 where listed).

Calls can reject with `PERMISSION_DENIED`, `INVALID_ARGS`, `NOT_FOUND`, or other errors listed in each row.
Payload shapes in this section describe the raw IPC envelope. Facade method
arguments may be a subset or a transformed value; use the facade signature
when calling a facade. For example, `novaOS.geolocation.getCurrentPosition({
timeout:5000})` sends the raw payload `{options:{timeout:5000}}`. An
unlisted top-level payload key is ignored by the handler unless §2's
extra-key table states a different behavior. Nested object fields are handled
according to the channel-specific rule; do not infer that an unlisted nested
field is validated, forwarded, or preserved.

### 5.0 Channel index

| Family | Permission area | Section |
|---|---|---|
| Lifecycle and app info | None | §5.1 |
| Filesystem and media | `fs:access`, media permissions, or user selection | §5.2 |
| File and system dialogs | User-mediated | §5.3 |
| Storage | Own app namespace | §5.4 |
| Data portability | `data:export` / `data:backup` | §5.5 |
| Appearance | None | §5.6 |
| Context menu and overlay | `sandbox:nested-webview` opt-in and grant | §5.7 |
| Share, URL, email, download | Varies by feature | §5.8 |
| Apps and Home | `system:apps` / `system:app-launch` | §5.9 |
| Window controls | None | §5.10 |
| Clipboard | `clipboard:read` / `clipboard:write` | §5.11 |
| Permission requests | Prompt limits | §5.12 |
| Events | `system:events` and domain permissions | §5.13 |
| App-to-app IPC | `apps:communicate` | §5.14 |
| Background work | `system:background` / `system:background:live` | §5.15 |
| Networking | Network permissions | §5.16 |
| Notifications | `device:notifications` | §5.17 |
| Settings and wallpaper | `system:info` / `system:settings` | §5.18 |
| Registry | `registry.read` / `registry.write` | §5.19 |
| Alarms | `system:schedule` | §5.20 |
| Secrets | `secrets:store` | §5.21 |
| Push | `push:receive` | §5.22 |
| Badge | `system:badge` | §5.23 |
| Devices | Device-specific permissions | §5.24 |
| Calendar and contacts | Domain permissions | §5.25 |
| System information and locale | `system:info` or none | §5.26 |
| Mail | Mail permissions | §5.27 |
| Admin | Admin permissions and account eligibility | §5.28 |
| Nested webview | `sandbox:nested-webview` | §5.29 |

### 5.1 Lifecycle & meta

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:ready` | `nova.app.getInfo()`, `novaOS.ready.get()` | None | none | `{}` | `{success:boolean,appId:string|null,permissions:string[],optionalPermissions:string[],osVersion:string|null,securityPatch:string|null,username:string|null}`; then flushes queued alarms, inbound shares, push | — |
| `nova:app:info` | `novaOS.app.info` | None | none | `{}` | `{id:string,name:string,version:string,icon:string|null,type:string,permissions:string[],optionalPermissions:string[]}` | `UNAVAILABLE` `No app context` |

### 5.2 Filesystem

App-private files are available to the owning app. Shared files require the relevant permission or a user selection; media access may require a matching media permission.

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:fs:read` | `novaOS.fs.read/appdata.read/shared.read` | Varies by path or user selection | none | `{path:string}` or `{id:string}` | file `{success:boolean,data:string,encoding?:'utf8'\|'base64',mimeType:string,name:string,size:number,id:string,path:string,modified:number,created:number}`; folder `{success:boolean,isFolder:true,name:string,id:string,path:string,children:{id:string,name:string,type:'file'\|'folder',mimeType:string,size:number,modified:number,created:number}[]}` | `NOT_FOUND` `File or folder not found`; `PERMISSION_DENIED` (folder listing / file contents variants); ledger `noteBytes(read)` |
| `nova:fs:write` | `novaOS.fs.write/appdata.write` | Varies by path or user selection | none | picked: `{id:string,content:string}`; path: `{path:string,content:string,mimeType?:string}` (`mimeType` for create, default `text/plain`) | create `{success:boolean,id:string,path:string}`; update `{success:boolean}` | `INVALID_ARGS` (`content is required`, `path and content are required`, `Content is not JSON-serializable: ${e.message}`); `INVALID_OPERATION` `Cannot write to a folder`; `PERMISSION_DENIED` (`shared:/media: roots cannot address app data`, write-grant variants); `NOT_FOUND` (`Selected file no longer exists`, `Parent folder not found`); `UNAVAILABLE` (confirmation unavailable) |
| `nova:fs:delete` | `novaOS.fs.remove/appdata.remove` | Varies by path or user selection | none | `{path?:string,id?:string,permanent?:boolean}` (`permanent:true` bypasses trash) | `{success:true}`; confirm-cancel resolves `{cancelled:true}` | `NOT_FOUND`; `PROTECTED_LOCATION` `System filesystem roots cannot be deleted` (root, trash, `/data`); `PERMISSION_DENIED`; `UNAVAILABLE` `User confirmation is required to delete a shared file` |
| `nova:fs:list` | `novaOS.fs.list/appdata.list/shared.list` | Varies by path | none | `{path:string}` (folder only) | `{success:boolean,path:string,files:{id:string,name:string,type:'file'\|'folder',mimeType:string,size:number,modified:number,created:number}[]}` | `NOT_FOUND` `Folder not found`; `INVALID_OPERATION` `Path is not a folder`; `PERMISSION_DENIED` |
| `nova:fs:mkdir` | `novaOS.fs.mkdir` | App-owned paths; shared paths need `fs:access` | none | `{path (parent), name}`; own-subtree ancestors auto-created | `{success, id, path}` | `INVALID_ARGS` `name is required`; `PERMISSION_DENIED` (`shared:/media: roots cannot address app data`, `Folders can only be created in app-owned storage unless fs:access is enabled`); `NOT_FOUND` `Parent folder not found` |
| `nova:fs:stat` | `novaOS.fs.stat` | Varies by path | none | `{path?:string,id?:string}` | `{success:boolean,stat:{id:string,name:string,type:'file'\|'folder',mimeType:string,size:number,path:string,parentId:string|null,created:number,modified:number,accessed:number,permissions:{read:boolean,write:boolean,execute:boolean},sha256:string|null,tags:string[]}}` | `NOT_FOUND` `File not found`; `PERMISSION_DENIED` `Shared file metadata requires fs:metadata or the matching media read grant` |
| `nova:fs:rename` | `novaOS.fs.rename` | Varies by path or user selection | none | `{path\|id, name}` | `{success, name}` | `NOT_FOUND`; `PERMISSION_DENIED`; `UNAVAILABLE` `User confirmation is required to rename a shared file`; `INVALID_ARGS` `name is required` |
| `nova:fs:move` | `novaOS.fs.move` | Varies by path or user selection | none | `{path\|id, destPath}` (destination parent) | `{success, path}` | `NOT_FOUND` (`File not found`, `Destination folder not found`); `PERMISSION_DENIED` (move grant / `shared:/media:` roots / `Destination folder is outside this app's data directory`) |
| `nova:media:query` | `novaOS.media.query` | Matching media permission | none | `{type:'all'\|'image'\|'audio'\|'video',offset?:number,limit?:number}` | `{success:boolean,files:{id:string,name:string,type:'image'\|'audio'\|'video',mimeType:string,size:number,created:number,modified:number,path:string}[]}` (filtered by readability) | `INVALID_ARGS` `type must be all, image, audio, or video`; `PERMISSION_DENIED` `Media queries require a matching media-read grant, fs:metadata, or fs:access`; `UNAVAILABLE` `NovaByte MediaStore is unavailable` |
| `nova:fs:watch` | `novaOS.fs.watch` | **`fs:watch`** (grant row) | 8 watchers/app; pushes 60/min | `{path:string,watcherId?:string}` (id honored only if unused or own; pattern `^w_[a-z0-9_]{4,64}$`) | `{success:boolean,watcherId:string,path:string}` | `NOT_FOUND`; `PERMISSION_DENIED` (read-parity: watching is reading); `RATE_LIMITED` `Max 8 watchers per app`. Push: `nova:fs:changed {watcherId:string,path:string,kind:'created'\|'changed'\|'deleted',timestamp:string}`, polled every 2000 ms, debounced 300 ms; rate-limited events are dropped (snapshot advanced) |
| `nova:fs:unwatch` | `novaOS.fs.unwatch`, `watch.unwatch` | None | none | `{watcherId:string}` | `{success:boolean,cleared:boolean}` (idempotent; foreign id = `cleared:false`) | — |

### 5.3 File and system dialogs — user-mediated

All are **interactive** (10-min shim timeout). Picking grants scoped access: VFS node ids join `sandbox.pickedFileIds`; host paths must round-trip the trusted picker (absolute path, basename match, regular file, no symlinks on write).

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:files:open` | `nova.files.open(options)` | None | none | `{title?:string,startPath?:string,accept?:string|string[]}`; title is truncated to 100 chars; `startPath` is used only when a string ≤4096 chars | `{cancelled:false,file:{id:string,name:string,content:string,mimeType:string,size:number,path:string,encoding?:'base64'}}` (+ scoped access granted); cancel `{cancelled:true}` | `INVALID_ARGS` (invalid accept array); `UNSUPPORTED_TYPE` `Selected file is not available as text`; `FILE_TOO_LARGE` (> **10 MB**); `PICKER_ERROR`; `PERMISSION_DENIED` (VFS resolve) |
| `nova:files:save` | `nova.files.save(options)` | None | none | `{content:string,mimeType?:string,filename?:string,title?:string,startPath?:string}` (`content` ≤ 10 MB UTF-8; filename truncated to 255 chars, title to 100; `startPath` used only when a string ≤4096 chars) | `{cancelled:false,file:{id:string,name:string,mimeType:string,size:number,path:string}}`; cancel `{cancelled:true}` | `INVALID_ARGS` `content must be a string up to 10 MB`; `PICKER_ERROR`; `UNAVAILABLE` `User confirmation is required to overwrite a shared file`; `PERMISSION_DENIED` |
| `nova:dialog:open` | `novaOS.dialog.pickOpen({style:'system'})` | None | none | `{title?:string,accept?:string|string[]}`; title is dialog subtitle; `accept` filters selectable files | `{success:true,file:{id:string,name:string,content:string,encoding?:'base64',mimeType:string,size:number,path:string}}`; cancel `{cancelled:true}` | `INVALID_ARGS` (invalid accept array); `PERMISSION_DENIED` `Selected file is outside this app's accessible files` |
| `nova:dialog:save` | `novaOS.dialog.pickSave({style:'system'})` | None | none | `{title?:string,suggestedName?:string,content?:string\|JSON-serializable,mimeType?:string}`; `title` is subtitle, `suggestedName` preselects a matching existing file; raw `accept`/`filter` are display hints only in save mode; unrecognized MIME values fall back to filename inference or `text/plain` | `{success:true,file:{id:string,name:string,path:string}}`; cancel `{cancelled:true}` | `WRITE_ERROR` `Failed to write file`; `PERMISSION_DENIED` `Selected folder is outside the accessible files`; `UNAVAILABLE` (confirmation unavailable when overwriting a shared file) |
| `nova:sysdialog:open` | `novaOS.dialog.pickOpen` (default style) | None | none | `{title?:string,startPath?:string,accept?:string|string[],multiple?:boolean}`; title truncated to 100 chars, startPath used only when a string ≤4096 chars; only literal `multiple:true` enables multi-select | `{success:true,file:FileDescriptor,files:FileDescriptor[]}` (both returned; `file` is the first result and `files` is always an array; descriptor: `{id:string,name:string,content:string,encoding?:'base64',mimeType:string,size:number,path:string}`); cancel `{cancelled:true}` | `UNAVAILABLE` `SystemDialogs not loaded`; `INVALID_ARGS`; `PERMISSION_DENIED` `Selected file is outside this app's accessible files`; `LIMIT_REACHED` (multi > **25**); `DIALOG_ERROR` |
| `nova:sysdialog:save` | `novaOS.dialog.pickSave` (default) | None | none | `{title?:string,startPath?:string,suggestedName?:string,accept?:string|string[],content?:string\|JSON-serializable,mimeType?:string}`; title truncated to 100 chars, suggestedName to 255; startPath used only when a string ≤4096 chars; accept is a file-type hint, not content validation; output is limited to 10,000,000 bytes; unrecognized MIME values fall back to filename inference or `text/plain` | `{success:true,file:{id:string,name:string,path:string}}` for VFS save or `{success:true,file:{name:string,path:string,size:number,mimeType:string}}` for host-path save (`O_NOFOLLOW`/`O_EXCL`, mode 0600, truncate+write+sync); cancel `{cancelled:true}` | `INVALID_ARGS` (invalid accept array); `PERMISSION_DENIED` `Selected folder is outside the accessible files`; `UNAVAILABLE` (confirm unavailable); `WRITE_ERROR` (including content >10,000,000 bytes) |

For picker `accept`: array form must have ≤20 string entries, each a MIME (`a/b` pattern) or extension (`.ext`) of ≤64 chars; malformed arrays return `INVALID_ARGS`. String form is passed through without validation when ≤512 chars; longer strings are silently treated as no filter. On the custom `nova:dialog:open` picker, MIME rules match MIME type (including `type/*`) and extension rules match filename suffix; unknown MIME files remain selectable. In `nova:sysdialog:save`, `accept` only supplies a file-type hint and does not validate saved content. The custom save dialog's `accept` and `filter` fields are display-only; use `nova:files:save` or `nova:sysdialog:save` when selecting a save format. Overwriting an existing host file requires `window.confirm` unless the app holds `fs:access`.

### 5.4 Storage — per-app key-value

Storage is private to the calling app; apps cannot access another app’s data.

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:storage:get` | `novaOS.storage.get` | None | none | `{key:string}` (coerced to string; non-empty, only letters, digits, `_`, `-`, `.`, and spaces) | `{success:boolean,value:any|null}` — `value` is `null` only when the key is absent | `INVALID_ARGS` `Invalid storage key`; `STORAGE_READ_FAILED` (storage service failure) |
| `nova:storage:set` | `novaOS.storage.set` | None | none | `{key:string,value:any}`; key follows get rules; `null`/missing value is stored as `''`; other values must be JSON-serializable and are stored as structured values; max **5 MiB UTF-8 bytes** (string values are measured as-is; other values by JSON serialization) | `{success:true}` | `INVALID_ARGS` (`Invalid storage key`, `Value is not JSON-serializable: ${e.message}`); `STORAGE_FULL` (`Value exceeds 5242880 byte limit`, per-(owner,app) quota `Storage quota exceeded`, per-user `Account storage quota exceeded`) |
| `nova:storage:delete` | `novaOS.storage.remove` | None | none | `{key:string}` (same key validation as get) | `{success:true}` | `INVALID_ARGS` `Invalid storage key`; `ERROR` |
| `nova:storage:clear` | `novaOS.storage.clear` | None | none | `{}` | `{success}` (own owner+app rows only) | `ERROR` |
| `nova:storage:keys` | `novaOS.storage.keys` | None | none | `{}` | `{success:boolean,keys:string[]}` | `ERROR` |
| `nova:storage:usage` | `novaOS.storage.usage` | None | none | `{}` | `{usage, budget}` (app storage usage and quota) | `ERROR` |

### 5.5 Data portability — own namespace only

Export and backup envelopes are checksummed and restricted to the app that created them. Secrets are never included.

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:data:export` | `nova.data.export`, `novaOS.data.export` | **`data:export`** | none | `{keys?:string[],prefix?:string}` (selector required; `keys` ≤ 1000 entries) | `{success:boolean,envelope:DataEnvelope}` (`kind:'export'`) | `INVALID_ARGS` (`keys is limited to 1000 entries per export`, no selector) |
| `nova:data:import` | `nova.data.import`, `novaOS.data.import` | **`data:export`** | none | `{envelope:DataEnvelope}` (`kind:'export'`) | `{success:boolean,importedKeys:number,failedKeys:{key:string,reason:string}[]}` — merge-only, never deletes absent keys | `POLICY_BLOCKED` (foreign envelope); `INVALID_ARGS` (kind mismatch, bad storage object, `envelope checksum mismatch — the data is corrupt or was modified`) |
| `nova:data:backup` | `nova.data.backup`, `novaOS.data.backup` | **`data:backup`** | none | `{}` | `{success:boolean,envelope:DataEnvelope}` (`kind:'backup'`, full namespace) | `ERROR` |
| `nova:data:restore` | `nova.data.restore`, `novaOS.data.restore` | **`data:backup`** | none | `{envelope:DataEnvelope,clearFirst?:boolean}` | `{success:boolean,restoredKeys:number,cleared:boolean,failedKeys:{key:string,reason:string}[]}` (per-key over-cap failures don't fail the call) | `POLICY_BLOCKED`; `INVALID_ARGS` (kind/checksum) |

### 5.6 Appearance

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:appearance:get` | `nova.appearance.get` | None | none | `{}` | `{theme:string,accentColor:string|null,highContrast:boolean,reduceMotion:boolean,transparentSurfaces:boolean}`; defaults are `nova-dark`, `null`, `false`, `false`, and `true` | — |
| `nova:appearance:set` | `nova.appearance.set` | None | **10/min** `Max 10 appearance updates per minute` | `{appearance:{theme?:string,accentColor?:string|null,highContrast?:boolean,reduceMotion?:boolean,transparentSurfaces?:boolean}}`; `appearance` is nested under the top-level payload key; object must contain at least one key. `theme` must be one of `nova-dark`, `nova-light`, `nord`, `dracula`, `catppuccin`, `tokyo-night`, `gruvbox`; `accentColor` must be `#rrggbb` or `null`; other fields must be booleans. Any unlisted nested key returns `INVALID_ARGS`; extra top-level keys are ignored. | `{success:true,appearance:{theme:string,accentColor:string|null,highContrast:boolean,reduceMotion:boolean,transparentSurfaces:boolean}}` | `INVALID_ARGS` (`appearance must be an object of supported appearance preferences`; `Only theme, accentColor, highContrast, reduceMotion, and transparentSurfaces can be changed`; invalid values use `Invalid value for appearance setting '<key>'`); `POLICY_BLOCKED` `Appearance setting '<key>' is blocked by system policy` |
| `nova:appearance:subscribe` | `nova.appearance.onChange` (first) | None | 1 subscription/sandbox | `{}` | `{success:true,appearance:{theme:string,accentColor:string|null,highContrast:boolean,reduceMotion:boolean,transparentSurfaces:boolean}}` | `ALREADY_SUBSCRIBED` `Already subscribed to appearance changes`; pushes `nova:appearance:changed:event` with the same five-field object |
| `nova:appearance:unsubscribe` | auto (last `off`) | None | none | `{}` | `{success}` | — |

Appearance changes do not require `system:settings`.

### 5.7 Context menu & overlay — require nested-webview grant

All four APIs require the nested-webview manifest opt-in and live `sandbox:nested-webview` grant.

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:context-menu:show` | `nova.contextMenu.show(x,y,items)` | `sandbox:nested-webview` plus the manifest opt-in | none | `{x:number, y:number, items[1-100]: {label:string (non-empty, ≤120), icon?:string (≤64), shortcut?:string (≤32), disabled?:boolean, danger?:boolean, separator?:true}}`; coordinates are Number-converted and must be finite; ≥ 1 selectable item | `{cancelled:boolean, index:number|null}` (menu at host-screen coords, unclamped) | `INVALID_ARGS` (4 message variants); `UNAVAILABLE` `Host context menus are unavailable` |
| `nova:context-menu:hide` | `nova.contextMenu.hide` | as above | none | `{}` | `{success, wasOpen}` | — |
| `nova:overlay:show` | `nova.overlay.show(options)` | as above | none | Top-level `{html:string,css?:string,bounds?:{left?:number,top?:number,width?:number,height?:number}}`; `html` is required (≤100,000 UTF-16 code units); omitted `css` defaults to `''` (≤50,000 code units). `bounds` defaults to `{}`; omitted `left`/`top` default to 0 and omitted dimensions default to the app window dimensions. Each bound is coerced with `Number()`; coordinates must be finite and width/height positive, with no clamp. Other `bounds` keys and unknown top-level keys are ignored. | `{success:boolean,overlayId:string}`; forwards `nova:overlay:event` for click/input/change/submit/keydown on `[data-nova-action]`/`[data-nova-field]` (action/field ≤100, value ≤4096, key ≤64) | `INVALID_ARGS` `Overlay HTML and CSS must be strings within the size limits`; `INVALID_ARGS` `Overlay bounds require finite coordinates and positive dimensions`; `SANITIZE_FAILED`; `RENDER_FAILED` (`Timed out while loading the host overlay` after 15 s, render failure); `CANCELLED` `Overlay was closed before rendering completed` |
| `nova:overlay:hide` | `nova.overlay.hide` | as above | none | `{}` | `{success, wasOpen}` | — |

Overlay content is sanitized with DOMPurify (including removal of the
explicitly forbidden `script`, `iframe`, `object`, `embed`, `base`, `meta`,
and `link` tags and `srcdoc` attributes), then rendered in a sandboxed iframe.
Its CSP blocks scripts, connections, frames, forms, objects, and non-data/blob
images. Sanitization is silent removal, not a way to include active content.

### 5.8 Share / URL / email / download

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:share` | `nova.share(data)`, `novaOS.app.share(data)` | None (the sheet is the consent; file access is checked separately) | **5/min** `Max 5 share sheets per minute` | Top-level `{text?:string,url?:string,fileId?:string,title?:string}`; `text` defaults to `''` and is limited to 4000 characters; `title` defaults to the caller app name (or `Share`) and is truncated to 120 characters; `url` must be credential-free HTTP(S); `fileId` is at most 200 characters; a shared file is at most 25 MiB | action result: Cancel/backdrop/Escape → `{cancelled:true}`; Copy / Open link / Email → `{}`; Send-to-target → `{sharedWith, queued}` | `INVALID_ARGS`; `NOT_FOUND` / `PERMISSION_DENIED` for inaccessible files; `PAYLOAD_TOO_LARGE` above 25 MiB; `UNAVAILABLE` `Share sheet is not available`; `SHARE_FAILED` (action error). Sheet lists ≤ 6 `system:share-target` holders matching the content MIME |
| `nova:open-url` | `nova.openUrl`, `novaOS.app.openUrl` | None | **30/min** `Max 30 browser windows per minute` | `{url:string}` (parses, http/https, no credentials) | `{success:true,windowId:string}` | `INVALID_ARGS` (`A valid HTTP(S) URL is required`, `Only credential-free HTTP(S) links can be opened`); `RATE_LIMITED`; `UNAVAILABLE` (`OS URL service not available`, `No default browser app could be opened`) |
| `nova:open-with` | `nova.openWith`, `novaOS.app.openWith` | None (file must be granted/resolvable) | none | `{fileId:string}` (non-empty, at most 200 characters) | chooser result | `INVALID_ARGS` `A fileId is required`; `NOT_FOUND` `File is unavailable to this app`; `UNAVAILABLE` `Open with chooser is unavailable` |
| `nova:email:open-link` | `nova.mail.openLink`, `novaOS.mail.openLink` | hard caller pin (not a permission string): caller must be `com.nbosp.email`, verified, `NovaByte System`-signed, `manifest.system` | none | `{url:string}` (must parse as credential-free HTTP(S)) | open result | `PERMISSION_DENIED` for every other app |
| `nova:download` | `nova.browser.download(options)` (opt-in); anchor `download` interceptor | None ("the native save dialog itself is the control"; **no size cap**) | none | Top-level `{filename?:string,mimeType?:string,base64Data:string}`; `base64Data` is required, non-empty, and decoded by Node's base64 decoder (invalid characters may be ignored by that decoder). `filename` defaults to `download` when absent, non-string, or empty, and is sanitized to ≤255 UTF-16 code units. `mimeType` is read but does not affect the save operation. Unknown keys are ignored. | `{success:true}` after the save to the user-chosen path; cancel → `{success:false,cancelled:true}` | `INVALID_ARGS` (`base64Data is required`, `base64Data is not valid base64`); `UNAVAILABLE` (file-saving service unavailable); `TIMEOUT` `Save dialog timed out` (5 min); `IO_ERROR` (write/dialog failure) |

### 5.9 App management & Home surface

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:app:launch` | `nova.app.launch`/`nova.apps.launch`, `novaOS.app.launch` | **ANY-of `system:app-launch`, `system:apps`** | **30/min** `Max 30 cross-app launches per minute` | `{appId:string,options?:JsonObject}` — `fileIntent`/`fileId`/`folderId` deleted from app-supplied options | `{success:boolean,windowId:string|null}` | `INVALID_ARGS` `appId is required`; `PERMISSION_DENIED` `Developer Mode must be enabled to launch this app` (devOnly target); `UNAVAILABLE` `Window manager not available` |
| `nova:app:list` | `nova.apps.list`, `novaOS.app.list` | **`system:apps`** | none | `{}` | `{success, apps[{id,name,version,icon,iconUrl,description,categories,verified,system,signer,manifest:{system},source,builtin,devOnly}]}` (icon data-URI ≤ 700 000 chars) | `UNAVAILABLE` `App registry not available` |
| `nova:app:install` | `nova.apps.install(pkg)` | **`system:apps`** | none | Top-level `package` contains a non-null JavaScript object; the raw handler reads only `payload.package`. Its `manifest` must expose truthy `id`, `name`, and `version` values (the IPC handler does not type-check these three); `manifest.entry` must be a string and `files[manifest.entry]` must be a string. Every own `files` value must be a string; the scanner receives each file path and base64-text value. `integrity` must be truthy and pass integrity verification; signature/trust verification must also pass. No IPC byte-size clamp/default is applied. Unknown payload keys beside `package` and unknown package-level keys are ignored; unknown manifest properties are spread into the registered app record; all files are retained subject to scanning and verification. | `{success:true,id:string,name:string,version:string}` (installed package details) | `INVALID_ARGS` `package (a parsed .novaapp object) is required`; `INVALID_PACKAGE` (invalid manifest, missing entry/file, or non-string file value); `MALICIOUS_PACKAGE` (scanner verdict); `SCANNER_UNAVAILABLE` (scanner service missing; fail closed); `SCAN_FAILED` (scanner throws for a file; fail closed); `UNVERIFIED` (use App Manager for unsigned local packages); `TAMPERED`; `UNTRUSTED` (trust store / revocation list); `ALREADY_INSTALLED`; `ERROR` (registration failure) |
| `nova:app:uninstall` | `nova.apps.uninstall(appId)` | **`system:apps`** | none | `{appId:string}` (non-empty; handler does not normalize other values) | `{success:boolean}` (full cleanup: windows, registry, partition, storage, ledger, permissions, notification state, defaults, pins) | self-uninstall refused `An app cannot uninstall itself`; `NOT_UNINSTALLABLE` (built-in / system-signed); `NOT_FOUND`; `UNINSTALL_FAILED` |
| `nova:app:openDefaultAppsSettings` | `nova.apps.openDefaultAppsSettings(category?)` | **`system:apps`** | **12/min** `Max 12 per minute` | `{category:string|null}`; optional facade argument becomes `null` when falsy; handler accepts only a string and otherwise uses `null`. The category is a UI highlight hint only; unknown string values are passed to Settings and ignored there. | `{success:boolean,windowId:string|null}` (opens `com.nbosp.settings` default-apps section) | `RATE_LIMITED` |
| `nova:home:openDefaultAppsSettings` | `nova.home.openDefaultAppsSettings` | None (Home-caller check is the boundary) | **12/min** | `{}` | `{success}` (highlights `home` category) | `PERMISSION_DENIED` unless caller is the currently selected Home app |
| `nova:home:apps:list` | `nova.home.apps.list` | None | none | `{}` | `{success:boolean,apps:{id:string,name:string,version:string,iconUrl:string|null,description:string,categories:string[],system:boolean}[],fullAccess:boolean}` — without `system:apps` only Settings and App Manager are listed; devOnly hidden unless devMode | `PERMISSION_DENIED` `Only the currently selected Home app can list apps`; `UNAVAILABLE` `App registry not available` |
| `nova:home:apps:launch` | `nova.home.apps.launch(appId)` | None (Home-caller; Settings/AppManager always launchable, others need launch grant) | **30/min** `Max 30 Home app launches per minute` | `{appId:string}` (no options passed) | `{success:boolean,windowId:string|null}` | `INVALID_ARGS`; `NOT_FOUND` `App is not registered`; `PERMISSION_DENIED` (devMode, launch grant) |

### 5.10 Window controls

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:window:close` / `nova:window:minimize` / `nova:window:maximize` | `novaOS.window.close/minimize/maximize` | None | none | `{}` | `{success:true}` (best-effort, always success) | — |
| `nova:window:setTitle` | `novaOS.window.setTitle(title)` | None | none | `{title:string}` expected; handler applies `String(title ?? '')` to any supplied JavaScript value and truncates to 200 UTF-16 code units | `{success:boolean}` | — |
| `nova:window:resize` | `novaOS.window.resize(width,height)` | None | none | `{width:number,height:number}` expected; handler applies base-10 `parseInt` to each supplied value; invalid or below 100 independently defaults to 800 (width) or 600 (height); no upper bound; unmaximizes | `{success:boolean}` | — |
| `nova:window:getState` | `novaOS.window.getState` | None | none | `{}` | `{success, id, x, y, width, height, maximized, minimized}` | `NOT_FOUND` `Window not found` |

### 5.11 Clipboard

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:clipboard:read` | `novaOS.clipboard.readText` | **`clipboard:read`** | none | `{}` | `{success, text}` — falls back to the host's last written value (`OS.clipboard`) when `navigator.clipboard` fails | `PERMISSION_DENIED` `clipboard:read permission required for clipboard access` |
| `nova:clipboard:write` | `novaOS.clipboard.writeText(text)` | **`clipboard:write`** | none | `{text:string}` expected; the handler does not type-check or stringify it. Missing or `null` becomes `''`; `0` and `false` are preserved and passed to the clipboard API. Unknown payload keys are ignored. | `{success:boolean}`; side effect: `OS.clipboard` + history (max 30) | `CLIPBOARD_UNAVAILABLE` `Could not write to the system clipboard: <err>` |

### 5.12 Permission requests

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:request-permission` | `nova.requestPermission(permission, reason?)`, `novaOS.permissions.request(permission, reason?)` | None (self-service prompt) | prompt engine: **3 per 60 s burst**, then cooldown 5 s base doubling to 15 min cap (denial streak capped at 20) — excess asks are silently auto-denied, no dialog | `{permission:string,reason?:string,permanent?:boolean}`; `permission` is required and must be truthy (the handler does not validate it against a permission-name allowlist); `reason` defaults to `<app.name> wants to access this permission.` when falsy and is otherwise passed through; `permanent` defaults to `true` and only literal `false` disables permanence. Unknown top-level keys are ignored. | `{granted:boolean}` | `INVALID_ARGS` `permission is required`; `ERROR` on throw |
| `nova:permission-rate-limited` | `novaOS.permissions.checkRateLimited` | None | none | `{permission:string}` | `{limited:false}` or `{limited:true,retryAfterMs:number}` | — |

### 5.13 Events bus

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:events:subscribe` | `nova.onEvent` (first listener), `novaOS.events.on/subscribe` | None | 1 subscription per sandbox per name | `{event:string}` — must be in the 18-name allowlist (§6.2); unknown top-level keys are ignored | `{success:boolean, subscribed:string}`; pushes arrive as `nova:events:event {event, data}` | `PERMISSION_DENIED` (sensitive name without `system:events`; missing domain grant — ALL-of model); `INVALID_ARGS` `Event 'X' is not in the subscribable allowlist`; `ALREADY_SUBSCRIBED`; `UNAVAILABLE` `Event bus not available` |
| `nova:events:unsubscribe` | `novaOS.events.unsubscribe` | None (own sandbox only) | none | `{event:string}`; unknown top-level keys are ignored | `{success:boolean, unsubscribed:string}` (always) | — |

### 5.14 App-to-app IPC — `apps:communicate`

Endpoint pattern `^(?:service\|provider):[a-z0-9][a-z0-9._-]{0,127}$`; action pattern `^[a-z0-9][a-z0-9._:-]{0,127}$`. Payloads clamped to the ledger `ipcPayloadBytes` budget (**256 KB** default) on invoke, broadcast, and reply. Rate limit: **20/min per `(appId:type)`** key (invoke and broadcast tracked separately).

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:ipc:register` | `nova.ipc.provide` | **`apps:communicate`** | none | `{endpoint:string}` — must be declared in own `manifest.ipc.exports` | `{success:boolean}` | `INVALID_ARGS` `endpoint must be a valid service: or provider: name`; `PERMISSION_DENIED` `Endpoint is not declared in manifest.ipc.exports`; `UNAVAILABLE` `App sandbox is not active`; `ALREADY_REGISTERED` |
| `nova:ipc:unregister` | `off` from `provide` | **`apps:communicate`** (consistency) | none | `{endpoint:string}` | `{success:boolean}` | `PERMISSION_DENIED` only |
| `nova:ipc:invoke` | `nova.ipc.call` | **`apps:communicate`** (caller) | **20/min** | `{targetAppId:string,endpoint:string,data:string|number|boolean|null|{[key:string]:string|number|boolean|null|(string|number|boolean|null)[]}|(string|number|boolean|null)[]}` | `{targetAppId:string,endpoint:string,result:string|number|boolean|null|{[key:string]:string|number|boolean|null|(string|number|boolean|null)[]}|(string|number|boolean|null)[],providerFields:{[key:string]:string|number|boolean|null|(string|number|boolean|null)[]}}` | `RATE_LIMITED` `Max 20 app IPC calls per minute`; `NOT_FOUND` `Target app does not export this endpoint`; `PERMISSION_DENIED` `Target app has not enabled apps:communicate`; `UNAVAILABLE` `Target endpoint is not running`; `REMOTE_ERROR` (provider error, string truncated 500 chars) / timeout `Target app did not respond before the IPC timeout` (25 s); sandbox closure cancels in-flight calls |
| `nova:ipc:reply` | internal (provider side) | **`apps:communicate`** (defense in depth) | none | `{callId:string,result?:JsonValue,error?:string}`; exactly one reply outcome is used by the active request; `result` is re-clamped to the IPC JSON-safe schema and budget. | `{success:boolean}` | `NOT_FOUND` `IPC request is no longer active` |
| `nova:ipc:broadcast:subscribe` | `nova.ipc.onBroadcast` (first) | **`apps:communicate`** | none | `{action:string}` — must be declared in own `manifest.ipc.receives` | `{success:boolean}` | `PERMISSION_DENIED` `Broadcast action must be declared in manifest.ipc.receives`; `UNAVAILABLE` |
| `nova:ipc:broadcast:unsubscribe` | last `off` | None (no gate) | none | `{action:string}` | `{success:boolean, action:string}` | — |
| `nova:ipc:broadcast` | `nova.ipc.broadcast(action,data)` | **`apps:communicate`** | **20/min** `Max 20 app broadcasts per minute` | `{action:string,data:JsonValue}`; `action` must match the documented action pattern; `data` is normalized to the IPC JSON-safe schema and budget. The handler forwards only `action` and normalized `data`; other keys are ignored. | `{delivered:number}` (count of live, subscribed, still-granted receiver sandboxes) | `INVALID_ARGS` `A valid broadcast action is required` (or invalid data); `RATE_LIMITED` |

Incoming requests/broadcasts reach the provider as pushes (`nova:ipc:request`, `nova:ipc:broadcast` — §6).

### 5.15 Background

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:background:wake-done` | `nova.backgroundWakeDone`, `novaOS.background.wakeDone` | None (scheduler pre-verified `system:background`) | none | `{}` | `{success:true}` (flips the wake-done flag) | — |
| `nova:background:stay-alive` | `nova.stayAliveInBackground(enabled?)`, `novaOS.background.stayAlive(enabled?)` | **`system:background:live`** | none | Raw `{enabled?:boolean}`; the v1 facade sends `enabled !== false` (default `true`), and the v2 facade passes `{enabled:enabled !== false}`. The raw handler also treats every value except literal `false` as enabled. Session-only, never persisted; unknown top-level keys are ignored. | `{success:boolean,enabled:boolean}` | `PERMISSION_DENIED` `system:background:live permission required`; `UNAVAILABLE` `Sandbox not found` |

### 5.16 Networking

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:net:fetch` | patched `fetch`/XHR/`sendBeacon` | **ANY-of `net:internal`, `net:external`** (handler classifies per destination: internal → `net:internal`, else `net:external`) | none (server proxy limits out of scope) | `{url:string,method?:string,headers?:{[name:string]:string}\|[string,string][]\|Headers,body?:string,bodyEncoding?:'utf8'\|'base64'}` — method defaults to `GET`, is uppercased, and must be `GET\|POST\|PUT\|PATCH\|DELETE\|HEAD\|OPTIONS`; base64 bodies capped by configured request-body budget (**16 MiB** default) | `{success:true,status:number,statusText:string,headers:{[name:string]:string},body:string,bodyEncoding:'utf8'\|'base64'}` — textual content types → UTF-8 string; everything else → base64 + `bodyEncoding:'base64'`. Requests time out after **15 s** and response bodies are capped at **8 MiB** while streaming. Active provider HTTP proxy traffic uses the active VPN route. | `INVALID_ARGS`; `PERMISSION_DENIED`; `TIMEOUT`; `PAYLOAD_TOO_LARGE` on oversized body or response; `VPN_ROUTE_DENIED`; `VPN_ROUTE_UNAVAILABLE`; `NETWORK_ERROR`; URL rules: http/https only, metadata hosts hard-denied |
| `nova:net:websocket` | `nova.websocket(url,protocols?)`, `novaOS.net.websocket(url,protocols?)`, patched `WebSocket` | **`net:websocket`** (+ **`net:internal`** for private/first-party destinations) | **4 open sockets/app**, 10 s open timeout | Raw `{url:string,protocols?:string|string[]}`; `url` must be a non-empty absolute ws/wss URL without credentials. The handler does not type-check `protocols`; the WebSocket provider validates it, and invalid input returns `INVALID_ARGS`. No default protocol list. Unknown top-level keys are ignored. | `{success:boolean,wsId:string,readyState:number}`; outbound/incoming frame limit 1 MiB; sends limited to 30/s/app; frames push `nova:net:ws:message` and mirror onto the OS event bus tagged with the owning appId. Active provider sockets use a tunnel-bound agent and VPN DNS. Incoming size is checked after Chromium's native delivery/buffering. | `INVALID_ARGS` for invalid/missing URL or protocols; `RESOURCE_LIMIT`; `CONNECT_FAILED` if the connection errors/closes before opening; `TIMEOUT`; `VPN_ROUTE_DENIED`; `VPN_ROUTE_UNAVAILABLE` |
| `nova:net:ws:send` | handle `send(data)` | None | **30/s/app** | `{wsId:string,data:JsonValue}`; data is JSON-stringified when an object, `null` becomes `''`, and other values use `String(value)`. The resulting frame must be ≤1 MiB; extra keys are ignored. | `{success:true}` | `PAYLOAD_TOO_LARGE`; `RATE_LIMITED`; `UNAVAILABLE`; `INVALID_ARGS`; `NOT_FOUND`; `INVALID_STATE` |
| `nova:net:ws:close` | handle `close(code,reason)` | None | none | `{wsId:string,code?:number,reason?:string}`; `wsId` is required; omitted/null `code` defaults to 1000, `reason` is passed to the WebSocket provider without an IPC-side default. Extra keys are ignored. | `{success:true}` (even for unknown ids; map entry deleted) | Provider close validation errors are swallowed (best-effort) |
| `nova:vpn:register` | `nova.vpn.registerProvider(config)` / `novaOS.vpn.registerProvider(config)` | **`vpn:provider`** | none | `{config:JsonObject}` — nested restricted WireGuard profile; serialized UTF-8 size ≤16 KiB | `{registered:true, providerId:string}` | `PERMISSION_DENIED`; `INVALID_ARGS`; `VPN_ENFORCEMENT_UNAVAILABLE`; `VPN_PROVIDER_ERROR` |
| `nova:vpn:remove` | `nova.vpn.removeProvider` / `novaOS.vpn.removeProvider` | **`vpn:provider`** | none | `{}` (calling app identity is host-derived) | `{removed:boolean, providerId?}` | `PERMISSION_DENIED`; `VPN_PROVIDER_ERROR` |
| `nova:vpn:status` | `nova.vpn.getStatus` / `novaOS.vpn.getStatus` | **`vpn:provider`** | none | `{}` | `{registered:boolean, active:boolean}` for the calling app | `PERMISSION_DENIED`; `VPN_PROVIDER_ERROR` |

Localhost, private-network, and local-domain destinations are treated as internal; other public destinations are external. Reserved metadata destinations are blocked. The matching network permission is checked for each request.

### 5.17 Notifications — `device:notifications` on every channel

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:notifications:show` | `novaOS.notifications.show` | **`device:notifications`** | **10/min** `Max 10 notifications per minute` | `{title?:string (non-empty, ≤120; otherwise 'Notification'), body?:string (≤500; otherwise ''), type?:'info'\|'success'\|'warning'\|'error' (otherwise 'info'), icon?:string (22-id allowlist; otherwise null), action?:string (settings/open-settings/openSettings/open-store; otherwise null), actionLabel?:string (≤40 when action is allowed)}`; unsupported keys are dropped | `{success:true}` | `UNAVAILABLE` (service down, checked before rate-limit burn); `PERMISSION_DENIED`; `RATE_LIMITED` |
| `nova:notifications:post` | `novaOS.notifications.post(options)` | **`device:notifications`** | new **10/min** / tagged update **60/min** (`Max 10 notification posts per minute` / `Max 60 notification updates per minute`) | `{channelId?:string (1–64; default 'general'), tag?:string (1–64; invalid values become absent), title?:string, body?:string, type?:string, icon?:string, actions?:{id:string (1–40 slug),label:string (non-empty, ≤40)}[], progress?:{value?:number,max?:number,indeterminate?:boolean}}`; title/body/type/icon use the `show` defaults/clamps; at most 3 valid actions are retained; `progress.max` defaults to 100 and is floored/clamped to 1–100000; unless `indeterminate:true`, `value` must be finite and is floored/clamped to 0..max, otherwise progress is omitted; unsupported keys are dropped | `{success:boolean, posted:boolean, updated:boolean, id:string|null, importance:string}`; muted channel → `{success:true, posted:false, reason:'CHANNEL_MUTED', importance}`; omitted `actions`/`progress` on a tagged update inherit their prior values, while explicit `[]`/`null` clears them | `PERMISSION_DENIED`; `UNAVAILABLE`; `INVALID_ARGS` (unknown channel); `RATE_LIMITED` |
| `nova:notifications:createChannel` | `novaOS.notifications.createChannel(id,name,importance)` | **`device:notifications`** | 32 channels/app | `{id:string (1–64, `^[a-zA-Z0-9_-]+$`), name:string (non-empty, ≤60), importance?:'none'\|'low'\|'default'\|'high', description?:string (≤200)}`; omitted or unrecognized importance and `'none'` become `'default'`; importance is locked at creation; raw IPC supports description, but the facade does not expose it | `{success:boolean, created:boolean, channel:{id:string,name:string,importance:string}}` | `PERMISSION_DENIED`; `UNAVAILABLE`; `INVALID_ARGS`; `LIMIT_REACHED` |
| `nova:notifications:cancel` | `novaOS.notifications.cancel(id)` | **`device:notifications`** | none | Raw IPC `{id?:string,tag?:string}`; at least one must be a non-empty string; when both are valid, `tag` takes precedence. The facade accepts only `id:string` and sends top-level `{id:string}`. Unknown top-level keys are ignored. | `{success:true, removed:boolean}` | `PERMISSION_DENIED`; `UNAVAILABLE`; `INVALID_ARGS` |
| `nova:notifications:cancelAll` | `novaOS.notifications.cancelAll` | **`device:notifications`** | none | `{}` | `{success:true}` | `PERMISSION_DENIED`; `UNAVAILABLE` |
| `nova:notifications:clear` | `novaOS.notifications.clear` | **`device:notifications`** | none | `{}` | `{success:true}` (clears this app's notifications) | `PERMISSION_DENIED`; `UNAVAILABLE` |
| `nova:notifications:consumeActions` | `novaOS.notifications.consumeActions` | **`device:notifications`** | none | `{}` | `{success:true,actions:{appId:string,notifId:string,tag:string|null,actionId:string,label:string,title:string,clickedAt:number}[]}` (pull queue; ≤ 20 pending clicks/app; action clicks are **never pushed**) | `PERMISSION_DENIED`; `UNAVAILABLE` |

The 22 accepted notification icon ids are `archive`, `bell`, `bookmark`,
`box`, `clock`, `file`, `folder`, `globe`, `image`, `layout`, `lock`,
`monitor`, `music`, `package`, `play`, `refresh`, `search`, `sound`, `star`,
`unlock`, `users`, and `x`. Unknown icon values fall back to no icon in app
payloads. For v2 actions, invalid entries are dropped; the action identifiers
must be 1–40 characters matching `^[a-zA-Z0-9_-]+$`. The notification panel
retains recent notifications. Every channel rejects with
`PERMISSION_DENIED` (`device:notifications permission required`) when the
app lacks `device:notifications`.

### 5.18 Settings & wallpaper

Apps can read supported public settings such as theme, region, timezone, and username. Only a subset of settings can be changed through the app API; credentials and security-sensitive settings are not exposed.

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:settings:get` | `novaOS.settings.get(key)` | **`system:info`** | none | `{key:string}` (non-empty and in the case-sensitive readable allowlist) | `{success:boolean,value:JsonValue}` (value may be `undefined` when unset) | `INVALID_ARGS` `key is required`; `PERMISSION_DENIED` `system:info permission required` / `Settings key '<key>' is not readable by apps` |
| `nova:settings:set` | `novaOS.settings.set(key,value)` | **`system:settings`** — wallpaper keys (`wallpaperId`, `customWallpaper`) are exempt from the grant but still allowlist-bound | none | `{key:string,value:JsonValue}`; key must be writable; wallpaper values follow the named preset/string-or-null rules in §5.18 | `{success:boolean}` | `PERMISSION_DENIED` (grant / non-writable key); `POLICY_BLOCKED` `Wallpaper changes are disabled by system policy`; `INVALID_ARGS` (wallpaper value validation when WallpaperService is available) |
| `nova:wallpaper:set` | `nova.wallpaper.set` | None (documented exemption; `prohibitWallpaperChange` policy still applies) | none | `{key: 'wallpaperId'\|'customWallpaper', value}` — `wallpaperId` preset ids: `stock-blue/dark/light/green/purple/red/gray/teal`, or null/'' to clear; `customWallpaper` any string (data URL in practice), null/'' to clear | `{success}` | `INVALID_ARGS` `key must be 'wallpaperId' or 'customWallpaper'` (+ preset-id/type validation); `POLICY_BLOCKED` |

### 5.19 Registry

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:reg:get` | `novaOS.registry.get/stat` | **`registry.read`** | engine quotas (below) | `{path:string}` (bare key path = key default; `(default)` segment addressing; `\` and `/` both accepted) | `{found:boolean,path:string,type?:string,data?:JsonValue,lastModified?:number,expanded?:string}` | `UNAVAILABLE` `Registry service not available`; engine codes (`INVALID_ARGS`, `NOT_FOUND`-ish parse errors); `HKNS/security` read needs `registry.system` |
| `nova:reg:set` | `novaOS.registry.set` | **`registry.write`** | path depth ≤ 16; name ≤ 64; value ≤ 256 KB | `{path:string,value:JsonValue,type?:string}` | `{success:boolean,path:string,type:string}` | `INVALID_ARGS` `value is required (null is only valid for REG_JSON)`; `PERMISSION_DENIED` (hive rules: own HKNA only, HKNS needs system app, HKNU needs `registry.system` or manifest `registryScopes.write` prefix, HKND needs Developer Mode, HKNS/security needs `registry.system`); per-key ACL `key ACL denies write: <reason>`; `INVALID_VALUE`; `QUOTA_EXCEEDED` |
| `nova:reg:delete` | `novaOS.registry.remove` | **`registry.write`** | none | `{path:string,recursive?:boolean}` | `{success:boolean,path:string,removed:string}` | `INVALID_ARGS` `path must name a value or key`; `SUBTREE_NOT_EMPTY` (keys without `recursive`) |
| `nova:reg:list` | `novaOS.registry.list` | **`registry.read`** | none | `{path:string}` | Raw `{path:string,keys:string[],values:{[name:string]:{type:string,data:JsonValue,lastModified:number,expanded?:string}},link?:string}` (value paths list as leaves) | `NOT_FOUND` `no such key: <path>` |
| `nova:reg:export` | `novaOS.registry.export` | **`registry.read`** | none | `{path:string}` | `{path:string,data:JsonValue}` | engine codes |
| `nova:reg:import` | `novaOS.registry.import` | **`registry.write`** | none | `{path:string,data:JsonValue}` | `{success:boolean,path:string,merged:number}` | `INVALID_ARGS` `import needs a target key path`; engine codes |

Registry changes can be observed through `novaOS.registry.watch` when the app has `registry.read`.

### 5.20 Alarms — `system:schedule`

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:alarms:create` | `novaOS.alarms.create(options)` | **`system:schedule`** | 32 alarms/app | `{name:string,when?:number,periodMinutes?:number}`; `name` must match `^[\w.:\-]{1,64}$`; exactly one non-null value of `when` or `periodMinutes` is required. `when` is a finite future epoch-millisecond number no more than one year ahead and is floored. `periodMinutes` is a finite number ≥15 and is floored (no upper bound). Omitted counterpart has no default; extra top-level keys are ignored. Same-name create replaces an existing alarm. | `{success:boolean,replaced:boolean,alarm:{name:string,when:number|null,periodMinutes:number|null,scheduledTime:number}}` (same-name create replaces, no cap burn) | `INVALID_ARGS` (constraint messages quote the limits); `RATE_LIMITED` `Max 32 alarms per app` |
| `nova:alarms:clear` | `novaOS.alarms.clear(name)` | **`system:schedule`** | none | `{name:string}` matching `^[\w.:\-]{1,64}$`; no default; other keys are ignored | `{success:boolean, cleared:boolean}` | `INVALID_ARGS` `a valid alarm name is required` |
| `nova:alarms:getAll` | `novaOS.alarms.getAll` | **`system:schedule`** | none | `{}` | `{success:boolean,alarms:{name:string,when:number|null,periodMinutes:number|null,scheduledTime:number}[]}` (own app only) | — |

Alarms fire into **live** sandboxes only (running window or Tier-2 keep-alive); while fully closed, periodic alarms skip to the next occurrence and missed one-shots queue (≤ 8, newest kept) for delivery right after the next `nova:ready`. Timer delays clamped to 2^31−1 ms; persistence is registry-first (`HKNS/apps/alarms`) with localStorage fallback; alarms do **not** post notifications by themselves.

### 5.21 Secrets — `secrets:store`

Secrets are encrypted at rest when persistence is available and isolated per app. Limits: **64 secrets per app, 8 KB per value, and 128-character keys**. A key must be a string of 1–128 characters, contain no U+0000–U+001F or U+007F control characters, have no leading or trailing whitespace, and not equal `__proto__`, `constructor`, or `prototype`.

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:secrets:set` | `novaOS.secrets.set` | **`secrets:store`** | 64/app | `{key:string, value:string}` | `{success:true, persisted:boolean}` (`persisted:false` means the value remains available in memory for this session but was not saved to disk) | `PERMISSION_DENIED` `secrets:store permission required`; `INVALID_ARGS` with exact messages `secret key must be 1-128 characters with no control characters`, `secret value must be a string`, `secret value is limited to 8192 bytes`, or `invalid appId`; `RATE_LIMITED` `Max 64 secrets per app` (65th new secret; replacement at cap is allowed) |
| `nova:secrets:get` | `novaOS.secrets.get` | **`secrets:store`** | none | `{key:string}` | `{success:true, value:string|null}` (plaintext; absent, invalid key, or unauthenticated/tampered ciphertext returns `null`) | `PERMISSION_DENIED` `secrets:store permission required`; invalid keys resolve `{success:true, value:null}` and do not reject |
| `nova:secrets:delete` | `novaOS.secrets.delete` | **`secrets:store`** | none | `{key:string}` | `{success:true, deleted:boolean}` | `PERMISSION_DENIED` `secrets:store permission required`; invalid keys resolve `{success:true, deleted:false}` and do not reject |
| `nova:secrets:keys` | `novaOS.secrets.keys` | **`secrets:store`** | none | `{}` | `{success:boolean,keys:string[]}` (sorted, own app) | — |

### 5.22 Push — `push:receive`

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:push:register` | `novaOS.push.register` | **`push:receive`** | none | `{}`; raw handler ignores all payload fields; the facade sends no token. The host reuses its own valid stored token or generates a new one. | `{success:boolean,token:string,endpoint:string,queued:number,replaced:boolean,subscribed:boolean}` — the token + publish endpoint are handed to the app; delivery ladder re-checks the grant on every message (live push → Tier-1 wake → OS notification → data queue ≤ 8) | CSPRNG-unavailable failure (token generation fails closed) |
| `nova:push:unregister` | `novaOS.push.unregister` | **`push:receive`** | none | `{}` | `{success}` (drops token AND queue) | — |

Inbound budgets (enforced by the delivery ladder, not the register call): title ≤ 200, body ≤ 2000, data ≤ 4096 bytes, id ≤ 64, host queue ≤ 8, reconnect backoff 1/2/5/15 s; server retains at most 64 pending messages per token for seven days and retries until host acknowledgement; delivery is at-least-once, so apps should deduplicate by `id`. OS-attributed notification rung shares the 10/min notification rate limit.

### 5.23 Badge — `system:badge`

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:badge:set` | `novaOS.badge.set(value)` | **`system:badge`** | **30/min** `Max 30 badge updates per minute` | Raw payload has top-level `{count?:number}` or `{text:string}`. `count` must be finite and in 0–999; it is floored (not clamped), and 0 clears. `text` is trimmed and must then be 1–4 characters. The facade sends a numeric argument as top-level `{count:number}`; otherwise it passes the supplied value through as the raw payload (which must be an object with a supported key). If both raw keys are present, `count` takes precedence. Wrong types/ranges and missing keys return `INVALID_ARGS`; other keys are ignored. | `{success:boolean,badge:{count:number}|{text:string}|null}` (session-only taskbar badge; `nova-badge-changed` + taskbar refresh) | `PERMISSION_DENIED`; `RATE_LIMITED`; `INVALID_ARGS` |
| `nova:badge:clear` | `novaOS.badge.clear` | **`system:badge`** | none | `{}` | `{success, cleared}` | `PERMISSION_DENIED` |

### 5.24 Devices

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:device:geolocation` | `novaOS.geolocation.getCurrentPosition(options?)` | **`device:geolocation`** | none | Raw payload `{options?:{timeout?:number,enableHighAccuracy?:boolean,maximumAge?:number}}`; this is the only supported nesting, and top-level `timeout`, `enableHighAccuracy`, or `maximumAge` fields are ignored. `timeout` and `maximumAge` are milliseconds; Linux `timeout` defaults to 30000 ms, rounds fractions up and clamps at 30000 ms (zero returns `TIMEOUT`), while `maximumAge` is accepted but not applied. Linux requires finite non-negative `timeout` and boolean `enableHighAccuracy`; non-Linux forwards options to the browser provider. | `{success:boolean,coords:{latitude:number,longitude:number,altitude:number|null,accuracy:number,altitudeAccuracy:number|null,heading:number|null,speed:number|null},timestamp:number}`; `timestamp` is epoch milliseconds | `GEOLOCATION_ERROR`; `TIMEOUT`; `UNAVAILABLE`; `INVALID_ARGS`; `PERMISSION_DENIED` |
| `nova:device:camera` | `novaOS.media.checkCamera`, `getUserMedia` pre-check | **`device:camera`** | none | `{}` | `{success, authorized:true}` — **authorization-only**; the stream itself comes from in-document `getUserMedia` | `PERMISSION_DENIED` |
| `nova:device:microphone` | `novaOS.media.checkMicrophone`, `getUserMedia` pre-check | **`device:microphone`** | none | `{}` | `{success, authorized:true}` | `PERMISSION_DENIED` |

For raw IPC, wrap the options object in the payload, for example:
`nova.ipc('nova:device:geolocation', {options:{timeout:5000, enableHighAccuracy:true}})`.
The facade instead takes that inner object directly:
`novaOS.geolocation.getCurrentPosition({timeout:5000, enableHighAccuracy:true})`.
On Linux, `timeout` must be a finite, non-negative number of milliseconds;
it defaults to 30000, fractional values are rounded up, values are capped at
30000, and zero returns `TIMEOUT`. `enableHighAccuracy` must be boolean. Linux
accepts but does not validate or apply `maximumAge`, and ignores unrecognized
option keys. Non-Linux development builds forward the options unchanged to
`navigator.geolocation.getCurrentPosition`; that browser provider applies
supported `PositionOptions` such as `maximumAge`, and handles unrecognized
keys according to its own behavior.

Embedded-page permission requests are limited: `media` allowed iff camera **OR** microphone granted (ANY-of); browser-level `geolocation` is always denied and apps must use `novaOS.geolocation`; `fullscreen`/`pointerLock` always denied; everything else default-deny.

### 5.25 Calendar & contacts — shared OS stores

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:calendar:read` | `nova.calendar.list`, `novaOS.calendar.list` | **`calendar:read`** | none | `{}` | `{success:boolean,events:{id:string,title:string,date:string,timeStart:string,timeEnd:string,desc:string,color:string}[]}` — **all** events in the shared store (no per-app scoping) | `PERMISSION_DENIED` |
| `nova:calendar:write` | `nova.calendar.save(event)`, `novaOS.calendar.save(event)` | **`calendar:write`** | none | Payload is `{event:{id?:string,title:string,date:string,timeStart?:string,timeEnd?:string,desc?:string,color?:string}}`; all event fields are nested under `payload.event`, not at payload top level. `title` must be a non-empty string and is trimmed; `date` must match `YYYY-MM-DD`; omitted/non-string `timeStart`, `timeEnd`, and `desc` default to `''`; an invalid or omitted `id` is replaced by a random id; unknown nested fields are stripped; unsupported colors default to `#58a6ff` (first of 8 frozen colors). | `{success:boolean,event:{id:string,title:string,date:string,timeStart:string,timeEnd:string,desc:string,color:string}}` (emits `calendar:updated`) | `INVALID_EVENT` `Event must have a title and a YYYY-MM-DD date` |
| `nova:calendar:delete` | `nova.calendar.remove(id)`, `novaOS.calendar.remove(id)` | **`calendar:delete`** | none | `{id:string}` (non-empty; ids are compared as strings, with no trimming or length clamp) | `{success:boolean, removed:boolean}` | `INVALID_ID` `id must be a non-empty string` |
| `nova:contacts:read` | `nova.contacts.list`, `novaOS.contacts.list` | **`contacts:read`** | none | `{}` | `{success:boolean,contacts:{id:string,name:string,email:string,phone:string,notes:string}[]}` — all contacts | `PERMISSION_DENIED` |
| `nova:contacts:write` | `nova.contacts.save(contact)`, `novaOS.contacts.save(contact)` | **`contacts:write`** | none | Payload is `{contact:{id?:string,name:string,email?:string,phone?:string,notes?:string}}`; all fields are nested under `payload.contact`. `name` must be a non-empty string and is trimmed; omitted/invalid `id` becomes a random id; omitted/non-string `email`, `phone`, and `notes` become `''`; unknown nested fields are stripped. | `{success:boolean,contact:{id:string,name:string,email:string,phone:string,notes:string}}` (emits `contacts:updated`) | `INVALID_CONTACT` `Contact must have at least a name` |
| `nova:contacts:delete` | `nova.contacts.remove(id)`, `novaOS.contacts.remove(id)` | **`contacts:delete`** | none | `{id:string}` (non-empty; no trimming or length clamp) | `{success:boolean, removed:boolean}` | `INVALID_ID` |

### 5.26 System info & locale

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:system:info` | — (raw only) | **`system:info`** | none | `{}` | `{success, os:{version, securityPatch, username, uptime}}` — note `username` is exposed to any app holding `system:info` (stricter than `nova:ready`) | `PERMISSION_DENIED` |
| `nova:locale:get` | `novaOS.locale.get()` | None | none | `{}` | `{success, locale, region, timeZone, firstDayOfWeek}` | — |

### 5.27 Mail

Proxied to the local server `/api/email/*` with the app identity attached; shared error: 401 → `UNAVAILABLE` `No email account connected — open the Email app and connect an account first`.

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:mail:session` | `nova.mail.connect/disconnect/restore`, v2 twins | **`mail:write`** | none | `{action:'connect', account:{type:string,host:string,user:string,pass:string,port?:number|string,ssl?:boolean}}`, `{action:'disconnect'}`, or `{action:'restore'}`. `account.ssl` defaults to `true`; a false value is rejected. Connect lowercases `type`, stringifies host/user/pass, and always sends `ssl:true`. | `{success:true,action:'connect'\|'disconnect'\|'restore',data:{ok:true,type:string,user:string,host:string,folders:{path:string,name:string}[]}|{ok:true}|{ok:true,restored:true,type:string,host:string,user:string}|{ok:true,restored:false}}` | `PERMISSION_DENIED` `mail:write permission required`; `INVALID_ARGS` `type, host, user and pass are required`, `Plaintext connections are not supported`, or `Unknown session action`; `UNAVAILABLE` with server `error`, `Connect failed (<status>)`, `Disconnect failed (<status>)`, `Restore failed (<status>)`, a caught error message, or `Mail session request failed` |
| `nova:mail:read` | `nova.mail.account/folders/messages/message/search`, v2 twins | **`mail:read`** | none | `{action?:'account'\|'folders'\|'messages'\|'message'\|'search',uid?:string,query?:string,folder?:string,page?:number|string,limit?:number|string}`. `uid` is required and truthy for `message`; `query` is required and truthy for `search`. Omitted or unrecognized `action` selects `messages`. Truthy query parameters are stringified; the server defaults `folder` to `INBOX`, `page` to `1`, and clamps `limit` to 5–50 (default 20). | `{success:true,action:'account'\|'folders'\|'messages'\|'message'\|'search',data:{ok:true,restored:boolean,type?:string,host?:string,user?:string}|{folders:{path:string,name:string}[]}|{messages:{uid:string\|number,seq:number,seen:boolean,subject:string,from:string,to?:string,date:string|null}[],total:number,page:number,pages:number}|{uid:string\|number,seq:number,seen:boolean,subject:string,from:string,to?:string,date:string|null}|{subject:string,from:string,to:string,cc:string,date:string|null,text:string,html:string|null,attachments:{filename:string,contentType:string,size:number}[]}|{messages:{uid:string\|number,seq?:number,seen:boolean,subject:string,from:string,date:string|null}[]}}` | `PERMISSION_DENIED` `mail:read permission required`; `INVALID_ARGS` `uid is required for action "message"` or `query is required for action "search"`; `UNAVAILABLE` `No email account connected — open the Email app and connect an account first`, server `error`, `Mail read request failed`, or a caught error message |
| `nova:mail:write` | `nova.mail.preview/markRead/move`, v2 twins | **`mail:write`** | none | Preview: `{action:'preview', html:string}`. Batch: `{action:'batch', op?:'read'|'move', uids:string[], dest?:string, folder?:string}`; `op` defaults to `read`, `folder` defaults to `INBOX`, and `uids` must be a non-empty array. Delete is not supported on this channel. | Preview `{success:true, action:'preview', token:string}`. Batch `{success:true, action:'batch', op:'read'|'move'}`. | `PERMISSION_DENIED` `mail:write permission required`; `INVALID_ARGS` `html string is required for action "preview"`, `uids array is required`, or `dest is required for op "move"`; `UNAVAILABLE` `No email account connected — open the Email app and connect an account first`, server `error`, `Preview request failed`, `Mail batch request failed`, or a caught error message |
| `nova:mail:send` | `nova.mail.send`, `novaOS.mail.send` | **`mail:send`** | none | `{to:string, cc?:string, bcc?:string, subject?:string, text?:string, html?:string, smtpHost:string, smtpPort?:number}`; `to` and `smtpHost` must be truthy | `{success:true, messageId:string}` | `PERMISSION_DENIED` `mail:send permission required`; `INVALID_ARGS` `to is required` or `smtpHost is required — the server has no way to infer it from the connected IMAP/POP3/EWS account (they are frequently different hosts)`; `UNAVAILABLE` `No email account connected — open the Email app and connect an account first`, server `error`, `Send failed`, or a caught error message |
| `nova:mail:delete` | `nova.mail.remove`, v2 twin | **`mail:delete`** | none | `{uids:string[], folder?:string}`; `uids` must be a non-empty array; `folder` defaults to `INBOX` | `{success:true, deleted:number}` (`deleted` is the submitted `uids.length`) | `PERMISSION_DENIED` `mail:delete permission required`; `INVALID_ARGS` `uids array is required`; `UNAVAILABLE` `No email account connected — open the Email app and connect an account first`, server `error`, `Mail delete request failed`, or a caught error message |

Email previews use a separate custom allowlist sanitizer, not DOMPurify.
Contents of `script`, `noscript`, `object`, `embed`, `applet`, `frame`,
`frameset`, and `title` elements are removed; document wrapper tags are
stripped, and forms/controls and unrenderable tags are dropped. Event-handler
attributes, `srcdoc`, `action`, and `formaction` are removed. Unsafe URL
schemes and dangerous CSS are removed; remote `<img>` sources are routed
through the image proxy, while remote SVG references are dropped. The preview
CSP disables scripts and external connections. These removals are silent.

### 5.28 Admin — dual gate: permission AND machine admin mode

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:admin:audit` | `nova.admin.auditQuery(filters)`, v2 twin | **`admin:audit`** | none | The filter object itself is top-level; the handler forwards only `userId`, `action`, `resource`, `ipAddress`, `success`, `startDate`, `endDate`, `level`, `limit`, and `offset`. Non-null values of any JS type are stringified; there is no IPC type/range clamp. Unknown keys are dropped. Backend validation/defaults apply to query values. | `{success:boolean,logs:{id:string,timestamp:number,app:string,severity:string,message:string,data:{action?:string,userId?:string,resource?:string,resourceId?:string,success?:boolean,metadata?:{changes?:string[],reportType?:string,action?:string},type?:string,host?:string,user?:string,error?:string,hostname?:string,reason?:string,code?:string,url?:string,recipientCount?:number,attachmentCount?:number,smtpHost?:string}|null}[],pagination:{limit:number,offset:number,total:number},statistics:{total:number,bySeverity:{[severity:string]:number},byApp:{[app:string]:number}}}` | `PERMISSION_DENIED` `This machine is not in admin mode — enable it in Settings first` (server 403); `UNAVAILABLE` |
| `nova:admin:system` | `nova.admin.systemGet/systemSet`, v2 twins | **`admin:system`** | none | `{action:'get'}` \| `{action:'set',settings:{passwordMinLength?:number,passwordRequireUppercase?:boolean,passwordRequireLowercase?:boolean,passwordRequireNumbers?:boolean,passwordRequireSpecial?:boolean,maxLoginAttempts?:number,lockoutDuration?:number,sessionTimeout?:number,maxConcurrentSessions?:number,enableIPBlocking?:boolean,rateLimitEnabled?:boolean,rateLimitWindow?:number,rateLimitMax?:number,auditRetentionDays?:number,auditLogApiCalls?:boolean,enableSuspiciousDetection?:boolean,csrfEnabled?:boolean,tfaRequired?:boolean}}` | get `{success:boolean,settings:{passwordMinLength:number,passwordRequireUppercase:boolean,passwordRequireLowercase:boolean,passwordRequireNumbers:boolean,passwordRequireSpecial:boolean,maxLoginAttempts:number,lockoutDuration:number,sessionTimeout:number,maxConcurrentSessions:number,requireReauthForSensitive:boolean,enableIPBlocking:boolean,enableIPWhitelist:boolean,trustedProxies:string[],rateLimitEnabled:boolean,rateLimitWindow:number,rateLimitMax:number,auditRetentionDays:number,auditLogApiCalls:boolean,auditLogDataAccess:boolean,enableSuspiciousDetection:boolean,csrfEnabled:boolean,tfaRequired:boolean,tfaMethods:string[],_meta?:{editable:string[]}}}`; set `{success:boolean,updated:string[]}` | `INVALID_ARGS` `settings object is required for action "set"` |
| `nova:admin:users` | `nova.admin.usersList/usersRevoke`, v2 twins; raw channel also accepts the action set below | **`admin:users`** + admin mode + admin-role session | none | See the action table below. | Account and policy actions return the `data` shapes listed below; legacy `list` returns `{success:true,sessions:{id:string,userId:string|null,role:'admin'\|'user'\|null,expiresAt:string,ipAddress:string|null,userAgent:string|null,current:boolean}[]}`; legacy `revoke` returns `{success:true,revoked:true}`. | `PERMISSION_DENIED` `admin:users permission required`, `This machine is not in admin mode — enable it in Settings first`, `An administrator account is required for account management`, or `Not permitted to revoke this session`; `INVALID_ARGS` `sessionId is required for action "revoke"`; `NOT_FOUND` `Session not found` or server `message`; `UNAVAILABLE` `No active session`, `Failed to list sessions`, `Failed to revoke session`, `Account management request failed (<status>)`, `Admin users request failed`, or server/caught message |
| `nova:admin:apps` | `nova.admin.appsList`, v2 twin | **`admin:apps`** | none | `{}` | `{success:boolean,apps:{id:string,name:string,version:string,source:string,builtin:boolean,declaredPermissions:string[],declaredOptionalPermissions:string[],declaredVia:'permissions-bootstrap'\|'manifest',grantedPermissions:string[]}[]}` | available only when administrative access is enabled |

`nova:admin:users` action payloads:

| `action` | Additional payload fields | Success response |
|---|---|---|
| `accounts.list` | none | `{success:true,data:{users:{uid:string,displayName:string,username:string,avatar:string|null,role:'owner'\|'admin'\|'standard',roleLabel:'Owner'\|'Admin'\|'Standard',status:'active'\|'disabled',locked:boolean,pinLength:number,hasPassphrase:boolean,hasBiometric:boolean,mustChangePin:boolean,createdAt:number,updatedAt:number,lastLoginAt:number|null,quotaBytes:number,credentialKdf:'scrypt'\|'pbkdf2(legacy)'|null,trackedSessions:number}[]}}` |
| `accounts.create` | `account:{displayName?:string,username:string,pin:string,passphrase?:string|null,role:'admin'\|'standard',avatar?:string|null,quotaBytes?:number}` | `{success:true,data:{user:{uid:string,displayName:string,username:string,avatar:string|null,role:'owner'\|'admin'\|'standard',roleLabel:'Owner'\|'Admin'\|'Standard',status:'active'\|'disabled',locked:boolean,pinLength:number,hasPassphrase:boolean,hasBiometric:boolean,mustChangePin:boolean,createdAt:number,updatedAt:number,lastLoginAt:number|null,quotaBytes:number,credentialKdf:'scrypt'\|'pbkdf2(legacy)'|null,trackedSessions:number}}}` |
| `accounts.update` | `uid:string,patch:{displayName?:string,username?:string,role?:'owner'\|'admin'\|'standard',avatar?:string|null,quotaBytes?:number}` | `{success:true,data:{user:{uid:string,displayName:string,username:string,avatar:string|null,role:'owner'\|'admin'\|'standard',roleLabel:'Owner'\|'Admin'\|'Standard',status:'active'\|'disabled',locked:boolean,pinLength:number,hasPassphrase:boolean,hasBiometric:boolean,mustChangePin:boolean,createdAt:number,updatedAt:number,lastLoginAt:number|null,quotaBytes:number,credentialKdf:'scrypt'\|'pbkdf2(legacy)'|null,trackedSessions:number}}}` |
| `accounts.disable`, `accounts.enable`, `accounts.lock`, `accounts.unlock`, `accounts.setPin`, `accounts.setPassphrase` | `uid:string`; setPin also `pin:string`; setPassphrase also `passphrase?:string|null` | `{success:true,data:{user:{uid:string,displayName:string,username:string,avatar:string|null,role:'owner'\|'admin'\|'standard',roleLabel:'Owner'\|'Admin'\|'Standard',status:'active'\|'disabled',locked:boolean,pinLength:number,hasPassphrase:boolean,hasBiometric:boolean,mustChangePin:boolean,createdAt:number,updatedAt:number,lastLoginAt:number|null,quotaBytes:number,credentialKdf:'scrypt'\|'pbkdf2(legacy)'|null,trackedSessions:number}}}` |
| `accounts.forceLogout` | `uid:string` | `{success:true,data:{revokedSessions:number}}` |
| `accounts.resetCredential` | `uid:string` | `{success:true,data:{uid:string,username:string,temporaryPin:string,expiresAt:number}}` |
| `accounts.delete` | `uid:string,mode?:'archive'\|'wipe'` | `{success:true,data:{uid:string,username:string,mode:'archive'\|'wipe',archivedTo?:string\|string[],cleanupErrors?:{path:string,message:string}[]}}` |
| `accounts.webauthn.list` | `uid:string` | `{success:true,data:{credentials:{cred_id:string,alg:number,label:string|null,sign_count:number,created_at:number,last_used_at:number|null}[]}}` |
| `accounts.webauthn.remove` | `uid:string,credentialId:string` | `{success:true,data:{removed:true}}` |
| `policies.get` | none | `{success:true,data:{policies:{guestAccess:boolean,showUsernamesOnPicker:boolean,closeAppsOnSwitch:boolean,maxSuspendedSessionsPerAccount:number|null,lockoutThresholds:{warn:number,short:number,lock:number},lockoutShortMs:number,lockoutExtendedMs:number,singleAccountWipe:boolean,defaultUserQuotaBytes:number,idleLockMaxMinutes:number}}}` |
| `policies.set` | `policies:{guestAccess?:boolean,showUsernamesOnPicker?:boolean,closeAppsOnSwitch?:boolean,maxSuspendedSessionsPerAccount?:number|null,lockoutThresholds?:{warn:number,short:number,lock:number},lockoutShortMs?:number,lockoutExtendedMs?:number,singleAccountWipe?:boolean,defaultUserQuotaBytes?:number,idleLockMaxMinutes?:number}` | `{success:true,data:{policies:{guestAccess:boolean,showUsernamesOnPicker:boolean,closeAppsOnSwitch:boolean,maxSuspendedSessionsPerAccount:number|null,lockoutThresholds:{warn:number,short:number,lock:number},lockoutShortMs:number,lockoutExtendedMs:number,singleAccountWipe:boolean,defaultUserQuotaBytes:number,idleLockMaxMinutes:number}}}` |
| `usage.get` | none | `{success:true,data:{usage:{uid:string,username:string,quotaBytes:number,usageBytes:number}[]}}` |
| `events.list` | `uid?:string,severity?:string,action?:string,limit?:number|string,offset?:number|string` | `{success:true,data:{events:{seq:number,ts:number,actorUid:string|null,actor:string|null,action:string,target:string|null,severity:string,detail:string\|number\|boolean\|null\|{[key:string]:string\|number\|boolean\|null},ip:string|null}[],total:number,limit:number,offset:number}}` |
| `list` or any action not in the account/policy/events/usage set | none | Legacy session listing `{success:true,sessions:{id:string,userId:string|null,role:'admin'\|'user'\|null,expiresAt:string,ipAddress:string|null,userAgent:string|null,current:boolean}[]}` |
| `revoke` | `sessionId:string` | `{success:true,revoked:true}` |

### 5.29 Nested webview

| Channel | Facade | Permission | Rate limit | Payload | Response | Errors |
|---|---|---|---|---|---|---|
| `nova:nested-webview` | `nova.browser.createView`, `<nova-nested-webview>` element methods, `NovaBrowserView` methods | **`sandbox:nested-webview`** (+ manifest opt-in) | none | Every request has `action:string` and `id:string` matching `^nvw_[a-zA-Z0-9_-]{1,80}$`; exact action schemas and outcomes are below | Per-action shapes below | `INVALID_ARGS`, `PERMISSION_DENIED`, `NOT_FOUND`, `UNAVAILABLE`, and `INTERNAL_ERROR` cases are listed below |

| Action | Exact additional fields | Success response |
|---|---|---|
| `create` | optional `attributes:{src?:string,allowfullscreen?:string,allowpopups?:string}`; only string `src`, `allowfullscreen`, and `allowpopups` values are used. `src` navigation requires matching network permission. | `{success:true}` |
| `bounds` | `bounds:{left:number,top:number,width:number,height:number,visible?:boolean,visibility?:string,pointerEvents?:string,zIndex?:number}`; required geometry values are converted with `Number`, must be finite, and width/height must be nonnegative. Left/top/width/height are clipped to the parent; `visible` is true only for literal `true`; visibility is `hidden` only for literal `hidden`; pointer events are `none` only for literal `none`; z-index is converted and clamped to 0–100, defaulting to 1. | `{success:true}` |
| `attribute` | `name:string` in `allowfullscreen`, `allowpopups`, `src`; optional `value:string`, `remove:boolean`. `src` requires a string accepted by the network permission check unless `remove:true`. | `{success:true}` |
| `command` | `command:string` in `reload`, `back`, `forward`, `stop`, `canGoBack`, `canGoForward`, `find`, `stopFinding`, `setUserAgentOverride`, `setZoom`, `setZoomMode`, `clearData`, `executeScript`, `insertCSS`; parameter fields listed in the following table | Command-specific response listed below |
| `destroy`, `unfreeze`, `attach-popup`, `discard-popup` | Popup actions also require `popupId:string`. | `{success:true}` |
| `freeze` | optional `capture:boolean`; omitted or any value other than literal `false` requests capture | `{success:true,captured:boolean}` |
| `annotation` | `command:string`; `enable` and `style` accept `options?:{color?:string,lineWidth?:number,active?:boolean}`; `active` accepts `active?:boolean` | `enable` `{success:boolean,installed:boolean}`; `disable`, `style`, `active`, `clear`, `undo` `{success:true}`; `export` `{success:boolean}`. Before enable, commands other than `enable`/`disable` return `{success:false,reason:'Annotation layer is not enabled'}`; unsupported command returns `{success:false,reason:'Unsupported annotation command'}` |

The `command` action accepts these exact parameters and returns:

| `command` | Parameters | Response |
|---|---|---|
| `reload`, `back`, `forward`, `stop`, `stopFinding`, `setUserAgentOverride`, `setZoom`, `setZoomMode` | `stopFinding.value` defaults to `clear` and accepts `clear`, `keep`, `activate`; `setUserAgentOverride.value:string` is at most 512 characters; `setZoom.value` is Number-converted and must be 0.25–5; `setZoomMode.value` is `per-view`, `per-origin`, or `automatic` | `{success:true}` |
| `canGoBack`, `canGoForward` | no additional fields | `{value:boolean}` |
| `find` | `query:string`, nonblank and at most 1,000 characters; `options` defaults to `{}` when not an object and permits only boolean `backward`, `matchCase`, `wordStart`, `medialCapitalAsWordStart` | `{activeMatchOrdinal:number,canceled:boolean,numberOfMatches:number,selectionRect:{left:number,top:number,width:number,height:number}}` |
| `clearData` | optional `types:string[]`; non-string array elements are discarded; missing/non-array values become `[]` | `{success:true}` |
| `executeScript`, `insertCSS` | `details.code:string`, at most 1,000,000 characters | The Chromium guest callback result, forwarded unchanged |

Annotation command values are `enable`, `disable`, `style`, `active`, `clear`, `undo`, and `export`. `enable` and `style` accept `options:{color?:string,lineWidth?:number,active?:boolean}`; `color` is used only when a string and is truncated to 64 characters; `lineWidth` is converted with `Number`, ignored when non-finite, and clamped to 1–64; `active` is used only when boolean. `active` reads `payload.active` only when boolean. `enable` returns `{success:boolean,installed:boolean}`; `disable`, `style`, `active`, `clear`, and `undo` return `{success:true}`; `export` returns `{success:boolean}`. When an annotation command other than `enable` or `disable` is used before enabling the layer, the response is `{success:false,reason:"Annotation layer is not enabled"}`. An unsupported annotation command returns `{success:false,reason:"Unsupported annotation command"}`.

Errors: `INVALID_ARGS` messages are `Invalid nested webview id`, `Unsupported nested webview operation`, `Invalid nested webview bounds`, `Invalid page-find query or options`, `Invalid stop-finding action`, `Invalid user-agent string`, `Invalid zoom factor`, `Invalid zoom mode`, and `Invalid webview script`. `PERMISSION_DENIED` messages are `sandbox:nested-webview permission required`, `Attribute is not available on nested webviews`, and `The app needs the matching network permission to navigate this webview`. `NOT_FOUND` messages are `Nested webview does not exist`, `Popup request has expired`, and `Popup request or nested webview does not exist`. `UNAVAILABLE` messages are `NovaByte System Webview service is unavailable`, `App window is unavailable`, `Page find is not supported by this webview`, `User-agent overrides are not supported by this webview`, and `<command> is not supported by this webview` where `<command>` is `canGoBack` or `canGoForward`. Uncaught handler failures are returned as `INTERNAL_ERROR` with the thrown error's `message`, or `Webview operation failed` if it is empty.

### Unavailable host APIs

Some OS-internal channels are reserved for trusted system UI and cannot be
called by third-party apps. They are not app APIs; use the documented facade
or channel equivalents in this reference. `nova:audit:eval` is an internal
audit acknowledgement emitted by the runtime when it observes a blocked
`eval()` attempt; it is not a supported app API. Host-only clock, session,
permission-administration, and system-management channels are likewise not
part of the third-party contract.
`nova:system:data:clear` is explicitly guest-forbidden and has no app facade;
it is intentionally absent from the public channel tables. Its internal
`WIPE_ERROR` handler failure is not an app-callable API error.

---

## 6. Pushed events

Raw pushed messages carry the payloads shown below. Callback values are not always the raw envelope: the facade-specific values are stated in the registration column. `NovaBrowserView` listeners receive `CustomEvent`s with payloads in `event.detail`; the nested-element bridge dispatches plain `Event`s with forwarded properties.

| Event | Payload | Register with | When it fires |
|---|---|---|---|
| `nova:appearance:changed:event` | `{theme:string,accentColor:string|null,highContrast:boolean,reduceMotion:boolean,transparentSurfaces:boolean}` | `nova.appearance.onChange(cb)` receives that object | An allowed appearance setting changes |
| `nova:nested-webview:event` | `{proxyId:string,eventName:string}` plus event-specific fields listed in §3.23 | `<nova-nested-webview>` receives a plain `Event` with forwarded properties; not `NovaBrowserView.on` | A nested element receives a host webview event |
| `nova:ipc:request` | `{endpoint:string,sourceAppId:string,data:string|number|boolean|null|{[key:string]:string|number|boolean|null|(string|number|boolean|null)[]}|(string|number|boolean|null)[]}` | `nova.ipc.provide(endpoint,handler)` handler receives that object | Another app invokes an exported endpoint |
| `nova:ipc:broadcast` | `{action:string,sourceAppId:string,data:string|number|boolean|null|{[key:string]:string|number|boolean|null|(string|number|boolean|null)[]}|(string|number|boolean|null)[]}` | `nova.ipc.onBroadcast(action,cb)` receives `{sourceAppId:string,data:string|number|boolean|null|{[key:string]:string|number|boolean|null|(string|number|boolean|null)[]}|(string|number|boolean|null)[]}` | Another app broadcasts a declared action |
| `nova:events:event` | `{event:string,data:string|number|boolean|null|{[key:string]:string|number|boolean|null|(string|number|boolean|null)[]}|(string|number|boolean|null)[]}` | `nova.onEvent(name,cb)` and `novaOS.events.on(name,cb)` receive `data` only | A published, subscribed OS event occurs (§6.2) |
| `nova:overlay:event` | `{overlayId:string,type:'click'|'input'|'change'|'submit'|'keydown',action:string|null,field:string|null,value?:string,checked?:boolean,key?:string}` | `nova.overlay.onEvent(cb)` receives the object | Overlay interaction; `value` is capped at 4096 characters and `key` at 64 |
| `nova:net:ws:message` | Raw/v2 `{wsId:string,data:string|Blob}`; OS bus adds `appId:string` | v1 message callback receives `{data:string|Blob}`; v2 receives `{wsId,data}` | A message arrives on an app socket |
| `nova:net:ws:error` | Raw/v2 `{wsId:string,error:string}`; OS bus adds `appId:string` | v1 error callback receives `{}`; v2 receives `{wsId,error}` | A socket errors or its frame exceeds the OS limit |
| `nova:net:ws:close` | Raw/v2 `{wsId:string,code:number,reason:string,clean:boolean}`; OS bus adds `appId:string` | v1 and v2 close callbacks receive the close object | An app socket closes |
| `nova:background:wake` | `{wokeAt:string,deadlineMs:number}`; `wokeAt` is ISO 8601 and `deadlineMs` is 10000 | `nova.onBackgroundWake(cb)` or `novaOS.background.onWake(cb)` receives the object | The scheduler starts a background wake |
| `nova:fs:changed` | `{watcherId:string,path:string,kind:'created'|'changed'|'deleted',timestamp:string}`; `timestamp` is ISO 8601 | `novaOS.fs.watch(path,cb)` receives the object | A watched path changes |
| `nova:background:alarm` | `{name:string,alarm:{name:string,when:number|null,periodMinutes:number|null,scheduledTime:number},firedAt:string,queued?:true}` | `novaOS.alarms.onAlarm(cb)` receives the object | An alarm fires; missed one-shots have null `when` and `periodMinutes` and `queued:true` |
| `nova:share:inbound` | `{title:string,text:string,url:string,file?:{id:string,name:string,mimeType:string,size:number},sourceAppId:string|null,firedAt:string,queued?:true}` | `novaOS.share.onInbound(cb)` receives the object | The user chooses this app in the share sheet |
| `nova:push:message` | `{appId:string,id:string,title:string,body:string,data:string|number|boolean|null|{[key:string]:string|number|boolean|null|(string|number|boolean|null)[]}|(string|number|boolean|null)[],sentAt:string,queued?:true}`; absent title/body/data normalize to `''`, `''`, and `null` | `novaOS.push.onMessage(cb)` receives the object | A push message is delivered |

Remove listeners when no longer needed. APIs that provide an `off` callback
can use it to stop receiving events.

### 6.2 Subscribable OS-bus events (`nova:events:subscribe` allowlist)

Only documented event names can be subscribed to. Sensitive events require `system:events`; domain events may also require their associated permission.

| Event | Extra gate beyond `system:events` | Notes |
|---|---|---|
| `system:notification` | none | Allowlisted; no active `OS.events.emit` producer exists |
| `system:volumeChanged` | none | Active payload `{volume:number}` |
| `system:themeChanged` | none | Active payload `{theme:string|undefined}`; the `theme` property is emitted with value `undefined` when the setting is unset |
| `system:workspaceChanged`, `system:power`, `system:network` | none | Allowlisted; no active `OS.events.emit` producer exists |
| `app:installed`, `app:uninstalled` | none (sensitive: `system:events`) | Active payload `{appId:string,name:string,version:string}` |
| `app:launched` | none (sensitive: `system:events`) | Active payload `{appId:string,name:string,launchCount:number}` |
| `mail:new` | `mail:read` | Active payload `{accountId:string,count:number,subject:string}` |
| `mail:updated` | `mail:read` | Active payload `{accountId:string,unreadCount:number}` |
| `calendar:reminder` | `calendar:read` | Allowlisted; no active `OS.events.emit` producer exists |
| `calendar:updated` | `calendar:read` | Active event with `data:undefined`; emitted after each calendar write |
| `contacts:updated` | `contacts:read` | Active event with `data:undefined`; emitted after each contacts write |
| `nova:net:ws:message` | `net:websocket` | Active payload `{appId:string,wsId:string,data:string|Blob}`; own-app sockets only |
| `nova:net:ws:error` | `net:websocket` | Active payload `{appId:string,wsId:string,error:string}`; own-app sockets only |
| `nova:net:ws:close` | `net:websocket` | Active payload `{appId:string,wsId:string,code:number,reason:string,clean:boolean}`; own-app sockets only |
| `nova:reg:changed` | `registry.read` | Active payload `{path:string,type:string|null,value:string|number|boolean|null|{[key:string]:string|number|boolean|null|(string|number|boolean|null)[]}|(string|number|boolean|null)[],appId?:string,source?:string}`; protected paths are suppressed |

App-to-app messages use `nova.ipc.broadcast`. Notification action clicks are retrieved with `consumeActions`.

---

## 7. Rate limits & quotas — consolidated

Rate limits and default budgets are listed below. Some limits may vary by app configuration.

### 7.1 Storage & data

| Area | Limit | Value | Notes |
|---|---|---|---|
| App storage quota | per (owner, app) | **256 MiB** (clamp 1 MiB – 2 GiB) | `STORAGE_FULL` `Storage quota exceeded` |
| Per-user ceiling | per user | **2 GiB** | `Account storage quota exceeded`, also `STORAGE_FULL` |
| Per-value cap | `nova:storage:set`, data restore/import | **5 MiB** (5,242,880 bytes) | `Value exceeds 5242880 byte limit`; per-key failures in data restore reported via `failedKeys` |
| Storage key format | `nova:storage:*` | `/^[\w\-. ]+$/` (no length cap) | slashes/colons rejected |
| Data export selector | `nova:data:export` | `keys` ≤ **1000** entries (or one `prefix`) | `keys is limited to 1000 entries per export` |
| Secrets | per app / value / key | **64 secrets**, **8 KB** per value (UTF-8), **128-character** keys | A new secret beyond the limit is rejected; replacing an existing key is allowed. |

### 7.2 IPC & networking

| Area | Limit | Value | Notes |
|---|---|---|---|
| IPC payload | app-ipc invoke/broadcast/reply data | **256 KB** (configurable from 1 KB to 8 MB) | `PAYLOAD_TOO_LARGE` `IPC payload exceeds the N KB limit` |
| App-IPC rate | per `(appId:type)` | **20/min** (invoke and broadcast tracked separately) | `Max 20 app IPC calls per minute` / `Max 20 app broadcasts per minute` |
| App-IPC invoke timeout | per request | **25 s** | `REMOTE_ERROR` `Target app did not respond before the IPC timeout` |
| IPC reply error strings | truncation | **500 chars** | |
| HTTP request body | `nova:net:fetch` | **16 MiB** (clamp 64 KB – 64 MiB) | base64 bodies decoded then measured; `PAYLOAD_TOO_LARGE` |
| XHR body cap | per request | **16 MiB** by default | Oversized requests reject rather than being truncated. |
| HTTP response body | bridged fetch | **8 MiB** max (stream-checked) | |
| App fetch timeout | `nova:net:fetch` | **15 s** | |
| Interactive timeout | Interactive operations | **10 min** | |
| WebSocket resources | per app | **4 open sockets**, 1 MiB frame, 30 sends/s, 10 s open timeout | |

### 7.3 Notifications

| Area | Limit | Value |
|---|---|---|
| New posts | per app | **10/min** (`Max 10 notifications per minute` / `Max 10 notification posts per minute`) |
| Tagged updates | per app | **60/min** (`Max 60 notification updates per minute`) — split so progress bars don't trip the spam limit |
| Channels | per app | **32** (`Max 32 channels per app`); channel id ≤ 64 (`^[a-zA-Z0-9_-]+$`), name ≤ 60; importance locked at creation |
| Title / body / actionLabel | per notification | **120 / 500 / 40** chars |
| Actions | per notification | **3** (id slug ≤ 40, label ≤ 40); function-typed actions dropped |
| Progress | per notification | Value from 0 to `max`; `max` is capped at **100000**. |
| Tag | per notification | ≤ 64 |
| Pending action clicks | per app | **20** |
| Stored / rendered | global | **100 stored / 50 rendered** |
| Icons | allowlist | 22 ids (§5.17) |
| Toast dwell | by importance | low = silent panel-only, default = 4 s, high = 8 s; actions force ≥ 8 s |

### 7.4 UI surfaces

| Area | Limit | Value |
|---|---|---|
| Taskbar badge | per app | **30/min** (`Max 30 badge updates per minute`); count **0–999** (0 = clear), text **1–4 chars** |
| Share sheets | per app | **5/min** (`Max 5 share sheets per minute`); text ≤ **4000** chars, title ≤ 120 |
| Share targets in sheet | per sheet | **6** (`SHARE_TARGET_SHEET_MAX`); inbound queue **8** (`SHARE_TARGET_QUEUE_MAX`) |
| Context menu | per call | **1–100** items; label ≤ 120, icon ≤ 64, shortcut ≤ 32 |
| Overlay | per call | html ≤ **100 000** chars, css ≤ **50 000**; render timeout **15 s**; event fields: action/field ≤ 100, value ≤ 4096, key ≤ 64 |
| Window title | per call | **200 chars** (sliced) |
| Window resize | per call | integers, minimum **100**, fallback **800×600** |
| Appearance updates | per app | **10/min** (`Max 10 appearance updates per minute`); 6 writable fields; 7 themes; accentColor `#rrggbb` or null |

### 7.5 Launches & prompts

| Area | Limit | Value |
|---|---|---|
| Cross-app launches | per app | **30/min** (`Max 30 cross-app launches per minute`)  |
| Home launches | per app | **30/min** (`Max 30 Home app launches per minute`) |
| Default-apps deep links | per app | **12/min** (`Max 12 per minute`) — both `nova:app:openDefaultAppsSettings` and `nova:home:openDefaultAppsSettings` |
| Permission prompts | per app+permission | **3 per 60 s** burst; cooldown **5 s base → 15 min cap** (denial streak capped at 20); excess requests auto-denied without a dialog; already-granted calls are never rate-limited; `retryAfterMs` example 30000 |

### 7.6 Filesystem & pickers

| Area | Limit | Value |
|---|---|---|
| fs watchers | per app | **8** (`Max 8 watchers per app`); poll **2000 ms**, debounce **300 ms**, push budget **60/min** (rate-limited events dropped, snapshot still advances); watcherId `^w_[a-z0-9_]{4,64}$` |
| Picker multi-select | per dialog | **25 files** (`PICKER_MULTI_MAX_FILES`, `LIMIT_REACHED`) |
| Picked file read/write | per file | **10 MB (10,000,000 bytes)** (`Selected files are limited to 10 MB` / `content must be a string up to 10 MB`; `FILE_TOO_LARGE`) |
| Picker `accept` | per dialog | array ≤ **20** entries × **64** chars (MIME or `.ext`), or one string ≤ **512** chars (unvalidated pass-through) |
| sysdialog fields | per call | title ≤ 100, `suggestedName` ≤ 255, `startPath` ≤ 4096 |
| Download | per call | **no byte cap** (the native save dialog is the control); dialog cap **5 min** |

### 7.7 Alarms, push, events

| Area | Limit | Value |
|---|---|---|
| Alarms | per app | **32** (`Max 32 alarms per app`); `periodMinutes` ≥ **15**; `when` ≤ **1 year** ahead; name 1–**64** chars `^[\w.:\-]+$`; missed one-shot queue **8** (newest kept); timer delay clamp 2^31−1 ms |
| Push messages | inbound | title ≤ **200**, body ≤ **2000**, serialized `data` ≤ **4096 UTF-8 bytes**, id ≤ **64**, host queue **8**; server mailbox **64/token**, **7 days**, at-least-once retries; reconnect backoff 1/2/5/15 s |
| Push token | format | `nps_` + 16 CSPRNG bytes hex (`^nps_[0-9a-f]{32}$`); generation fails closed without CSPRNG |
| Event subscriptions | per sandbox | **1 per event name** (`ALREADY_SUBSCRIBED` on doubles); 18-name allowlist |
| fs:watch events | per app | 60/min (see §7.6) |

### 7.8 Registry quotas

| Area | Limit | Value |
|---|---|---|
| Path depth | per path | **16** (`MAX_DEPTH`) — deeper → `INVALID_ARGS` |
| Name length | per segment | **64** (`MAX_NAME_LENGTH`) |
| Value size | per value | **256 KB** (`MAX_VALUE_BYTES`) — `QUOTA_EXCEEDED` |

### 7.9 Background & scheduler

| Area | Limit | Value |
|---|---|---|
| Tier-1 wake sweep | global | every **15 min** (`WAKE_INTERVAL_MS`), no jitter |
| Tier-1 wake deadline | per wake | **10 s** (`WAKE_DEADLINE_MS`), then teardown (early finish via `wakeDone`) |
| NXF push-unit deadline | per successful launch | **10 s** (`PUSH_UNIT_DEADLINE_MS`), then the sandbox is destroyed; it cannot be extended |
| Tier-2 stay-alive | per session | unbounded for OS-page lifetime (pinned Terminate notification is the kill switch); `stayAlive` opt-in is session-only |

---

## 8. Error codes

Common errors include `PERMISSION_DENIED`, `INVALID_ARGS`, `NOT_FOUND`, `TIMEOUT`, and `UNAVAILABLE`. The tables below list additional feature-specific errors.

### 8.1 General errors

| Code | Meaning |
|---|---|
| `PERMISSION_DENIED` | The required permission is missing or the feature is not available to the app. |
| `INVALID_ARGS` | A required value is missing or invalid. |
| `NOT_FOUND` | The requested file, app, or resource does not exist or is not accessible. |
| `TIMEOUT` | The operation did not complete before its deadline. |
| `UNAVAILABLE` | The feature or required OS service is unavailable. |
| `INTERNAL_ERROR` | An unexpected exception occurred while handling an app API request. |
| `TRANSPORT_ERROR` | The isolated-process bridge could not deliver or return an API message. |
| `UNKNOWN_API` | The requested raw IPC channel is not registered. |

### 8.2 Validation & arguments

| Code | API area | Trigger (representative message) |
|---|---|---|
| `INVALID_ARGS` | Various APIs | A required value is missing or invalid; see §5 rows |
| `INVALID_VALUE` | Registry API | value doesn't fit declared type |
| `INVALID_OPERATION` | `nova:fs:list`, `nova:fs:write` | `Path is not a folder` / `Cannot write to a folder` |
| `INVALID_STATE` | `nova:net:ws:send`; registry batches | socket not OPEN (`WebSocket is not open`); nested batch |
| `INVALID_ID` | calendar/contacts delete | `id must be a non-empty string` |
| `INVALID_EVENT` | `nova:calendar:write` | `Event must have a title and a YYYY-MM-DD date` |
| `INVALID_CONTACT` | `nova:contacts:write` | `Contact must have at least a name` |
| `UNSUPPORTED_TYPE` | `nova:files:open` | `Selected file is not available as text` |

### 8.3 Filesystem & files

| Code | Thrown by | Trigger |
|---|---|---|
| `NOT_FOUND` | fs family, ws:send, app launch/uninstall, reg:list, open-with, ipc invoke/reply | target missing (file, folder, socket, app, key, endpoint, pending call) |
| `PROTECTED_LOCATION` | `nova:fs:delete` | `System filesystem roots cannot be deleted` |
| `FILE_TOO_LARGE` | `nova:files:open` | picked file > 10 MB |
| `PICKER_ERROR` | `nova:files:open/save` | picker failure |
| `DIALOG_ERROR` | system dialogs and `nova:sysdialog:open` | host dialog failed to open or complete |
| `WRITE_ERROR` | `nova:sysdialog:save`, `nova:dialog:save` | write failure (`Failed to write file`) |
| `IO_ERROR` | `nova:download` | disk write / dialog failure |
| `LIMIT_REACHED` | `nova:sysdialog:open`, `nova:notifications:createChannel` | > 25 picked files / > 32 channels |
| `SANITIZE_FAILED` | `nova:overlay:show` | DOMPurify rejected the overlay |
| `RENDER_FAILED` | `nova:overlay:show` | render timeout (15 s) or load failure |
| `CANCELLED` | `nova:overlay:show`, context menu (as `{cancelled:true}` result) | `Overlay was closed before rendering completed` / user dismissed |

### 8.4 Storage & quotas

| Code | Thrown by | Trigger |
|---|---|---|
| `STORAGE_FULL` | `nova:storage:set` | value > 5 MiB; app quota (256 MiB); user ceiling (2 GiB) |
| `STORAGE_READ_FAILED` | `nova:storage:get` | app storage could not be read; distinct from an absent key |
| `STORAGE_QUOTA_UNAVAILABLE` | `nova:storage:set` | active account quota is missing or invalid; this is not an over-quota result |
| `QUOTA_EXCEEDED` | Registry API | value > 256 KB |
| `PAYLOAD_TOO_LARGE` | app-to-app IPC; `nova:net:fetch` | payload > 256 KB; base64 body > 16 MiB |
| `WIPE_ERROR` | `nova:system:data:clear` (host-only; see §5 Unavailable host APIs) | host-side app data clear failed; apps cannot invoke this channel |

### 8.5 Apps & packages

| Code | Thrown by | Trigger |
|---|---|---|
| `INVALID_PACKAGE` | `nova:app:install` | manifest missing id/name/version |
| `MALICIOUS_PACKAGE` | `nova:app:install` | a packaged file received an unsafe content-scanner verdict; all package files are checked, not only the entry point. `error.message` is `File "<relPath>" was flagged and installation was blocked: <reason>`; `<reason>` is the scanner-provided reason, or `matched a pattern associated with malicious files` when no reason is supplied. |
| `SCANNER_UNAVAILABLE` | `nova:app:install` | scanner service is missing; installation is refused (fail closed) with generic message `Package content scanner is unavailable; installation was refused` |
| `SCAN_FAILED` | `nova:app:install` | scanner threw while checking a file; installation is refused (fail closed). `error.message` is `Could not scan "<relPath>": <err.message || err>`, so it includes the relative filename and thrown error detail. |
| `UNVERIFIED` | `nova:app:install` | `Package has no integrity record — install manually via App Manager` |
| `TAMPERED` | `nova:app:install` | integrity verification failed |
| `UNTRUSTED` | `nova:app:install` | signer not in trust store / revoked |
| `ALREADY_INSTALLED` | `nova:app:install` | existing install |
| `NOT_UNINSTALLABLE` | `nova:app:uninstall` | built-in / system-signed app |
| `UNINSTALL_FAILED` | `nova:app:uninstall` | registry uninstall failed |
| `LIBRARY_LOAD_FAILED` | `NovaLibraries.import` | library package, trust, dependency, or export verification failed |
| `APP_UNAVAILABLE` | NXF/isolated-process APIs | installed app is missing, revoked, or unavailable |
| `ERROR` | `nova:app:install`, storage, misc | generic handler failure |

### 8.6 Policy, rate & state

| Code | Thrown by | Trigger |
|---|---|---|
| `RATE_LIMITED` | launches, app-ipc, notifications, badge, appearance, share, alarms, secrets, fs:watch | see §7 for every budget and message |
| `POLICY_BLOCKED` | wallpaper/appearance settings, data restore | `Wallpaper changes are disabled by system policy`; `Appearance setting 'X' is blocked by system policy`; foreign data envelope |
| `ALREADY_SUBSCRIBED` | events/appearance subscribe | second subscription for the same name in one sandbox |
| `ALREADY_REGISTERED` | `nova:ipc:register` | endpoint already registered in this sandbox |
| `REMOTE_ERROR` | `nova:ipc:invoke` | provider replied with an error (string truncated 500 chars) |
| `NETWORK_ERROR` | `nova:net:fetch` | external proxy failure |
| `CONNECT_FAILED` | `nova:net:websocket` | socket errors or closes before opening |
| `RESOURCE_LIMIT` | `nova:net:websocket` | app already has the maximum number of concurrent sockets |
| `GEOLOCATION_ERROR` | `nova:device:geolocation` | position fix failed |
| `TIMEOUT` | `nova:device:geolocation` | location fix was not obtained before the timeout |
| `CLIPBOARD_UNAVAILABLE` | `nova:clipboard:write` | `Could not write to the system clipboard: <err>` |
| `SHARE_FAILED` | `nova:share` | chosen share action threw |
| `VPN_ROUTE_DENIED` | `nova:net:fetch`, `nova:net:websocket` | active app VPN policy blocks the requested destination |
| `VPN_ROUTE_UNAVAILABLE` | `nova:net:fetch`, `nova:net:websocket` | active app VPN route or proxy could not be established |
| `VPN_ENFORCEMENT_UNAVAILABLE` | `nova:vpn:register` | the host cannot enforce the app's VPN network boundary |
| `VPN_PROVIDER_ERROR` | `nova:vpn:register/remove/status` | VPN provider operation failed |

### 8.7 Registry engine codes (pass through `nova:reg:*`)

| Code | Trigger |
|---|---|
| `SUBTREE_NOT_EMPTY` | key delete without `recursive:true` |
| `INVALID_LINK`, `LINK_LOOP`, `LINK_CROSS_HIVE` | REG_LINK misuse (self-links, loops, cross-hive write-through) |
| `NAME_CONFLICT` | rename onto an existing name |
| `INVALID_STATE` | nested batch transactions |

---

## 9. Legacy compatibility

### 9.1 Legacy filesystem aliases

Older apps may use the aliases below. They resolve to the modern handlers
before permission and path checks; payload and response behavior is the same.
New apps should use the `nova:fs:*` APIs documented in §4.3 and §5.2.

| Legacy channel | Resolved channel |
|---|---|
| `nova:vfs:read`, `vfs:read` | `nova:fs:read` |
| `nova:vfs:write`, `vfs:write` | `nova:fs:write` |
| `nova:vfs:delete`, `vfs:delete` | `nova:fs:delete` |
| `nova:vfs:list`, `vfs:list` | `nova:fs:list` |
| `nova:vfs:mkdir`, `vfs:mkdir` | `nova:fs:mkdir` |
| `nova:vfs:stat`, `vfs:stat` | `nova:fs:stat` |
| `nova:vfs:rename`, `vfs:rename` | `nova:fs:rename` |
| `nova:vfs:move`, `vfs:move` | `nova:fs:move` |
| `nova:vfs:metadata`, `vfs:metadata`, `nova:vfs:metedata`, `vfs:metedata` | `nova:fs:stat` |

### 9.2 Legacy permission names

Older manifests may use `vfs:access`, `vfs:read`, `vfs:write`,
`vfs:delete`, or `vfs:metadata`. These names map to `fs:access` or
`fs:metadata`. New apps should declare the current permission names in
[`permissions.md`](permissions.md).

### 9.3 Legacy external web-app shortcuts

`webapp_*` / `wa_*` entries are a legacy URL-shortcut format retained for the
built-in Web App Manager. It is not a third-party development target and will
not receive new features. For a third-party app that embeds web content, use
the supported `nova.browser.createView()` API (§3.23) and its `NovaBrowserView`
navigation and lifecycle methods. `window.__novaPrivateStore` is not a
supported API.

---

---

## Appendix A. Task → API quick map

| Task | Recommended call(s) | Gate / limit to know |
|---|---|---|
| Read my launch options / permission snapshot | `await novaOS.ready.get()` (or `nova.app.getInfo()`); options: `nova.app.getLaunchOptions()` | automatic handshake already ran; re-reads are safe |
| Persist a setting | `novaOS.storage.set(key, value)` | 5 MiB/value, 256 MiB/app; key `/^[\w\-. ]+$/` |
| Save a file the user chooses | `novaOS.dialog.pickSave({ content, suggestedName })` | 10 MB (10,000,000 bytes) content cap; interactive 10-min timeout |
| Open a file the user chooses | `novaOS.dialog.pickOpen` or `nova.files.open` | picked id gains scoped read/write, no fs grant needed |
| Read/write my own app data tree | `novaOS.fs.appdata.read/write/list/remove(path)` | no permission (own subtree) |
| Watch my files | `novaOS.fs.watch(path, cb)` → `handle.unwatch` | `fs:watch`; 8 watchers, 60 events/min, best-effort |
| Show a notification with actions | `novaOS.notifications.createChannel` once, then `post({channelId, tag, actions, progress})` | `device:notifications`; 10 new/min, 60 update/min; drain clicks with `consumeActions` |
| Update a progress notification | `post({channelId, tag, progress})` with the same `tag` | counts against the 60/min update budget, not the 10/min |
| Set the taskbar badge | `novaOS.badge.set(3)` / `set({text:'NEW'})` / `clear` | `system:badge`; 30/min; 0–999 / 1–4 chars |
| Request a permission at runtime | `await novaOS.permissions.request('net:external', 'why')` → boolean | 3 prompts/60 s, 5 s→15 min cooldown; peek with `checkRateLimited` |
| Fetch a remote API | `await fetch(url, opts)` (patched global) | ANY-of `net:internal`/`net:external`; public destinations require HTTPS; 16 MiB request body |
| Open a WebSocket | `const ws = await novaOS.net.websocket(url)` | `net:websocket` (+ `net:internal` for LAN hosts); external destinations require WSS; open failure returns `TIMEOUT` after 10 s |
| Share content out | `novaOS.app.share({ title, text, url, fileId })` | no permission; 5 sheets/min; text ≤ 4000; readable file ≤25 MiB |
| Receive shares | manifest `shareTarget` + `system:share-target`, then `novaOS.share.onInbound(cb)` | queue ≤ 8 while closed, flushed after ready; files copied into private app data |
| Talk to another app | provider: `nova.ipc.provide('service:x', handler)`; caller: `nova.ipc.call(appId, 'service:x', data)` | both apps: `apps:communicate` + `manifest.ipc.exports`/`.receives`; 20/min; 256 KB |
| Broadcast to apps | `nova.ipc.broadcast('action', data)` | same gates; `{delivered}` count |
| Schedule work later (app running) | `novaOS.alarms.create({ name, periodMinutes: 15 })` + `onAlarm(cb)` | `system:schedule`; 32 alarms, ≥ 15 min; does **not** wake a closed app |
| Survive window close | `novaOS.background.stayAlive` (each session) | `system:background:live`; user sees a pinned Terminate notification |
| Handle a scheduled wake | `nova.onBackgroundWake(cb)` / `novaOS.background.onWake(cb)`; finish early with `wakeDone` | `system:background` (checked by the scheduler, not you); 10 s deadline |
| Receive push from your backend | `const {token, endpoint} = await novaOS.push.register()`; `novaOS.push.onMessage(cb)` | `push:receive`; hand the token to your server, publish to `/api/push/publish` |
| Store a credential | `novaOS.secrets.set(key, value)` | `secrets:store`; 64 secrets, 8 KB each; never in backups |
| React to theme changes | `nova.appearance.onChange(cb)` | no permission; immediate first callback |
| Set the window title | `novaOS.window.setTitle('Notes — draft')` | 200-char cap |
| Open a URL in the browser | `novaOS.app.openUrl(url)` | no permission; credential-free http(s) only |
| Download bytes to disk | `nova.browser.download({ url, filename })` (nested-webview opt-in) or `nova.ipc('nova:download', { base64Data, mimeType, filename })` | no permission, no size cap; the save dialog is the consent |
| Embed a web view | manifest `allowNestedWebview: true` + `sandbox:nested-webview`; `nova.browser.createView({ container })` | every navigation re-checked against `net:*` grants |
| React to registry changes | `novaOS.registry.watch('HKNU/software/myapp', cb)` | `registry.read`; prefix-filtered `nova:reg:changed` |
| Export/import my data | `novaOS.data.backup` / `restore(env)`; subsets via `export({keys})` / `import(env)` | `data:backup` / `data:export`; envelopes are checksummed + appId-pinned |
