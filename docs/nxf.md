# NXF units

NXF (Nova Execution Format) lets an app define separate window, background,
and push entry points. Each declared unit can use only the subset of app
permissions listed for that unit.

Add `nxf: 1` and `units?:{name:string,run:'window'|'background'|'push',file:string,can?:string[]}[]`
to the app manifest. The window unit must use the app's `entry` file;
background and push units use their own packaged files:

```json
{
  "id": "com.example.notes",
  "name": "Notes",
  "version": "1.2.0",
  "entry": "index.html",
  "permissions": ["fs:read:images", "push:receive"],
  "nxf": 1,
  "units": [
    { "name": "ui", "run": "window", "file": "index.html", "can": ["fs:read:images"] },
    { "name": "push", "run": "push", "file": "push.js", "can": ["push:receive"] }
  ]
}
```

## Rules

- `run` is `window`, `background`, or `push`. A unit's file must be included
  in the package. A window unit must use the manifest's `entry` file.
- Unit names are unique lowercase letters, digits, or hyphens, up to 32
  characters and start with a lowercase letter. `main` is reserved for the
  window unit.
- `can` may list only permissions declared in `permissions` or
  `optionalPermissions`. Each operation requires both the active unit's
  allowance and the app's user grant. A declared unit without `can` has no
  permissions; an unknown unit is denied.
- An app can declare at most 16 units and one window unit. If `nxf: 1` is
  present but no window unit is declared, the runtime supplies an implicit
  `main` window unit using the manifest's `entry`. If `units` is omitted, the
  app keeps the normal single-window behavior.

## Validation and failures

The package validator returns manifest errors and warnings before install.
With `nxf: 1`, `units` must either be omitted or be a non-empty array of at
most 16 `{name:string,run:'window'|'background'|'push',file:string,can?:string[]}`
records. Each unit must have a unique valid name, a `run` value of `window`,
`background`, or `push`, and a safe relative `file` path included in the
package. A window unit must point to the manifest `entry`; only one window
unit is allowed. `can?:string[]` may contain only permissions declared in the
app's `permissions` or `optionalPermissions`.

Typical validation errors include:

- `Unsupported nxf version ${JSON.stringify(manifest.nxf)}; this runtime understands 1` for any value other than `1`.
- `units must be a non-empty array`, `units has more than 16 entries`, or
  `units[i] must be an object`.
- Invalid or duplicate unit names, an unknown `run` kind, or use of `main`
  for a non-window unit.
- An unsafe or missing packaged unit file, a window file different from
  `entry`, or more than one window unit.
- A `can` list that is not an array of permission names or contains an
  undeclared permission.

If `units` is present without `nxf: 1`, the package receives a warning that
the field is ignored. During execution, a runtime may also fail to start a
unit if its declaration or packaged file is unavailable. Apps without NXF
metadata continue to use the ordinary app entry point.

Apps without `nxf` keep their existing behavior. Background and push units
run only when the OS starts the corresponding execution path. Older runtimes
may ignore NXF metadata and run only the ordinary app entry point; they do not
enforce per-unit permission limits. Do not rely on NXF as a security boundary
unless the target runtime supports it.

After a push unit launches successfully, its sandbox is destroyed after
**10 seconds**. This is a fixed execution deadline; a push unit cannot extend
it. Tier-1 background wake units have their separate `system:background`
deadline, documented in [`api-reference.md`](api-reference.md) §7.9.

For the full manifest reference, see [`guide.md`](guide.md) §4. For the
permission and grant behavior, see [`permissions.md`](permissions.md).
