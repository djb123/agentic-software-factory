# Control Room Slice 1: launch and verification

[Issue #56](https://github.com/djb123/agentic-software-factory/issues/56) implements
the first slice of [ADR 0007](adr/0007-local-control-room-boundary.md), the
[specification](local-control-room.md), and the [threat model](local-control-room-threat-model.md).
The [CLI guide](factory-cli.md#open-the-local-control-room) explains how to
build, launch, pair, re-pair and stop.

## Runtime decisions

- The CLI owns the only listener and the controlling terminal. The browser
  helper receives only the ready plain URL. The launcher uses a closed asset
  list generated from the built client and verifies a sealed copy of the
  adapter and its output before binding. It requests the prerendered shell
  over the bound socket, then checks its actual bytes before issuing a code.
- The outer Node gate owns raw HTTP admission, security headers, limits and
  the two JSON routes. The adapter receives only admitted static requests,
  with a pinned origin and zero request-body budget. The CSP hashes the
  prerendered hydration bootstrap without accepting arbitrary inline code.
  A build transform moves Kit 3.5.3’s live-region positioning to the local
  stylesheet; the browser test checks for CSP violations. Dev and preview
  do not mount the pairing or state handlers.
- A successful pairing rotates authority to a random bearer; both server-side
  credentials are stored as digests. The Svelte client holds the bearer in
  document memory and checks it with an authenticated read before showing
  private views on return to the tab. There is no commands route, persistence,
  or private server-to-browser framework data. Local pairing is not identity,
  provider authorization, or protection against a compromised local process.

## Dependencies and notices

The locked toolchain adds SvelteKit 3.5.3, Svelte 5.61.1, the Node adapter
6.0.7, Vite 8.4.4 and its Svelte plugin 7.3.3 for the production build.
Svelte Check 4.8.1, the Svelte ESLint plugin 3.24.1 and Prettier plugin
4.2.0 check the app without weakening the existing TypeScript gates.
Those direct additions use MIT licenses; Playwright Core 1.66.0 is
Apache-2.0 and only drives an explicitly installed test browser.
Transitive versions, registry integrity and package license metadata are
in the [lockfile](../package-lock.json). The normal build uses locked packages;
the launch neither needs nor installs a browser test runtime.

The build imports only the minified CSS from pinned `simar-ui@1.2.1`
([provenance and notices](../control-room/vendor/simar-ui/README.md)).
Registry advisory review found
one low-severity advisory ([GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w))
for the existing ESLint/TypeScript-ESLint development dependency
`minimatch@11.0.9`. It was already in the base lockfile and is outside this
slice. No Simar JavaScript or other upstream assets are bundled.

## Verification commands

```sh
npm ci
npm run check
git diff --check

# Optional production browser acceptance (not needed to run the CLI):
export PLAYWRIGHT_BROWSERS_PATH="$PWD/.cache/control-room-browsers"
npm exec -- playwright-core install chromium --only-shell
npm run test:control-room:browser
```

The automated PTY suite uses Python 3's standard-library PTY support on POSIX
and replaces only the external browser handoff. No host or port override,
test endpoint, or credential bypass is built into the launcher. Browser
screenshots, when requested by the test, contain only the blank pairing screen
and paired readiness (no code or bearer) and stay in the ignored cache.

## Review boundaries

Keep the PR in draft for independent engineering, security and visual UI
review, a human UX pass in the maintainer's macOS terminal and supported
browser, and explicit human merge approval. Automated browser focus and
layout checks are not a screen-reader or human usability review. No Linux or
Windows desktop certification is claimed.

## Local evidence

Tested on macOS 15.8.1 (Intel), Node 24.24.0, npm 11.21.3 and Playwright
Chromium Headless Shell 160.0.8195.19 with Node adapter 6.0.7. Locked
installation and the full `npm run check` passed (848 tests passed; two
existing performance tests were skipped). The separate production browser
test passed. It checked hydration, keyboard skip and reveal, focus on
navigation, 320 px reflow, origin-only resources and CSP, no private state
before pairing, failed-closed offline recovery, reissue with a delayed old
reply, reload and back navigation, and continued launch after tab close.

The foreground harness exercised the compiled CLI and real loopback server,
with desktop handoff replaced only in the test process. A separate test
covered the macOS opener command, environment, error and timeout. The harness
also exercised missing/stale builds, injected bind failure, headers/routes
and body rejection, expiry/attempt boundaries, bearer replay/revocation,
connection limits, partial-body deadlines, terminal and signal shutdown,
and restart. Redacted excerpt of the launch and pairing sequence:

```text
Factory Control Room: http://127.0.0.1:<selected-port>
If your browser does not open, open that address manually.
Type pair then Enter for a fresh code. Ctrl+C stops the Control Room.
Pairing code: [redacted]
Browser: Control Room — Local simulation; No sample running.
Terminal: pair [Enter] → replacement code [redacted]
Old browser: Pairing ended. Type pair in your terminal for a new code.
Terminal: Ctrl+C → exit 130; subsequent loopback connection refused.
```

The browser above used an isolated automated profile, not a maintainer's
normal browser, and the desktop opener was not certified against a real
desktop session. The separate independent engineering, security and UI reviews
and the human macOS/assistive-technology UX pass remain outstanding.

## Pairing follow-up during human UX acceptance

The reported two-minute re-pair after switching apps is not explained by the
code timer. Successful pairing consumes the initial code and cancels its
terminal display timer. Blur and hidden visibility conceal private content
without forgetting the bearer; focus or visible visibility rechecks it.
In-document section navigation neither re-pairs nor extends the deadline.
Reload, tab discard followed by reload, and back/forward restoration do
intentionally require a new pairing. The automated screenshots captured the
app page, not the native macOS screenshot overlay or a real user desktop.

On the original PR head, a 122-second macOS Chromium run used four
blur/hidden/focus/visible cycles and captured the app view after each.
All five authenticated state reads succeeded and Discovery stayed selected.
That reproduces the browser event sequence, not the maintainer's exact
browser or OS workflow; the reported re-pair was not reproduced.

The launch expires ten minutes after readiness, successful pairing or accepted
activity, whichever is latest, and never later than 60 minutes after readiness.
There are no qualifying browser commands in Slice 1. Reads, app switching
and code reissue alone do not renew it. The server still makes all
authorization decisions. The browser now uses the earliest bound from pairing and
authenticated state timing to clear local state at the known deadline, without saving the bearer or
adding polling. It distinguishes a rejected bearer (a new terminal code can
replace it), a failed recheck (retry with details still hidden), and an expired
browser pairing (request a fresh code if the launcher is still running).
An unreachable server before the known deadline does not prove revocation or
expiry. An expired browser pairing does not prove the launcher stopped:
another browser may have paired later in the same launch.

### Session and VoiceOver acceptance (#68)

In a private foreground macOS Terminal with Node 24 and npm 11:

```sh
npm ci
npm run build
node dist/cli/main.js ui
```

1. Enable VoiceOver (Command-F5), check the address and pair. Find Session
   deadlines by region. Confirm idle leads, the original hour remains visible
   and no sample clock appears. Passing code expiry must not disconnect you.
2. Leave focus on a navigation button. At about eight minutes and nine minutes
   thirty seconds after pairing, check for one polite warning each, no ticking
   speech or focus jump. Change sections; check for no repeats.
3. On a fresh pairing, switch apps before the first warning and return during
   the last 30 seconds. Verify concealment, then only current urgency. Let
   access expire; check pairing focus and terminal restart guidance.
4. On another launch, type `pair` then Enter in Terminal; verify the old tab
   rejects access on return. Pair with the fresh code, stop with Ctrl+C,
   return to the browser and check that a failed recheck
   offers retry and restart at the new address, not a revocation claim.

Synthetic clock tests cover sample order and ties. #65 still needs real fixture
start/end, verified terminal outcome, sample action blocking, inline editor
warnings, draft discard and same-revision text, selection and caret recovery.
The duration trial remains separate.

### Manual accessibility checklist (#69)

Use the foreground launch above. Exercise these checks with keyboard only and
again with VoiceOver. These are manual checks, not completed acceptance.

- [ ] At narrow width, 200% zoom and increased contrast, locate Stay connected
      in Session deadlines from every section. Check focus outline and wrapping.
- [ ] Read silently through the two-minute warning. Expect one polite warning,
      no ticking speech or focus jump. Tab to Stay connected and press Enter.
      If Tab already reset idle, confirm “Already extended” without losing focus.
- [ ] Activate while pending and during cooldown. Check visible feedback and
      a concise spoken result without duplicate sends. Scroll after a minute:
      the estimate changes quietly. Switch apps and verify before resuming.
- [ ] Check a lost response: only a protected read can confirm new timing.
      Verify retry guidance on outage, focus recovery and no automatic resend.
- [ ] Near the original hour, confirm the limit takes precedence, cannot be
      extended and provides restart guidance. Reissue in Terminal on a separate
      run and verify the old tab cannot renew.

Independent agent reviews (working diff from 85a454d): security verified the
post-body gate, revocation and bounded timing after correcting fractional
clock rounding. UI and UX separately rechecked visible, expiring feedback
beside the button, stable help and preservation of newly exposed warnings.
These source reviews do not certify assistive technology output.

### Historical timeout and session-status proposals (before ADR 0008)

These are UX proposals, not changes to ADR 0007 or authorization.

| Idea                       | UX benefit and trade-off                                                                                                                                           | Recommendation                                                                                                                                                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 30-minute idle limit       | Reduces interruptions during read-only exploration and tasks such as documenting screenshots. It also leaves a stolen bearer usable for up to three times as long. | Evaluate separately with a read-only pilot if human testing shows the current limit routinely interrupts useful work. Do not carry over the same assumption to later write-capable slices.                                                                          |
| Four-hour absolute limit   | Avoids restarts in a long work session but allows a foreground listener and successively renewed bearer windows to span much more of the day.                      | Keep 60 minutes unless observed workflows need more. Do not raise the idle and absolute limits together without separate security review.                                                                                                                           |
| Visible session status     | Helps people distinguish paired, rechecking, and disconnected views and explains when a session will end.                                                          | Show the server-derived deadline in the paired readiness view. Explain that browsing does not extend it; updates need no network polling.                                                                                                                           |
| Advance expiration warning | Gives the operator time to save notes or prepare to re-pair. A live ticking countdown can distract or overwhelm assistive technology.                              | Show a persistent warning a few minutes before expiry, announce it once without moving focus, and show the expired state immediately on return if the deadline has passed.                                                                                          |
| Explicit extension         | Helps with a known longer task but risks becoming a browser keepalive or silently extending authorization.                                                         | Keep it separate. Today a successful terminal re-pair starts a fresh idle window without moving the absolute cap. Consider a documented terminal-authorized renewal only; require a separate decision before adding an endpoint or extending the absolute deadline. |

## Independent review remediation

- **Runtime evidence:** On macOS 15.8.1, the isolated harness verified refusal
  on the host's non-loopback IPv4 address at the owned listener's port.
  It closed a real PTY master to observe hangup, and separately killed a
  disposable launcher to verify listener release and fresh authority on
  restart. It also observed the actual exit of a disposable stalled process
  used in place of the desktop opener. This does not certify the behavior of
  the OS browser launcher, a normal Terminal session, or other platforms.
- **Foreground and cleanup:** The CLI checks the process group against its
  controlling terminal's foreground group using the absolute system
  `/bin/ps` before taking raw mode. The helper is scoped to the CLI's PID;
  missing or invalid results fail closed. A background job in a synthetic
  controlling PTY failed before issuing a URL; simulated mode-restoration
  failure still released the terminal stream, descriptor and listener.
- **Pairing and UI:** A locally expired pairing still offers a fresh-code
  form on the same origin, without inferring that the launcher stopped.
  Chromium checks cover a second tab pairing later, delayed initial pairing
  while hidden, foreground revalidation without stale success text,
  retry focus after code rejection, and system foreground/background
  colors on the primary button in forced-colors mode. Reissue and all
  server-side time limits are unchanged. Human desktop/browser and
  assistive-technology acceptance remain separate.

### Keyboard context during revalidation

Once paired, the public shell, navigation landmark and selected heading stay
mounted while the document hides private details. Switching sections at this
point changes only the heading; details return only after a successful
foreground read. A rejected or expired pairing still returns to the pairing
form. The readiness terms and values keep their native description list markup.

**Check again** keeps focus while pending or after another connection failure.
On success it returns focus to the current section heading only if focus was
still on the removed retry button. If the operator moved focus or chose another
section, the response does not move it again. The production Chromium test
exercises these transitions; native macOS VoiceOver acceptance remains a
human check.

## Manual pairing acceptance (#67)

The production Chromium harness on macOS exercised the blank gate at 320 × 720
with reduced motion, keyboard order, Show/Hide, local rejection (including a
synthetic multiline paste event), forced-color submit styling, Enter and button
submission. Uppercase ungrouped entry reached the real grouped-only endpoint;
while hidden there was no success announcement or protected read. Returning
showed success and focused the section heading. Dropping an accepted response
left the field focused with “Pairing not confirmed” and no replay. The opener
was substituted, not the launcher. No live codes or screenshots belong in Git.

Human macOS / VoiceOver checklist (not automated):

1. Start `factory ui` privately. Check address and code appear separately before
   opening. Try manual open in another profile; verify the exact address.
2. With VoiceOver and keyboard navigation on, Tab through the masked field,
   Show/Hide and Pair. Paste only the code with Command-V; expect no submission.
   Try a wrong code: hear one generic error and return to the cleared field.
3. Submit the current code with Enter. Hear success and the section heading;
   switch apps and return after two minutes, before idle expiry. Stay paired.
4. Type `pair` and Enter in the launcher. Check the old tab loses access on
   refocus and the fresh code works once. Listen for revocation, then leave the
   new pairing idle for 10 minutes and listen for expiry. Stop with Control-C
   if the launcher is still running.
