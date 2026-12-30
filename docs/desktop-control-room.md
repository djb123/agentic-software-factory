# Desktop Control Room migration plan

[Proposed ADR 0009](adr/0009-desktop-first-control-room.md) covers personal,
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
  CLI environment probes to populate it.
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
   core revision and a fresh request ID through the preload review method.
   Preload fixes the action to `review`. The view supplies no issue body.
2. Main authenticates the sending document as below, validates the command
   and serializes it with reads and expiry. The owner checks time, replay
   and current state. It calls `controller.perform` with the revision, action
   and owner-measured elapsed time.
3. The owner projects a blocker, draft inspection or exact preview. Main
   checks the recipient is still current and returns a receipt and permitted
   detail to that caller alone. ExactReview shows the unchanged title, body,
   criteria and evidence. No approval handle or write operation is available.
4. Discard replies after replacement, expiry or intervening edits. On an
   uncertain response, read state and reconcile by receipt. Identical retries
   return only the receipt, conflicting reuse fails. Require a fresh explicit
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

## Work lifetime proposed for explicit approval

The [browser policy](control-room-session.md) retains terminal pairing,
revocation, ten-minute renewable idle access and the original one-hour cap.
Propose **no pairing or launcher access timers on desktop**. Access lasts for
the trusted document. This leaves an unlocked window usable for new samples.

Keep the independent five-minute limit from sample start on both surfaces.
Check elapsed time in the owner on a timer and before every read or command.
Hide private views on blur or suspend. Revalidate time, session and revision
before revealing again, discarding work if elapsed time cannot be established
after sleep. Activity, reload and Stay connected cannot extend a sample.

| Event                    | Proposed desktop result                                                                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cancel or expiry         | Clear editor and details, drop active work and retain only bounded metadata and receipts for this owner.                                                                    |
| Reload                   | Warn about loss before voluntary reload. Revoke the document, discard the owner and start empty.                                                                            |
| Window close or app quit | Warn if work is active where possible. On confirmed exit stop admission, invalidate pending replies, release timers and IPC handlers and quit on every OS, including macOS. |
| Renderer crash           | Revoke and discard immediately. Offer a fresh empty window or quit.                                                                                                         |
| Main crash or restart    | No recovery or replay. Launch empty and explain that samples are temporary.                                                                                                 |

These loss rules require review alongside the access change. No persistence,
background service or guarantee of memory erasure. Forced termination may
prevent warnings.

## First separately approvable issue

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
   documents, malformed and oversized requests, conflicting IDs, expired
   sessions and stale revisions. Assert no unauthorized state change or
   disclosure. Test inert hostile text, denied navigation and permissions,
   absent Node APIs and blocked network and file requests.
4. Test every lifetime row, including lost responses, sleep across expiry,
   close during a command and clean relaunch. Check for surviving processes
   and saved sample data. Run the repository gates and existing built browser
   suite including pairing and renewal. Verify standalone CLI operation.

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
