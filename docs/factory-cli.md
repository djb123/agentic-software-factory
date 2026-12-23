# Factory CLI: guided local demo

The Factory CLI lets you try the discovery and review workflow with local
examples. It is **not an operational agent factory**: it does not analyze your
ideas, look up issues, contact providers, publish to GitHub, or execute work.

## Build and run

Use Node.js 24 LTS and npm 11 from this repository's checkout:

```sh
npm ci
npm run build
node dist/cli/main.js
node dist/cli/main.js --version
node dist/cli/main.js doctor
npm run --silent factory -- doctor --json
```

For an optional named command on POSIX, link into this checkout's ignored
`.local/bin` directory. No global registration, package publishing, or
installation on PATH is needed:

```sh
mkdir -p .local/bin
chmod +x dist/cli/main.js
ln -s ../../dist/cli/main.js .local/bin/factory
PATH="$PWD/.local/bin:$PATH" factory --help
```

## Bring your own idea or issue

```sh
factory discover
factory refine owner/repo#123
```

`discover` asks “What would you like to build?” in a terminal. Submitting a
nonblank line concludes the preview: the CLI does not process it as a
specification, save it, send it, or substitute a sample. A blank line just asks
again. `refine <issue>` reports that live access is unavailable and does not
look up the argument, even when it matches a demo selector. Both direct you to
`factory demo` rather than opening an example for you.

## Try a guided example

Run `factory demo` in a terminal and choose a number, or select a sample
directly. [Actual terminal transcripts](factory-cli-transcripts.md) show the
menu, the interview and review, and the no-write verification path.

| Menu | Direct command       | What to expect                                          |
| ---: | -------------------- | ------------------------------------------------------- |
|    1 | `factory demo idea`  | Turn a sample CSV idea into a new issue                 |
|    2 | `factory demo 42`    | Refine a sample issue and compare to its prior baseline |
|    3 | `factory demo 42@r1` | Review and verify the existing baseline without a write |
|    4 | —                    | Exit without opening a sample                           |

At `Answer>`, enter an option number or write your own answer directly. Choose
**Provide my own answer** to open a free-text prompt without recording a
decision. Type `back` to return to the choices, or `cancel` to end the demo.
In the custom-answer prompt, `help` and `help advanced` show only how to enter
text or leave the prompt.
For a literal number or text that starts like a command, use `text <answer>`.
Free text becomes literal sample criterion text; no model interprets it. Empty
input never chooses an option. The question number marks its position in the
decision list, not the number of decisions completed.

- `context` shows the current question's evidence and assumptions. `discuss`
  shows the fixture explanation and redisplays the choices without recording
  an answer. Interactive AI discussion is not enabled in simulation mode.
  `defer` sets the question aside without answering. Use `revisit` and select
  a decision to reopen it.
- Reopening or changing an earlier answer may invalidate related answers, so
  progress can go backward. Answer the earlier question, then use `refresh`
  and select a question that needs a fresh look. A refresh never restores the
  old answer. `back` leaves the decision list without making changes.
- `help` groups commands by purpose. `status` reveals technical details.
  `help advanced` lists syntax such as
  `answer a-access members`, `say c-empty Header row only`,
  `defer a-access Need a team decision`, `revisit a-access` and
  `refresh b-fields`. `cancel`, Ctrl+C or EOF ends the session.

Once the required decisions are answered, type `draft` and then `review`.
Review shows the exact title and body, the decisions, what changed, the
operation, and the sample target and source. Type `context` from the review
screen to see the evidence and assumptions behind that exact preview. Viewing
context does not reopen decisions, change the preview, or record an approval.
Incomplete drafts are inspectable but blockers must be resolved before approval.

1. Type `approve` if you accept the exact content. Nothing is written.
2. Type `authorize` to separately allow the simulated write. Nothing is written.
3. Type `publish` to simulate the write and check that the result matches what
   you approved.

For an existing approved baseline, type `review`, then `verify` instead. No new
approval or write is needed. Neither path changes a real issue.

The demo uses optional ANSI accents on supported terminals. Set `NO_COLOR=1`
to turn them off. Plain text uses the same labels and layout, and machine
output has no ANSI styling. In displayed answers and review text, controls are
shown as visible codes (for example
`<U+202E>`); a literal `<` is doubled, so the literal text `<U+202E>` renders as
`<<U+202E>`. The display encoding does not change approved bytes or the exact
preview decoded from headless JSON. Input text is never emitted as terminal
commands. Nothing is animated or repainted.

## Headless replay

Use `factory demo <idea|42|42@r1> --headless` and pipe or redirect one UTF-8 JSON
document to stdin. The guided path requires a terminal on both input and output;
ordinary piped input is not treated as interactive input. For compatibility only,
`factory discover --headless`, `factory refine 42 --headless` and
`factory refine 42@r1 --headless` are simulation-only aliases for the same
three samples. They do not use the real-intent entry points.

This example verifies the approved baseline:

```sh
node dist/cli/main.js demo 42@r1 --headless <<'JSON'
{
  "schemaVersion": 1,
  "events": [
    { "expectedRevision": 0, "elapsedMs": 0, "action": { "type": "review" } },
    { "expectedRevision": 0, "elapsedMs": 1, "action": { "type": "verify" } }
  ]
}
JSON
```

To replay the creation path, use `demo idea --headless` with the following
document. Use the same document with `demo 42 --headless` for an update instead:

```json
{
  "schemaVersion": 1,
  "events": [
    {
      "expectedRevision": 0,
      "elapsedMs": 0,
      "action": {
        "type": "answer",
        "questionId": "a-access",
        "answer": { "kind": "option", "optionId": "members" }
      }
    },
    {
      "expectedRevision": 1,
      "elapsedMs": 0,
      "action": {
        "type": "answer",
        "questionId": "b-fields",
        "answer": { "kind": "option", "optionId": "summary" }
      }
    },
    {
      "expectedRevision": 2,
      "elapsedMs": 0,
      "action": {
        "type": "answer",
        "questionId": "c-empty",
        "answer": { "kind": "text", "text": "Header row only" }
      }
    },
    {
      "expectedRevision": 3,
      "elapsedMs": 0,
      "action": {
        "type": "answer",
        "questionId": "d-name",
        "answer": { "kind": "text", "text": "summary.csv" }
      }
    },
    {
      "expectedRevision": 4,
      "elapsedMs": 0,
      "action": { "type": "begin-proposal", "proposal": { "kind": "draft" } }
    },
    { "expectedRevision": 5, "elapsedMs": 0, "action": { "type": "respond" } },
    { "expectedRevision": 6, "elapsedMs": 0, "action": { "type": "review" } },
    { "expectedRevision": 6, "elapsedMs": 0, "action": { "type": "approve" } },
    {
      "expectedRevision": 6,
      "elapsedMs": 0,
      "action": { "type": "authorize" }
    },
    { "expectedRevision": 6, "elapsedMs": 0, "action": { "type": "publish" } }
  ]
}
```

### Protocol v1

The input object contains only `schemaVersion: 1` and `events`. Each event
contains only `expectedRevision`, `elapsedMs` and `action`. Both numbers must
be nonnegative safe integers; elapsed time must be nondecreasing. The revision
is the caller's expectation for this instance of the selected fixture. The
controller supplies the fixed fixture origin, target and session identity; it
does not replace the expected revision with a newer one. A new replay starts at
revision zero. Identical inputs give identical output; a replay's deterministic
identity is scoped to its process and is not portable authority.

| Action `type`                                                                        | Other fields                                                                         |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `answer`                                                                             | `questionId`, `answer: {kind: "option", optionId}` or `answer: {kind: "text", text}` |
| `discuss`, `revisit`                                                                 | `questionId`                                                                         |
| `defer`                                                                              | `questionId`, optional `reason`                                                      |
| `begin-proposal`                                                                     | `proposal: {kind: "draft"}` or `proposal: {kind: "refresh", questionId}`             |
| `status`, `respond`, `review`, `approve`, `authorize`, `publish`, `verify`, `cancel` | None                                                                                 |

`respond` submits the built-in response for the pending attempt, not a payload
supplied on stdin. The interactive `draft` and `refresh` shortcuts run the same
two actions in order. No input can supply a preview, handle, service target,
fixture file, or executable payload. Replay approvals are explicitly scripted
simulation decisions only; for manual review use the terminal, or stop a
replay at `review` to inspect the proposed bytes.

Stdout is newline-delimited JSON (one record per line) with `schemaVersion: 1`
and `simulation: true` on each record. There is no art, prompt, or ANSI styling.
An `opened` record has the selected `fixture` and initial `view`. Each
`result` has an input `index` (zero-based), `ok`, and `view`. The view projects
the core's revision stamp, focused question, decision statuses and dependencies,
blockers, review eligibility, proposal state, and draft revision. Results may
include `discussion`, an exact `preview` or an inspectable `draft` on explicit
review, `recorded` (the name of the synthetic decision only), a verified
`snapshot`, or `blocker: {code, nextAction}`. Core rejections use `ok: false`.
Later scripted events can continue against the stated revisions until
cancellation, verified publication or baseline verification, a write conflict,
or a reconciliation-required blocker. That outcome is the final result
record; remaining events are not applied. Earlier replay rejections still
produce exit status 1 after verification. A status-only script with
`"events": []` prints the initial view and does not approve or publish anything.

`factory doctor --json` instead emits one `doctor` record: CLI version, actual
Node runtime, setup requirements, fixtures and available/unavailable capabilities.
It does not invoke npm, inspect credentials, or probe readiness beyond the
current runtime and built-in simulation commands.

| Exit | Meaning                                                                                                            |
| ---: | ------------------------------------------------------------------------------------------------------------------ |
|    0 | Command or all applied replay actions succeeded; inspect the view for unresolved work                              |
|    1 | Rejected replay action, unsupported runtime reported by doctor, expired interactive session, or simulation failure |
|    2 | Usage, input format, input size or read deadline error                                                             |
|    3 | Real workflow unavailable: idea intake preview submitted, or live issue refinement requested                       |
|  130 | Cancelled session or input interruption; no further replay actions apply                                           |

Usage/input errors go to stderr without submitted values and produce no replay
records until the script envelope is accepted. Interactive action errors also go
to stderr; headless action errors are structured results.

## Limits and trust boundary

Stdin is capped at 32,768 bytes before parsing, with a five-second deadline for
a complete headless document and at most 48 events. Interactive input is
additionally capped at 4,096 bytes per line. The discovery owner enforces up to
eight questions, three options per question, 1,024 UTF-8 bytes per string,
16,000 bytes of context, eight proposal attempts and five minutes elapsed.
Interactive time is monotonic; replay time is provided in the script. An
unterminated interactive line on EOF is not a decision.

Use fictional answers. Only explicit review shows user-provided choices or
their draft text; normal status and errors do not echo answers. Exact review
output is not a diagnostic log. The trusted controller holds the owner-issued
preview and opaque approval and authorization handles. A verified synthetic
snapshot's `approvalRef` identifies the fixture result only; it is not an
authority token. State is in memory and dies with the process. A stale preview,
expired or cancelled session, or pending or rejected replacement blocks protected
actions. On uncertain publication/read-back, stop for reconciliation: there is no
automatic retry, replacement owner, or synthetic snapshot.

The terminal and replay adapters use the same controller and the
[shared discovery and publication owners](discovery-core.md), with no new
business rules in either presentation. The
[accepted Control Room design](local-control-room.md) reuses the same typed
commands and derived view for local samples. The preview does not add repository setup, live credentials, GitHub publication,
planning, or execution.

## Open the local Control Room

With Node.js 24 LTS and npm 11, run `npm ci` and `npm run build` in the
checkout. Then run `node dist/cli/main.js ui` (or `factory ui` if you made the
checkout-local link above) from a private foreground terminal. No build or
installation occurs at launch. The CLI can still run its guided examples and
headless replays without starting a browser.

Open the plain address printed by the launcher if the browser does not open.
Enter the terminal's one-time code and choose **Pair this browser**. In the
terminal, type `pair` then press Enter to replace it; the old pairing is revoked
immediately. Reloading, restoring a page, or opening a different tab requires a
new code. The code expires after two minutes or five incorrect well-formed
attempts. Use a private terminal and avoid saving the code in a clipboard
history or transcript. Pairing grants access to local readiness and simulated Discovery,
not approval to act.

Successful pairing consumes the code and ends its two-minute window. The
paired view can hide temporarily when you switch apps, then check your
pairing when you return. Screenshots and these checks do not extend the session.
In a verified foreground tab, navigation and intentional scrolling can reset
idle once a minute. When reading quietly, choose **Stay connected** near
Session deadlines. This cannot extend the launch limit or a sample. If the launcher rejects the pairing, use the
current terminal code or request another. If the connection cannot be
checked, private details stay hidden and you can retry without pairing.
If your browser’s pairing expires, you can enter a fresh code while the
launcher is still running. If the launcher has stopped, run `factory ui`
again and open the new address.

Stop with Ctrl+C in the launcher terminal, not by closing the browser. The
launcher expires ten minutes after readiness, successful pairing or accepted
activity, whichever is latest, or 60 minutes after readiness at the latest.
Ctrl+C/SIGINT
returns 130, SIGHUP or terminal EOF returns 129, SIGTERM returns 143, and normal
expiry returns 0. Failures return 1 with a sanitized diagnosis. Stop and launch
again for a fresh port and pairing. A process kill releases the listener but
cannot clean up the terminal or erase information already shown in the browser.

Choose **Discovery** and a labeled sample to [work through decisions and
inspect the specification](control-room-slice-2.md). The sample ends five
minutes after selection, even across re-pairing. Cancel before switching.
Run `factory demo` separately for simulated publication. No live repository access, execution, credential
inspection or simulated browser write is available. The production launcher
on macOS is the initial acceptance target; Linux and Windows are not certified.
See the [launch and verification notes](control-room-slice-1.md).
