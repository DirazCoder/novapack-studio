# Build, package, and sign apps

Use this guide to export third-party apps and shared libraries for NovaByte OS.
The package format and runtime behavior belong to NovaByte OS; NovaByte Studio
is a build tool, not part of an app's runtime. Studio-specific UI and CLI
instructions are identified below.
For project layout and the first-app walkthrough, see
[`guide.md`](guide.md). For runtime APIs and permissions, see the
[`API reference`](api-reference.md) and [`permissions guide`](permissions.md).

## Build a `.novaapp`

### With NovaByte Studio

Open or create the project in NovaByte Studio, validate its manifest and
permissions, preview the package contents, choose an output directory, and
build from the **Build** view. See the [NovaByte Studio CLI instructions](#build-without-the-studio-ui)
if you want to package without opening its UI.

### Build without the Studio UI

NovaByte Studio provides standalone Node.js scripts for building `.novaapp`
and `.novalib` packages. Copy the files from Studio's [`cli/` folder](https://github.com/DirazCoder/novapack-studio/tree/main/cli)
alongside the SDK modules listed in its
[`cli/README.md`](https://github.com/DirazCoder/novapack-studio/blob/main/cli/README.md),
then install the documented runtime dependencies. The Studio UI is not
required.

```sh
node path/to/novapack-studio/cli/build-app.mjs --project ./my-app
```

This writes an unsigned package to `./my-app/dist` by default. To see the
available options, run `node path/to/novapack-studio/cli/build-app.mjs --help`.
The app project must have a valid `manifest.json` (or `novaapp.json`) and a
packaged entry file.

The standalone builder accepts these options:

| Option | Value / behavior |
|---|---|
| `--project <dir>` | Project directory; defaults to the current directory. |
| `--target <name>` | Build one target from `novapack.json`; cannot be combined with `--all`. |
| `--all` | Build every matching target in `novapack.json`; cannot be combined with `--target`. |
| `--out <dir>` | Output directory; defaults to `<project>/dist`. |
| `--integrity <method>` | `blake3` (default), `sha256`, `sha512`, or `none`. |
| `--signing-key <file>` | Private JWK JSON file; if omitted, the package is unsigned. |
| `--signing-method <name>` | `ed25519` (default), `ml-dsa-65`, `ed448`, `ecdsa-p256`, `ecdsa-p384`, or `rsa-pss-4096`. |
| `--signer <name>` | Signer name embedded in the package; requires `--signing-key`. |
| `--list` | List matching configured targets. |
| `--help`, `-h` | Show help and exit. |

The CLI rejects unknown options, missing option values, unsupported integrity
or signing methods, and `--target` combined with `--all`.

### Configure multiple build targets

By default, the CLI and Studio build one target inferred from the root
manifest. For projects that produce more than one package, add
`novapack.json` at the project root:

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

Each target has a unique `name`, a `type` of `app` or `library`, and an
optional project-relative `manifest` path (default `manifest.json`). The
manifest must match the target type. Include and exclude patterns use
project-relative paths with forward slashes. If `include` is omitted, a
manifest in a subfolder includes that folder by default; a root manifest
defaults to normal project files. `exclude` patterns are applied afterward.
Hidden files/directories, `node_modules`, and files excluded by
`.studioignore` stay out of packages.

Manifest paths such as `entry` are relative to the project root, even when the
manifest itself is in a subfolder. Target manifests and `novapack.json` are
packaged as metadata rather than regular files. Targets with duplicate package
IDs of the same type are rejected. Multi-target builds write to a separate
output subdirectory for each target.

Use `node path/to/novapack-studio/cli/build.mjs --project ./project --list`
to list targets, `--target <name>` to build one target, or `--all` to build
all configured targets.

## Build a `.novalib`

A third-party library has a `manifest.json` with `kind: "library"`, `id`,
`version`, `entry`, and a non-empty `exports` list. Its entry must contain ES
module named exports. Bundle imported JavaScript into this entry file. Optional
CSS files must be named in `styles`; other file types and extra JavaScript
files are rejected.

Example `format-library/manifest.json`:

```json
{
  "kind": "library",
  "id": "com.example.format",
  "version": "1.0.0",
  "entry": "index.js",
  "exports": ["formatDate"]
}
```

Example `format-library/index.js`:

```js
export function formatDate(date) {
  return new Intl.DateTimeFormat('en-US').format(date);
}
```

Build it using NovaByte Studio's standalone CLI:

```sh
node path/to/novapack-studio/cli/build-library.mjs --project ./format-library
```

The output is `<id>.novalib` in the project's `dist/` folder by default.
Libraries can also be targets in `novapack.json`.

### Embed and pin a library in an app

Put the finished `.novalib` inside the app's source tree (for example,
`vendor/com.example.format.novalib`) so the app package includes it. Compute
SHA-256 over the exact package bytes:

```powershell
(Get-FileHash .\vendor\com.example.format.novalib -Algorithm SHA256).Hash.ToLowerInvariant()
```

On Linux or macOS:

```sh
sha256sum ./vendor/com.example.format.novalib
```

Add the digest and exact signer name to the app manifest:

```json
{
  "uses": [
    {
      "id": "com.example.format",
      "signer": "Example Publisher",
      "sha256": "<64-character lowercase SHA-256 digest>"
    }
  ]
}
```

At runtime, wait for the loader and import a declared export:

```js
await NovaLibraries.ready;
const { formatDate } = await NovaLibraries.import('com.example.format');
```

The loader verifies the app and library signatures, signer, package hash,
manifest ID, and exported names before returning code. A mismatched hash,
untrusted publisher, missing library file, or undeclared export fails loading
with `LIBRARY_LOAD_FAILED`.

## Package format and signing

A `.novaapp` is readable JSON containing its manifest, base64-encoded packaged
files, package metadata, an integrity record, and an optional digital
signature. A `.novalib` uses the separate library package format. Do not edit
either package after signing; a content change invalidates its integrity
and/or signature checks. Keep the original source tree as the editable project.

Builds are unsigned unless you explicitly configure signing. The Studio CLI
accepts a private JWK JSON file:

```sh
node path/to/novapack-studio/cli/build-app.mjs \
  --project ./my-app \
  --signing-key ./publisher-private.jwk \
  --signer "Example Publisher"
```

Generate and protect an Ed25519 publisher key pair. Keep the private JWK
secret; share only the public JWK with users who need to trust your publisher:

```sh
node -e 'const fs=require("node:fs"); const {generateKeyPairSync}=require("node:crypto"); const pair=generateKeyPairSync("ed25519"); fs.writeFileSync("publisher-private.jwk", JSON.stringify(pair.privateKey.export({format:"jwk"}))); fs.writeFileSync("publisher-public.jwk", JSON.stringify(pair.publicKey.export({format:"jwk"})));'
```

For a signed library, use the same options with `build-library.mjs`. Protect
private keys and never commit them to source control.

A signature identifies the publisher and detects changes; it does not
automatically make the signer trusted on every NovaByte OS installation.
App Manager shows the package's trust status during installation. Unsigned
packages and packages signed by an untrusted publisher receive an unverified
warning; the user must explicitly choose **Install Anyway** to continue.
App Manager checks trust again when launching an unverified installed app and
asks the user before it runs.
Trusting a publisher's key verifies who signed the package, not that its code
is safe: modified package contents are checked separately, and even a trusted
signature does not bypass the tampering warning or its separate user decision.
Never represent a third-party app as NovaByte System-signed,
and never distribute a package made with NovaByte OS's default System test
key as your own release.

Third-party packages are also checked by the content scanner, which examines
each packaged file with static heuristics; a valid signature does not bypass
that check. Build production output and inspect the generated files before
packaging. In particular, avoid inline scripts, remote dependencies, and
eval-based development-tool output (including eval-based source-map modes).
The scanner is not a complete security analysis, and its rules can change.

For manual installs, App Manager shows the flagged package filename and
scanner-provided reason in its warning dialog (or a localized generic reason
when the scanner supplies none), then cancels that installation; there is no
override for a scanner finding. If scanning throws, App Manager shows an
install-failed notification whose message is
`Package content scan failed for "<relPath>": <err.message || err>`.
Programmatic `nova:app:install` failures expose diagnostics in the rejection
message: `MALICIOUS_PACKAGE` includes the relative filename and scanner reason
(or `matched a pattern associated with malicious files` when no reason is
supplied), while `SCAN_FAILED` includes the filename and scan error detail.
The wording and scanner reason are diagnostics, not a description of the
scanner's internal rules.

## Distribute a package

You can distribute the `.novaapp` file directly or submit it through a
supported publisher/store workflow. Include a clear version, publisher
identity, description, screenshots where supported, and user-facing permission
reasons. Test the exact signed package that you plan to release.

Recipients install through App Manager and see the package's trust status. Keep
signing keys private, publish checksums or trusted catalog links, and provide a
way to report and replace compromised releases.
