# 0008 — Active-use renewal for the local Control Room

- Date: 2026-12-19
- Status: Proposed
- Issue: [#64](https://github.com/djb123/agentic-software-factory/issues/64)
- Proposed partial successor to [ADR 0007](0007-local-control-room-boundary.md)
  only for launcher idle admission. No change to accepted policy yet.

## Context and options

The [pairing evaluation](../control-room-pairing.md) leaves a long edit
indistinguishable from abandonment. Explicit commands alone preserve the
current boundary but interrupt composition. A button alone still interrupts
and already permits a bearer holder to extend access.

## Decision proposed and consequences

Recommend [meaningful interaction plus Stay connected](../control-room-session.md#which-activity-should-count)
for otherwise invisible reading. Accept only generation-checked, rate-limited
signals in the server owner lane. Change only the ten-minute idle anchor;
keep manual proof, revocation, the original hour cap and independent five-minute
sample. No workflow authority follows from activity. This adds traffic and
allows stolen possession to sustain access until the cap without workflow
commands. Retain the accepted policy if that trade-off is rejected.

## Validation and follow-up

[Design checks and trial](../control-room-session.md#approval-and-verification)
are prospective, not runtime evidence. Require explicit maintainer acceptance,
updated design and threat model and separately approved implementation.
Pairing help, warnings and duration decisions do not depend on acceptance.
