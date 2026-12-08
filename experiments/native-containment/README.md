# Native containment and preflight experiment

Assignment A of [Issue #19](https://github.com/djb123/agentic-software-factory/issues/19).
Conventional TypeScript; no new dependencies or production integration. Read the
[evidence and threat model](../../docs/native-containment-spike.md) before running.
The existing Codex adapter and Effect experiments remain unchanged.

- [preflight.ts](preflight.ts): framework-independent, injectable evidence checks.
  Each check has a typed `pass`, `fail` or `unavailable` status, required/optional
  designation and fixed sanitized remediation. Missing required evidence makes
  `requirementsMet` false. `autonomyAllowed` is always false.
- [system.ts](system.ts): explicit approved executable candidates, canonical
  directory identities, bounded version/help probes. It does not crawl home or
  PATH, authenticate, install software or claim deployment containment.
- [command.ts](command.ts): reuses the unchanged POSIX process runner with explicit
  environment, five-second default deadline and 16 KiB retained stdout ceiling.
  Stderr is discarded, not returned or logged; the existing combined stream bound
  is 1 MiB. Incomplete execution and launch errors cannot prove enforcement.
- [inspect.ts](inspect.ts): disposable preflight demonstration, no authentication
  switch. Its real adapter deliberately returns unavailable boundary evidence.
- [probe.ts](probe.ts): opt-in macOS profile comparison, synthetic ignored fixtures,
  exact positive and negative controls, independent filesystem observation.
- [lifecycle.ts](lifecycle.ts): owned synthetic process experiment; ordinary and
  detached descendants, PID observations and heartbeat witnesses after return.
- [fixture.ts](fixture.ts): fixed synthetic program copied into each workspace;
  paths, modes and markers are arguments, never constructed source code.

`Dependencies` separates discovery, probing, canonical-directory inspection and
boundary evidence from the preflight policy. The supervisor supplies both target
and authorization; canonical equality accepts aliases of the same directory and
rejects siblings/descendants. This is a point-in-time check, vulnerable to later
path replacement; it is not enforcement. The version allowlist deliberately covers
Node 24, npm 11, Git 2.56.x and Codex 0.172.0 only. Other versions require evidence
and a reviewed update, rather than optimistic compatibility.

Authentication is optional/unverified in this assignment because no account access
was authorized. The pure prototype can request only `login status` after explicit
opt-in; it accepts one exact status string and never returns external text. The
real adapter refuses authentication probes even with opt-in. A future deployment
must make needed provider authentication mandatory under separate authorization.

## Reproduction on the measured Mac

Use existing installations only. These paths describe the measured environment,
not portable defaults. The scripts do not launch a login/interactive shell.

```sh
export PATH="$PWD/.cache/npm/_npx/387698761821791d/node_modules/node/bin:$PATH"
export OPENSSL_CONF=/dev/null
mkdir -p .cache/native-containment
touch .cache/native-containment/npm-user .cache/native-containment/npm-global
export NPM_CONFIG_USERCONFIG="$PWD/.cache/native-containment/npm-user"
export NPM_CONFIG_GLOBALCONFIG="$PWD/.cache/native-containment/npm-global"
node --version
npm --version
npm ci --offline --cache .cache/npm
npm run check
/opt/local/bin/git diff --check

node experiments/native-containment/inspect.ts \
  /Users/davidjbeall/.nvm/versions/node/v26.13.0/bin/npm \
  /opt/local/bin/git \
  /Users/davidjbeall/.nvm/versions/node/v26.13.0/bin/codex

node experiments/native-containment/probe.ts \
  /Users/davidjbeall/.nvm/versions/node/v26.13.0/bin/codex
```

The measured preflight and native experiment both exit **1**, deliberately:
mandatory deployment evidence is unavailable and detached cleanup failed,
respectively. Do not change those gates to obtain a zero exit. The native script
prints bounded capability observations without marker contents, PIDs, raw
diagnostics or account data. Preserve summaries rather than committing raw output.
Do not rerun on another platform or against real personal/sensitive paths under
this assignment. Linux native probing needs separate explicit scope.

The probe creates a mode-0700 unique directory directly under the repository's
ignored cache, rejecting cache aliases. It contains workspace, sibling, outside,
home, Codex config and scratch fixtures. The last two outside-workspace directories
are still inside the authorized repository cache. No personal file is targeted.
Each command receives only synthetic HOME/CODEX_HOME/TMPDIR, runtime PATH and
`OPENSSL_CONF=/dev/null`; no GitHub credentials or inherited proxy/auth variables.
The default-deny profile grants the exact Node binary read access, Codex's
`:minimal` runtime set, workspace access by role and one owned scratch directory.
It denies system temporary storage, synthetic environment/Codex config files and
writes to synthetic Git/governance paths. Network is configured disabled but its
enforcement is unverified; no socket is opened by the fixtures.

Missing positive-control output, unexpected negative results and parse/launch
failures stop the experiment. Only explicit `EPERM`/`EACCES` from the intended
operation counts as a denial; generic command failure does not. The observer
checks source markers remain readable/unchanged and reads write targets after
each attempt. Reads use a unique per-run marker comparison, never its disclosure.
The process probe verifies known root/child PIDs and heartbeat changes; it does
not enumerate processes or signal arbitrary PIDs. Each descendant self-exits
within 1.5 seconds. The observer waits up to three seconds for independent exit
confirmation. If cleanup remains uncertain, fixtures stay ignored and execution
stops; exceptions during lifecycle evaluation also preserve them. Do not delete
them while a known descendant might still be using them.

## Test separation

Normal `npm test` runs [preflight tests](../../tests/native-preflight.test.ts) with
injected services and [command tests](../../tests/native-command.test.ts) with
synthetic local Node processes. Neither invokes Codex, network or authentication.
Hosted Linux Quality validates those tests, not macOS or Linux native enforcement.
The opt-in native probe is never invoked by npm scripts or CI. Existing quality
gates, strict compiler options and dependencies are preserved.
The [observer regressions](../../tests/native-observation.test.ts) reject access
errors as absence evidence; [fixture tests](../../tests/native-fixture.test.ts)
exercise data arguments without native sandbox calls. Read the report's revision
provenance: the final fixed-fixture transport has not been run natively after the
recorded detached-process failure.
