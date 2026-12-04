# Public release review and launch checklist

**Historical audit and proposed checklist — December 3, 2026.** The source repository
is now public. [December 4 post-launch verification](post-launch-verification.md)
records current governance, security and workflow evidence. The original audit,
human risk acceptance and checklist below are preserved as recorded; unchecked
items describe the original proposal rather than current launch status. Issue #9
does not repeat or broaden that audit, retroactively certify every checklist item,
or authorize settings changes or npm publication.

## Original release-readiness record

Specification: [Issue #7](https://github.com/djb123/agentic-software-factory/issues/7).
Audit date: December 3, 2026. This is release-readiness evidence and a proposed
checklist, **not approval to publish**. Repository visibility and remote settings
remain unchanged. Independent review and separate human publication approval are
required.

## Read-only security and privacy audit

The audit preceded documentation changes. Initial checkout was clean and fetched
`main` matched `origin/main` at `1324a4ab1101eed61149d5a6c79e7841301b0acf`.
Implementation uses `feat/7-public-release-readiness`.

| Surface                        | Verified coverage                                                                                                                                                                                   |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Current tracked files          | All 33 pre-change files; source, tests, fixtures, configuration, documentation and lockfile                                                                                                         |
| Local Git history              | 28 local commit objects and all 60 distinct blobs reachable from those commits, including local branches, remote-tracking refs, agent checkpoint refs and reflog history; repository is not shallow |
| Remote refs                    | Remote inventory listed only `main` and no tags; locally retained issue-branch history was included                                                                                                 |
| Commit identities and messages | Author/committer metadata and complete commit messages for the local commit set                                                                                                                     |
| GitHub Issues and PRs          | All four issues and three PR descriptions returned by paginated APIs, including open and closed resources                                                                                           |
| Discussion/review endpoints    | Issue comments, PR reviews and inline review comments queried for the applicable resources; all returned zero entries                                                                               |
| GitHub Actions                 | All nine listed historical workflow runs had downloadable log archives and were scanned; no log download failed                                                                                     |
| Actions artifacts              | API inventory returned zero artifacts; there were no artifact payloads to inspect                                                                                                                   |

Methods combined path/history inventories, credential/provider-token and private-key
patterns, credential-bearing URL checks, entropy checks on secret-like assignments,
email and personal-path detection, and review of source, documentation and existing
delivery evidence. Findings were emitted as sanitized classifications and locations,
never secret values. Raw logs, discussions and execution traces were not committed.
No live Codex invocation was used.

### Findings and disposition

- **Historical identity — resolved by explicit human risk acceptance.** One
  non-noreply consumer-provider email appeared in author and committer metadata.
  The targeted follow-up examined 26 commits and 60 blobs at that point and found
  the address in 22 commits, with no occurrences in committed files or messages.
  Available GitHub account linkage associated it with the owner; GitHub commit
  metadata was unavailable for 17 local/checkpoint commits, limiting independent
  attribution. The later audit includes additional local agent checkpoints; the
  distinct address set remains one. The human maintainer confirmed that it belongs
  to their professional identity and explicitly accepted public disclosure of this
  existing metadata. The value is deliberately omitted. This acceptance applies
  only to that address and does not waive any other security/privacy requirement.
- **CI path matches — benign automation context.** All detected home-directory
  usernames in hosted logs were standard GitHub runner accounts. No personal host
  path was identified in the committed content scan.
- **Execution evidence — existing limitations retained.** Tests use synthetic
  identifiers and fixtures. Historical documentation includes selected synthetic
  results and aggregate usage, while retaining the known read-containment failure
  and process/resource limitations. No additional sensitive execution payload,
  credential or proprietary implementation was identified in the reviewed surfaces.

No unresolved sensitive-information publication blocker was identified within
this coverage. History, identities and historical CI records were preserved.
This finding does not constitute a claim that autonomous execution is safe.

### Verification limits

Detection used custom pattern/entropy checks and targeted review, not a dedicated
provider-verified secret scanner. Unknown formats, encoded/obfuscated values and
proprietary-code origins cannot be exhaustively established by these techniques.
No credential was tested against a service. Source provenance relies in part on
recorded independent-implementation declarations; it is not a forensic IP audit.

The review cannot establish what existed in deleted remote resources, expired or
previously deleted artifacts/logs, inaccessible refs/forks, external attachments,
private account storage or out-of-repository files. No external personal files or
credentials were searched. Unattached blobs with no commit history are not part of
the committed-content coverage. API inventories describe the audit time; new
commits, discussions and runs need review before actual publication. Historical PR
text may retain a pending-CI status even where a later successful run now exists;
it is preserved as historical evidence rather than silently edited.

## Proposed launch checklist — human actions only

Before publication:

- [ ] Independently review Issue #7's PR, audit coverage and narrow risk acceptance.
- [ ] Verify local evidence and successful hosted `quality` for the exact final PR
      head; resolve review findings before human merge approval.
- [ ] Review changes since this audit, licensing/provenance limitations, security
      reporting availability and remaining execution risks.
- [ ] Obtain separate explicit human approval for publication. The agent must not
      change repository visibility or remote settings.

After separately approved publication, propose and obtain approval for concrete
settings before applying them:

- [ ] Protect `main` with branch protection or a ruleset; require PRs and an
      up-to-date branch with successful GitHub Actions `quality` from **Quality
      checks**. Confirm the actual check identity after a hosted run.
- [ ] Block force pushes and branch deletion; restrict routine administrator bypass.
      Reserve narrowly scoped emergency recovery authority for the human owner,
      never agents or automation.
- [ ] Account for the sole maintainer's inability to approve their own PR. The
      current recommendation is zero platform-required approving reviews, with
      independent review evidence still mandatory in the PR. Revisit required
      approvals when another eligible human reviewer participates; never count
      builder self-review as independence.
- [ ] Preserve human merge authority. PR/check rules cannot distinguish an agent
      from a person using the same credentials; use least privilege and withhold
      automated merge/bypass authority.
- [ ] Evaluate and enable available secret scanning and push protection with
      human approval; review historical alerts, custom patterns and false positives.
      Availability and settings are not verified by this audit.
- [ ] Evaluate dependency graph, Dependabot alerts/security updates and a reviewed
      update cadence. Check lockfile vulnerabilities and licensing on updates;
      assess automated dependency review when suitable. No new integration is
      installed here.
- [ ] Establish a working private vulnerability-reporting route, test it without
      sensitive content and keep [SECURITY.md](../SECURITY.md) accurate.
- [ ] Verify manual CI dispatch after the updated workflow reaches the default
      branch. Follow [manual-run guidance](engineering-standards.md#manual-quality-runs).

Issue #3's private-plan API rejection remains historical evidence, not a guarantee
of post-publication feature availability. Until approved controls are active, use
the [documented manual governance process](engineering-standards.md#branch-controls-and-single-maintainer-governance).
The human owner verifies independent review, the complete diff and exact-head CI
before merging. This checklist applies no remote configuration.
