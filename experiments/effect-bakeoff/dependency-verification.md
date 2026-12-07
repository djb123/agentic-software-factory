# Effect 4.2.1 dependency verification

Verified December 6, 2026 using official registry, documentation and pinned upstream
source. Exact version **4.2.1** is an experimental **development dependency** only.
No runtime source imports Effect; no technology adoption decision is made.

## Availability, stability and provenance

- [Exact npm metadata](https://registry.npmjs.org/effect/4.2.1) returns version
  `4.2.1`; the [package metadata](https://registry.npmjs.org/effect) gives `latest`
  and `staging` as `4.2.1`, published `2026-12-06T19:50:15.679Z`. No deprecation
  field. This is an ordinary semver release, not beta/RC/snapshot.
- [Official release](https://github.com/Effect-TS/effect/releases/tag/effect%404.2.1)
  is neither draft nor prerelease (published `2026-12-06T18:54:58Z`). Its mutable
  [tag](https://api.github.com/repos/Effect-TS/effect/git/ref/tags/effect%404.2.1)
  points to commit `97bb35b0d030a3423dd7ddb3517adfe7a1e4592b`.
- Registry trusted-publisher metadata names GitHub Actions. The
  [SLSA provenance attestation](https://registry.npmjs.org/-/npm/v1/attestations/effect@4.2.1)
  identifies the official `Effect-TS/effect` repository, `.github/workflows/release.yml`,
  the same commit and [release run 47687697040](https://github.com/Effect-TS/effect/actions/runs/47687697040).
  The artifact subject digest agrees with the registry tarball.
- Downloaded the [exact tarball](https://registry.npmjs.org/effect/-/effect-4.2.1.tgz)
  into the ignored repository cache and independently verified SHA-512 integrity:
  `sha512-8iAVVp7ERkoZ/UnvdLryTMv84qJZTdcBHDJgKuPWsfZNrIvcE+otuWtFeEXvobvCmJqoJ++V18Va7ZjNbF2+xw==`.
  The lockfile preserves that digest and exact resolved URL.
- `npm audit signatures --cache .cache/npm` verified 137 installed registry
  signatures and 51 attestations after installation. This is verification of
  published package identity/provenance, not a complete upstream security audit.

## Compatibility and appropriate v4 APIs

The explicit [v4 installation documentation](https://effect.website/docs/v4/getting-started/installation)
requires TypeScript **5.9 or newer** and Node.js **18 or newer**. TypeScript 7 is
recommended there for tooling performance; it is not required. Unversioned
`/docs/getting-started/installation` explicitly shows the previous v3 docs and
must not be used as v4 API guidance.

The [pinned package manifest](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/package.json)
uses native ESM, with published `.js` exports and adjacent `.d.ts` declarations.
No `engines` or peer compiler constraint is declared; that absence alone is not
compatibility evidence. Upstream targets ES2022/NodeNext. Its development toolchain
uses newer Node/TypeScript versions, so repository-local validation is necessary.

Before installation, an extracted-tarball probe typechecked under the repository's
unchanged strict NodeNext configuration with **TypeScript 6.0.3**, including library
checking (no `skipLibCheck` concession), and ran native ESM on **Node 24.22.3**.
The installed [dependency smoke test](tests/dependency.test.ts) keeps that evidence
reproducible. Existing npm is **11.19.1**. No global tooling was changed.

Relevant exports verified in pinned source carry `@stability stable`:

| Concern                             | Available v4 APIs                                             |
| ----------------------------------- | ------------------------------------------------------------- |
| Typed composition/external promises | `Effect.Effect`, `succeed`, `gen`, `tryPromise`, `runPromise` |
| Services/layers                     | `Context.Service`, `Layer.succeed`                            |
| Concurrency/interruption            | `Effect.all`, `Effect.forkChild`, `Fiber.interrupt`           |
| Resource lifetime                   | `Effect.acquireRelease`, `Effect.scoped`                      |
| Retry/timing                        | `Effect.retry`, `Schedule.recurs`, `Effect.timeout`           |

Use the [pinned Effect source](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Effect.ts)
and matching `Context`, `Layer`, `Fiber`, `Schedule` modules for signatures.
Do not use beta-era `ServiceMap` names. Unstable diagnostics, UI and other
experimental exports are outside this workflow. API import/success probes verify
availability and toolchain compatibility, not the candidate's lifecycle semantics.

## Installation, closure and licensing

Installed with local Node 24/npm 11:

```sh
npm install --save-dev --save-exact effect@4.2.1 --cache .cache/npm
```

Only one package was added; Effect declares **zero runtime, optional and peer
dependencies**, hence no transitive installation closure. Upstream development
dependencies are not installed as consumer dependencies. Registry metadata lists
4,707 files and **79,001,483 unpacked bytes**; zero transitive dependencies does
not imply negligible disk or import overhead. Measure those separately.

Registry metadata, the pinned manifest and distributed `LICENSE` agree on MIT,
copyright Effectful Technologies Inc. Retain its copyright and permission notice
when redistributing. Distributed `THIRD_PARTY_NOTICES.md` additionally records
panva/jose MIT contract adaptations, Protocol Buffers BSD descriptors and Scalar
API Reference notices. Preserve applicable notices with a future redistributed
package; do not infer that zero dependencies means no third-party material.
No upstream source was copied into project implementation files. Existing project
Apache-2.0 licensing and `private: true` remain unchanged.

## Advisory and verification limits

Installation/audit reported one **existing tooling** advisory affecting locked
`minimatch@11.0.9`:
[GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w), low severity,
CVSS 3.7, prototype key bypass of cache-key weighting. That package was already in
the base lockfile and is not introduced or required by Effect. `npm audit --json`
exits 1 for this finding. No unrelated audit fix, override, policy change or global
update was applied. Track remediation separately; the PR records the current
audit and quality-gate outcomes without describing the audit as clean.

Metadata, provenance verification and focused probes do not verify every export,
all optional integrations, all platforms or malicious-upstream resistance. Local
macOS validation and hosted CI must both be reported. npm's existing optional
`fsevents` install-script policy warning remains; no script was approved or policy
weakened. Ignored downloaded packages, metadata and cache files are not committed.
