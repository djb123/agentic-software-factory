# Dependency licensing review

## December 29, 2026 local desktop build

Issue #79 pins Electron 45.8.3 (MIT), @electron/packager 20.3.1
(BSD-2-Clause), @sveltejs/adapter-static 4.0.2 (MIT) and esbuild 0.28.2
(MIT) as development dependencies. Only Electron is needed at runtime.
The [packaging script](../scripts/package-desktop.mjs) bundles the application
and preserves project, framework, renderer dependency, Simar UI, font and
Electron notices. Chromium's license inventory accompanies the runtime
and is copied inside the macOS bundle. Review the complete native and
transitive inventory before any distribution. Local validation grants no
distribution approval.

## December 6, 2026 experimental addition

Issue #11's common foundation adds exact `effect@4.2.1` as a development dependency
only. Its MIT license, distributed third-party notices, official-source provenance,
zero transitive consumer dependency closure and toolchain probes are recorded in
the [experimental dependency verification](../experiments/effect-bakeoff/dependency-verification.md).
This does not adopt Effect for production or change project licensing. The
December 3 inventory below is preserved as historical evidence rather than
rewritten to imply it included this later addition.

## December 3, 2026 release review

Reviewed for [Issue #7](https://github.com/djb123/agentic-software-factory/issues/7)
on December 3, 2026. The human maintainer selected **Apache License 2.0** for this
project. [LICENSE](../LICENSE) contains the unmodified
[canonical Apache text](https://www.apache.org/licenses/LICENSE-2.0.txt).
Both root package metadata entries declare `Apache-2.0`; `private: true` remains
in the manifest. No package publication, dependency addition or implementation
copying is part of this change.

## Inventory and evidence

The committed lockfile has **162 dependency entries**, including development,
transitive and optional platform packages. Every entry declares a license:

| Declared license | Entries |
| ---------------- | ------: |
| MIT              |     118 |
| Apache-2.0       |      15 |
| BSD-2-Clause     |       6 |
| BSD-3-Clause     |       3 |
| ISC              |       6 |
| BlueOak-1.0.0    |       2 |
| MPL-2.0          |      12 |

These are package entries, not a count of unique authors or every license embedded
inside a bundled package. Installed package license texts were inspected, including
the runtime closure, Lightning CSS's MPL text and bundled notices in Vite's
license file. Optional packages for other platforms were assessed from lockfile
metadata, not installed or independently compared with their upstream source.

The runtime closure is Ajv 8.20.0, fast-deep-equal 3.1.3,
json-schema-traverse 1.0.0 and require-from-string 2.0.2 (MIT), plus fast-uri 3.1.9
(BSD-3-Clause). All remaining entries are development tooling. The MPL entries
are Lightning CSS 1.33.0 and its optional platform binaries. The Blue Oak entries
are minimatch 11.0.9 and @isaacs/nonrecursive-glob-match 1.1.0.

## Redistribution obligations

The repository contains project source and a lockfile; it does not vendor or
bundle dependencies. Installing packages does not relicense their code under
Apache 2.0. For any future source archive, binary, container or bundled distribution:

- Include this project's Apache license, retain relevant attribution and license
  notices, identify modified files and preserve applicable upstream NOTICE content
  as required by [Apache section 4](https://www.apache.org/licenses/LICENSE-2.0).
- Preserve MIT/ISC copyright and permission notices, BSD conditions/disclaimers
  and the BSD-3-Clause restriction on endorsement. Supply Blue Oak's license text
  or a link with redistributed software under its [license terms](https://blueoakcouncil.org/license/1.0.0).
- If redistributing Lightning CSS or modified MPL-covered files, retain the MPL
  notices and make the covered source available to recipients as required by
  [MPL 2.0](https://www.mozilla.org/en-US/MPL/2.0/), including executable-form source
  availability information. MPL obligations apply to covered files; assess the
  actual distribution rather than assuming every project file becomes MPL.
- Retain embedded third-party notices inside tooling packages, including Vite's
  combined license file and TypeScript's third-party notices, when shipping them.
  Top-level package metadata alone is insufficient for a distribution review.

No current licensing blocker was identified for publishing this independent source
repository. This is a bounded metadata/text review, not proof of every upstream
package's provenance or a clearance of a future bundled product. Reassess the
actual shipped dependency set and notices before any release artifact or npm
publication; neither is authorized by Issue #7.

## Inspiration and provenance

The README credits ZazenCodes' presentation and reference architecture. Existing
project history describes an independent TypeScript implementation using Codex;
no copied reference implementation or skills were identified in the reviewed
history, and none were added here. The reference project's reuse rights have not
been independently cleared. Attribution alone does not authorize copying; verify
the relevant license and ownership before any future reuse. Account authentication
and use of external services remain subject to their separate terms.
