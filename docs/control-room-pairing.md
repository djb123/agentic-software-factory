# Control Room pairing and session design evaluation

[Issue #58](https://github.com/djb123/agentic-software-factory/issues/58) · Proposal only.
[ADR 0007](adr/0007-local-control-room-boundary.md), the [design](local-control-room.md)
and [threat model](local-control-room-threat-model.md) remain in force.

**Keep automatic opening, not automatic access.** Make one deliberate paste
and confirmation easy, then avoid asking again during normal work. Show
what will expire before offering ways to extend it. Pairing proves local
possession, not identity, approval or authority to publish, run agents or merge.

## Can we skip the paste?

The [macOS helper](../src/control-room/open-browser.ts) gets no authenticated
document handle back from `/usr/bin/open`. The [HTTP gate](../src/control-room/http.ts)
checks numeric loopback peer and exact Host, requires exact Origin and JSON for
pairing and a bearer for state. These constrain websites, not local clients
that can mimic headers. Neither port knowledge, foreground claims, first
connection nor opener success distinguishes the intended tab.

- **Automatic handoff:** A trusted, pre-enrolled browser bridge could in
  principle open the selected profile and deliver a single-use launch
  challenge privately to one pinned top-level document. Require authenticated
  launcher and bridge identities, proof bound to that document and launch,
  atomic consumption, and cancellation on navigation, mismatch or timeout.
  Other tabs cannot claim a public challenge. A missing bridge/opener or
  ambiguous profile must cancel pending grants and fall back to manual.
  No such channel exists here. Installation, profile enrollment and a
  privileged component able to leak or misdirect authority cost more than
  they save for occasional use. Defer; never substitute a shared cookie.
- **One-time link:** A path travels in the request target and can enter
  access logs; a query does too and is easily copied with the address.
  A fragment avoids HTTP transmission but remains visible to page scripts.
  All three expose the full URL to launch arguments, history and sharing.
  Scrubbing after load is too late. The wrong profile or a competing holder
  can redeem first; one-use stops replay, not theft before use. No opener
  means manually moving a secret link. Reject all three; open only the plain
  address, including on fallback.
- **Terminal confirmation:** Let the chosen tab request pairing and display
  a short comparison phrase. Approve only that exact pending request by
  matching it in the private terminal, never “approve latest” or blind Enter.
  Bind collection to a separate high-entropy document-memory proof, not
  the phrase. Bound requests and guesses, expire quickly, reject collisions,
  consume once and invalidate competitors on success, reissue or stop.
  A manually opened tab works too; cancel a wrong profile or mismatch.
  This avoids clipboard secrets but adds a return trip, pending-request
  abuse and mistaken matches under pressure. Defer pending evidence that
  paste is a barrier. A short numeric bearer alone sacrifices guess resistance.
- **Manual (preferred):** Keep the [existing code](../src/control-room/pairing.ts):
  128 random bits, four groups of eight hex digits, two minutes or five
  well-formed misses, single atomic redemption for a distinct 256-bit bearer.
  Only one document is authorized per launch at a time. Keep server digests
  only on the server. Keep the raw bearer only in active document memory,
  sent in the Authorization header
  to that origin without cookies or redirects. No persistence or tab transfer.
  A copied code can still be stolen and raced. Never auto-copy, read the
  clipboard, auto-submit or log secrets. Terminal scrollback, clipboard
  history, compromised scripts/extensions and local observers remain risks;
  a stolen bearer can be reused until revoked.

For any future combination, cancel pending automatic grants before manual
fallback. Atomically invalidate all outstanding grants across methods on
redemption, reissue, launch expiry or stop. Late replies cannot replace a winner.

## Proposed walk-through

1. Run `factory ui` in a private foreground terminal. After built-shell
   readiness, show the plain address and code on separate lines, with
   instructions before opening the default browser. If nothing opens,
   the helper times out (three seconds), or the profile is wrong, open the
   printed address in the intended profile. Check the exact address and
   profile before entering anything; other tabs see only the public shell.
2. Keep the [shell's](../control-room/routes/+page.svelte) single masked,
   labelled field, optional **Show code** and **Pair this browser** button.
   Explain format, lifetime and replacement beside the field. Allow keyboard
   typing or user-initiated paste, Enter to submit and a normal Tab order.
   Make terminal selection easy; consider accepting ungrouped input by
   inserting separators locally only for exactly 32 hex digits. Clear and
   remask on submission. Announce “Browser paired” and focus the section
   heading only after authenticated state succeeds.
3. Wrong, spent, exhausted or expired: announce “That code didn’t work.
   Type pair and press Enter in the launching terminal for a new code.”
   Return focus to the field. If the reply was lost, say “Pairing not
   confirmed” and request a replacement, never retry silently. Warn **before**
   `pair` that it immediately invalidates the old code and paired tab, even
   before replacement succeeds. Use it immediately after suspected disclosure
   or pairing the wrong profile; stop if the host is untrusted.
4. Section buttons change views in the same document. On blur or hiding,
   conceal private content and block actions. On visible focus, show
   “Checking pairing” until authenticated state succeeds; restore the section
   and prior control unless focus moved. In future Discovery, keep unsent
   input concealed in document memory during checks and temporary outages.
   Restore text and caret only for the same pairing, fixture, step and revision;
   otherwise discard and explain the loss. On connection failure show “Launcher
   unreachable — check terminal” and **Retry connection** (read only).
   A state 401 means “Pairing no longer valid”; clear bearer, private state
   and drafts, ignore late replies and focus the pairing heading. Already
   displayed information cannot be recalled. Other errors keep details hidden
   without implying revocation.
5. Reload, replacement tab or history restoration starts unpaired; forget on
   departure. Closing a tab does not stop the process or guarantee revocation.
   Reissue and pair again. Future Discovery can recover only unexpired
   server state, not unsent edits; reopen exact review and reconcile uncertain
   actions without resubmission. Ctrl+C, shutdown or launch expiry revokes
   immediately and discards launch state. Local timeout clears the tab like
   a 401, but say “This pairing expired”, not “Launcher stopped”: another
   tab may have paired later. Check the terminal; request a new code if
   still running, otherwise rerun `factory ui` and use the new address.

## Time is a separate decision

**Status and warning — recommend first.** Slice 1 has no commands or demo.
Only the pair reply carries remaining time; the shell schedules local clearing,
not an advance warning. Show persistent text across sections, e.g. “Paired ·
idle timeout in about 8 min · demo ends in 3 min”. Omit absent clocks and
name the earliest constraint. Browsing does not extend access. Use server monotonic remaining times via
protected responses, not a public endpoint. Treat client estimates as advisory;
recheck on return, never extend from reads, reject at server admission and
clear on expiry even if a warning was missed.

Warn inline at two minutes remaining and once more at 30 seconds (on late
entry announce only the current urgency). Use visible text and a polite
status region, not color, ticking speech or a modal. Never steal editing
focus. Say what will be lost and what works now: “Demo ends in 2 minutes.
Unsent edits will be lost. Session time won’t extend this demo.” On demo
expiry clear its drafts, show the stopped outcome and offer a new sample
if still paired. For idle, explain “Re-pair before timeout to stay connected;
unsent edits will be lost.” For absolute expiry, “Launch ending — restart
required; re-pairing won’t help.” Combine ties, launch loss first. Update
locally without polling; announce each threshold once per deadline.

**Renewal — defer.** Today idle runs ten minutes from readiness or successful
pairing; the accepted design also resets it on a newly accepted explicit
command, not typing, reading, polling, failures, duplicates or code issuance.
The launch ends after 60 minutes regardless. Re-pairing costs a context
switch but retains terminal proof. Prefer this over a terminal-only extension
that would keep a potentially stolen bearer valid. A future **Extend idle time** button
could instead submit an explicit authenticated, exact-origin JSON command,
serialized and versioned with duplicate protection. Recheck current bearer
and deadlines at admission; reset idle to ten minutes at most, capped by
the original absolute end. Confirm the server result, reconcile lost replies
by reading state, never revive expired access or extend a demo. Explain
when the cap prevents extension. Easier than re-pairing, but a stolen bearer
could also prolong access. No silent heartbeat or automatic renewal.

**Duration — keep current limits pending evidence.** The independent five
minutes from fixture start can interrupt a user comparing options or reading
exact text even while actively answering. Idle renewal cannot fix that.
First compare five versus 15 minutes for a bounded Discovery fixture with
the same ten-minute idle and 60-minute ceiling. A long pause could then hit
idle first; test explicit extension separately before considering a longer
idle window. Longer limits reduce restarts but leave unattended access and
sensitive text available longer. Prefer the shortest window supporting
unhurried completion, including assistive technology; never rush approval.
Fifteen minutes matches the [core ceiling](discovery-core.md#limits-and-trust),
not a measured need. Defer the [earlier proposals](control-room-slice-1.md#timeout-and-session-status-proposals)
for 30 minutes idle (triple the unattended window) or four hours absolute
(four times the listener lifetime); neither helps a five-minute demo.
The [reported app switch](control-room-slice-1.md#pairing-follow-up-during-human-ux-acceptance)
was not reproduced; code expiry does not end an established pairing.

## Separate work and evidence required

Before separate approved implementation issues, obtain independent UX,
architecture and security review and explicit maintainer approval of design
deltas. No ADR change for retaining manual proof.

1. Pairing guidance and input ergonomics: update launch and recovery copy in
   the design; keep the wire format and server budget unchanged.
2. Status and warnings: specify authenticated timing fields, focus and expiry
   states in the design and review timing disclosure in the threat model.
3. Evaluate longer fixture limits across shared core, CLI and browser;
   separately decide renewal, replay rules and idle policy. Update design,
   caller limits and threat model before either change. A changed trust or
   lifetime decision needs a linked successor to ADR 0007, not a silent edit.
   Any bridge or terminal challenge needs its own protocol and threat review.

**Security tests (future built app):** race tabs and local clients, including
forged browser headers without proof; reject alternate Host/Origin, cross-site
POSTs and unauthorized reads. Check one winner, replay, fifth miss, exact
deadlines, reissue during reads, stale replies, history restore and shutdown.
Race any future handoff against manual fallback; delayed grants must fail.
Inspect sanitized launch, network, storage and logging evidence for leaks.
Use controlled clocks to show reads never renew and any future extension loses
to revocation and absolute expiry. Verify no duplicate mutation on reply loss.

**Human acceptance (not observed):** On macOS, compare baseline and proposed
flows without coaching, keyboard-only and with VoiceOver. Include wrong
profile, no opener, manual typing, expired code, interrupted pairing, app
switch, offline retry, replacement and stop. Ask which tab has access and
what expires next. During long Discovery, pause mid-answer and review;
check warning speech once per threshold, caret and next keystroke after retry, recovery
and accurate understanding of lost work. Record versions, completion time,
errors, restarts and interventions without secrets. Require safe unaided
recovery, no mistaken grants or repeated actions and fewer interruptions
without rushed decisions. Keep visual UI review separate.
