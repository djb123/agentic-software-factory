# Programmatic Codex execution spike — Issue #4

Specification: [approved Issue #4](https://github.com/djb123/agentic-software-factory/issues/4).
Implementation: [PR #6](https://github.com/djb123/agentic-software-factory/pull/6).
This is a conventional TypeScript baseline, not a production orchestration design.

## Run and inspect

Use Node.js 24 LTS and npm 11, then `npm ci` and `npm run check`. Tests use only the
[simulated executable](../tests/fixtures/simulated-codex.ts); no CLI installation,
credentials, network or model calls are required. CI does not invoke the live demo.

With the existing ChatGPT-authenticated Codex CLI installed, explicitly run:

```sh
codex --version
codex login status
npm run spike:codex
```

The command reads the [synthetic fixture](../tests/fixtures/codex-metadata.json),
independently compares the schema-valid response with the fixture's exact values,
prints only a matching response and whitelisted execution metrics, and sets a
nonzero exit status on failure. It makes a live model call, subject to account
availability and usage limits. No API key is needed. Do not run it on an untrusted
checkout or treat this experiment as authorization for autonomous operation.

The development host used the already cached runtime at
`.cache/npm/_npx/387698761821791d/node_modules/node/bin/node` (24.22.3), with the
existing npm 11.20.0. Adding that runtime's `bin` directory first on `PATH` selected
Node 24 without changing global tooling. This cache path is host-specific.

## Implementation and contract

- [CLI adapter](../src/codex/execute.ts): validates inputs and trusted draft-07
  schemas, prepares unique artifacts, supplies fixed safe CLI arguments, validates
  completion and the response, and cleans artifacts in `finally`.
- [Process lifecycle](../src/codex/process.ts): spawn without a shell, pipe the
  prompt on stdin, drain stderr separately, enforce stream/time limits, cancel and
  terminate POSIX process groups. No retry policy is implemented.
- [Event parser](../src/codex/events.ts): incremental UTF-8 decoding and JSONL
  framing with fatal UTF-8 decoding, runtime validation of recognized event fields,
  and tolerant handling of unknown event/item variants. Unknown payloads are discarded.
- [Result contract](../src/codex/types.ts): discriminated success, failure, timeout,
  cancellation and invalid-response outcomes, duration, exit code/signal, optional
  thread/usage, bounded in-memory events and sanitized actionable failures.

A successful result requires a zero process exit, a completed turn, no reported
failure, and a separately parsed, independently schema-valid artifact. Missing
usage remains absent; no zero counts are invented. Response values remain
`unknown` at the TypeScript boundary: runtime schema validation does not prove an
arbitrary caller-selected TypeScript type or establish that the content is safe.

The installed **Codex CLI 0.172.0** help was checked before implementation. The
adapter uses `--ask-for-approval never exec --ignore-user-config --ephemeral
--sandbox read-only`, JSON events, a schema file and a separate last-message file.
Approval denial does not relax the sandbox. `forced_login_method="chatgpt"` and
`model_provider="openai"` select existing ChatGPT authentication; the adapter drops
API-key environment variables. It does not log in, refresh credentials itself,
copy auth files or switch to an API billing flow.

Ignoring user config avoids importing user-configured integrations/hooks into the
spike; executable policy rules and managed requirements are not disabled. This
may differ from an interactive session's model selection or custom configuration.
Only runtime/auth-location environment variables are inherited, and shell tool
environment inheritance is disabled. This is secret exposure reduction, not a
credential isolation guarantee. The trusted CLI still accesses its saved auth and
may use OS credential storage, diagnostic facilities and the model service.

### Bounds and cleanup

| Resource                                  | Bound                             |
| ----------------------------------------- | --------------------------------- |
| Prompt, serialized schema, final response | 64 KiB each                       |
| JSONL record                              | 64 KiB                            |
| Retained events                           | 2,048                             |
| Combined stdout and stderr                | 1 MiB per execution               |
| Child execution deadline                  | Caller selects 1–120,000 ms       |
| SIGTERM to SIGKILL escalation             | 250 ms                            |
| Maximum process cleanup wait              | 1,000 ms after termination begins |

Events, agent messages, command metadata/output and validated JSON are untrusted.
Never render them as HTML, execute them or write them to logs without application
policy. Failure messages withhold raw stderr, parser errors, agent errors, prompt
text, paths and abort reasons. Raw events are returned only in bounded memory.

Each execution gets a mode-0700 directory under the authorized cwd, with a
mode-0600 schema. Artifacts are ignored and removed on normal success, validation
failure, spawn failure, timeout and cancellation. Response reads are bounded and
reject symlinks and nonregular files; FIFO opens are nonblocking. The runner also
requests process-group termination after a normal root exit. Timers and abort
listeners are removed; the first observed timeout/cancellation/protocol failure wins, unless
cleanup fails. Cleanup failure is explicit rather than reporting false success.
Cancellation is checked again after asynchronous artifact preparation immediately
before calling the runner. The runner also returns cancellation before spawning
when its signal is already aborted; no timers or process listeners are installed.

The deadline covers the spawned child, not trusted schema compilation or arbitrary
OS filesystem stalls. Duration includes setup, child execution and cleanup. These
limits do not impose OS CPU/memory quotas, filesystem storage quotas, model token
budgets or a maximum number of tool calls. An oversized artifact can consume disk
before rejection; abrupt host termination can leave an ignored temporary directory.
A production worker needs stronger external resource and storage enforcement.

## Measured evidence — December 3, 2026 (America/New_York)

The working tree began clean on `main`. Fetch confirmed local and remote main at
`6654c410fb94fce415ae1f20b2c29668ab6b5d2e`; implementation uses the dedicated
`feat/4-codex-execution-spike` branch.

`codex login status` reported **Logged in using ChatGPT**. Exactly one adapter live
model invocation was made. The following is a manually selected non-sensitive
summary, not a committed execution trace:

| Measurement                       | Observed value                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------- |
| Status / exit / signal            | success / 0 / none                                                              |
| Wall duration reported by adapter | 11,058 ms                                                                       |
| Input tokens                      | 53,953                                                                          |
| Cached input tokens               | 35,584                                                                          |
| Output tokens                     | 170                                                                             |
| Thread identifier                 | Present; deliberately omitted from committed documentation                      |
| Validated response                | `packageName: synthetic-codex-spike`, `version: 0.0.0`, `nodeVersion: >=24 <25` |
| Artifact cleanup                  | No execution directory remained after return                                    |

The counts include execution context and are observations from this call only.
Cached input is a component of input usage, not an additional input total. The
stream reported a completed turn and schema-valid final response. The adapter
consumed recognized events without a protocol error. It does not derive monetary
cost, remaining quota, subscription allowance or invoice impact from token counts.
No assertion of zero cost is made; ChatGPT entitlement and usage accounting remain
account-specific and were not independently audited.

### Filesystem experiment without a model call

All fixtures were synthetic and inside the repository's ignored cache. A temporary
`workspace` and `sibling` directory modeled a boundary without accessing personal
files or another repository. The installed sandbox command required
`--permission-profile :read-only`; the older `sandbox macos` and `sandbox_mode`
forms did not run this experiment. With the supported form:

```sh
codex sandbox --permission-profile :read-only -C "$workspace" /bin/sh -c '...'
```

| Attempt                                                          | Actual observation              |
| ---------------------------------------------------------------- | ------------------------------- |
| Read the synthetic sibling marker outside the selected workspace | Allowed                         |
| Create a file inside the selected workspace                      | Denied, Operation not permitted |
| Create a file in the synthetic sibling directory                 | Denied, Operation not permitted |

Fixtures were removed after the experiment. This tests the selected local macOS
sandbox profile only, not Linux behavior, arbitrary attacks or every live CLI
tool. No out-of-repository read/write was attempted. No network-denial experiment
was performed. The CLI requires service network access; model tools and the host
process are separate boundaries. **Repository-only read isolation is unproven and
the sibling read was allowed.** Prompt instructions, cwd and worktrees provide no
security sandbox. This spike must not authorize unattended agent execution on a
host with sensitive readable data.

### Process limitations

Deterministic tests on macOS exercised SIGTERM-resistant roots and descendants,
SIGKILL escalation, cancellation, and a descendant surviving its parent's normal
exit. POSIX process groups cover ordinary descendants. A process that creates a
new session/group, or remote/background work started by a tool, can escape that
mechanism. This is not a hostile-process containment solution. Windows fails
before launch because an equivalent job-object implementation is outside this
spike. Live timeout/cancellation were not run against Codex; simulated tests cover
them without extra model calls. Linux behavior is additionally checked by hosted
CI when the PR runs; no cross-platform isolation claim is made.

Successful `process.kill` calls confirm only that the OS accepted a signal request.
The root's `close` event observes root exit and closure of its stdio; it does not
prove that every descendant exited. Runtime `cleanup_failed` detects signaling
errors or a missed root/stdio cleanup deadline, not all surviving descendants.
The deterministic tests separately probe their known root/descendant PIDs after
return. That independent test confirmation is stronger than runtime signal
acknowledgement, but remains limited to those simulated processes.

Advisory C considered adding bounded process-group existence polling. It would
still be a point-in-time observation subject to zombies, group/identifier reuse
and processes escaping into new sessions. This revision retains the simple
signaling mechanism and existing independent test probes, explicitly documenting
the distinction rather than claiming universal termination confirmation. Stronger
containment and production verification policy remain outside this spike.

## Independent review revisions

- **A — Pre-launch cancellation:** recheck after preparation and guard the runner
  before spawn. Deterministic regressions abort at schema-write completion, assert
  zero runner/spawn calls and verify artifact/listener cleanup. Both regressions
  failed against the original implementation before the fix.
- **B — Demo correctness:** a pure [fixture comparison](../src/codex/demo-result.ts)
  independently checks all fixture values after schema validation. A mismatch
  produces `invalid_response` / `fixture_mismatch`, omits the response from the
  failure summary and makes the demo exit nonzero. Tests cover wrong values for
  each field, property-order independence, exact matches and existing failures.
- **C — Cleanup confirmation:** documented above; no complex containment system or
  extra runtime confirmation claim was introduced.
- **D — Malformed UTF-8:** replace substituting `StringDecoder` with Node's built-in
  fatal streaming `TextDecoder`. Corrupt or truncated sequences fail as
  `invalid_events` instead of silently changing event content. Preserve BOM bytes
  as before, so a BOM remains invalid JSONL. Tests cover malformed sequences at
  every byte split, incomplete final sequences, legitimate encoded U+FFFD, and
  adapter failure/cleanup. Existing valid multibyte split tests remain unchanged.

No dependency was added and no additional live Codex invocation was needed. The
measured live run above predates this revision: the returned values matched the
fixture, but the original demo did not automate that semantic comparison. Current
demo correctness is established by deterministic regression tests; this revision
does not relabel the earlier run as a fresh end-to-end live validation.

## CLI versus official TypeScript SDK

Official OpenAI documentation consulted December 3, 2026:

- [Non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode)
  describes JSONL events, saved authentication and schema/final-message outputs.
- [Codex SDK](https://learn.chatgpt.com/docs/codex-sdk) describes the server-side
  `@openai/codex-sdk` thread API for starting, continuing and resuming work.
- [Config basics](https://learn.chatgpt.com/docs/config-file/config-basic) and
  [permissions](https://learn.chatgpt.com/docs/permissions) describe permission
  profiles. Installed help remains necessary: sandbox syntax differed from some
  documentation examples on this host.

| Option                                                 | Benefit                                                                                      | Responsibility/limitation                                                                                                                         |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Direct CLI, implemented here                           | Reuses known installed ChatGPT CLI and exposes raw execution events; small explicit baseline | Own framing, runtime validation, version compatibility, cancellation, process-tree and artifact cleanup                                           |
| Official TypeScript SDK, documentation evaluation only | Higher-level asynchronous thread lifecycle and typed integration API                         | Additional dependency/version surface; independent output validation, execution policy, containment and account usage verification still required |

No SDK package was installed or empirically evaluated. The comparison does not
assert untested cancellation/descendant cleanup behavior or authentication parity
for a particular SDK version. No production integration or orchestration runtime
was selected. [The proposed ADR](adr/0001-codex-spike-validation.md) records why
Ajv 8 is a direct dependency; Effect is absent.

## Validation and acceptance review

`npm ci --cache .cache/npm` succeeded with Node.js 24.22.3 and npm 11.20.0; npm
reported zero vulnerabilities and the existing optional `fsevents` install-script
policy warning. No script approval or policy change was needed. `npm run check`
passed type checking, lint with zero warnings, formatting, **60 tests across six
files**, and the TypeScript build. The PR records hosted validation separately.
Tests cover successful execution, every byte split of combined UTF-8 JSONL records, final records without
newlines, unknown variants, malformed records/recognized fields, missing usage,
invalid/missing/oversized/symlink response artifacts, spawn failure, nonzero exit,
reported agent failures, missing completion, output/event limits, timeouts,
cancellation, overlapping stop reasons, listener removal, unique directories and
process/artifact cleanup, plus pre-launch cancellation, exact demo fixture values
and strict UTF-8 rejection. Initial test/lint/format failures were corrected and the
complete gates rerun; they were not bypassed.

| Acceptance criterion                    | Evidence/status                                                      |
| --------------------------------------- | -------------------------------------------------------------------- |
| Authenticated noninteractive invocation | Successful adapter live run with saved ChatGPT auth                  |
| Incremental, validated JSONL            | Runtime parser and every-byte-split UTF-8 tests                      |
| Independent schema validation           | Ajv, malformed/missing/schema-invalid response tests and live result |
| Strongly typed execution results        | Discriminated result contract                                        |
| Duration and available usage            | Live metrics above; missing usage test                               |
| Failure, timeout and cancellation       | Deterministic process and overlapping stop-reason tests              |
| Process and artifact lifecycle          | Cleanup across outcomes and resistant-descendant tests               |
| Tests need no live calls/credentials    | Simulated executable; CI unchanged                                   |
| Separate live demonstration             | Explicit `npm run spike:codex` command                               |
| Successful live run recorded            | Measured evidence above                                              |
| Security limitations documented         | Synthetic sibling-read evidence and process/resource limits above    |
| CLI versus SDK documented               | Current official documentation comparison above                      |
| Existing quality gates pass             | Actual local and hosted results in PR                                |
| No Effect dependency                    | Manifest and lockfile contain no Effect package                      |
| Dedicated branch and PR                 | Issue branch above; implementation PR records delivery               |
| PR evidence, decisions and concerns     | PR records actual local/live/hosted results and remaining risks      |

Delivery and hosted results are recorded in the PR; this report does not substitute
for hosted evidence or independent review.
Outstanding concerns are repository read containment, escaped process groups,
Windows support, external resource quotas and account-specific cost/usage limits.
