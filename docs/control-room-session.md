# Control Room: finishing an answer before time runs out

[Issue #64](https://github.com/djb123/agentic-software-factory/issues/64) · Design only.
Builds on the [#63 evaluation](control-room-pairing.md), not a new handoff study.
[ADR 0007](adr/0007-local-control-room-boundary.md) otherwise remains in force. Slice 1
has pairing but no demo or workflow commands. Examples below describe future work.

**Recommendation:** make pairing and warnings useful under today's rules first.
The maintainer accepted [active-use renewal](adr/0008-active-use-renewal.md)
and its bearer risk for local simulation only. Reassess before live integrations. Keep the sample at five minutes pending
a separate trial. An uninterrupted typing session is not a promise of autosave.

## Pair once

[Issue #67](https://github.com/djb123/agentic-software-factory/issues/67)
implements this section only. See [browser evidence and macOS checks](control-room-slice-1.md#manual-pairing-acceptance-67).

Keep the [manual walk-through](control-room-pairing.md#proposed-walk-through).
Print the plain address and selectable code on separate lines before opening.
If opening fails or the profile is wrong, manually open that address in the
intended profile. Verify the address. Beside one labelled, masked field say:
“Paste the terminal code, then choose Pair this browser. Single use, up to
2 minutes or 5 incorrect attempts. Keep the terminal open.” Allow Show/Hide,
Tab and Enter. Group exactly 32 hex digits locally into four groups of eight;
otherwise require the existing grouped format. Reject malformed input locally;
server still validates and counts every well-formed miss against the shared
budget. No clipboard access beyond user paste, auto-submit or secret echo.
Clear and remask on submit; disable duplicate sends. Confirm only after a
protected read; focus the section heading.

Code life starts at issue, bounded by launcher life; neither issuing nor
mistyping extends it. Show validity in the terminal, not a guessed countdown
from page load. No effect on paired access when two minutes pass. For rejection
return focus to the field with one generic error; for a lost redemption reply
say “Pairing not confirmed” and never replay. In both cases offer: “Replacement
disconnects the paired tab immediately and loses unsent edits. Type pair and
press Enter in the launching terminal for a fresh code.” Reissue revokes even
if replacement fails. Use after suspected disclosure, reload or tab replacement;
stop if untrusted. If stopped, rerun `factory ui` and use its new address.

## What ends next?

Keep a labelled session region mounted across sections, including review.
Example: **Sample ends first · 1 min 40 s. Unsent edits will be lost.**
“Idle: 8 min · Launch limit: 42 min. Continue this answer; more connection
time won't extend the sample.” Show all applicable estimates, not just a
single session clock. Use these rules, ordered by actual time, not rounded text:

- **Sample**: five minutes from fixture start, absent without an active demo.
  Finish the answer if ready; submission is not durable saving. Never rush
  approval. At expiry discard sample edits, disable sample actions and show
  the terminal outcome after verification; offer **Start new sample** if
  still authorized. Neither pairing nor renewal changes the core deadline.
- **Idle**: ten minutes from readiness, successful pairing or a newly accepted
  explicit workflow command in the original design. “Launcher will close;
  unsent work and launch state will be lost.” Today, re-pair before expiry
  (warn of draft loss first); never suggest a workflow mutation to buy time.
  Once renewal is implemented, offer **Stay connected** when it can help.
- **Launch limit**: 60 minutes from readiness. “Launcher will close and all
  launch state will be lost. Restart from the terminal afterward.” No extension.
  If idle and cap coincide, lead with the cap. For any launch/sample tie name
  both losses, give launch recovery first and never offer a new sample on a
  dead launch. Recompute after any change, including when renewal exposes a
  nearer sample end.

### Timing contract and speech

Add a versioned timing block to authenticated no-store state and successful
command responses (also renewal replies when implemented). Keep the pair reply's
conservative access bound until state arrives. Sample server monotonic time
once for separate idle, absolute and optional demo remaining milliseconds,
plus remaining cooldown when renewal is implemented, a launch-local idle
generation incremented on each reset and current
demo session ID. Report raw idle separately even when the cap wins. No public
status, wall timestamps or deadline IDs usable as authority.

Bind requests to the current document/pairing epoch; serialize refreshes,
discard superseded responses and reject regressing generations or versions.
Estimate each end from request **start** plus remaining time, subtract elapsed
locally and round down (“under 1 min”, not zero). Never lengthen an unchanged
deadline from another read. Recompute on resume; estimates can be early or
timers suspended. Only the server decides admission. No polling.

At ≤120 s and ≤30 s show inline text near the editor as well as persistent
status. Use one pre-mounted polite atomic status region for new warnings,
not the visual countdown. Example: “Sample ends in 30 seconds. Unsent edits
will be lost. Finish if ready.” No modal, sound, color-only cue, focus move,
editor remount or ticking speech. Keep actions keyboard and VoiceOver reachable.
Key spoken thresholds by pairing epoch, clock and generation (fixed cap,
idle generation, demo ID). For each still reachable deadline announce once
per crossing; suppress deadlines later than launch termination. Combine
simultaneous warnings in earliest-first order. On late entry or return speak
only current urgency, mark earlier thresholds consumed; at zero skip warnings
and handle expiry. Retain deduplication across navigation and refresh, retire
obsolete keys. Routine renewal updates text silently; explicitly requested
renewal gets a concise confirmed result including any earlier limit.

### Leaving and returning

On blur, hiding or uncertain connectivity conceal private views and disable
actions. On visible focus or **Retry connection**, verify via protected read
before reveal. Retain unsent text, selection range/direction and control in
document memory only. Restore exactly (including the next keystroke at the
caret) only for the same pairing, live session, fixture, step, revision and
editable stage; never override a new focus choice. Otherwise discard and
explain why. Reconcile uncertain commands via receipts, never resubmit;
reopen exact review after replacement. On outage say “Launcher unreachable;
check terminal”, not “revoked”. Keep local expiry guards running while hidden.
At estimated sample end freeze and conceal edits, verify by read and restore
only if still live under the same checks; discard on confirmed expiry. At estimated
access end or 401 forget bearer and all private state, invalidate pending
callbacks and focus pairing on return. Say “Pairing expired” or “Pairing no
longer valid”; check terminal before restarting. Forget on departure including
history restoration. Closing the tab does not revoke server access.

## Which activity should count?

1. **Original explicit commands only:** least additional authority and traffic,
   but writing for ten minutes can look idle. Reading, typing and reads do not
   renew. Re-pairing interrupts work and destroys local edits.
2. **Stay connected alone:** deliberate and usable while reading, but requires
   noticing a warning and leaving the task. A bearer can simulate the click.
3. **Accepted: meaningful interaction plus that button:** keep an engaged
   editor in place. In a visible, focused, verified document count user edits
   (including paste, dictation and composition), deliberate control activation,
   keyboard navigation and intentional wheel, touch or keyboard scrolling.
   Count equivalent assistive input through native edit, navigation or
   activation events; no pointer requirement. Exclude programmatic changes,
   passive movement, focus alone, layout scroll, polling, retries, failed or
   duplicate submissions and verification. A workflow command uses its own
   success rule, never a second signal for the same gesture. Silent reading
   and some VoiceOver navigation are undetectable: keep **Stay connected**
   persistently reachable near status and from the warning, without requiring
   a user to manufacture movement. Do not infer presence from visibility.

### Server admission, not a heartbeat

- On a qualifying interaction with ≤9 minutes idle remaining, send one
  immediate signal if none is pending and idle ends before the cap. Drop
  intervening events; no timer sends, trailing queue, hidden flush or resend.
  The button uses the same path and explains cooldown or cap when unavailable.
  After each confirmed reset, wait at least 60 seconds from reply receipt;
  for a state snapshot use its server-reported remaining cooldown from receipt.
  Honor longer server retry delays even across refresh. Drop input during
  cooldown; only a new interaction may send. This deliberately undercounts
  activity near the boundary. If navigating to the button already renewed,
  keep it focusable and report “Already extended” with confirmed remaining
  time on activation. While pending say “Checking connection”; never double-send.
- Dedicated `POST /api/v1/activity` under the same
  [request gate](local-control-room-threat-model.md#request-admission):
  numeric peer, exact Host and single exact Origin, Fetch Metadata rules,
  current Authorization bearer, strict JSON ≤1 KiB within five seconds.
  Only expected idle generation (nonnegative safe integer). No event type,
  content, coordinates, counts, client times, analytics or logging. Request
  cadence itself can reveal approximate activity.
- In the launch owner's single lane, after body completion recheck live
  ownership, stop flag, monotonic now strictly before both launch deadlines,
  generation equality and ≥60 seconds since last idle reset. Reject busy
  without queueing, stale as conflict and too early as rate-limited. Bound
  attempts too: per current bearer allow six authenticated activity attempts per
  rolling minute, reject excess before dispatch; retain existing socket
  limits. Clear the bucket on revocation. Return a bounded retry delay on
  throttling. No rejection renews. Atomically advance generation and set idle
  to now + ten minutes, effective end still min(idle, original cap). No-op
  if capped already. Return timing only. Merge by generation, never overwriting newer workflow
  state or skipping receipt reconciliation. No workflow version, display grant,
  receipt budget, demo or approval changes. Sample expiry still wins for
  sample operations; launcher renewal is independent.
- One concurrent signal wins; replay cannot reset twice. A command first
  invalidates stale activity; activity first does not invalidate a valid
  command. Serialize reissue, shutdown and expiry with both; invalidate old
  bearer and pending UI epoch, never undo an admitted synchronous result.
  On lost reply retain the old bound and read state, never infer success
  from input. A newer generation confirms current timing, not who extended.
  An unchanged generation does not prove failure: transit is not bounded by
  the body timeout. After read reconciliation and cooldown, a fresh gesture
  may compete on that generation; only one arrival can commit.
  Never accept a late reply after clearing. No revival, even at equality.
- This is possession, not presence. A stolen bearer or compromised script
  can read generations and keep an abandoned launch alive to the full hour,
  even under button-only policy. Rate limits bound work, not theft. Terminal
  reissue or stop cuts off future access, not previously viewed data.
  Acceptance of this exposure does not extend to live integrations.

## Independent duration trial (not run)

Counterbalance matched synthetic tasks at five and 15 minutes from sample
start on the same macOS/browser build, with identical warnings, ten-minute
idle, hour cap and accepted commands only. Fresh launch per run. Include
keyboard-only users and experienced VoiceOver users in both orders. Have
each compose a long answer within input limits, switch apps mid-selection,
return and type, read exact review at their own pace and explain the next
action without coaching. Include a controlled same-revision return and a
changed-revision negative case. Never solicit approval to beat a clock.

Record versions, order, elapsed time per stage, first binding limit, unassisted
completion, restarts, errors, interventions, perceived pressure, understanding
of loss and exact text/selection recovery pass/fail, not input or event traces.
Separate idle/cap interruptions from sample failures; repeat confounded pairs
rather than crediting renewal. Prefer five if both support unhurried completion.
Propose 15 only if repeated five-minute sample losses are eliminated in matched
runs, both access modes finish unaided without rushing, and there is no unsafe
restoration, mistaken action or comprehension regression. Mixed evidence or
idle-bound runs: keep five pending further study, test renewal separately.
Fifteen is the core ceiling, not evidence; longer retention needs separate
approval across core caller settings, CLI parity and browser threat limits.

## Independent read-only design reviews

- **Architecture:** separate timing from workflow ordering and guard against
  early sends from conservative estimates. Added generation-only timing merge
  and receipt-based cooldown. Delayed replies can still shorten usable time.
- **Security:** isolate throttling across re-pairing and do not assume a late
  request failed. Scoped the bucket to the bearer and specified same-generation
  races. Coarse cadence leakage and stolen-bearer extension remain.
- **UX:** navigation can renew before activation; local sample estimates can
  expire early. Added focus-stable confirmation and verification before sample
  discard. Test both with VoiceOver; silent reading still needs user action.

These are design findings, not visual UI review or human acceptance.

## Approval and verification

Separate issues: (1) pairing copy and local grouping (#67);
(2) authenticated status, warnings and recovery; (3) ADR 0008 implementation;
(4) trial and subsequent duration decision, not bundled with renewal. Before
implementation amend the [design](local-control-room.md) lifecycle, response
schema and owner ordering and the [threat model](local-control-room-threat-model.md)
for private timing disclosure, activity route, rate/state budgets, replay,
bearer exposure and any approved lifetime deltas. Preserve ADR 0007 history.

Future acceptance checks:

- Race valid codes, fifth miss, malformed paste, replacement and lost reply;
  verify one winner, terminal fallback and no secret leakage.
- Fake clocks just before, at and after each boundary; cross both warnings
  asleep, change sections, reorder replies and tie all clocks. Check speech
  counts, focus, selection and next character manually with VoiceOver.
- Exercise each input and exclusion, continuous editing past idle with no
  sample, background silence and silent reading. Inspect wire/storage/logs.
  Reject foreign origins, invalid bearer, extra fields, floods and slow bodies.
  Race replay, command, stop and reissue during admission and response loss;
  verify one reset per generation, unchanged workflow and immutable cap.
  Simulate stolen access through cap and prove revocation cuts it short.
