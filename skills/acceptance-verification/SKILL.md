---
name: acceptance-verification
description: Independently verify required software behavior against exact approved acceptance criteria at a fixed revision. Use for criterion-level QA evidence, not implementation, engineering-quality review, or final approval.
license: Apache-2.0
metadata:
  author: Agentic Software Factory contributors
  version: "1.0.0"
---

# QA and acceptance verification

## Inputs and boundaries

Use the exact caller-approved criteria and exclusions, the immutable candidate
revision, and authorized test artifacts, environments and observed results.
Verify in a fresh independent assignment after all writers of the deliverable
finish. If you wrote or changed it, your observations are builder evidence,
not independent verification.

Do not edit the deliverable, change tests, make corrections or approve the
candidate. Composition with another review responsibility is allowed only when
caller policy permits it, independence is preserved, and each responsibility
produces its own evidence. Functional acceptance does not replace engineering
quality, visual UI, UX/accessibility or specialist security review.

## Method

1. **Confirm what is being verified.** Match the approved snapshot and exact
   revision to the artifacts under review, including the build when relevant.
   If approval, independence or revision identity is missing, report the
   blocker rather than issuing an independent verdict.
2. **Map criteria to checks.** For every required ID, identify the observable
   outcome and derive the expected result from the approved criterion or
   contract. Choose positive, negative, boundary and regression cases where
   relevant; inspect assertions and fixture conditions to see what was exercised.
3. **Observe at the candidate revision.** Inspect matching authorized results
   independently or run authorized checks that leave reviewed artifacts
   untouched. Record the case, expected and observed behavior, and evidence
   reference. A suite badge, builder assertion or predecessor result is not
   current scoped evidence. If a check cannot run safely or with granted
   access, name the missing prerequisite; do not change tests or invent results.
4. **Separate findings from coverage gaps.** A mismatch observed at the
   candidate is a failure. Incomplete coverage, stale results and setup
   failures leave the affected behavior unverified; distinguish an unavailable
   check from one that ran but could not establish the outcome. A genuinely
   irrelevant check may be not applicable with a reason, but this cannot waive
   a required criterion.

## Report

Give the approved snapshot, candidate revision and one result per required ID:
pass, fail or blocked/unverified, with observations and check references.
Distinguish unavailable and not-applicable checks from observed results.
For failures include reproducible conditions, location, impact and severity:
**blocker** prevents safe progress, **major** is material, **minor** is limited
and actionable, and **info** is context without a required fix. Mark any
unmet or unverified criterion and what evidence is needed next. This is QA
evidence, not gate completion or final approval.
