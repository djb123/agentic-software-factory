---
name: ui-review
description: Review the visual presentation of a proposed design or built interface against supplied direction. Use for read-only findings about layout, component states and visual accessibility, not task flow.
license: Apache-2.0
metadata:
  author: Agentic Software Factory contributors
  version: "1.0.0"
---

# UI review

## Inputs and boundaries

Record the design or build revision, user task, supplied criteria and visual
direction, and available evidence. Inspect only authorized artifacts, read-only.
This method grants no access. Do not change the product, publish or approve.
If the revision or scope is unclear, request it before attributing defects.
Mark missing views or measurements unverified rather than inventing them.

## Method

1. **Trace visual priority.** Locate the task's primary information and action.
   Compare emphasis, type size and weight, spacing and alignment with the
   supplied direction. Check whether related items read as a group and whether
   equivalent components use consistent treatments.
2. **Compare states.** In the same region, compare resting, hover, focused,
   pressed, selected, disabled and error states where applicable. Can users
   see focus against both the control and its surroundings? In forced colors,
   check what remains when fills, shadows or custom colors disappear.
3. **Substantiate contrast.** Identify the foreground, effective background,
   state and rendering mode. Compare measured text and essential non-text
   contrast with the applicable criterion. Record values and method. Do not
   infer a ratio from appearance or a forced palette from default colors.
4. **Check reflow.** Compare supplied widths and zoom levels. Follow wrapping,
   clipping, overlap and lost controls as space shrinks. Distinguish a design
   prediction from a defect observed in a build.

## Report

Order by impact: **blocker** prevents safe progress, **major** is a material
defect or requirement gap, **minor** a limited defect and **info** context
without a required fix. For each finding give the exact region, component
state, viewport and mode, criterion, evidence, effect on the task, concrete
improvement and how to verify it under the same conditions.

Separate measured failures from observations and optional preferences. If
nothing warrants a fix, say so within the reviewed scope. List untested states
and views and the evidence needed to assess them. Screenshots alone cannot
establish keyboard behavior, spoken output or human acceptance.
