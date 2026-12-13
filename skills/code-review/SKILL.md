---
name: code-review
description: Independently review a completed software change against approved requirements and engineering standards at a fixed revision. Use for read-only review findings, not implementation or self-review.
license: Apache-2.0
metadata:
  author: Agentic Software Factory contributors
  version: "1.0.0"
---

# Independent code review

## Inputs and boundaries

Use the caller-supplied approved specification (including criteria and
exclusions), immutable base and head revisions, applicable project standards and
available check evidence. Review in a fresh assignment after all deliverable
writers finish. If you authored or changed the deliverable, your assessment
is self-review, not independent evidence.

Inspect within granted access; the skill grants none. Do not edit reviewed
files, mutate source to probe tests, delegate automatically, or publish, approve
or merge the change. If independence, the approved specification or the exact
comparison cannot be established, report what's missing and stop the independent
review.

## Method

1. **Pin the comparison.** Verify the supplied base and head against the
   artifacts you inspect. Read the actual diff and enough surrounding code,
   affected call sites and tests to follow the changed behavior. Consult the
   base to distinguish an existing issue from one introduced or worsened here.
2. **Check specification compliance.** Account for every criterion and
   exclusion. Look for missing cases, behavior that meets the wrong requirement
   and scope expansion. Trace each conclusion to the changed code or other
   relevant evidence; a green test suite does not show that an omitted case
   was tested.
3. **Check engineering quality separately.** Look for correctness and
   regression risks, unclear or needlessly complex design, insufficient tests,
   and departures from project standards. Follow relevant security and
   performance consequences where the change warrants it. Focus on concrete
   effects, not preferences dressed up as defects.
4. **Verify evidence at the head.** Inspect what checks actually cover.
   Use observed results tied to the reviewed head, or run authorized checks
   that leave the reviewed artifacts untouched. Report older results as stale,
   and missing or inconclusive evidence as unverified. If a required conclusion
   cannot be supported, report exactly what is blocked and what would resolve it.

## Report

Give the approved specification reference, base and head, criterion coverage
and quality assessment. Order findings by impact: **blocker** prevents safe
progress, **major** is a material defect or requirement gap, **minor** is a
limited actionable defect, and **info** is useful context without a required fix.

For each finding, name the criterion or standard, location, reproduction or
supporting evidence, and practical impact. Separate material pre-existing
issues from regressions and uncertainty from observed defects. If no new
defect was found, say so and state the checks and limits of the review. Do not
turn a lack of findings into proof of acceptance, gate completion or approval.
