# 0008 — Active-use renewal for the local Control Room

- Date: 2026-12-19
- Status: Accepted
- Issue: [#64](https://github.com/djb123/agentic-software-factory/issues/64)
- PR: [#66](https://github.com/djb123/agentic-software-factory/pull/66)
- Acceptance: On December 19, 2026, the maintainer explicitly approved this
  design for local simulation only, accepting the bearer lifetime trade-off.
  Reassess the threat model and obtain a new decision before live integrations.
- Partially supersedes [ADR 0007](0007-local-control-room-boundary.md) only
  for launcher idle admission. All other boundaries remain in force.

## Context and options

The [pairing evaluation](../control-room-pairing.md) leaves a long edit
indistinguishable from abandonment. Explicit commands alone preserve the
current boundary but interrupt composition. A button alone still interrupts
and already permits a bearer holder to extend access.

## Accepted decision and consequences

Use [meaningful interaction plus Stay connected](../control-room-session.md#which-activity-should-count)
for otherwise invisible reading. Accept only generation-checked, rate-limited
signals in the server owner lane. Change only the ten-minute idle anchor;
keep manual proof, revocation, the original hour cap and independent five-minute
sample. No workflow authority follows from activity. This adds traffic and
allows stolen possession to sustain access until the cap without workflow
commands. The server still enforces revocation and every deadline.

## Validation and follow-up

[Design checks and trial](../control-room-session.md#approval-and-verification)
are prospective, not runtime evidence. This decision authorizes neither
implementation nor the duration trial. Each requires a separate approved issue.
Pairing help and warnings remain independent. No merge approval is implied.
