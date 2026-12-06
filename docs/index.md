# NovaByte OS app documentation

This documentation is for developers building third-party `.novaapp` apps.
It covers the package format and developer-facing OS APIs; it is not a guide
to implementing or auditing NovaByte OS itself.

## Document map

| File | Use it for |
|---|---|
| [`guide.md`](guide.md) | First app, project layout, manifest, install, runtime and troubleshooting |
| [`build.md`](build.md) | Build and package `.novaapp`/`.novalib`, configure targets, sign and distribute |
| [`examples.md`](examples.md) | Working recipes for app services and common workflows |
| [`api-reference.md`](api-reference.md) | `window.nova` and `window.novaOS` methods, events, channel payloads, limits and errors |
| [`permissions.md`](permissions.md) | Permission requests, user consent, grant lifetime and the full permission catalog |
| [`nxf.md`](nxf.md) | NXF window, background and push units with per-unit permission limits |
| [`users-and-sessions.md`](users-and-sessions.md) | Host-side account and session records, state transitions and per-user storage (implementation reference) |

## Where to start

- Build a first app: [`guide.md`](guide.md) §3, then [`examples.md`](examples.md).
- Build, package, or sign an app or library: [`build.md`](build.md).
- Find a permission and its consent behavior: [`permissions.md`](permissions.md).
- Look up a facade method, payload, limit or error: [`api-reference.md`](api-reference.md).
- Split an app into permission-limited units: [`nxf.md`](nxf.md).
- Understand the host's account/session implementation: [`users-and-sessions.md`](users-and-sessions.md).

## Documentation policy

The package format and runtime behavior described here are NovaByte OS app
contracts. NovaByte Studio is a build tool, not part of an app's runtime.
Prefer the public facade APIs and documented manifest fields; internal OS
modules and implementation details are not app contracts. The
[`users-and-sessions.md`](users-and-sessions.md) page is explicitly an
implementation reference, not a third-party app contract.
