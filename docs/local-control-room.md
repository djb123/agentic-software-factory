# Phase 1 Control Room: design and implementation specification

[Issue #54](https://github.com/djb123/agentic-software-factory/issues/54) ·
[Accepted ADR 0007](adr/0007-local-control-room-boundary.md) ·
[Threat model and request policy](local-control-room-threat-model.md)

[ADR 0008](adr/0008-active-use-renewal.md) adds a local simulation exception
to command-only idle renewal. The [session design](control-room-session.md)
specifies timing responses and serialized activity admission outside workflow
commands. Issue #69 implements this route. Reassess before live integrations.

This is the accepted design against the [guided CLI](factory-cli.md) and
[discovery/publication core](discovery-core.md), not blanket approval to implement later slices. The first release is useful without any live integration, and the CLI
continues to work on its own.

## Protected timing (#68)

At authenticated state admission the launch owner checks the bearer and both
deadlines synchronously with one monotonic sample. Return no-store
`timing: { schemaVersion: 2, cooldownRemainingMs, idleGeneration, idleRemainingMs, absoluteRemainingMs, sample?: { sessionId, remainingMs } }`
inside state. Report raw idle even beyond the cap; include sample only for an
active fixture, from that same instant. Generation starts
at zero on readiness and advances on each successful pairing or accepted reset, not code issue
or reads. The original hour never moves. Pair returns only bearer and effective
access lifetime. Bound local estimates from request start, never lengthen an
unchanged deadline, and recheck on return without polling. Follow the
[warning and recovery rules](control-room-session.md#what-ends-next).

In local simulation, POST /api/v1/activity accepts only
`{ expectedIdleGeneration }` and returns the timing block alone. Count authenticated
attempts before reading the body. After framing, synchronously check ownership,
stop, deadlines, generation and cooldown and commit without yielding, in the
same event loop as reissue and shutdown. [Slice 2](control-room-slice-2.md) admits
commands through exact review in this same lane.
A newly accepted command resets idle, staling earlier signals; activity never
invalidates command versions. Review is display only.
Approval, publication and execution remain unavailable.
See [admission and recovery](control-room-session.md#server-admission-not-a-heartbeat).

## Shell and guided flow

**Ideas in. Quality software out.** Use a conventional dashboard with teal
navigation, green recommendations and amber warnings, generous spacing and
progressive disclosure. Pair every color with words or an icon and label.
A small, static assembly line is a second view of real normalized state, not a
separate simulation engine. Skip decorative transitions in Phase 1.

| Surface         | What it shows and what the user can do                                                                                                                                                                                                                                                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Control Room    | A prominent **Local simulation** label. **Previous**: the most recent terminal result in this launch, or “No activity yet.” **Current**: the active sample, actual state, blocker and next action, or “No sample running.” **Future**: conditional steps such as Review or Verify, explicitly not a queue. Keyboard and screen readers get the same order and labels as the diagram.        |
| Discovery       | **New idea**, **Refine story**, **Try a demo**. Real-intent choices explain the same limits as the CLI; a nonblank idea preview is discarded locally without analysis, upload or storage; refine reports live issue access unavailable without looking up an identifier. Only explicit demo selection opens a fixture: sample CSV idea, sample issue 42, or existing approved sample 42@r1. |
| Activity        | Bounded status changes/outcomes in this launch, including an actual verified result or actionable stop. No transcript, retained answers, global job feed, links posing as real PRs, or timestamps purporting to measure provider work.                                                                                                                                                      |
| Setup/readiness | Actual launcher/runtime and UI-build readiness, fixture capability, instructions to stop or re-pair, and clear unavailable vs. unchecked states. No credential inspection, probing, repository configuration forms or installation. Do not imply that another service is configured.                                                                                                        |

Show the currently answerable question and choices with the recommendation's
reason; place background, evidence and other decisions behind named disclosure
controls. Support own words, discuss, defer, revisit and refresh as in the CLI.
A recommendation is not a selection. Count only currently answered required
decisions; revisiting can move that count backward. Complete baseline examples
skip the interview. Stale state refreshes with an explanation and preserves the
user's unsent text in memory if still useful, but never resubmits it.

### Exact review presentation

Review presents the sample target, source revision and operation, exact title
and body, evidence and assumptions, and added/changed/retired criteria and scope
against the trusted baseline. Render the owner's title and serialized body as
inert text: no edit field, rich HTML, active links, or parse-and-reserialize step.
Use the [CLI display convention](factory-cli.md#try-a-guided-example): double
every literal `<` before marking control, format (including bidi) and Unicode
line/paragraph separator characters as visible `<U+XXXX>` code points. For
example, an actual U+202E is shown as `<U+202E>`, but literal text
`<U+202E>` is shown as `<<U+202E>`. Preserve LF only as layout in the
multiline body; render it visibly in inline fields. Preserve existing JSON
escapes in the serialized body; do not interpret backslash sequences as
characters. Label the display encoding in the review context and make the
distinction available without relying on spoken punctuation alone (for
example, “control U+202E” vs. “literal marker U+202E”).
Encoding is presentation-only: never normalize, regenerate or submit those
display strings as approved content. The owner-held preview and its bytes
remain the basis for approval, publication and read-back.

Display incomplete drafts separately as not eligible for approval. Each stage
has one explicit next action: **Approve exact content**, **Authorize simulated
write**, then **Simulate publish and verify**; for a preapproved unchanged
baseline use **Verify baseline**, with no new approval or writer call.
Do not infer readiness from a selected card, progress display, keyboard
shortcut or prior approval; present server-observed outcomes only. Token
usage, costs and PR links are absent here, not zero or placeholders that imply
measurement. Future normalized synthetic-runner evidence can be projected
when separately scoped.

Use semantic landmarks, a skip link, native labeled controls and headings,
predictable tab order, visible focus, and text that meets WCAG 2.2 AA contrast.
Keep repeatable input focused when possible; move focus to the new heading
after a route or stage change, and announce conflict, expiry and outcomes
once via a status region without announcing polling or moving focus. Pair-code
input supports paste, normal editing and a labeled reveal control. Narrow
layouts reflow to one column without page-level horizontal scrolling at 320 CSS
pixels; exact text stays selectable and wraps or has an accessible local scroll
region. Honor reduced motion, even if effects are added later. Independent UI
review covers layout, affordances and visual accessibility; independent UX
review observes first-time pairing, discovery, review and recovery.

## Ownership and packaging

```mermaid
flowchart LR
  Browser["Svelte shell: renders projections, sends intents"]
  Terminal["Foreground terminal: launch, pair, stop"]
  subgraph Local["One foreground Node process for factory ui"]
    Gate["Loopback HTTP gate and request limits"]
    Kit["Built SvelteKit handler and allowlisted assets"]
    App["Local adapter: pairing, versions, receipts, projections"]
    Controller["Shared TypeScript interaction controller"]
    Core["Discovery and synthetic publication owners"]
    Fixture["Private in-memory fixture reader/writer"]
    Gate --> Kit
    Kit --> App
    App --> Controller
    Controller --> Core
    Core --> Fixture
  end
  Browser -->|"Same-origin HTTP: no owner handles"| Gate
  Terminal -->|"Owns listener and pairing lifecycle"| Gate
  CLI["Existing terminal and replay adapters"] -->|"Same code, separate process and fixture"| Controller
```

The CLI arrow denotes reuse of code, not access to the UI process. Move or
expose only the existing reusable controller/fixture entry points needed by
both adapters. The UI adapter validates HTTP and passes narrow intents, not
browser-supplied fixture content, authority objects or clocks. The shared
controller holds the current preview and approval handles; discovery and
publication own policy, source checks and exact bytes. The UI process wraps
them with session/receipt bookkeeping, not a duplicate domain reducer.
Place owners, fixture writers and runtime diagnostics behind SvelteKit
[server-only imports](https://svelte.dev/docs/kit/server-only-modules);
browser imports are components and plain DTO types only. Check the built client
graph and served artifacts as well as application routes.

Build with the production [Node adapter's handler](https://svelte.dev/docs/kit/adapter-node#Custom-server);
a small Node HTTP entry uses the reviewed handler, not its self-listening entry.
The listener applies guards before the handler or asset serving, including data
routes and errors. Build steps run explicitly in the checkout using locked
dependencies; `factory ui` does not invoke npm, build, install, or download.
Resolve the matching built files relative to the CLI installation, not the
current directory. Report missing/stale output with the documented build
command; compare a build-time identity embedded in both outputs before binding.
Do not silently switch to a dev server. No release archive or global
installation in this slice. Dev/preview tooling is not a supported local pairing
surface and must not mount an alternate privileged path.

## Launch, pairing and shutdown

1. Start in the foreground under a private, interactive terminal on Node 24 LTS
   (npm 11 for install/build). Fail before listening if the runtime, built UI,
   or interactive terminal is unavailable. Do not inspect saved credentials.
   Initialize request handling and limits, then bind exactly `127.0.0.1:0` once
   and use the bound port returned by the same socket. No find-then-bind race,
   fixed default port, attach-to-existing behavior, user host/port overrides,
   wildcard bind, proxies or IPv6 fallback. Binding errors (including
   `EADDRINUSE`) clean up and exit nonzero with a retry-from-terminal message.
2. After listening, verify that the intended built shell responds on that
   exact socket/authority within a 5-second startup budget. Only then issue the
   one-time pairing code on the terminal and invoke the desktop opener with
   the **plain** loopback URL as a single argument, no shell or token. Use the
   OS opener with a minimal environment, no provider/config secrets or
   untrusted project executable; no server child process. If the opener is
   missing, fails, or times out after 3 seconds, stop waiting, clean up any
   owned helper, and keep the prepared URL available with manual-open
   instructions. A successful opener exit is not proof of navigation or pairing.
3. Pair by explicitly entering the terminal code in the shell. The terminal
   can explicitly issue a replacement code (document a short line command);
   issuance immediately revokes the previous bearer and display sequence
   server-side and invalidates any unused code before showing a new one. The
   server cannot erase material it already sent or a tab already rendered.
   On focus or return to visibility, hide private views and disable their
   actions until a read of the protected state succeeds. On detected revocation
   or expiry, clear the bearer and all private UI state (including review,
   draft input and recovery details), ignore late replies for that credential,
   and return to pairing. If the check cannot reach the server, keep private
   views and actions unavailable without claiming revocation. Re-pairing
   keeps the same unexpired fixture, [bounded terminal evidence](#recovering-verified-evidence)
   and server-recorded decisions. Exact review is reopened on the new document
   before it can send a protected next step. Closing a tab, browser, or network
   connection neither cancels a demo nor shuts down the launcher.
4. Ctrl+C, SIGINT, SIGTERM, supported terminal hangup, fatal startup/runtime error,
   or lifetime expiry enters a single idempotent stop path. Refuse new work
   and revoke credentials, stop accepting sockets, cancel uncommitted work,
   clear timers and owned input/launcher resources, and drain already entered
   synchronous commands without inferring success from disconnect. Close idle
   connections; close remaining sockets at a 2-second shutdown deadline.
   Drop in-memory state and return the terminal (startup/runtime errors
   nonzero; document signal codes). Do not kill the browser or other launches.
   There is no detached server to orphan; a hard process kill releases the
   listener through the OS but offers no graceful cleanup guarantee (the
   external browser may remain open). Reinvocation starts a fresh port
   selection, credentials, owner identities and empty state. Separate launches
   and CLI demos may run in parallel only because their fixture state is isolated.

Plan first acceptance on the maintainer's macOS terminal and supported browsers.
Linux terminal/hangup/opener behavior needs explicit validation before claiming
support; unsupported openers fall back to manual navigation once terminal and
listener ownership are supported. Windows console signals, terminal pairing,
browser launch and shutdown are not certified by this design. No SSH, containers,
remote access, headless service mode or alternate interfaces in this slice.

```mermaid
sequenceDiagram
  actor Human
  participant CLI as Foreground launcher
  participant UI as Browser document
  participant API as Local HTTP adapter
  participant Owner as Trusted controller and owners
  CLI->>API: Bind 127.0.0.1:0 and verify built shell
  CLI-->>Human: Plain URL and one-time code on terminal
  CLI->>UI: Open plain URL after readiness
  Human->>UI: Enter one-time code
  UI->>API: POST pair with exact Origin
  API-->>UI: Memory-only bearer
  UI->>API: POST explicit fixture selection
  API->>Owner: Create isolated fixture
  UI->>API: Explicit review against displayed version
  API->>Owner: Prepare exact immutable preview
  API-->>UI: Display copy and review sequence
  alt Create or update
    UI->>API: Approve exact content
    API->>Owner: Recheck preview and record content approval
    UI->>API: Authorize simulated write
    API->>Owner: Recheck preview and record write authorization
    UI->>API: Explicit simulated publish
    API->>Owner: Consume authorization, write once, read back
  else Previously approved baseline
    UI->>API: Verify baseline
    API->>Owner: Check exact baseline, no writer call
  end
  Owner-->>API: Verified result or blocker
  API-->>UI: Projected outcome and resulting version
  Human->>CLI: Ctrl+C
  CLI->>API: Revoke, stop, drain, close
```

## Commands, snapshots and coordination

Use a small versioned JSON surface, not a generic RPC proxy. The exact routes
and request admission rules are in the [threat model](local-control-room-threat-model.md#request-admission).
All values below are proposed wire fields, not core API changes:

| Message             | Shape and meaning                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pair                | `POST /api/v1/pair` with `{ code }`; returns `{ bearer, expiresInMs }` once.                                                                                                                                                                                                                                                                                                                                                                              |
| Read state          | `GET /api/v1/state` returns `{ schemaVersion: 1, simulation: true, version, timing, readiness, current, previous, activity, receipts }`. `current` is null or has session ID, fixture ID, core revision, projected decisions, pending proposal status, blockers, review stage and next action. `previous` is one terminal summary with optional stored verified evidence, not a history database.                                                         |
| Command             | `POST /api/v1/commands` with `{ requestId, expectedVersion, sessionId, expectedRevision, action }`. IDs are bounded opaque selectors, not authority. For `start-demo`, the session fields are both null and the only argument is an allowed fixture ID. Other actions require the current non-null session ID and observed core revision. Protected actions also carry the observed display sequence in `action`. Versions are nonnegative safe integers. |
| Result and activity | `{ receipt, state, detail? }`. A receipt contains request ID, resulting version, outcome and optional stable blocker code. Activity is a bounded collection of `{ version, sessionId, kind, code? }` produced on actual transitions; no log of user text. Detail is only for explicit discuss/review or the fresh verified evidence result. It is projected, never the raw controller return value.                                                       |

Allowed intents are `start-demo`, `answer` (question and option or text),
`discuss`, `defer`, `revisit`, `draft`, `refresh`, `review`, `approve`,
`authorize`, `publish`, `verify`, `cancel`. Use the CLI's question/answer
shapes, with `draft` and `refresh` invoking the same ordered begin/fixture
response steps as the guided CLI. Do not expose unrestricted `respond`.
Strictly decode plain JSON and allow only the declared fields and discriminated
actions. Reject unknown fields, bad IDs, and out-of-range numbers; the owner
still validates each command's semantics, domain limits and evidence.
Never accept elapsed time, target, proposed bytes, source, preview, approval,
authorization, fixture path, filesystem input or executable content. Calculate
elapsed time from a monotonic clock and create fixture IDs on the server
(the fixture selector itself remains a fixed allowlist).

An explicit `review` response may include the detached exact preview or an
incomplete draft and, for eligible previews, a non-authorizing display sequence.
Track server-side which display sequence was issued for the current bearer,
session and exact preview. `approve`, `authorize`, `publish` and `verify` must
reference that sequence explicitly. It prevents accidental use of another
preview and is not proof a person read it; the owner still validates its
original preview/approval/authorization objects. Clear display eligibility
when the bearer or exact basis changes or the session stops. Normal state and
activity omit raw answers, draft payloads and approval references; expose
sanitized verification identity, outcome and check status. The paired
document may explicitly reopen a review, not reconstruct bytes from a summary.

### Ordering, uncertainty and recovery

- Serialize admission, revision checks, fixture calls and result recording in a
  single owner lane; with synchronous fixture calls, no awaits from commit
  admission to reply bookkeeping. Recheck pairing, time and versions when
  admitting a command, not only when receiving its body. The launcher version
  advances on any observable workflow change, including permission-stage and
  terminal changes that leave the core revision unchanged. Keep it separate
  from the core revision and from display-sequence identity. Apply a multi-step
  intent under one lane; take the fresh core stamp between begin and fixture
  response, without replacing a stale external expectation.
- Scope request IDs to the launch and keep bounded receipts for its lifetime.
  Compare a fingerprint of the normalized envelope before the stale-version
  check: exact duplicates return the recorded outcome and current safe
  projection, without invoking the owner or echoing sensitive detail; different
  payload with the same ID is a conflict. Never recycle IDs or evict still
  replayable receipts. Reject new IDs beyond the limit without applying them.
  A different ID with stale expectations cannot circumvent one-shot authority.
- Missing reply is not failure or license to resend. Reconnect with a read
  (refresh after a command, on foreground/focus, or by explicit Refresh; no
  streams or background polling) and consult the receipt plus fresh state.
  For an absent receipt, if a request could still be in flight, wait for its
  bounded settlement; leave the ambiguous action disabled. Never auto-retry
  approval, authorization, write or read-back. For a proven non-applied
  ordinary action, require explicit fresh input against the displayed state.
  Re-pair after reload and inspect state before enabling the next action. For a
  verified result whose response was lost, read the preserved evidence below.
- Cancel, expire, successful publish/verify, write conflict, source change, or
  unknown write/read-back stops that session. Starting a demo never replaces an
  active owner: first explicitly cancel and observe the terminal state. Keep
  the last safe status so the UI does not show an empty success after failure.
  On a known conflict or stale source, require a fresh explicit demo with no
  carried approval. On an
  uncertain outcome hold the owner in reconciliation-required, issue no verified
  snapshot, block further writes and do not replace that owner in this launch.
  Explain that terminal exit discards the fixture and a later isolated launch
  cannot recover, confirm or retry the old operation. A failed baseline
  read-back is a terminal verification failure, never a new approval or write.
  No reconciliation tooling is included. Future live cross-process locking
  and durable reconciliation need separate design and acceptance.
- `400` bad shape, `401` missing/expired/revoked pairing, `403` origin/admission
  rejection, `404/405` unknown route/method, `409` stale state, mismatched
  ID or guarded state, `410` obsolete session, `413/415` body limit/media,
  `429` capacity, `503` stopping. Use a typed stable code and next action in
  authorized replies; client decisions use codes, not text. Authorized domain
  rejections return the core blocker and safe current projection without
  promoting evidence. Unexpected failures are generic; if one occurs after
  publication admission, classify conservatively as uncertain, not safely
  retryable.

### Recovering verified evidence

Use the existing authenticated `GET /api/v1/state` after a lost reply or
successful re-pairing. No new route, replay command, or persistent history.
When the owner returns a verified publication or baseline snapshot, record
its detached evidence projection in the existing `previous` terminal slot
as part of the same synchronous settlement as the terminal outcome and
receipt, before sending the command response. The projection identifies the
session and request, distinguishes publication from baseline verification,
and includes the verified fixture target, source ID and revision, and scope and
criterion IDs from the owner result. It excludes owner handles, approval
references, raw title/body, answers and credentials.

Keep only the latest terminal slot in launch memory, with at most 16 KiB of
serialized verified evidence within the existing response budget. Replace
it on the next terminal outcome (including cancellation or failure); discard
it at launch expiry or shutdown. A new active demo does not erase it until
that demo reaches a terminal outcome. If the evidence is absent, overwritten
or over budget, report it unavailable rather than truncate it or reconstruct
it from the summary or receipt. Keep an uncertain outcome visibly uncertain.
Identify recovered evidence by its recorded session and request so the latest
result cannot be mistaken for a different action. Recovery returns the stored
projection only: it cannot call the writer, re-read the fixture, re-run
verification, change a receipt or grant any authority.

## Implementation slices and review gates

These are proposed successor issues, not work authorized by Issue #54.

| Slice                             | Observable acceptance                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Non-goals                                                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Safe launch + minimal shell    | On supported Node/npm and a clean checkout, explicit build then foreground launch opens only the ready numeric loopback origin. Missing or wrong build, bind failure, manual browser-open fallback, Ctrl+C and each supported signal, stalled clients, crash/repeat launch, tab close and reload behave as specified. Test denied non-loopback access, Host/Origin/CSRF/rebinding and cross-origin read cases, asset/server-bundle separation, expired/replayed pairing, absent credentials, bounds and secret non-leakage. Pairing and authorization must pass before discovery routes ship. Setup and honest empty states are navigable by keyboard and screen reader.                                                  | Discovery controls, live credentials, remote/development service, daemon, installer or desktop packaging.                                                  |
| 2. Discovery and exact review     | Replay shared normalized cases through direct core, headless CLI and UI transport; compare revisions, decisions, blockers, exact preview bytes and terminal evidence, normalizing only per-launch IDs/time and presentation. Cover create, update, zero-question baseline, discuss/defer/revisit and invalidation, stale concurrent actions and expired/cancelled sessions. Real-intent entry points never open sample data. The browser bundle cannot construct or import authority.                                                                                                                                                                                                                                     | Live intake, agents, persistent sessions, separate browser business rules.                                                                                 |
| 3. Finish simulation and evidence | Compare the same three paths through verify/publication. Instrument writer count: zero at review, approval, authorization, baseline verification and conflicts rejected before mutation; one at most per admitted create/update; no retry on ambiguous committed write or mismatched read-back. Exercise same/different IDs, same revision with different approval stages, expiry/revocation and response loss/reload, and isolated simultaneous UI/CLI demos. Separate UI review (contrast, layout, focus, status, reduced motion) and human UX acceptance (pair, choose a sample, understand blockers, distinguish approval/write, recover and stop without coaching). Record actual evidence and limits independently. | Live GitHub, provider authorization, plan/dispatch/merge controls, richer planning, animated factory, durable knowledge/history or multi-project activity. |

Review-specific acceptance cases:

- **Slice 1 — Revocation:** Leave the old tab inactive while the terminal
  issues a new code. Its old bearer is denied immediately for reads and
  commands, before the replacement is paired. On focus the old tab must
  revalidate before showing private views or enabling actions; once rejection
  is detected it clears private data and ignores a late reply for the old
  credential. An offline recheck leaves private views and actions unavailable.
  Do not claim the server erased pixels in the inactive tab.
- **Slice 2 — Exact display:** Exercise actual ESC and bidi format characters
  next to literal marker-like text (including `<U+001B>`, `<U+202E>` and
  literal backslash escapes). The browser must expose the two cases distinctly
  in both visible and accessible text, without active controls or markup.
  Compare unmodified preview and authorized payload bytes with the core and
  decoded headless CLI output. Keep the existing
  [CLI interactive escaping regressions](../tests/factory-cli.test.ts)
  passing unchanged.
- **Slice 3 — Evidence recovery:** Drop the terminal response after successful
  create/update read-back and after successful baseline verification. Both
  the original paired browser and a newly paired document can read the same
  stored evidence while it remains available. Assert no change to writer,
  fixture-read or verification call counts during any recovery read. Deny
  unauthenticated, revoked and wrong-origin reads; an overwritten, oversized
  or absent result is unavailable, an uncertain outcome never appears
  verified, and a new launch cannot recover the old evidence.

The maintainer accepted the design after final independent architecture and
security review. Implementation still requires a separately approved issue.
That work must demonstrate that the request gate runs before framework/static
handling, tab replacement and expiry revoke authority, and shutdown, duplicate
handling and review follow the specified ownership. Verify browser behavior,
built-handler routing and launch integration on the supported platforms. If an
assumption does not hold, return to review rather than relax the boundary.
Design acceptance and documentation checks do not establish runtime,
accessibility or security acceptance.
