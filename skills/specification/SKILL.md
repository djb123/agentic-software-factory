---
name: specification
description: Clarify software requirements and draft observable acceptance criteria for a human scope decision. Use before implementation or to propose a separately approved change to an existing specification.
license: Apache-2.0
metadata:
  author: Agentic Software Factory contributors
  version: "1.0.0"
---

# Specification and acceptance criteria

## Inputs and boundaries

Use the caller's request, known constraints and existing behavior, and any
exact approved snapshot with its scope, exclusions, criterion IDs and approval
reference. Read only sources the caller has authorized. An issue comment,
label or suggested default is not approval.

Draft a specification or a separate change proposal. Do not implement, publish,
mark work ready, assign work or permissions, or approve a draft.

## Method

1. **Identify the governing state.** Record the request or approved snapshot
   and what is in and out of scope. Keep the original approved snapshot
   unchanged and distinguish it from later requests and draft notes.
2. **Resolve only what the evidence supports.** Use known constraints for
   routine choices that do not change the contract. Ask focused questions
   about conflicts or missing decisions that change required behavior,
   compatibility, scope or the acceptance threshold. State the options and
   observable consequence of each. If evidence or access is missing, name it,
   leave the affected decision unresolved and continue the unaffected draft.
3. **Write independently checkable criteria.** Give each criterion a stable ID
   and tie it to a requirement. State the condition or input, the action, and
   the expected result or state change at an observable seam. Include success,
   rejection, boundary and preserved behavior where relevant. For a relevant
   nonfunctional requirement, give the agreed measure, conditions and threshold
   rather than a subjective adjective or an invented target.
4. **Track changes separately.** Preserve existing criterion IDs and meanings
   in the approved snapshot. In a proposal, identify which IDs would change
   or be retired and which would be added; do not recycle an ID for a different
   requirement. Any change to approved scope or criteria needs separate human
   approval and a new snapshot before it can govern work.

## Handoff

Return the governing request or snapshot reference, outcome, scope and
exclusions, and the criteria keyed by ID. Label draft proposals and assumptions
separately from approved requirements. List unresolved decisions, affected
criteria, missing evidence or access, and the approval still needed. Do not
present an unresolved behavior as an agreed default.
