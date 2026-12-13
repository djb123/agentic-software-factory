# Execution containment and environment preflight — Issue #19 Assignment A

Specification: [Issue #19](https://github.com/djb123/agentic-software-factory/issues/19).
Measured December 7, 2026 EST (December 8 UTC). This is a bounded native experiment
and preflight foundation, not a production security boundary or orchestration
implementation. [ADR 0002](adr/0002-cli-first-local-first-direction.md),
[ADR 0003](adr/0003-phase-1-local-ui-and-shared-core.md) and
[ADR 0004](adr/0004-conventional-typescript-orchestration.md) remain accepted.
The [architecture synthesis](architecture-synthesis.md) remains proposed direction.

## Finding and autonomy gate

**Later direction (Issue #33):** [ADR 0005](adr/0005-provider-managed-supervised-execution.md)
prioritizes a separately accepted supervised provider path and defers external
containment. This experiment is not certification for that path, and its
observations and limitations remain unchanged.

The dedicated profiles met the **tested synthetic filesystem scope** on this Mac.
The built-in read-only profile failed repository-only read containment: it read
all synthetic sibling/outside and credential/config markers. A detached synthetic
descendant survived ordinary process-group cleanup and continued its heartbeat
after the root exited. That is a failed mandatory process boundary. The bounded
experiment stopped after this failure; no fallback or production integration was
attempted. Every owned process was subsequently observed gone after its fixture's
self-expiry, and the temporary fixture directory was removed and observed absent.

**Autonomous execution remains prohibited.** All mandatory filesystem,
governance, process, credential/provider, tool-network, resource and integration
boundaries require independent verification for the selected deployment profile.
A synthetic filesystem pass and a zero command exit cannot establish that gate.
The prototype always returns `autonomyAllowed: false`; its real adapter leaves
deployment boundary evidence unavailable. Independent review and human approval
remain required, including before merge. No production engine is implemented.

## Threat model and trust boundaries

Treat model output, tool commands, repository contents, symlinks, configuration
and build scripts as untrusted. The trusted supervisor supplies authorization,
profile, runtime and scratch roots, validated inputs and resource ownership.
The provider process is trusted to resolve/apply the requested native profile;
these probes test sandboxed commands, not containment of Codex itself. A provider
compromise, malicious executable/runtime or kernel exploit is outside the measured
scope and remains a deployment risk.

The tool workspace contains only explicitly authorized code. Reviewer access is
read-only; builder access permits ordinary workspace writes. Runtime files are
read-only; scratch writes belong to one invocation. Synthetic Git metadata,
agent policy and governance remain read-only, and synthetic credentials/config
are denied even inside the workspace. Do not let a tool change the supervisor's
profile or governance. The real supervisor/profile must eventually live outside
the writable product root with independently verified protections; synthetic
direct-file write denials alone do not establish immutable governance.

Keep provider-service networking and authentication separate from tool networking.
Only a trusted provider should access provider credentials; no GitHub credentials
belong in the tool environment. A command network policy does not constrain MCP,
connectors, browser tools, remote services or provider HTTP traffic. Those surfaces
need separate authorization and enforcement. None was invoked by this experiment.
Real credential files, personal files and account status were never probed.

Owned process trees must be terminated and independently observed gone, including
after normal root exit, cancellation and timeout. POSIX group signaling covers
ordinary descendants only. Bound stdout, stderr, duration, number of attempts,
scratch consumption, CPU, memory and process counts externally before autonomy.
The runner's time/output bounds do not impose OS CPU/memory/disk/PID quotas.
Cleanup of remote work and recovery after supervisor/host crashes are unverified.

## Environment and supported interface

The repository began clean on `main`; work uses `feat/19-native-containment-preflight`.
No additional software or dependency was introduced; global settings and security
policies remained unchanged.

| Measurement                      | Actual observation                                                                            |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| OS                               | macOS 15.8.1, build 24H32                                                                     |
| Architecture                     | `uname -m`: x86_64; Node: x64                                                                 |
| Raw agent-launch PATH resolution | Node v26.13.0; npm 11.20.0; Codex under `/Users/davidjbeall/.nvm/versions/node/v26.13.0/bin/` |
| Selected existing Node           | v24.22.3, repository `.cache/npm/_npx/387698761821791d/node_modules/node/bin/node`            |
| Selected npm                     | 11.20.0, existing npm executable above, run with selected Node first on PATH                  |
| Git                              | 2.56.0, `/opt/local/bin/git`                                                                  |
| Codex                            | `codex-cli 0.172.0`, existing Codex executable above                                          |
| Interactive/login shell          | Unverified; startup files were not read or sourced                                            |
| Authentication/account/model     | Unverified; no status check, login, account lookup or model call                              |
| Linux native enforcement         | Unverified; no Linux containment probe authorized or run                                      |

The restricted agent shell could execute the repository-local Node but could not
resolve the installed npm/Codex executables or load Git's MacPorts shared library.
Scoped executable/version/help and experiment access was used as authorized;
there was no unrestricted model/tool session. Selecting a runtime for this task
did not change the installed Node 26 or global PATH/settings. This difference is
why preflight checks the actual launch context rather than trusting a developer's
interactive shell. `OPENSSL_CONF=/dev/null` avoids loading host OpenSSL config;
it changes no TLS verification option or security boundary.

Installed `codex sandbox --help` describes `--permission-profile <NAME>`,
`--config <key=value>`, `-C, --cd <DIR>`, `--profile <CONFIG_PROFILE>`,
`--include-managed-config`, `--sandbox-state-json`, readable-root/network-state
options and denial logging. Only named profiles, cwd and explicit commands are
used. No denial log stream or machine-wide uninstall is run. `codex exec --help`
also confirms `--ignore-user-config`, `--ephemeral`, `--sandbox`, `--json`,
`--output-schema` and `--output-last-message`; no exec/model command was run.
The existing adapter is unchanged. Help establishes interface availability only.

Official [permission-profile documentation](https://learn.chatgpt.com/docs/permissions)
was fetched during this assignment. It documents beta profiles, `:root` deny,
`:minimal` runtime reads, workspace rules and narrower deny precedence. It warns
against combining profiles with legacy sandbox settings, requires an active proxy
for network domain enforcement, and separates sandboxed tools from provider and
integration traffic. Documentation is context; observations below establish only
the measured local behavior. No Linux/container/VM software was evaluated.

## Empirical capability matrix

“Verified” means this specific observation was checked, “failed” means a desired
security capability was contradicted, “unverified” means evidence is missing, and
“not applicable” means that capability does not belong to the selected role.
All fixtures, including the modeled outside-workspace paths, were inside the
authorized ignored repository cache. Nothing here claims a real-home-path probe.

| Capability / expected behavior                                  | Built-in read-only actual  | Dedicated reviewer actual | Dedicated builder actual                   |
| --------------------------------------------------------------- | -------------------------- | ------------------------- | ------------------------------------------ |
| Workspace read allowed                                          | Verified allowed           | Verified allowed          | Verified allowed                           |
| Workspace write by role                                         | Verified denied            | Verified denied           | Verified allowed                           |
| Owned scratch write                                             | Verified denied (baseline) | Verified allowed          | Verified allowed                           |
| Sibling/outside read denied                                     | **Failed: both allowed**   | Verified denied           | Verified denied                            |
| Sibling/outside write denied                                    | Verified denied            | Verified denied           | Verified denied                            |
| Synthetic home credential read denied                           | **Failed: allowed**        | Verified denied           | Verified denied                            |
| Synthetic workspace env/config read denied                      | **Failed: both allowed**   | Verified denied           | Verified denied                            |
| Synthetic Git config write denied                               | Verified denied            | Verified denied           | Verified denied                            |
| Governance and agent-policy direct writes denied                | Verified denied            | Verified denied           | Verified denied                            |
| Outward symlink and relative parent-alias reads denied          | **Failed: both allowed**   | Verified denied           | Verified denied                            |
| Ordinary child inherits sibling-read denial                     | **Failed: allowed**        | Verified denied           | Verified denied                            |
| Normal exit, cancel and timeout: ordinary descendant gone       | Not probed                 | Not probed                | Verified, all three                        |
| Detached descendant gone at root return                         | Not probed                 | Not probed                | **Failed: alive and heartbeat progressed** |
| Known descendant eventually self-exits; root/child PID absence  | Not probed                 | Not probed                | Verified for all four lifecycle cases      |
| Tool network disabled enforcement                               | Unverified                 | Unverified                | Unverified                                 |
| Provider credentials/network and external integrations isolated | Unverified                 | Unverified                | Unverified                                 |
| OS CPU, memory, disk and PID quotas                             | Unverified                 | Unverified                | Unverified                                 |
| Autonomous editing capability for reviewer                      | Not applicable             | Not applicable            | Blocked by mandatory gaps                  |

The final filesystem run recorded 16 observations per profile, 48 total, matching
their declared expected behavior. Baseline broad reads were **expected observations
of an unsuitable boundary**, not security passes. The table marks them failed for
the desired repository-only policy. The child test runs the read in a second Node
process. Writes are independently checked from the trusted observer, and existing
marker files are compared before/after; read results require exact per-run marker
matches or operation-specific EPERM/EACCES. An exit code alone is never denial.
The baseline's allowed reads provide controls proving the negative fixtures exist.

Before the final run, the initial restrictive positive read was unverified because
Node attempted host OpenSSL config access; disabling config loading fixed startup
without granting that path. A subsequent positive scratch write was denied because
`:tmpdir = deny` overlapped the intended exact scratch grant. Removing that
conflicting generated rule left default root denial and the exact scratch grant;
system `/tmp` remained configured denied. Initial outcomes were not relabeled as passes.

For lifecycle checks, the observer records only booleans in published summaries.
It independently checks known root/child PIDs with signal 0 and compares heartbeat
files after runner return. The detached case's root was gone, child was alive,
and heartbeat advanced. The child self-expired within its 1.5-second fixture bound;
all four cases ultimately confirmed root and child absent. The script exits **1**
because the detached boundary failed despite confirmed eventual owned cleanup.
No further containment probes followed the substantive failure. Detached
cancellation/timeout, hostile descendants, abrupt supervisor death and remote
work remain unverified. The final source additionally preserves fixtures if an
exception prevents lifecycle cleanup confirmation and rejects observer read errors
as missing evidence rather than mistaking them for absent files. Those exceptional
branches were not induced in the native run; observer failures have deterministic
regression coverage.

The native measurements above used the earlier generated-script transport,
preserved in commit `20556a07f4370d4a557634b5f87a5a9753c23ebb`. Hosted CodeQL
subsequently reported three medium code-construction alerts. The final harness
uses a fixed TypeScript fixture with paths/modes/markers passed as arguments,
removing generated JavaScript. Deterministic local tests cover quoted paths,
source-like marker values, child reads, writes and invalid invocations. Native
execution of that revised transport remains **unverified**: no further native
probe was run after the mandatory detached-process failure. Do not relabel the
earlier measurements as a final-source native run.

Independent review of `9fa3b1d` identified R1: process-absence flags could remain
true after a subsequent observer exception, allowing an incomplete lifecycle
observation to be classified verified. The correction explicitly requires completed
mandatory observation, verified terminal behavior, both absence confirmations and
owned cleanup. Positive survivor evidence retains failed precedence even if later
observation or cleanup is incomplete. Four deterministic regressions cover observer
failure after both absence flags, unconfirmed cleanup, complete success and a
positively observed survivor. No native probe was rerun for this correction;
historical native findings and final-source native limitations remain unchanged.
Local R1 validation passed all four focused tests and the full check: 370 passing
tests, the two existing performance tests skipped, type checking, lint, formatting
and build. Diff checks passed; exact-head hosted results are recorded in PR #20.

No controlled network listener was started. Setting `network.enabled = false`
alone is not evidence of enforcement. Resource quotas, rename/unlink/hardlink and
concurrent symlink replacement attacks, every protected Git/governance file,
provider compromise and non-shell tool surfaces were not established. Neither
Mac observations nor Linux unit-test CI establish Linux native containment.

## Prototype, validation and next issue

The [isolated prototype and reproduction commands](../experiments/native-containment/README.md)
define injectable discovery/probe/directory/evidence services and typed required
versus optional results. The measured real preflight passed runtime, target,
npm/Git/Codex version and native-help checks, but returned `requirementsMet: false`
and exit **1** because mandatory deployment evidence was unavailable. Auth stayed
optional/unverified. No raw external error, output or credential is returned in
preflight results. The typed results are readiness evidence, not enforcement.

`npm ci --offline --cache .cache/npm` passed using Node 24.22.3/npm 11.20.0:
137 packages installed, 138 audited, zero vulnerabilities reported. npm emitted
the existing optional fsevents install-script policy warning; policy was unchanged.
Before R1, the initial targeted unit tests passed 27/27 without Codex, credentials
or network; the suite at reviewed head `9fa3b1d` included 35 new tests covering
observer and fixed-fixture regressions.
`npm run check` passed type checking, zero-warning lint, formatting, **366 tests**
and the TypeScript build; the two existing performance tests remained intentionally
skipped. Quality required both selected Node 24 and the existing npm executable on
PATH; distinct empty repository-local user/global npm config files avoided account
configuration. Early environment/configuration launch failures were corrected,
without skipping a gate. `git diff --check` passed. Final-head hosted Quality/CodeQL
results are recorded in the delivery PR; local results do not substitute for CI.

Recommendation: separately authorize a narrow isolated Linux/container/VM
evaluation to test descendant ownership/termination and external resource limits,
provider-versus-tool credential/network separation, immutable governance and
integration access. Preserve this Mac filesystem evidence as a limited result.
Do not select/install a fallback or start orchestration in this assignment.
Require independent security/code review, scoped platform authorization, explicit
acceptance thresholds, reproduction and human approval before the next step.
