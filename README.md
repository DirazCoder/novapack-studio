<div align="center">

<div><img src="./logo.svg" width="100" height="100" alt="NovaByte Logo" /></div>

<div><img src="https://img.shields.io/badge/NovaByte_Studio-v1.2.35-22c55e?style=for-the-badge" alt="NovaByte Studio"/></div>

# NovaByte Studio

**A desktop IDE for building and packaging `.novaapp` applications for NovaByte OS and compatible NBOSP systems.**

<br>

[![NBOSP Compatible](https://img.shields.io/badge/NBOSP-Compatible-22c55e?style=flat-square)](https://github.com/DirazCoder/novapack-studio)
[![Node](https://img.shields.io/badge/Node.js-26+-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20macOS-22c55e?style=flat-square)](#)
[![Downloads](https://img.shields.io/badge/Download-Releases-22c55e?style=flat-square)](https://github.com/DirazCoder/novapack-studio/releases)
[![License](https://img.shields.io/badge/License-Apache--2.0-22c55e?style=flat-square)](./LICENSE)

<br>

[**Getting Started**](#getting-started) · [**Templates**](#available-templates) · [**Create a template**](./STUDIO_TEMPLATES.md) · [**Plugin API**](./STUDIO_PLUGINS.md) · [**Build from source**](#build-from-source) · [**.novaapp Guides**](./docs/README.md)

</div>

---

> ### ⚠️ Read this before you build anything
>
> These app-development rules prevent common first-build and install failures:
>
> 1. **Reference your script, never inline it.** In `index.html`, use `<script src="app.js" defer></script>` — a local relative path to a sibling file. An inline `<script>...code...</script>` block with actual code inside it is flagged by the install-time content scanner and **blocks install outright, no exceptions.** See the [packaged scripts and external resources guidance](./docs/guide.md#63-scripts-modules-and-external-resources).
> 2. **No DOM-ready wrapper is needed for packaged scripts.** The NovaByte host defers external scripts in the packaged entry HTML until parsing completes, so ordinary DOM lookups in `app.js` can find elements declared in the page. Dynamically created scripts or documents retain normal browser timing.

---

## What is NovaByte Studio

NovaByte Studio is a desktop IDE (built on NW.js) for creating, building, and packaging `.novaapp` applications. It gives you a GUI to scaffold new projects from templates, edit your code with a full-featured CodeMirror 6 editor, manage your manifest and permissions, build your package, and inspect the output — all without touching a CLI.

Studio creates `.novaapp` packages for NovaByte OS and compatible NBOSP systems. See the [`.novaapp` documentation](./docs/README.md) for the manifest, runtime APIs, permissions, package format, and distribution guidance.

---

## Download

NovaByte Studio is available for Windows, macOS, and Linux. Download the latest release for your platform from the [Releases](https://github.com/DirazCoder/novapack-studio/releases) page, extract the archive, and run the executable — no install required.

### Build from source

Run `npm install` once, then use `npm run build` to build all platforms. To build only selected platforms, pass one or more flags:

```sh
npm run build -- --win
npm run build -- --mac
npm run build -- --linux
npm run build -- --win --linux
npm run build -- --win-arm64 --linux-arm64 --mac-x64
```

The architecture-specific flags are `--win-arm64`, `--linux-arm64`, and `--mac-x64`; the default `--win`, `--linux`, and `--mac` flags build Windows x64, Linux x64, and macOS arm64, respectively. The flags also accept `--windows` and `--macos` aliases for their defaults, plus `--windows-arm64` and `--macos-x64`. A platform-specific build replaces only that platform's output under `dist/`; other platform builds are left untouched. Run `npm run build -- --help` to see usage.

---

## Getting Started

### Prerequisites

- Basic HTML, CSS, and JavaScript knowledge
- For the `native-cpp` template only: packaged Studio releases include a platform-specific Emscripten SDK. When running Studio from source or a development build, install [Emscripten](https://emscripten.org/docs/getting_started/downloads.html) (`emcc`) and make it available on your PATH.

### Build a `.novaapp`

1. Create or open a project in NovaByte Studio. Without `novapack.json`, the root must contain `manifest.json` and the entry HTML file named by `manifest.entry`; configured targets can point to separate manifests.
2. Set the app identity and entry file in **Manifest**, and declare only the permissions the app uses in **Permissions**.
3. Preview and validate the project. Use **Preview files** in **Build** to check the exact package contents and `.studioignore` exclusions.
4. Choose an output directory in **Build**. Optionally enable **Clean output directory** to delete existing output in that folder before building.
5. Choose the target in **Build target**, then select **Build Package** or **Build Library** (or press `Ctrl+B`) to create its package.

The build is unsigned by default. To test signatures locally, open **Sign**, enable **Local development signing**, generate or paste a private JWK, then choose **Self-Sign Last Build**. Local self-signatures do not establish publisher trust. For distribution, submit an unsigned `.novaapp` through the NovaByte Store review flow.

Use **Package Inspector** to inspect the resulting `.novaapp`, then install it through App Manager or drop it into App Manager for local testing. The first-app walkthrough is in the [Developer Guide](./docs/guide.md), with detailed build, package, and signing instructions in the [Build Guide](./docs/build.md). API and permission details are in the [API Reference](./docs/api-reference.md) and [Permissions Reference](./docs/permissions.md).

Keep JavaScript and CSS in packaged files and reference them with safe relative paths. Remote scripts, remote stylesheets, inline executable `<script>` blocks, `eval()`, and `new Function()` are not valid installable app patterns. Use `window.novaOS` for current APIs and `window.novaOS.capabilities.has()` to feature-detect runtimes. Advanced apps can declare [NXF units](./docs/nxf.md), share-file and protocol handlers, app-to-app IPC, notification channels, shared libraries, and uninstall data retention in `manifest.json`.

Studio templates generate an NXF manifest with a permission-limited `main` window unit. Existing projects can add `nxf: 1` and a `units` array manually; background and push units may use separate packaged entry files.

To build a shared library, choose the **Shared Library** starter or open a project whose `manifest.json` uses `"kind": "library"`. The manifest must include `id`, `version`, `entry`, and `exports`; CSS is optional through `styles`. The entry must contain ES module exports and the package is written as `<id>.novalib`. Shared libraries use a separate package format and must not contain app HTML or additional JavaScript entry files.

### Build packages without the Studio UI

NovaByte Studio includes Node.js CLI scripts that use the same package builder
as the desktop app. Install the Studio build dependencies, then point the
scripts at your project directory:

```sh
node cli/build-app.mjs --project ./my-app
node cli/build-library.mjs --project ./my-library
node cli/build.mjs --project ./multi-package-project --list
node cli/build.mjs --project ./multi-package-project --all
```

By default the package is written under `<project>/dist`; multi-target builds
get separate output subdirectories. To use these scripts from another project,
copy the files and SDK modules listed in [`cli/README.md`](./cli/README.md).
Studio itself is not required. The CLI is unsigned by default; signing and
other options are documented by `node cli/build.mjs --help`.

### Supported languages

| Language | How it runs | Notes |
|----------|-------------|-------|
| JavaScript | Native — runs as-is in the webview | No build step required |
| HTML | Native — runs as-is in the webview | No build step required |
| CSS | Native — runs as-is in the webview | No build step required |
| TypeScript | Editor-only (intellisense/type-checking) | Not compiled or transpiled by Build — write plain JS for anything that ships |
| C/C++ | Compiled to WebAssembly via `emcc` at Build time | Packaged releases include Emscripten; source/development builds need an SDK on PATH |

### Available templates

| Template | Description |
|----------|-------------|
| `blank` | Empty shell — start from scratch |
| `library` | ES module shared library packaged as `.novalib` |
| `webapp` | Pins one external site as its own app — fixed URL, no address bar or navigation |
| `browser` | URL bar with back, forward, and reload — requests `sandbox:nested-webview` and `net:external` access |
| `utility` | File-access tool using NovaByte's virtual filesystem |
| `game` | Game loop skeleton with canvas rendering |
| `dashboard` | Data widget grid with live update pattern |
| `form` | Structured form that saves entries via NovaByte's virtual filesystem |
| `markdown-viewer` | Live markdown preview using a bundled vendor library |
| `chat` | Message list with input — client-side state, no permissions needed |
| `native-cpp` | C++ compiled to WebAssembly, UI in HTML/CSS/JS — packaged releases include Emscripten |
| `notifications-api` | Create channels, post notifications, and read notification actions |
| `alarms-api` | Schedule named alarms and subscribe to alarm events |
| `clipboard-api` | Copy text and request permission before reading the clipboard |
| `dialogs-api` | Open user-mediated file and save pickers |
| `app-integration-api` | Inspect, list, and launch apps or open the share sheet |
| `settings-window-api` | Read or update allowlisted settings and inspect window state |
| `device-apis` | Request geolocation, camera, or microphone access on demand |
| `calendar-contacts-api` | Read or add sample records in shared calendar and contacts |
| `data-backup-api` | Create and restore checksummed, app-scoped data backups |
| `events-lifecycle-api` | Subscribe and unsubscribe from system events |
| `secrets-api` | Store credentials in the encrypted app-scoped secrets store |
| `share-target-api` | Receive content explicitly shared to the app by the user |

NovaApp API starters use the v2 `window.novaOS` facade. Sensitive integrations are declared as optional permissions and requested only when the user chooses the corresponding action; each declared grant includes a `permissionReasons` entry.

Built-in template icons are standalone SVG files under [`assets/template-icons/`](./assets/template-icons/). App starters with an icon receive an editable `icon.svg` referenced by `manifest.json`; the Blank App intentionally has no project icon. If a community starter embeds an SVG data URI, Studio decodes it into `icon.svg` when creating the project.

To save, export, import, or publish your own `.nbtemplate` starter, see the
[Studio template authoring guide](./STUDIO_TEMPLATES.md).

### Bundled external dependencies (`vendor/`)

Every new project includes a `vendor/` directory. Drop single-file libraries there (JS or CSS) and they are bundled automatically when you Build — no CDN required.

```
vendor/
  markdown-it.min.js
  chart.min.js
```

Reference them in your HTML as:

```html
<script src="vendor/markdown-it.min.js" defer></script>
```

Only copy the final built/minified file you need — don't copy entire `node_modules` folders.

### Excluding files from the build (`.studioignore`)

Add a `.studioignore` file to your project root to exclude files/folders from packaging without deleting them from disk — build logs, local test fixtures, secrets you don't want bundled, anything you're keeping around locally but don't want shipped in the `.novaapp`.

Syntax is `.gitignore`-style (globs, `!` negation, `#` comments):

```
# ignore build logs entirely
logs/

# ignore any .env file anywhere in the project
*.env

# but keep this one specific env file
!config/required.env
```

`.studioignore` itself is never packaged — dotfiles are already excluded from every build regardless.

**No exemptions, same as `.gitignore`:** there's no protected list of "important" files. If a pattern matches your `manifest.json`, your entry HTML file, or anything else the app needs to run, it gets excluded and your build breaks — that's expected behavior, not a bug to report. Write patterns carefully.

### Defining build targets (`novapack.json`)

For projects that produce more than one package, add a `novapack.json` file at
the project root. Each target identifies an app or library manifest and can
limit its bundle with project-relative include and exclude globs. Select the
target in **Build** before building:

```json
{
  "version": 1,
  "defaultTarget": "desktop",
  "targets": [
    {
      "name": "desktop",
      "type": "app",
      "manifest": "apps/desktop/manifest.json",
      "include": ["apps/desktop/**", "shared/ui/**"],
      "exclude": ["**/*.test.js"]
    },
    {
      "name": "shared",
      "type": "library",
      "manifest": "libraries/shared/manifest.json",
      "include": ["libraries/shared/**"]
    }
  ]
}
```

`type` is `app` or `library`; its manifest must match that package type.
Manifest paths and glob patterns are relative to the project root and use
forward slashes; package paths such as `entry` are also project-root-relative.
If `include` is omitted, a target whose manifest is in a subfolder defaults
to that folder; a root-level manifest defaults to all normal project files.
`exclude` patterns are then applied. `.studioignore`, hidden
files/directories, and `node_modules` remain excluded. Target manifests and
`novapack.json` are packaged as build metadata rather than regular files.
Targets of the same type cannot reuse a package ID. Edit
each target's manifest at its configured path; the Manifest form edits the
traditional root `manifest.json`.
With multiple targets, each package is written into a subfolder named for its
target, keeping the default clean-output behavior from removing other targets'
packages.

Without `novapack.json`, Studio keeps the existing behavior: it infers one
target from the root `manifest.json` (or `novaapp.json`) and bundles all normal
project files.

---

## Editor

NovaByte Studio includes a full-featured CodeMirror 6 editor with:

- **Multi-tab editing** — VS Code-style pinned/preview tabs with dirty indicators
- **Syntax highlighting** — JavaScript, TypeScript, HTML, CSS, JSON, Markdown and more, including editable `.novaapp` package files
- **Editor context menu** — undo/redo, clipboard actions, select all, and Prettier formatting with the file language detected automatically
- **TypeScript intellisense** — in-process type-aware completion and linting via `@typescript/vfs` (no server required)
- **Find / Replace** — search panel with next/previous/replace/replace-all
- **Diff / merge view** — side-by-side file comparison, including unsaved changes vs disk
- **Image preview** — inline preview for PNG, JPG, SVG, WebP, ICO
- **HTML Preview** — split-pane live preview for HTML files with `<base>` injection for relative URLs
- **Settings** — configurable font size, tab size, and word wrap, persisted per-user
- **Git integration** — file tree badges for modified, added, deleted, and untracked files; branch switching and commit panel
- **Context menu** — rename, duplicate, delete, new file/folder, compare files
- **Command palette** — quick access to every action (`Ctrl+Shift+P`)
- **Quick open** — jump to any file (`Ctrl+P`)
- **Global search** — search across all files in the project with match highlighting
- **Workspaces** — save and restore open file sets per project
- **Build history** — persisted build log with success/failure status, timestamps, and re-run
- **Syntax check** — esbuild-powered JS syntax validation with line-precise error reporting
- **Package Inspector** — drop a `.novaapp` to inspect its manifest, files, signature validity, and statically inferred permission requirements (filesystem and network grants remain path/destination-dependent)
- **Package comparison** — compare two `.novaapp` packages by manifest fields, file contents, package size, and recorded integrity; signature presence is shown separately from publisher trust
- **Build contents preview** — review the exact included files and `.studioignore` exclusions before building; C/C++-derived JavaScript and WebAssembly outputs are identified as generated
- **Named build profiles** — save output directory, clean-output, signing-method, and integrity-method choices (private signing keys are never stored in a profile)
- **Source permission audit** — compare permissions inferred from known `window.novaOS` methods and `nova:` IPC strings in project text files with the current manifest; path-dependent access may not be inferable, and results are static hints
- **User starter library** — save a project locally as a reusable starter, or import/export a `.novapack-template.json` file; saved starter content stays on this device unless exported, uses the build file filters, and should be checked for secrets before export
- **Preview viewport profiles** — use a landscape preset, enter custom dimensions, and save up to eight named viewport sizes
- **Opt-in API simulation** — the Review preview can prompt for simulated `nova.ipc`/`novaOS` calls; these synthetic results do not emulate NBOSP or call real OS APIs
- **Update checker** — GitHub Releases API integration with semver badge and changelog modal
- **Resizable file tree rail** — drag to resize, collapse/expand, persisted width
- **Pinned recent projects** — pin frequently-used projects to the top of the recents list
- **Drag-and-drop file tree** — drag files/folders to reorganize your project structure directly in the sidebar
- **Real-time file tree** — the sidebar tree updates automatically as files change on disk
- **Permission tooltips** — hover any permission in the Permissions tab or in `manifest.json` to see its risk level and description
- **Clean last build toggle** — automatically wipe the output `dist/` folder before each build from the Build tab
- **Autosave** — configurable autosave for manifest.json and editor files: off, real-time (on change), built-in intervals (5s / 15s / 30s / 60s), or a custom interval

### Themes

Eight total themes: seven built-in presets — NovaByte Dark, NovaByte Light, Legacy Green, Amber, Nightshade, High Contrast, and Forest — plus a fully custom theme editor with per-CSS-variable color pickers and JSON import/export. Legacy Midnight Blue settings are migrated to Legacy Green.

In **Settings → Appearance**, enable **Disable blur and glass effects** to replace translucent panels with solid surfaces and remove backdrop blur. This preference is saved locally and included in settings export/import.

### Autosave

Studio includes flexible autosave options for both `manifest.json` and editor files. Choose from:

- **Off** — manual save only (`Ctrl+S` / `Cmd+S`)
- **Real-time** — save automatically on every change (debounced by 500ms)
- **Built-in intervals** — auto-save every 5 seconds, 15 seconds, 30 seconds, or 60 seconds
- **Custom interval** — set any interval you prefer (in seconds)

Autosave state is persisted per-user and applies to all projects.

---

## .novaapp documentation

Start with the [Developer Guide](./docs/guide.md) for project layout, installation, runtime, and troubleshooting. See the [Build Guide](./docs/build.md) for building, signing, and distribution. Use the [Examples Cookbook](./docs/examples.md), [API Reference](./docs/api-reference.md), [Permissions Reference](./docs/permissions.md), and [NXF Guide](./docs/nxf.md) for app patterns and platform details.

## License

NovaByte Studio is licensed under the [Apache License, Version 2.0](./LICENSE).
