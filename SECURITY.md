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

- The full factory and unattended issue-to-PR orchestration are unimplemented.
  The existing adapter is an experimental read-only Codex CLI spike.
- **Repository read containment is unproven.** A model-free macOS experiment
  allowed a synthetic sibling read outside the selected workspace. Do not run
  unattended on a host with sensitive readable data.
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
