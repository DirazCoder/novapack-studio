# NovaByte OS `.novaapp` Developer Guide

This guide covers the third-party app workflow: create a web app, describe it
in a manifest, package and sign it, install it, and use OS APIs safely.
Detailed recipes are in [`examples.md`](examples.md); facade signatures,
payloads, errors, and limits are in [`api-reference.md`](api-reference.md).

## 1. Start here

| If you want to | Read |
|---|---|
| Build and install a first app | §3 |
| Find a manifest field | §4 |
| Build, package, sign, or distribute | [`build.md`](build.md) |
| Understand install and trust warnings | §5 and [`build.md`](build.md) |
| Request a permission or handle denial | §7 and [`permissions.md`](permissions.md) |
| Use an OS API | §8 and [`api-reference.md`](api-reference.md) |
| Run work outside a window | §9 and [`nxf.md`](nxf.md) |
| Preserve data across updates/uninstall | §10 |

## 2. App model

A `.novaapp` is a folder of web assets (`HTML`, JavaScript, CSS, images, fonts,
and other static files), a root `manifest.json`, and the packaged files. The
OS runs third-party apps in a sandboxed web view. Use the supported
`window.novaOS` (v2) or `window.nova` (v1) APIs to access OS services; do not
expect Node.js, host-page objects, or direct filesystem access.

Prefer `window.novaOS` where the method exists. It is the current, frozen
facade; `window.nova` remains supported for legacy and v1-only features.
`nova.ipc(type, payload)` is the low-level escape hatch for documented
channels without a facade method. See [`api-reference.md`](api-reference.md)
for the complete public API.

## 3. Your first app

### 3.1 Project layout

Create a directory for your app under a parent directory of your choice. Its
name is for your convenience; the manifest `id` determines the package name.

```text
my-apps/
└── hello/
    ├── manifest.json
    ├── index.html
    ├── app.js
    └── styles.css
```

`manifest.json`:

```json
{
  "id": "com.example.hello",
  "name": "Hello",
  "version": "1.0.0",
  "entry": "index.html",
  "description": "A first NovaByte OS app"
}
```

`index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="stylesheet" href="styles.css">
    <script defer src="app.js"></script>
    <title>Hello</title>
  </head>
  <body>
    <main>
      <h1>Hello</h1>
      <p id="status">Starting</p>
    </main>
  </body>
</html>
```

`app.js`:

```js
const status = document.querySelector('#status');

async function start() {
  const info = await window.novaOS.ready.get();
  status.textContent = `Hello, ${info.appId}!`;
  await window.novaOS.storage.set('lastRun', new Date().toISOString());
}

start().catch(error => {
  status.textContent = 'Could not start.';
  console.error(error);
});
```

The bridge is injected before your app scripts run. The ready handshake runs
automatically; `novaOS.ready.get()` reads the launch snapshot and is safe to
call again. Storage is per-app and needs no permission. See
[`examples.md`](examples.md) for runnable examples.

### 3.2 Build and export

Build and export the project with **NovaByte Studio** or its standalone CLI.
These are packaging tools, not app runtime requirements. For build targets,
signing, and distribution, see [`build.md`](build.md).

### 3.3 Install and launch

For local development, open App Manager and choose **Install**, or drop the
`.novaapp` file into App Manager. The Files app also offers **Install** from
the package context menu. Installation is per user account.

At first launch, the OS may ask for required permissions. Denying a permission
does not block launch; calls that need it fail with `PERMISSION_DENIED`. An
optional permission is requested by your app when the feature is first used.
The user can review or revoke grants in Settings or App Manager. See §7 and
[`permissions.md`](permissions.md).

## 4. Manifest reference

The manifest is a UTF-8 JSON object at the root of the app directory. The
required fields are `id`, `name`, `version`, and `entry`. The entry must name
a packaged file using a safe relative path. Prefer a reverse-domain app id
that you control, such as `com.example.notes`.

| Field | Purpose and notes |
|---|---|
| `id` | Stable app identity, normally reverse-domain. Do not change it between releases. |
| `name` | Display name shown in the launcher, windows, and permission prompts. |
| `version` | User-facing version string. Use semantic versions for releases. |
| `entry` | Main HTML file, relative to the app directory and included in the package. |
| `guestEntry` | Optional legacy field; if supplied, it is validated as a safe relative package path. The current app runtime does not load it, so do not rely on it as an entry point. |
| `type`, `url` | Legacy hosted-web-app form: `type: "webapp"` requires an absolute credential-free `http:` or `https:` URL. For new apps, package local app content instead. |
| `description`, `author`, `email`, `website` | App/listing metadata. |
| `icon` | Packaged asset path, data URI, or short emoji. A data-URI string is accepted when `manifest.icon.length <= 524,288` JavaScript UTF-16 code units; the validator does not measure bytes. A packaged icon asset is preferable. |
| `categories` | Categories used for app discovery and listings. |
| `permissions` | Required permissions. Include only capabilities the app actually needs. |
| `optionalPermissions` | Permissions requested only when the user reaches a feature that needs them. |
| `permissionReasons` | Map each permission to a clear, user-facing explanation (up to 500 characters). |
| `buildNumber` | Optional positive integer used to order trusted signed builds. Increment it for each release when using build numbers. |
| `defaultSize`, `minSize`, `maxSize` | Optional `[number, number]` pairs `[widthPx, heightPx]`. Defaults are `defaultSize: [800, 600]`, `minSize: [400, 300]`, and `maxSize: null` (no maximum). Use finite positive pixel values. Validation checks only truthy supplied values for the two-item array shape; it does not validate element types, ranges, or whether the minimum exceeds the maximum. |
| `resizable`, `frame`, `transparent`, `alwaysOnTop`, `startMinimized` | Window behavior. Use `transparent` only when the app UI is designed for it. |
| `sandbox` | Supported sandbox options. Same-origin access requires both `sandbox.allowSameOrigin: true` and the `sandbox:same-origin` grant. |
| `allowPopupsToEscapeSandbox` | Opt-in for OAuth-style popups; it also requires the `sandbox:escape-popups` grant. |
| `allowNestedWebview` | Opt-in for embedded browser views; it also requires `sandbox:nested-webview`. |
| `handles` | File types or protocols the app can open. It is a selection declaration, not a permission. |
| `ipc` | App-to-app endpoints in `exports` and accepted broadcast actions in `receives`. Requires `apps:communicate`. |
| `notifications` | Declared notification channels and their initial importance. |
| `shareTarget` | MIME types accepted through the OS share sheet. Receiving shares also requires `system:share-target`. |
| `nxf`, `units` | Optional NXF unit declarations; see [`nxf.md`](nxf.md). |
| `uses` | Shared-library dependencies; see [`build.md`](build.md#embed-and-pin-a-library-in-an-app). |
| `stores` | Uninstall behavior for app files, config, secrets, and alarms; see §10. |
| `registryScopes` | Optional write scopes for selected registry paths. Declaring this replaces the default HKNU app scope. |
| `devOnly` | Hide and block launch unless Developer Mode is enabled. |
| `unrestrictedEntry` | Host-page JavaScript entry for the exceptional `system:root` execution tier. Requires the root permission, device settings, explicit consent, and a packaged JS file. Avoid unless the app genuinely needs it. |

Unknown permission strings are not a way to define custom permissions; use
the catalog in [`permissions.md`](permissions.md). Validation and installation
are separate: always install a build during development and fix all
manifest/package errors before distributing it.

### 4.1 Default-app handlers

Declare file or protocol associations under `handles`. Supported keys are
`extensions`, `mimeTypes`, `protocols`, and `roles`. Extensions include the
leading dot; matching is case-insensitive. The `home` role is reserved for
the Home surface. The user chooses whether your app becomes the default.

### 4.2 App-to-app IPC

Declare endpoints your app serves in `ipc.exports` and actions it receives in
`ipc.receives`. Both apps need `apps:communicate`; the caller also needs the
endpoint/action to be declared. Calls time out after 25 seconds; payloads are
limited to 256 KiB by default. See [`examples.md`](examples.md) §9.

### 4.3 Manifest examples

A permission-aware app should include a reason for every requested
capability:

```json
{
  "id": "com.example.notes",
  "name": "Notes",
  "version": "1.0.0",
  "entry": "index.html",
  "permissions": ["device:notifications"],
  "optionalPermissions": ["clipboard:read"],
  "permissionReasons": {
    "device:notifications": "Tell you when a note reminder is due.",
    "clipboard:read": "Import text when you choose Paste."
  }
}
```

### 4.4 Validation and errors

Manifest validation reports errors that block a valid package and warnings
that need review. The installer can add package, signature, trust, and scanner
errors; exact presentation can vary by install path.

| Area | Validation to expect |
|---|---|
| Required fields and identity | `id`, `name`, `version`, and `entry` are required. App ids use reverse-domain format; the legacy `webapp_` form has a separate lowercase id pattern. |
| Package paths | `entry` and optional `guestEntry` must be safe relative paths (no absolute paths, traversal segments, backslashes, colons, or control characters); `entry` must be included in the package. A root `unrestrictedEntry` must be a packaged JavaScript file. |
| Version and build | A non-`x.y.z` version is a warning. `buildNumber`, when present, must be a positive safe integer. |
| Permissions | `permissions` must be `string[]`. Unknown permission names are warnings, not custom grants. `system:root` must be required (not optional) and paired with `unrestrictedEntry`. |
| Permission reasons | `permissionReasons` must be `{[permission:string]:string}`; each value must be a non-empty string of at most 500 characters. Unknown or undeclared permission keys are warnings. |
| File and share handlers | `handles` must use supported keys whose values are `string[]` of at most 100 valid strings. `shareTarget.mimeTypes` is `string[]` with at most 20 valid, unique MIME patterns. |
| App IPC | `ipc.exports` and `ipc.receives` are `string[]` with at most 100 unique names each, matching the endpoint/action patterns in [`api-reference.md`](api-reference.md) §5.14. |
| Uninstall retention | `stores` has optional `files`, `secrets`, `alarms`, and `config` entries; each `onUninstall` value must be `keep` or `delete`. |
| Window sizes and icon | `defaultSize`, `minSize`, and `maxSize`, when provided, must each be `[number, number]`. A data-URI icon is accepted when `manifest.icon.length <= 524,288` JavaScript UTF-16 code units; this is a string-length check, not a byte-size check. |
| NXF | Unit declarations are validated as described in [`nxf.md`](nxf.md); unit files must be packaged. |

An error such as `Invalid app ID "<id>". Must be reverse domain format.`,
`Invalid entry`, `Missing required manifest fields`, or
`Unit "<name>" file "<path>" is not among the packaged files`
requires correcting the manifest or package. Warnings (for example an
unknown permission or non-semver version) do not grant capabilities and
should be resolved before release. A valid manifest alone does not establish
package integrity, signer trust, or scanner approval; see
[`build.md`](build.md#package-format-and-signing), §5, and
[`examples.md`](examples.md) for common install symptoms.

## 5. Installation and trust prompts

App Manager is the recommended manual installation path. It checks the
package structure, entry file, content, integrity, signature, and trust
status. Depending on the result, it may show a warning and ask for an
explicit decision. A package that is malformed, flagged as malicious, or
claims a protected system identity without the required trust is blocked.

Install warnings are meaningful: investigate the publisher and package
before proceeding. During development, install your own build on a test
device. Do not use developer-only bypasses as release or distribution
instructions.

## 6. Runtime model

Third-party apps run in the sandbox. Access to OS services is provided through
the bridge and controlled by the app's permission declarations, the user's
grants, and any additional limits for a particular operation. Use
`novaOS.capabilities.has(name)` to detect whether an API surface exists; it
does not indicate whether the user granted its permission.

The entry page receives `window.novaOS` and `window.nova` before app scripts
run. Other packaged HTML pages do not necessarily receive the shim, so route
app logic through the entry page or feature-detect the bridge. `fetch`,
XHR, and WebSocket requests are mediated; external and internal destinations
have different permission and protocol requirements. See the Networking
section of [`api-reference.md`](api-reference.md) and
[`examples.md`](examples.md) §5.

The default app page has a restrictive sandbox. Dynamic JavaScript evaluation
(`eval` and `new Function`) is unavailable; remote scripts are not a
substitute for bundling app code. Keep code, styles, and assets in the
package.

### 6.1 Root access

Third-party packages can request `system:root`, but this is an exceptional,
high-risk permission—not a normal app capability. It requires a packaged
`unrestrictedEntry`, Developer Mode and Root Access enabled on the device,
and explicit user consent. The entry runs in the OS host page, outside the
ordinary app sandbox. For Unix-root commands, it must use the OS-owned
RootBroker (`window.NovaRoot`), which separately checks authorization and
runs commands through passwordless `sudo`. Do not request root for a
distributed app unless its core purpose genuinely requires it. See the
[`system:root` permission entry](permissions.md#systemroot--risk-critical--category-system)
for the API and limitations.

### 6.2 Window and page lifecycle

Use the manifest for initial window size and behavior, and
`novaOS.window` for supported runtime controls. Window closure normally ends
the app session. A background-live grant and explicit per-session opt-in can
keep the app active after its window closes; the user sees that it remains
active and can terminate it. See §9.

### 6.3 Scripts, modules, and external resources

Put JavaScript in files included in the `.novaapp` package and reference them
with relative paths from your HTML:

```html
<script defer src="./app.js"></script>
<script defer src="./features/search.js"></script>
```

These are packaged external scripts (separate files, not remote scripts).
The installer accepts only relative script paths that stay inside the app
package. At launch, the host defers packaged `<script src>` files until HTML
parsing finishes and preserves their document order; `async` is normalized
away so downloads cannot race app initialization. The capability bridge is
inserted before app scripts run.

Do not load JavaScript or ES modules from a remote URL, use remote CSS
`@import`, or put executable `<script>` blocks directly in an
HTML file. The package scanner rejects these patterns, and the Content
Security Policy also does not allow remote script sources. Bundle dependencies
into package files instead. `eval()` and `new Function()` are blocked;
`'wasm-unsafe-eval'` permits WebAssembly compilation/instantiation without
enabling JavaScript string evaluation.

The effective app policy is:

```text
default-src 'self' blob: data: 'unsafe-inline';
script-src  'self' blob: 'unsafe-inline' 'wasm-unsafe-eval';
style-src   'self' 'unsafe-inline' blob: data:;
img-src     'self' blob: data: https:;
font-src    'self' blob: data:;
connect-src 'self' blob:;
```

In practice, packaged scripts and same-origin assets work; HTTPS images are
allowed, but remote scripts, stylesheets, fonts, and direct network requests
are not. Use the permission-checked `fetch`/XHR/WebSocket APIs for network
access. Package scanning is a fail-closed install check, so a flagged package
cannot be installed through the normal flow.

#### Package content scanner

The scanner checks each packaged file, not just the manifest entry point.
It uses static byte and text heuristics to identify disguised executables,
active content in rendered markup, suspicious code obfuscation or dynamic
code generation, and anomalously encoded text. HTML-like files receive
active-content checks; script references must be package-local. JavaScript,
CSS, and other text files are checked heuristically, not fully parsed or
proven safe. The scanner is not an antivirus engine, and its detection rules
are implementation details that may change.

Build and inspect the emitted production package. Keep executable code in
packaged files, avoid inline scripts and remote resources, and do not ship
eval-based development-tool output (including eval-based source-map modes).
Large or generated bundles can trigger heuristic checks; do not treat a
scanner pass as proof that a package is safe.

### 6.4 Browser globals versus NovaByte APIs

Browser globals are not substitutes for OS APIs. They affect the app page or
invoke Chromium behavior; use the NovaByte facade when the contract requires
an OS-level effect.

| Browser API | What it does in an app | Use instead |
|---|---|---|
| `document.title` | Changes the page title only; it does not set the OS title bar. | `novaOS.window.setTitle(title)` |
| `window.close()`, `resizeTo()`, `moveTo()` | Do not manage the NovaByte window. | `novaOS.window.close/minimize/maximize/resize()`; there is no app-facing move API. |
| `localStorage`, `sessionStorage`, IndexedDB, cookies | Governed by the webview origin and Chromium partition, not by `novaOS.storage`. Without both the `sandbox.allowSameOrigin` manifest opt-in and `sandbox:same-origin` grant, the page has an opaque origin, so DOM storage may be unavailable; the host also schedules its app partition for cleanup when the final sandbox closes. Guest sessions use a volatile partition. With the opt-in and grant, browser storage may persist in that app/account partition; it is not the host's session cookie jar or a cross-app store. | `novaOS.storage` for durable structured values; `novaOS.fs.appdata` for app-owned files. |
| `window.open()` and `<a target="_blank">` | When popups are permitted (they are in the default token set), the OS displays them in its popup overlay and they remain sandboxed by default. Escaping that sandbox requires the top-level `allowPopupsToEscapeSandbox` manifest opt-in and a live `sandbox:escape-popups` grant, checked for each popup. | `novaOS.app.openUrl(url)` for a credential-free HTTP(S) URL in the user's default browser. |
| `navigator.clipboard` | Chromium clipboard access can be unavailable or denied; it is not the NovaByte permission contract. | `novaOS.clipboard.readText/writeText()` with the matching clipboard permission. |
| `navigator.geolocation` | The webview's native geolocation permission request is denied. | `novaOS.geolocation.getCurrentPosition()` with `device:geolocation`. |
| `new Notification()` | Native browser notification permission is not a supported app contract; browser permission requests without an OS mapping are denied. | `novaOS.notifications.show()` or `post()` with `device:notifications`. |
| `alert()`, `confirm()`, `prompt()` | Chromium modal dialogs (the default sandbox includes `allow-modals`), not NovaByte-styled OS dialogs. | Use app UI for messages and confirmations; `novaOS.dialog` is for OS file pickers. |

Browser storage is separate from the host's `novaOS.storage`, app files, and
secrets. For user data that must survive a relaunch, use those NovaByte stores
instead of relying on browser-origin storage or cookies.

Mediated `fetch` does not send the OS host's session cookies: internal requests
omit credentials and external requests go through the server proxy. Do not put
usernames or passwords in URLs. `novaOS.app.openUrl()` and WebSocket URLs
explicitly reject embedded credentials; `fetch` does not promise to strip URL
userinfo or provide the same validation error, and the underlying fetch may
fail.

### Best Practices

- Register push, alarm, and inbound-share listeners immediately during
  startup, before unrelated asynchronous initialization can delay them.
  Queued events may be delivered as startup completes. Push delivery is
  at-least-once, so record handled message `id` values and ignore duplicates.
- Use `capabilities.has()` to check API availability, not as proof of
  permission. Check `permissions.checkRateLimited()` before prompting, handle
  a `false` permission result, and handle `PERMISSION_DENIED` from the
  protected operation at runtime.
- Bundle production assets under the strict app CSP: no inline `<script>`,
  `eval()`/`new Function()`, eval-based devtool or source-map output, or remote
  CDN imports.
- For progress, update a notification using a stable tag instead of creating
  a new notification each time; `notifications.post` is limited to 60 calls
  per minute. Remove event listeners and stop filesystem watches with
  `off`/`unwatch` when they are no longer needed.
- Keep credentials out of general `storage`; use `novaOS.secrets` for small
  secrets and `novaOS.storage` for ordinary app data.

## 7. Permissions and user consent

Declare required permissions in `permissions` and point-of-use permissions
in `optionalPermissions`. Add a clear `permissionReasons` string for each:
the explanation is shown to the user when consent is requested. Ask for the
narrowest permission that enables the feature.

Low-risk permissions may be granted automatically at launch unless the user
has denied them previously. Required sensitive permissions can be presented
in a consent prompt; optional permissions are requested when needed. Denial
does not prevent the app from opening. Handle `PERMISSION_DENIED` by disabling
or explaining the affected feature, not by assuming the grant.

Request an optional permission just before the user invokes its feature:

```js
const allowed = await window.novaOS.permissions.request(
  'clipboard:read',
  'Read text when you choose Paste'
);

if (allowed) {
  const text = await window.novaOS.clipboard.readText();
  // Use the text only for the requested feature.
}
```

Some capabilities have additional gates: `fs:access` is a Settings-only
special permission; same-origin, escaping popups, and nested web views need
both manifest opt-in and a live user grant. The permission catalog explains
each prompt, denial behavior, and any extra consent required.

## 8. Use OS services

Use the v2 facade when available and catch rejected calls. Permission and
validation errors include a `code` property:

```js
try {
  await window.novaOS.notifications.post({
    title: 'Saved',
    body: 'Your note is ready.'
  });
} catch (error) {
  if (error.code === 'PERMISSION_DENIED') {
    // Explain why notifications are unavailable.
  } else {
    console.error(error.code, error.message);
  }
}
```

| Need | Start with |
|---|---|
| App settings/data | `novaOS.storage` |
| App-private files or user-picked files | `novaOS.fs` and `novaOS.dialog` |
| Network | patched `fetch` / `XMLHttpRequest`; declare `net:external` and/or `net:internal` |
| Notifications | `novaOS.notifications` and `device:notifications` |
| Share content | `novaOS.app.share`; receive with `shareTarget` and `system:share-target` |
| Schedule an alarm | `novaOS.alarms` and `system:schedule` |
| Background work | `novaOS.background` or NXF units |
| App-to-app calls | `nova.ipc` and `apps:communicate` |
| Secrets | `novaOS.secrets` and `secrets:store` |
| Export/import app data | `novaOS.data` and `data:export` / `data:backup` |
| Calendar/contacts/mail | corresponding `novaOS` namespace and permissions |

See [`api-reference.md`](api-reference.md) for exact arguments, return values,
limits, and errors; [`examples.md`](examples.md) provides complete recipes.

## 9. Background work

Choose the mechanism that matches the work:

| Requirement | API / permission | Behavior |
|---|---|---|
| Schedule a future event while the app can run | `novaOS.alarms`, `system:schedule` | Alarms are delivered to a live app; they do not start a closed app. |
| Run short periodic work while closed | `system:background` or an NXF background unit | The OS wakes eligible apps on a schedule; keep each task brief and call `wakeDone` when finished. |
| Keep a live session after closing the window | `system:background:live` plus `novaOS.background.stayAlive()` | Per-session opt-in; the OS indicates that the app is still running. |
| Start at boot | `system:autostart` and the user's App Manager setting | User-controlled; the app cannot silently enroll itself. |
| Handle server messages | `push:receive` / an NXF push unit | Delivery can be delayed or repeated; make handlers idempotent. |

Background and push units require an NXF-capable runtime and should be
isolated with the smallest possible `can` list. See [`nxf.md`](nxf.md) and
[`examples.md`](examples.md) §§6–8.

## 10. App data, updates, and uninstall

`novaOS.storage` and files under the app-private root belong to your app.
Use data export/backup APIs when users need portability; secrets are not
included in those envelopes. See [`examples.md`](examples.md) §§2–3 and 17.

Keep the same app id and signing owner for normal updates. A change of signer
does not inherit the previous owner's private state or permission grants.
Use `buildNumber` when you need the installer to compare trusted builds.

The optional `stores` field can retain selected app-owned stores after
uninstall:

```json
{
  "stores": {
    "files": { "onUninstall": "keep" },
    "config": { "onUninstall": "delete" },
    "secrets": { "onUninstall": "delete" },
    "alarms": { "onUninstall": "delete" }
  }
}
```

Retention does not keep the installed package, grants, or unrelated app
state. Do not use it to target user-owned Documents or Downloads.

## 11. Development and troubleshooting

1. Edit the source folder.
2. Rebuild the package.
3. Install or replace it through App Manager.
4. Close and relaunch the app to test a clean runtime session.
5. Inspect the console and check permission state in Settings.

| Symptom | Check |
|---|---|
| Install says required field is missing | Check `manifest.json` for `id`, `name`, `version`, and `entry`. |
| Entry file is missing | Confirm the `entry` path is relative to the app directory and the file is packaged. |
| Permission call rejects | Check the manifest declaration, user grant, reason, and any feature-specific opt-in. |
| App cannot reach a URL | Check whether it is public or internal, whether the corresponding network permission is granted, and whether the URL uses HTTPS/WSS as required. |
| A change does not appear | Rebuild, reinstall, then relaunch; verify the installed version and package id. |
| Package shows an unverified warning | Confirm which key signed it and whether the recipient's OS trusts that publisher. Do not suppress the warning for distribution. |
| App fails on another OS version | Feature-detect with `novaOS.capabilities.has()` and gracefully handle missing APIs or permissions. |

Developer Mode may expose additional OS tools. Those tools can inspect or
change OS internals; they are not app APIs and should not be required by a
third-party app.

## 12. Common limits

The runtime may impose tighter device or policy limits. Check the API
reference for current values and exact errors.

| Area | Typical limit |
|---|---|
| Storage value | 5 MiB per key/value; app quota is configurable |
| Permission reason | 500 characters |
| File picker | 10 MB (10,000,000 bytes) per file; multi-select up to 25 files |
| Notification channels | 32 per app |
| Notification posts | 10 new posts/minute; tagged updates have a separate budget |
| WebSocket | 4 sockets per app; 1 MiB frames; 30 sends/second |
| App-to-app IPC | 256 KiB payload by default; 25-second reply timeout |
| Named alarms | 32 per app; recurring period at least 15 minutes |
| Push delivery | Host queue 8; server mailbox 64 messages/token for 7 days; NXF push-unit sandbox deadline 10 seconds |
| Permission prompts | 3 requests per permission per minute before cooldown |

## 13. OS compatibility

The supported app runtime is the NovaByte OS Linux ISO running
[NW.js 0.121.0](https://nwjs.io/blog/v0.121.0/) with Chromium 158.
These docs define that environment; other operating systems and browser
engines are not supported contracts. Within the supported runtime, use
capability detection instead of assuming every device has every API:

```js
if (window.novaOS.capabilities.has('storage.v2')) {
  await window.novaOS.storage.set('theme', 'dark');
}
```

Capability availability does not mean permission is granted. Handle missing
facades, rejected calls, and denied consent. NXF permission boundaries only
apply on runtimes that support NXF; see [`nxf.md`](nxf.md).
