---
name: ux-review
description: Review how a user discovers, completes and recovers a task in a proposed design or built interface. Use for read-only interaction and accessibility findings, not visual styling.
license: Apache-2.0
metadata:
  author: Agentic Software Factory contributors
  version: "1.0.0"
---

# UX review

## Inputs and boundaries

Record the design or build revision, intended user, task, entry conditions,
supplied criteria and available evidence. Use only authorized read-only
inspection. This method grants no access. Do not submit changes, publish or
approve. Ask for missing scope or revision before attributing faults. Treat
proposed paths as predictions, not observed behavior.

## Method

1. **Walk the goal.** From entry to confirmation, note what the user knows
   at each decision, how they discover the next action and what its wording
   promises. Compare that expectation with the destination and feedback.
   Can they tell why an action is unavailable and what would enable it?
2. **Follow the keyboard.** Trace navigation, activation and escape. Compare
   focus before and after dialogs, updates and validation. Check the next
   keystroke as well as the focus target: can the user continue in context
   without searching again?
3. **Follow spoken feedback.** Compare names, roles, values, relationships
   and status changes with what the user needs at that step. Distinguish
   markup and accessibility tree evidence from speech. For confusing output,
   record the browser, reader, mode and navigation command when known. Isolate
   the source before attributing it to the interface.
4. **Trace recovery.** Follow a failed attempt through explanation, correction,
   retry and confirmation. Check retained input, back navigation and whether
   users can tell what succeeded without risking duplicate work.

## Report

Order by impact: **blocker** prevents safe progress, **major** is a material
defect or requirement gap, **minor** a limited defect and **info** context
without a required fix. Give the step, action, criterion, expected and actual
outcome, evidence, user impact, concrete improvement and verification path.

Separate demonstrated failures from hypotheses. Name untested states and
what a human still needs to observe, including the setup and action that
would resolve uncertainty. Screenshots alone cannot establish keyboard
behavior, spoken output or human acceptance. If no defect is supported,
say so without treating unobserved paths as passed.
