# Post-launch repository verification

Verified December 4, 2026 for the human-approved
[Issue #9](https://github.com/djb123/agentic-software-factory/issues/9), using read-only
GitHub CLI/API operations against `djb123/agentic-software-factory`. The source is
public and the default branch is `main`. Local `main` and fetched `origin/main`
matched `fe140100a6788597913045a1c8a1ddec307f2ca6` with a clean working tree before
creating `docs/9-post-launch-roadmap-alignment`.

This is current configuration evidence, separate from the preserved
[December 3 release audit and accepted risk](public-release-readiness.md). It does
not repeat that content/history audit or establish absence of security findings.
No repository setting was changed, no alert payload or private artifact was
retrieved, and no live Codex experiment was invoked. The npm package remains
unpublished with `private: true` until separate human approval.

## Configuration evidence

All API paths below are relative to `https://api.github.com`. Successful responses
were received unless a limitation is stated. A setting's presence is configuration
evidence, not an adversarial enforcement test.

| Control                              | Status and evidence                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public source / default branch       | **Confirmed:** `GET /repos/djb123/agentic-software-factory` returned `visibility: public`, `default_branch: main`.                                                                                                                                                                                                                                                                                                                       |
| Active default-branch ruleset        | **Confirmed:** ruleset list and `GET /repos/djb123/agentic-software-factory/rulesets/28723664` identify [Protect main](https://github.com/djb123/agentic-software-factory/rules/28723664), `enforcement: active`, target `branch`, include `~DEFAULT_BRANCH`, no exclusions.                                                                                                                                                             |
| PR / single-maintainer policy        | **Confirmed:** `pull_request` rule, `required_approving_review_count: 0`; review-thread resolution required. Independent review and human merge approval remain mandatory process requirements.                                                                                                                                                                                                                                          |
| Required quality / up-to-date branch | **Confirmed:** `required_status_checks` requires context `quality`, integration ID `15368` (GitHub Actions); `strict_required_status_checks_policy: true`, `do_not_enforce_on_create: false`.                                                                                                                                                                                                                                            |
| Force pushes / deletion / bypass     | **Confirmed:** `non_fast_forward` and `deletion` rules; `bypass_actors: []`, `current_user_can_bypass: never`. No destructive enforcement probe was attempted.                                                                                                                                                                                                                                                                           |
| Dependency graph                     | **Confirmed:** `GET /repos/djb123/agentic-software-factory/dependency-graph/sbom` returned SPDX-2.3 with 165 package entries. This hosted inventory is not a new local dependency or licensing audit.                                                                                                                                                                                                                                    |
| Dependabot alerts                    | **Confirmed:** `GET /repos/djb123/agentic-software-factory/vulnerability-alerts` returned HTTP 204 (enabled); alert contents were not requested.                                                                                                                                                                                                                                                                                         |
| Dependabot security updates          | **Confirmed:** repository `security_and_analysis.dependabot_security_updates.status: enabled`; `GET /repos/djb123/agentic-software-factory/automated-security-fixes` returned `enabled: true`, `paused: false`.                                                                                                                                                                                                                          |
| Grouped security updates             | **Maintainer-reported; independently unavailable:** no grouping field was exposed by the repository or automated-security-fixes responses. `GET /repos/djb123/agentic-software-factory/security-configuration` returned HTTP 404. This does not prove grouping is disabled. No Dependabot configuration file is tracked; UI-managed security grouping cannot be inferred from that absence. Human settings evidence remains a follow-up. |
| Secret scanning / push protection    | **Confirmed:** repository `security_and_analysis` reports `secret_scanning` and `secret_scanning_push_protection` enabled. Non-provider patterns and validity checks report disabled; Issue #9 does not require these optional settings and no change was made. No secret push was attempted and no sensitive findings were fetched.                                                                                                     |
| Private vulnerability reporting      | **Confirmed configuration:** `GET /repos/djb123/agentic-software-factory/private-vulnerability-reporting` returned `enabled: true`. No report was submitted to test delivery. [Reporting guidance](../SECURITY.md) retains a fallback if the route is unavailable.                                                                                                                                                                       |
| CodeQL                               | **Confirmed:** `GET /repos/djb123/agentic-software-factory/code-scanning/default-setup` returned `state: configured`, default query suite, remote threat model, weekly schedule, standard runner; languages list includes Actions and JavaScript/TypeScript identifiers. Execution evidence below. No tracked CodeQL workflow was added.                                                                                                 |

The maintainer reported all listed controls complete. Grouping is the remaining
independent-evidence limitation; no contradiction with that report was established.
This inspection did not examine account-wide policy, private security findings or
every possible rule source. It changes no settings to resolve limitations.

## Workflow execution evidence

`gh run list --branch main`, run job APIs and the commit check-runs API independently
confirmed these results. All refer to main commit
`fe140100a6788597913045a1c8a1ddec307f2ca6`:

| Workflow / trigger                          | Run and UTC creation time                                                                                          | Result and check identity                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quality checks / manual `workflow_dispatch` | [47276043251](https://github.com/djb123/agentic-software-factory/actions/runs/47276043251), `2026-12-04T05:44:07Z` | **Success**; [`quality`, job 144849927293](https://github.com/djb123/agentic-software-factory/actions/runs/47276043251/job/144849927293), App `github-actions` / ID `15368`, matching the ruleset's required identity.                                                                                                                                            |
| Quality checks / push                       | [47270722434](https://github.com/djb123/agentic-software-factory/actions/runs/47270722434), `2026-12-04T05:01:01Z` | **Success**; `quality`, GitHub Actions.                                                                                                                                                                                                                                                                                                                           |
| CodeQL / dynamic default setup              | [47275658555](https://github.com/djb123/agentic-software-factory/actions/runs/47275658555), `2026-12-04T05:40:56Z` | **Success**; [`Analyze (javascript-typescript)`](https://github.com/djb123/agentic-software-factory/actions/runs/47275658555/job/144848670264) and [`Analyze (actions)`](https://github.com/djb123/agentic-software-factory/actions/runs/47275658555/job/144848670692) succeeded; `Adjust Configuration` skipped. Checks belong to `github-actions` / ID `15368`. |

CodeQL execution success is reported separately from the required `quality` gate;
it does not establish a clean vulnerability inventory or prove containment.
These are launch/main results, not hosted validation of the Issue #9 branch. The
delivery PR records hosted Quality and available CodeQL results against its exact
final head SHA, without treating the README badge, this main run, a dispatch request
or a local pass as final-branch CI evidence.

## Governance and remaining boundaries

Zero required platform approvals accommodate a single maintainer who cannot
approve their own PR. Independent review by ChatGPT and explicit human merge
approval remain required; the builder's self-review cannot substitute for either.
The agent must stop after PR delivery and must not merge or bypass protections.

Branch protection cannot distinguish humans and agents sharing credentials.
Worktrees provide code isolation, and repository/skill instructions guide behavior;
none establishes complete agent containment. Existing sibling-read, escaped-process,
credential, network and resource limitations remain as documented in
[SECURITY.md](../SECURITY.md). Enforceable and tested execution boundaries remain
a prerequisite for autonomous operation. There is no new security waiver or
architectural/runtime experiment in this issue.
