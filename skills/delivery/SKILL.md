---
name: delivery
description: Draft a software delivery handoff that ties criterion evidence, gate results, review findings, and revision history to the approved issue and final candidate. Use for reporting, not publishing or approving a change.
license: Apache-2.0
metadata:
  author: Agentic Software Factory contributors
  version: "1.0.0"
---

# Delivery and evidence reporting

## Inputs and boundaries

Use the caller-provided approved issue snapshot and exact final candidate
revision, change summary or diff, criterion evidence, required gates, review
reports and any supplied revision, attempt and usage history. Work within
granted read access. Draft only: do not publish, mutate issues or pull
requests, deploy, merge or grant final approval. The trusted caller owns
evidence normalization and delivery.

## Method

1. **Establish the reporting target.** Identify the approved issue, snapshot
   and final revision. Summarize changes, rationale and material exclusions.
   If the approval or final revision is missing or inconsistent, name the
   blocker and label the draft incomplete rather than guessing.
2. **Reconcile current evidence.** Map every required criterion to its status
   and revision-bound evidence. Keep builder observations separate from
   independent results. Report each required gate with its local or hosted
   source, revision and actual status. Distinguish passed, failed, pending,
   stale and unavailable evidence; a local pass cannot satisfy a hosted gate.
3. **Preserve the record.** Summarize independent review findings by their
   reported severity and disposition, including unresolved findings, residual
   limitations and missing coverage. Explain what changed between revisions
   and what was reverified, without losing earlier failures or blocked cases.
4. **Report usage as observed.** When supplied, retain actual `input`,
   `cachedInput` and `output` for each relevant attempt, including failed ones.
   Cached input is part of input, not extra. Use unavailable (`null`), not zero,
   for missing counts; flag incomplete coverage rather than inventing totals.
   Do not translate subscription usage into a monetary cost.
5. **Sanitize the draft.** Refer to permitted evidence without copying raw
   traces, secrets or sensitive data. If evidence cannot be shared or inspected,
   state that limitation without exposing it or claiming a pass.

## Handoff

Return a draft with the issue and exact revision, change rationale, criterion
and gate status, independent findings, revision and failure history, available
usage, and the remaining checks and approvals. Preserve the caller's supported
disposition: a candidate with green local checks is not necessarily accepted
or ready for merge. Keep reporting separate from independent verification
and final human approval.
