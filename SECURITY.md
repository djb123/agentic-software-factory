# Security policy

## Reporting a vulnerability

Do not put credentials, personal data, private prompts, raw execution traces or
exploit details in a public issue, pull request or workflow log.

Use [GitHub private vulnerability reporting](https://github.com/djb123/agentic-software-factory/security/advisories/new)
using **Report a vulnerability**. Read-only verification on December 4, 2026
confirmed that private reporting is enabled; see the
[post-launch verification](docs/post-launch-verification.md). No test report was
submitted. If that option is
unavailable, open an issue asking the maintainer `@djb123` to arrange a private
reporting channel, with **no sensitive details**. Wait for that channel before
sending the report. Do not use historical commit emails as a reporting contact.

Once a private channel is established, include the affected revision, impact,
minimal reproduction with synthetic data and relevant platform/runtime versions.
Redact secret values and personal data. The maintainer coordinates remediation
and disclosure. This experimental project has no guaranteed response time or
supported production release line; fixes are developed through reviewed PRs.

## Current execution limitations

- The shared factory core runs synthetic simulations only. The separate
  read-only Codex CLI spike is not a certified supervised execution path.
- **Repository read and detached-process containment are unproven.** The
  [native experiment](docs/native-containment-spike.md) observed unwanted
  outside-workspace reads in the baseline and an owned detached child surviving
  process-group cleanup. Unattended operation remains prohibited.
- Instructions, working directories and Git worktrees are not security sandboxes.
  Future execution needs separately enforced and tested filesystem, process,
  credential and network boundaries with least-privilege service permissions.
- The trusted Codex CLI accesses its saved authentication and the model service.
  Environment filtering reduces exposure but does not isolate credentials. Local
  execution does not imply offline execution or that prompts stay on the host.
- Time, output and artifact-read bounds are not CPU, memory, disk, token or cost
  quotas. POSIX process groups cannot contain descendants that escape their group;
  accepted signals do not prove every descendant exited. Windows is unsupported.
- Generated output remains untrusted after schema validation. Never execute or
  render it without application policy. The demo prints a thread identifier;
  review output before sharing. Abrupt host termination can leave ignored artifacts.

See the [measured spike evidence](docs/codex-execution-spike.md) for the precise
tested conditions. Successful deterministic tests do not establish hostile-process
containment or general platform safety.

## Execution modes and authorization

- **Synthetic simulation (available):** cooperative fixtures only; no real
  worker, provider call, or publication authority.
- **Supervised provider-native execution (proposed):** only explicitly approved
  assignments under an accepted provider version, mode and permission profile.
  A human must be present and able to stop the run. Preserve required native
  permission approvals; never auto-escalate, broaden scope, or continue
  unattended. Delegate enforcement where supported and verify it in the actual
  deployment. A missing or unknown mandatory capability blocks dispatch.
- **Unattended autonomous execution (prohibited):** requires independent evidence
  of mandatory filesystem, process, network, credential and resource isolation,
  protected governance, least-privilege integration access, and cleanup and crash
  reconciliation, followed by explicit human approval. Neither supervision nor
  CI is containment or a substitute for accepting a residual risk.

[ADR 0005](docs/adr/0005-provider-managed-supervised-execution.md) does not enable
real execution. External containment is optional future research; the [Issue #32
preflight](docs/isolated-execution-feasibility.md#issue-32-preflight-outcome)
was no-go/deferred, with no empirical cases run. Workers do not receive arbitrary
GitHub privileges. Publication is separately authorized; only humans approve merges.

### Supervised provider acceptance

Before enabling any new real execution, a separate approved issue must record:

- Exact provider version, mode and settings; effective role-specific permissions
  and tool surfaces; scoped context and protected governance. Provider docs and
  direct CLI use do not prove equivalence or enforcement.
- Credential exposure, provider-service versus tool egress, and separate trusted
  integration access. Authentication availability alone proves none of these.
- Supported interactive approvals and denial/failure behavior; verified bounds
  on output, time and attempts; cancellation and observed lifecycle limitations.
  Do not treat a cancellation signal, missing output or timeout as proof of cleanup.
- Independent observer evidence and review of the exact profile, with explicit
  human acceptance of residual limitations that do not waive mandatory controls.
  If cleanup is unknown, stop, quarantine the affected state, and block the next
  assignment and publication until reconciled.

## Repository and release safeguards

Never commit credentials, auth files, environment files or sensitive execution
artifacts. Ignored files and dependency caches are not safe places for secrets by
themselves. Review tracked content, history, staged changes and GitHub surfaces
before publication; scanning is evidence with limits, not a guarantee of absence.

CI uses read-only repository permissions, immutable Action pins, a bounded job
timeout and checkout without persisted credentials. CI does not invoke Codex or
require application secrets. Branch controls and independent review still need
governance outside the workflow. Humans alone authorize merges and publication.

The public repository's active default-branch ruleset and available security
features are recorded with evidence and limitations in the
[post-launch verification](docs/post-launch-verification.md). Zero required platform
approvals do not waive independent review or human merge approval. Branch rules
cannot distinguish agents from humans sharing credentials and do not contain agent
execution. Grouped security updates remain maintainer-reported pending independent
verification; successful CodeQL runs are not a guarantee of vulnerability absence.

The [release review](docs/public-release-readiness.md) documents audited surfaces,
limitations and the narrow maintainer acceptance of an existing historical commit
identity. That acceptance does not waive other privacy or security requirements.
