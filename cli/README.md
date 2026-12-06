# NovaByte package CLI

These Node.js command-line entry points use the same validated builder as
NovaByte Studio, without starting the Studio UI:

- `build-app.mjs` builds app targets into `.novaapp` packages.
- `build-library.mjs` builds shared-library targets into `.novalib` packages.
- `build.mjs` builds the configured default target, or multiple targets with
  `--all`.

## Run from this repository

Install the repository dependencies once, then point the script at any project:

```sh
npm ci
node cli/build-app.mjs --project ./my-app
node cli/build-library.mjs --project ./my-library
node cli/build.mjs --project ./multi-package-project --list
node cli/build.mjs --project ./multi-package-project --all
```

By default, packages are written under `<project>/dist`. Multi-target projects
use a subdirectory per target. Existing projects without `novapack.json` build
from their root `manifest.json` (or `novaapp.json`). See the repository
[README](../README.md#defining-build-targets-novapackjson) for the target
configuration format.

## Copy the CLI into another project

The CLI does not require the Studio application, but it reuses its package
validation and builder modules. When copying the CLI to a separate build-tools
checkout, preserve this layout:

```text
build-tools/
├── cli/
│   ├── build.mjs
│   ├── build-app.mjs
│   ├── build-library.mjs
│   └── run-build.mjs
└── src/
    └── sdk/
        ├── app-package.js
        ├── build-config.js
        ├── builder.js
        └── permissions.js
```

Use Node.js 20 or newer. Install the runtime dependencies in that checkout:

```sh
npm install ignore minimatch @noble/hashes
```

Add `@noble/post-quantum` only if you need ML-DSA-65 signing. Then run the
scripts with `--project` pointing to the project to package. The project being
built does not need to be inside the build-tools checkout.

Run `node cli/build.mjs --help` for all options. Packages are unsigned unless a
private JWK file is explicitly supplied with `--signing-key`; protect private
keys and do not commit them to source control. C/C++ app sources require
Emscripten (`emcc`) on `PATH`, or `NOVAPACK_EMSDK` set to an Emscripten SDK
directory.
