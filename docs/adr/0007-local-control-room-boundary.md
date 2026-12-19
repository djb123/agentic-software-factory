# 0007 — Phase 1 local Control Room boundary

- Date: 2026-12-15
- Status: Accepted
- Issue: [#54](https://github.com/djb123/agentic-software-factory/issues/54)
- PR: [#55](https://github.com/djb123/agentic-software-factory/pull/55)
- Acceptance: On December 15, 2026, the maintainer explicitly accepted ADR 0007
  and the Control Room architecture and confirmed that final independent
  architecture and security review of the clarified design had passed.
- Partially superseded by [ADR 0008](0008-active-use-renewal.md) for local
  simulation launcher idle admission only.
- Extends: [ADR 0003](0003-phase-1-local-ui-and-shared-core.md); constrains its first UI slice to the fixture-only workflow allowed by [ADR 0005](0005-provider-managed-supervised-execution.md) and [ADR 0006](0006-phase-1-lightweight-discovery.md).
- Specification: [Control Room design](../local-control-room.md) and [threat model](../local-control-room-threat-model.md)

## Context

The guided CLI is merged and has human UX acceptance. Its terminal and replay
adapters already use a trusted controller over shared TypeScript policy.
The Control Room should add a useful browser view without another workflow
engine or new publication or execution authority. Loopback is a network
restriction, not authorization.

## Options considered

| Area         | Alternatives and tradeoffs                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Presentation | Keep CLI only and defer the dashboard, or build the accepted SvelteKit / Svelte 5 web UI. The maintainer also evaluated gpuix-svelte and Lynx as emerging custom-renderer options, alongside Tauri for desktop delivery. A native route would add renderer or desktop packaging, platform behavior and, for a wrapper, a bridge to review before the browser workflow is proven.                                                                             |
| Packaging    | Vite dev or preview is convenient for development but not the supported trust boundary. A static build still needs a local command server. The [Node adapter's handler](https://svelte.dev/docs/kit/adapter-node#Custom-server) supplies build and asset handling while letting the foreground CLI own the only listener and its guards. The stock adapter executable is simpler to invoke but cedes listener, request and signal ordering to its internals. |
| Transport    | SvelteKit form actions provide good native form semantics but would need extra plumbing for tab-local header credentials, versioned snapshots and reconnect. Same-origin JSON commands and snapshot queries fit the existing synchronous fixtures. SSE or WebSockets would add a long-lived connection and reconnect/replay policy without a producer that needs push.                                                                                       |
| Pairing      | An ambient session cookie makes reload easier but cookies are not isolated by port and add CSRF and loopback cookie-handling concerns. Magic URLs, including fragments, risk disclosure through launch handoff or history. Manual one-time terminal pairing plus a memory-only, non-ambient bearer costs an extra step on load, but avoids both URL credentials and automatic credential attachment.                                                         |

## Accepted decision

Use the local SvelteKit / Svelte 5 web application for Phase 1, as agreed with
the maintainer. Use the built Node-adapter handler inside the foreground
`factory ui` process and give that process explicit socket, launch and shutdown
ownership. Bind only the numeric IPv4 loopback address on an OS-selected port.
Use one paired document at a time and a small same-origin HTTP command/query
surface. Reject by default; a public shell contains no session data, and
every operation with authority stays server-side.

Share the current trusted controller, fixture inputs and policy through a plain
TypeScript application boundary, not by importing CLI presentation or putting
policy in SvelteKit. Keep application logic independent of presentation and
transport so a future native desktop app can reuse it. Do not create a desktop
port interface, renderer abstraction, generic event bus or platform dependencies
for a hypothetical client. This is a scope and maintainability choice, not a
benchmark or a rejection of future desktop work.

## Consequences and validation

The first shell shows setup/readiness and explicit demo entry points. Subsequent
fixture screens add discovery and exact review. Real repository configuration,
credential readiness, execution, metrics and PR delivery are shown as unavailable
where relevant, not simulated as operational controls. This narrows what
[ADR 0003](0003-phase-1-local-ui-and-shared-core.md) delivers first; it does not
remove the longer-term requirements or change any prior approval boundary.

Tab closure does not stop the server. Reloading or transferring control to a
new tab requires terminal re-pairing. A paired document can read previously
verified evidence from the bounded terminal slot without repeating verification.
Revocation is immediate at the server; the browser revalidates on focus and
clears private state on detected revocation. The server cannot erase already
rendered content. Restarting the process discards all state. Browser
authorization proves possession of a local credential, not human identity
or containment against a local process.

Issue #54 adds only design documents. The delivery PR records local quality
gates and exact-head CI; these checks do not validate a server, browser or
negative security case. Design acceptance is not approval to merge the PR or to
start implementation. Human merge approval and a separately approved
implementation issue are still required.
