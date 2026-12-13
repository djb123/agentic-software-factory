---
name: implementation
description: Implement an approved software feature, bug fix, or refactor in an existing codebase. Deliver a scoped change with behavior and regression evidence; use for building, not independent review.
license: Apache-2.0
metadata:
  author: Agentic Software Factory contributors
  version: "1.0.0"
---

# Software implementation

## Inputs and boundaries

Use the caller-approved requirements, acceptance criteria and exclusions, the
starting revision and working-tree state, and the applicable project standards,
architecture and validation commands. Check what you may read, change and run.
This method does not grant access, waive project gates or authorize committing
or publishing.

## Method

1. **Trace the change before editing.** Read the relevant entry points, callers,
   existing tests and local conventions. Preserve work you did not create.
   Resolve routine design choices from project evidence. If approval is missing
   or an ambiguity materially changes the required behavior, compatibility or
   scope, report the decision or access needed and stop the affected work.
2. **Choose one observable slice.** For a behavior change, start with the
   smallest case that exercises the normal public entry point and a realistic
   boundary. Derive expected values from the requirement or known contract,
   not the implementation under test. Use test doubles only where needed for
   safe, deterministic checks; do not replace the behavior being verified.
3. **Observe the failure, then fix it.** Run a focused test that exposes the
   gap before making the fix. Check that it fails for the intended reason,
   not because of setup or a bad expectation. If it passes already, check
   whether it exercises the reported gap before changing code. Make the
   smallest readable fix, then observe the same check pass. Repeat for the
   next slice as needed. Don't weaken a valid expectation to get a green run.
4. **Simplify after green.** Improve the touched code where it helps readability
   without changing behavior. Reuse existing mechanisms when they fit; avoid
   unrelated cleanup, unnecessary dependencies and abstractions without a current
   need. Preserve unaffected interfaces and legacy inputs. Rerun the focused
   checks, relevant regressions and the project's required validation on the
   final state.
5. **Use matching evidence when red/green does not fit.** For a refactor,
   establish unchanged results before and after for current and legacy cases.
   For a nonbehavioral change, choose a relevant check such as rendering or
   static inspection. Explain the alternative or any unavailable evidence;
   never manufacture a failure or bypass a failing gate.

## Handoff

Identify the exact revision and whether uncommitted changes were tested. Map each
criterion to the change and observed evidence: locations, checks and outcomes,
including the reason for any observed red and its corresponding green. Separate
passed, failed, unavailable and not-applicable checks; name limitations or
blockers and what remains to be verified. Report implementation evidence, not
independent acceptance. Leave independent review and required approvals to others.
