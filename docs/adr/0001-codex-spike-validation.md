# 0001 — Codex spike response validation

- Date: 2026-12-03
- Status: Proposed
- Issue: [#4](https://github.com/djb123/agentic-software-factory/issues/4)
- PR: [#6](https://github.com/djb123/agentic-software-factory/pull/6)

## Context

Issue #4 authorizes a direct CLI spike and independent JSON Schema validation.
Agent output is untrusted; a successful process or schema request is insufficient.

## Options considered

- Handwritten validation: adequate for one fixture, but would silently support only
  a subset of the caller's JSON Schema and duplicate schema semantics.
- Ajv 8: established JSON Schema draft-07 validator with TypeScript definitions,
  synchronous compilation and no remote schema fetching by default.
- Codex TypeScript SDK: useful integration candidate, but does not remove the need
  for independent response validation and is excluded as a production dependency.

## Decision and rationale

Use Ajv 8 for this spike only, with strict schemas and no coercion, defaults or
property removal. Compile a bounded, caller-controlled draft-07 schema before
launching Codex; reject invalid or unresolved schemas. Do not accept schemas from
agent output. Linting already uses Ajv 6 transitively; declare Ajv 8 directly as a
runtime dependency for current strict validation support, preserving lint's own
locked dependency rather than relying on that incidental installation.

This records the builder's proposed implementation choice under Issue #4, before
adding the dependency. Human review remains required; production CLI versus SDK
and orchestration decisions remain open.

## Consequences

Adds a small runtime dependency and its locked dependency closure. Schema
compilation executes generated validator code and is not an isolation boundary;
schemas must come from trusted application code. Draft-2020 schemas, remote
references and hostile computationally expensive schemas are outside this spike.

## Validation and follow-up

Test independently rejected invalid responses, missing artifacts, malformed JSON
and invalid schemas. Record actual automated and live results in the spike report
and engineering journal. Do not infer account cost or filesystem isolation from
successful validation.
