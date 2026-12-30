# Desktop Control Room migration plan

[Accepted ADR 0009](adr/0009-desktop-first-control-room.md) covers personal,
local simulation only. The first milestone should answer one question. Can an
operator open the packaged app offline, complete the existing Discovery sample
and inspect the exact result safely, without a terminal, browser or pairing code?

## Reuse the #76 workflow

Split the [page](../control-room/routes/+page.svelte) at the transport boundary.

- Share the section navigation, simulation label, editor, DiscoveryWorkspace,
  ChoiceCard, ExactReview and SafeText. Keep tentative choices and caret state
  in the view. Discuss returns evidence. Only confirmation submits an answer.
  Show dependent changes, incomplete drafts, blockers and next actions from
  shared results. Activity shows bounded sample metadata.
- Keep terminal launch, Node adapter, readiness probes, HTTP fetch, pairing,
  bearer, renewal and connection warnings in the browser entry. Desktop Setup
  identifies the packaged simulation and unavailable live actions. Never run
  CLI environment probes to populate it. Give desktop its own state response
  with shared Sample and Receipt projections, owner version, activity and
  next command number. Leave the browser's required timing and readiness
  fields, expiry checks and restart guidance at 256 receipts in its entry.
- Build a separate [static SvelteKit target](https://svelte.dev/docs/kit/adapter-static)
  from the prerendered shell and Svelte 5 client with a desktop entry. Bundle
  Simar UI CSS, shell styles, art, fonts and notices. Include only public
  assets and client chunks in the renderer manifest. Keep hooks, server
  handlers, controller and Node imports out. Check hydration and chunk URLs
  against the packaged origin. No development server or desktop HTTP listener.
- Main creates one [Discovery owner](../src/control-room/discovery.ts) per
  document lifetime. Reuse its command decoder, fixtures, projections, receipts
  and [controller](../src/cli/controller.ts). Keep prerequisites, proposal
  handling, invalidation, revision checks and specification generation there.
  CLI, browser and desktop simulations have independent in-memory fixtures.

### Trace Review specification

1. The window sends the current session ID, expected owner version, expected
   core revision and next command number through the preload review method.
   Preload fixes the action to `review`. The view supplies no issue body.
2. Main authenticates the sending document as below, validates the command
   and serializes it with reads and cancellation. The owner checks replay
   and current state. It calls `controller.perform` with the revision, action
   and owner-measured elapsed time.
3. The owner projects a blocker, draft inspection or exact preview. Main
   checks the recipient is still current and returns a receipt and permitted
   detail to that caller alone. ExactReview shows the unchanged title, body,
   criteria and evidence. No approval handle or write operation is available.
4. Discard replies after replacement, cancellation or intervening edits. On an
   uncertain response, read state and reconcile by receipt. Retained retries
   return only a matching receipt. Older numbers fail closed. Require a fresh explicit
   review for detail. Routine reads omit raw custom answers and exact text.

## Desktop trust boundary

Treat the renderer, including a compromised view, as an untrusted requester.
Only main owns state, time and authorization. Follow Electron's
[security guidance](https://www.electronjs.org/docs/latest/tutorial/security)
and [protocol API](https://www.electronjs.org/docs/latest/api/protocol).

- Create one sandboxed BrowserWindow with context isolation and web security
  on, Node integration off in all frames and workers, and webviews disabled.
  Use a dedicated nonpersistent session. Serve a fixed document such as
  `factory://app/index.html` on a standard secure scheme registered for that
  session. Resolve only exact manifest URLs to packaged bytes with fixed MIME
  types. Reject non-GET methods, aliases, traversal, encoded separators,
  queries and arbitrary paths. Never map user input to a filesystem path.
- Allow only main-initiated entry and controlled reload. Deny other navigation,
  redirects, popups, frames, downloads, permission requests and external opens.
  Block outbound requests and file access. Apply a restrictive CSP with
  default deny, local scripts plus verified bootstrap hashes, local styles,
  images and fonts, no forms, embedding, plugins or dynamic code evaluation.
  Permit only necessary same-origin asset fetches. Render issue content,
  answers and errors as inert text with control annotations separate from
  literal content. Never interpret markup, links, paths or instructions.
- Expose named contextBridge methods for state, start, discuss, answer, defer,
  revisit, refresh, draft, review and cancel. Bind each to a fixed operation.
  No channel selector, raw IPC/events, arbitrary command, shell, filesystem,
  environment, credentials, provider or GitHub access. Main's privileged work
  is limited to window lifecycle, loading bundled resources and simulation.
- On every invocation match the stored live window's exact webContents,
  its current top-level senderFrame and exact committed document URL. Reject
  missing, detached, child, foreign or navigating frames. Bind the preload
  instance to a main-issued document generation kept inside isolated preload.
  Revoke before navigation or teardown and recheck before execution and reply.
  A URL or renderer-provided ID alone proves nothing.
- Bound payload bytes, rate and outstanding calls before dispatch. Validate
  exact fields, types, IDs, fixture allowlist, action and text limits in main
  using the shared decoder. Reject unknown operations and extra fields without
  mutation. Return stable safe errors. Keep payloads, stacks and paths out of
  logs, storage, telemetry and crash reports.

A compromised authorized document could still read displayed data or issue
valid sample actions. Window ownership cannot identify a human or protect
against a hostile OS account. Reassess before introducing real authority.

## Desktop simulation policy

Only the trusted desktop main entry selects a fixed desktop simulation policy
when constructing the owner. Pass it internally through `openInteraction` and
`openSyntheticPublication` to the [shared session](../src/discovery/session.ts).
No IPC field, fixture, environment flag or user configuration can opt in.
Keep existing defaults for callers that omit the policy and reject unknown
policies. Do not relax validation of external limits.

- **Desktop** has no pairing, launcher timers or sample deadline. Disable
  the owner's five-minute removal in `clock` and omit sample countdowns.
  In the shared session, skip only the duration comparison in `advanceTime`
  for this policy, including reads, dispatch and review. Keep validated,
  nondecreasing host elapsed time. Never fake a zero clock, increase a numeric
  limit or reset a sample on wake. Neither elapsed time nor clock uncertainty
  may destroy work.
- **Browser and CLI** retain their five-minute sample defaults. Browser
  [pairing and revocation](control-room-session.md), ten-minute renewable
  idle access, original one-hour cap and existing receipt limit stay in force.

Keep shared schema, revision, question, option, text and context checks,
rate and concurrency limits and the eight-attempt proposal budget per sample.
Exhausting proposals must still allow cancellation and a fresh sample.

### Bounded receipts without a command quota

For desktop replace the owner's 256-entry admission stop with a rolling
window. Main keeps one high-water mark per document generation, initially
zero, across **all** samples, including cancellation. Use a non-wrapping
integer with a canonical bounded decimal encoding and reject overflow.
The generation and command number together identify the request. Derive the
shared command's request ID from the number within this owner. Never accept
a second independent request ID or relabel an old command on retry.

1. A validated state read supplies the next number. Allow one outstanding
   command. Preload binds the current generation and preserves the original
   number and exact command through uncertainty. In main, validate sender,
   generation, rate, size and schema before entering the serialized owner.
2. Only the next consecutive number may execute. Reject gaps. For any number
   at or below the high-water mark, compare the canonical command fingerprint
   (including action, arguments, session, version and revision) if retained.
   Return only the matching receipt, reject conflicting reuse and report
   an evicted number as too old. None of these paths invokes the controller.
3. For a new number check session, owner version and core revision, including
   the null session and revision required for start. Commit the outcome,
   advance the mark and store the fingerprint and minimal receipt together
   before replying, even for blocked or stale commands. Evict the oldest
   beyond 256. Keep only the last 32 activity records. No payload or private
   review detail in either history. If execution becomes indeterminate, stop
   admission and retain work for inspection rather than execute again.
4. After a lost reply, read authoritative state in the same lane. Retry only
   the identical numbered request. If its receipt is gone, show that the
   outcome is unavailable and reconcile current state without inferring
   success. Never automatically resubmit under a new number. Require a fresh
   user decision for any new action. Reject old generations even after reload.

### In-memory work and loss

On blur, suspend or screen lock, hide private content and retain the owner
and unconfirmed edits in memory. Main blocks commands and private replies.
Invalidate outstanding focus checks on every transition. Only when focused,
awake and unlocked may a fresh state read revalidate the live document.
Main and the view must both match that read to the latest transition before
resuming interaction or revealing content. An earlier success cannot reopen
access after a second blur. Restore
edits and caret only for the same session and revision after reconciling
owner version and outstanding requests. Suppress late replies. On failed
revalidation keep work hidden and offer retry. If state changed, explain the
conflict and never silently apply edits to another revision. Require a fresh
review to reveal exact detail.

Anyone using an unlocked window could read or change the active sample
indefinitely. Explain this at launch and recommend locking the OS or closing
the app before leaving. Focus checks do not authenticate the operator.

Warn before voluntary loss of active work, including unconfirmed edits.
Let the user back out without changing state. On confirmation, serialize
teardown with pending commands and suppress late results.

- **Cancel** clears the sample, edits and details. Preserve the document's
  replay protection and bounded history. Allow immediate start with a fresh
  session ID in the same window.
- **Reload** revokes the generation, discards the owner and starts empty.
- **Window close or quit** stops admission, revokes the document, releases
  handlers and exits on every OS, including macOS.
- **Renderer crash** revokes and discards the owner. Offer an empty window
  or quit. **Main crash or restart** leaves no recovery or replay. Launch
  empty and explain that samples are temporary.

Forced termination may prevent warnings. No persistence, background service
or guarantee of memory erasure.

## First milestone approved in [#79](https://github.com/djb123/agentic-software-factory/issues/79)

See [local build and validation evidence](desktop-validation.md).

**Package one simulation window through exact review.** Scope the issue to the
static target, minimal shell, preload, main adapter, local packaging and tests
above. Require the following evidence before calling the milestone complete.

1. Build on macOS, Windows and Linux for each supported CPU. Record OS, architecture, Electron and
   embedded runtime versions, artifact and results. Bundle main, preload,
   renderer, production modules, Electron helpers and notices. Resolve from
   app resources independent of working directory. Test read-only installs,
   spaces and Unicode paths, no checkout, system Node, npm, Git, shell setup,
   credentials or network required. Fail closed with a safe message on missing
   assets or unsupported runtime. Verify no listener or external browser.
   - **macOS** — Open the local .app in Finder, verify bundle resources,
     helper launch, Dock activation, last-window close and Command-Q.
   - **Windows** — Open the packaged .exe in Explorer as a standard user,
     check drive paths, backslashes, bundled DLLs and Alt-F4.
   - **Linux** — Launch the executable via the desktop file manager, record
     distribution, display backend and required system libraries. Verify
     executable permissions and Chromium sandbox support. Never disable it.
2. Replay the [walkthrough](control-room-slice-2.md) from OS launch. Confirm
   sample idea choices and custom text, defer and revisit naming, prepare,
   review, change an upstream decision and verify invalidation. Cancel and
   open **42@r1** with zero questions through exact review. Compare decisions,
   revisions, blockers and byte-exact issue strings to the shared controller
   and CLI using the [parity suite](../tests/control-room-discovery.test.ts).
3. Exercise real packaged IPC with unauthorized windows, subframes, stale
   documents, malformed and oversized requests, conflicting numbers, cancelled
   sessions and stale revisions. Assert no unauthorized workflow change or
   disclosure. Test inert hostile text, denied navigation and permissions,
   absent Node APIs and blocked network and file requests.
4. Continue an idea beyond five minutes and an hour idle, then sleep across
   another five minutes. Verify hidden content until focus and wake checks
   succeed. Test a failed read and retry, wake while still locked and a late
   successful read after a second blur. Verify main rejects commands while
   hidden and the view stays private. Recover edits, confirm and
   reach exact review on the same session. Exercise both owner and controller
   with a controlled clock. Reject renderer policy overrides.
5. Process over 256 recorded commands across samples in one window at the
   permitted rate. Check bounded histories, recover a lost reply and retry
   both a retained and an evicted request. Include a command that leaves
   revision unchanged. Assert no second dispatch, even across cancellation.
   Test conflicting reuse, gaps and delayed replies. Exhaust proposal attempts,
   cancel after the threshold and complete another sample without restarting.
6. Exercise every loss warning, backing out and confirming. Test close during
   a command, both crash paths, clean relaunch and stale generation rejection.
   Check for surviving processes and saved sample data. Run repository gates
   and the built browser suite. Verify unchanged CLI and browser sample limits,
   browser pairing, renewal, revocation, absolute cap and receipt behavior.

Local build evidence applies only to tested targets. Record OS security blocks
without bypassing them. Sharing requires separate review of licensing, signing,
macOS notarization, Windows trust, Linux package provenance and secure update
and rollback procedures. No installer or distribution commitment here.

If packaging or isolation stalls, retain the CLI and paired browser unchanged.
Defer [#75](https://github.com/djb123/agentic-software-factory/issues/75)
during planning. Revisit browser demand, session research and maintenance
after packaged parity and personal use across targets, or earlier if desktop
stalls. Retirement requires its own decision. Scope broader desktop refinement
separately with distinct UI and UX reviews. Keep
[#21](https://github.com/djb123/agentic-software-factory/issues/21) independent
of shell delivery and execution permissions.
