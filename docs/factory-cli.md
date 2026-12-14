# Factory CLI: local simulation

Issue [#49](https://github.com/djb123/agentic-software-factory/issues/49) delivers
a **functional simulation CLI, not an operational agent factory**. It interviews
against built-in fixtures, generates a fixture draft, and exercises exact review
and synthetic publication. No access to GitHub, providers, repositories or
credentials is required or attempted.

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

## Interactive session

```sh
node dist/cli/main.js discover
node dist/cli/main.js refine 42
node dist/cli/main.js refine 42@r1
```

| Command                | Built-in source                                                   | First step                                             |
| ---------------------- | ----------------------------------------------------------------- | ------------------------------------------------------ |
| `factory discover`     | Incomplete new idea, `summary-export@v1`                          | Clarify who can export the project summary             |
| `factory refine 42`    | Incomplete synthetic issue at `r2`, with historical approved `r1` | Clarify the same choices; compare against the baseline |
| `factory refine 42@r1` | Exact complete approved synthetic revision `r1`                   | `review`, then `verify`; no question or write          |

These IDs are local fixture selectors, not GitHub issue numbers. The question
display includes its reason, evidence or assumptions, options with tradeoffs,
and a recommendation when the fixture has one. Use the question ID shown:

- `answer a-access members` chooses an option; `say c-empty Header row only`
  records free text. No suggested option is selected for you.
- `discuss a-access` reopens its explanation without recording a choice.
  `defer a-access Need a team decision` leaves a blocker; `revisit a-access` reopens
  the decision. If changing an answer invalidates other questions, resolve the
  prerequisites, then `refresh b-fields` or `refresh c-empty` when shown as
  needing reconsideration. A refresh does not restore an old answer.
- `draft` produces a fixture proposal. In a normal interview choose access
  and fields, then provide empty-project behavior and filename. Free text is
  inserted as literal fixture criterion text, not interpreted by a model.
  Incomplete drafts can be inspected with `review`, but not approved.
- `review` displays the exact issue title and body, status, decisions, scope
  and criteria changes, operation and source identity. For a candidate,
  `approve` records synthetic content approval, `authorize` records separate
  synthetic write authorization, and `publish` explicitly simulates the write
  and verifies exact read-back. Neither approval command writes. For the exact
  baseline, use `verify` instead: the existing approved revision is read back
  without new approval or a write.
- `status` shows current progress and blockers; `help` lists the controls.
  `cancel`, Ctrl+C, or EOF ends the interactive session. There is no resume.

Terminal output uses text labels rather than color, even on a color terminal.
In review text, actual controls are shown as visible codes (for example
`<U+202E>`); a literal `<` is doubled, so the literal text `<U+202E>` renders as
`<<U+202E>`. The display encoding does not change approved bytes or the exact
preview decoded from headless JSON. Controls are never emitted as terminal
commands. Nothing is animated or repainted.

## Headless replay

Add `--headless` to a discovery or refinement invocation and pipe or redirect
one UTF-8 JSON document to stdin. The interactive path requires a terminal on
both input and output; ordinary piped input is not treated as commands. This
example verifies the approved baseline:

```sh
node dist/cli/main.js refine 42@r1 --headless <<'JSON'
{
  "schemaVersion": 1,
  "events": [
    { "expectedRevision": 0, "elapsedMs": 0, "action": { "type": "review" } },
    { "expectedRevision": 0, "elapsedMs": 1, "action": { "type": "verify" } }
  ]
}
JSON
```

To replay the creation path, use `discover` with the following document.
Use exactly the same document with `refine 42` for an update instead:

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
business rules in either presentation. A separately approved local UI
shell/lifecycle/authorization design can reuse the same typed commands and
derived view for the minimal SvelteKit Control Room simulation. No UI scaffold,
repository setup, live provider, authentication, GitHub publication, planning,
or execution is implemented here.
