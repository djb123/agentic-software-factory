# Issue #52 — Terminal UX review

Captured from the compiled `factory` executable in a macOS pseudo-terminal
using Node v24.22.3. Input shown at the prompts was typed into the PTY; the
ideas, issue reference, and answers are fictional. Trailing prompt spaces were
trimmed. Demo transcripts use `NO_COLOR=1` to show the plain-text layout.

## Welcome and runtime diagnostics

Exit status: `0`.

```text
$ factory --help

       )    )              AGENTIC SOFTWARE FACTORY
      ||   ||              v0.1.0
   ___||___||___           SIMULATION MODE
  /____________/|
 |  []  []  [] | |         Ideas in.
 |  []  []  __ | /         Quality software out.
 |_________|__||/

SIMULATION ONLY - local fixtures; no provider, GitHub write, or execution.

Commands
  factory discover                Preview the first step for your own idea
  factory refine <issue>          Start from an existing issue (live access unavailable)
  factory demo                    Try a guided example
  factory doctor [--json]         Check local readiness
  factory --help | --version      Show help or version

For scripted examples, see docs/factory-cli.md.

```

```text
$ factory doctor
Factory 0.1.0 — Local readiness

Runtime
  Ready: Node 24.22.3 (24 LTS)
  Not checked: npm (11.x is required for setup)

Available locally
  Guided discovery and refinement examples, specification review,
  simulated publishing and verification, and scripted replay.
  Start with factory demo.

Not available
  Live idea analysis, issue lookup, publishing, or execution.
  The local UI is not implemented.
  Providers and GitHub were not contacted; credentials were not checked.
```

## Your own idea (preview only)

Exit status: `3`.

```text
$ factory discover
What would you like to build?
Live discovery is not enabled. This is an intake preview: your idea stays local and is not analyzed or saved.
Enter a short idea, or type cancel.
Idea>
Enter an idea to try the preview, or type cancel. No sample will be substituted.
Idea> Build a neighborhood tool library
Real discovery is not enabled yet. No questions or specification were generated. Nothing was saved or sent.
Try factory demo to see how discovery works with a sample.
```

## Your own issue (live lookup unavailable)

Exit status: `3`.

```text
$ factory refine owner/repo#123
Live issue access is not enabled. No issue was looked up or changed.
Try factory demo to refine a sample issue.
```

## New idea demo: from interview to simulated publication

Exit status: `0`.

```text
$ factory demo
DISCOVERY DEMO — Choose a local example

  1. New idea example
  2. Incomplete issue
  3. Approved baseline
  4. Exit

Choose> 1

Demo — New idea example

Make the project summary available as a downloadable CSV.
This sample stays local. Nothing here changes a real issue.

DISCOVERY DEMO                       Question 1 of 4
----------------------------------------------------

Who may export the project summary?

Access changes who can download project data.

[1] Owners only (recommended)
    Limits disclosure; members need to request a copy.
    Keep the existing access boundary.

[2] All project members
    Supports collaboration; more users can copy data.

[3] Provide my own answer

----------------------------------------------------
context · discuss · defer · revisit · help · cancel

Answer>
Nothing selected. Enter a choice or command; there is no default.
Answer> 3

Write your own answer.
back · return to choices     cancel · end the demo

Answer> back

DISCOVERY DEMO                       Question 1 of 4
----------------------------------------------------

Who may export the project summary?

Access changes who can download project data.

[1] Owners only (recommended)
    Limits disclosure; members need to request a copy.
    Keep the existing access boundary.

[2] All project members
    Supports collaboration; more users can copy data.

[3] Provide my own answer

----------------------------------------------------
context · discuss · defer · revisit · help · cancel

Answer> 1
Selected: Owners only

DISCOVERY DEMO                       Question 2 of 4
----------------------------------------------------

Which fields may the chosen audience see?

Export fields determine what users can recover.

[1] Summary fields (recommended)
    No member details; less useful for auditing.
    Stay inside the project summary.

[2] Provide my own answer

----------------------------------------------------
context · discuss · defer · revisit · help · cancel

Answer> 1
Selected: Summary fields

DISCOVERY DEMO                       Question 3 of 4
----------------------------------------------------

What should an empty export contain?

The selected fields determine the empty CSV shape.

Write your answer in your own words.

----------------------------------------------------
context · discuss · defer · revisit · help · cancel

Answer> Header row only
Selected: Header row only

DISCOVERY DEMO                       Question 4 of 4
----------------------------------------------------

Keep the existing CSV name?

Some projects identify the file by name.

Write your answer in your own words.

----------------------------------------------------
context · discuss · defer · revisit · help · cancel

Answer> summary.csv
Selected: summary.csv

All 4 required decisions answered. Type draft to prepare a sample specification.
Demo> draft

The specification is ready. Type review to read the exact proposed content.
Demo> review

EXACT SYNTHETIC REVIEW
Operation: Create a sample issue
Target and source: example/product | idea summary-export@v1
Blockers: none
Scope: 1 added, 0 changed, 0 removed, 0 unchanged
  Added: Export the summary using the selected CSV download behavior.
Acceptance criteria: 5 added, 0 changed, 0 removed, 0 unchanged
  Added: Downloading a summary returns CSV.
  Added: Who can download: Owners only
  Added: CSV for an empty project: Header row only
  Added: Fields included in a download: Summary fields
  Added: Downloaded filename: summary.csv
Decisions:
  Who may export the project summary? — Owners only
  Which fields may the chosen audience see? — Summary fields
  What should an empty export contain? — Header row only
  Keep the existing CSV name? — summary.csv

Exact issue content (controls appear as <U+...>; a literal < is doubled):
Title: Project export
Body:
{
  "outcome": "Download the project summary as CSV under the reviewed fixture decisions.",
  "scope": [
    {
      "id": "export",
      "statement": "Export the summary using the selected CSV download behavior."
    }
  ],
  "exclusions": [
    "Do not export attachments."
  ],
  "criteria": [
    {
      "id": "AC-1",
      "scopeId": "export",
      "requirementId": "format",
      "statement": "Downloading a summary returns CSV."
    },
    {
      "id": "AC-2",
      "scopeId": "export",
      "requirementId": "access",
      "statement": "Who can download: Owners only"
    },
    {
      "id": "AC-3",
      "scopeId": "export",
      "requirementId": "empty",
      "statement": "CSV for an empty project: Header row only"
    },
    {
      "id": "AC-4",
      "scopeId": "export",
      "requirementId": "fields",
      "statement": "Fields included in a download: Summary fields"
    },
    {
      "id": "AC-5",
      "scopeId": "export",
      "requirementId": "filename",
      "statement": "Downloaded filename: summary.csv"
    }
  ]
}

Next: type approve if this is the content you want. Approval alone does not write anything.
Type context to see the evidence and assumptions behind this review.
Demo> context
Evidence and assumptions for this specification
  Known: The summary already calculates project totals. (summary-fixture@v1)
  Assumption: Most summaries are small.
  From the request: The request suggests reusing the filename. (request@v1)
The specification and its approval status are unchanged.
Demo> approve
Content approved. Nothing was written.
Next: type authorize to separately allow the simulated write.
Demo> authorize
Simulated write authorized. Nothing was written.
Next: type publish to simulate publication and check what was written.
Demo> publish
Simulated publication completed and verified. No real issue was changed.
```

## Incomplete issue demo: help, discussion, and custom answers

Exit status: `130`.

```text
$ factory demo
DISCOVERY DEMO — Choose a local example

  1. New idea example
  2. Incomplete issue
  3. Approved baseline
  4. Exit

Choose> 2

Demo — Incomplete issue

Make the project summary available as a downloadable CSV.
This sample stays local. Nothing here changes a real issue.

DISCOVERY DEMO                       Question 1 of 4
----------------------------------------------------

Who may export the project summary?

Access changes who can download project data.

[1] Owners only (recommended)
    Limits disclosure; members need to request a copy.
    Keep the existing access boundary.

[2] All project members
    Supports collaboration; more users can copy data.

[3] Provide my own answer

----------------------------------------------------
context · discuss · defer · revisit · help · cancel

Answer> help

Understand the question:
  context    See the evidence and assumptions.
  discuss    Show the fixture explanation and choices (no AI discussion).

Manage your decisions:
  defer      Set the current question aside.
  revisit    Reopen an answered or deferred decision.
  refresh    Update a question affected by an earlier answer.

Other commands:
  status     Show technical details.
  cancel     End the demo.

At Answer>, enter a choice number or write your own answer.

help advanced  Show technical command syntax.

Answer> discuss

Discuss: Who may export the project summary?

Interactive AI discussion is not enabled in simulation mode.

Why: Access changes who can download project data.

  Known: The summary already calculates project totals.

  Assumption: Most summaries are small.

No decision was recorded.

DISCOVERY DEMO                       Question 1 of 4
----------------------------------------------------

Who may export the project summary?

Access changes who can download project data.

[1] Owners only (recommended)
    Limits disclosure; members need to request a copy.
    Keep the existing access boundary.

[2] All project members
    Supports collaboration; more users can copy data.

[3] Provide my own answer

----------------------------------------------------
context · discuss · defer · revisit · help · cancel

Answer> defer
Decision set aside. It isn't answered.

DISCOVERY DEMO                       Question 4 of 4
----------------------------------------------------

0 of 4 required decisions answered
A required decision is deferred. Type revisit to return to it.

Keep the existing CSV name?

Some projects identify the file by name.

Write your answer in your own words.

----------------------------------------------------
context · discuss · defer · revisit · help · cancel

Answer> revisit

Which decision would you like to revisit?

  [1] Who may export the project summary? (deferred)
Enter a number, or type back to return.

Decision> 1
Decision reopened. Choose a new answer when it comes up.

DISCOVERY DEMO                       Question 1 of 4
----------------------------------------------------

Who may export the project summary?

Access changes who can download project data.

[1] Owners only (recommended)
    Limits disclosure; members need to request a copy.
    Keep the existing access boundary.

[2] All project members
    Supports collaboration; more users can copy data.

[3] Provide my own answer

----------------------------------------------------
context · discuss · defer · revisit · help · cancel

Answer> 3

Write your own answer.
back · return to choices     cancel · end the demo

Answer> help

Custom answer help

Type your answer and press Enter to record it as text.
To answer with a reserved word, prefix it with text. For example: text cancel

  back      Return to the choices without recording an answer.
  cancel    End the demo without recording an answer.

Answer> Project leads with export access
Selected: Project leads with export access

DISCOVERY DEMO                       Question 2 of 4
----------------------------------------------------

Which fields may the chosen audience see?

Export fields determine what users can recover.

[1] Summary fields (recommended)
    No member details; less useful for auditing.
    Stay inside the project summary.

[2] Provide my own answer

----------------------------------------------------
context · discuss · defer · revisit · help · cancel

Answer> cancel
Cancelled simulation.
```

## Approved baseline demo: verify without writing

Exit status: `0`.

```text
$ factory demo
DISCOVERY DEMO — Choose a local example

  1. New idea example
  2. Incomplete issue
  3. Approved baseline
  4. Exit

Choose> 3

Demo — Approved baseline

Project owners can save a copy.
This sample stays local. Nothing here changes a real issue.

No interview needed. Type review to see the approved sample before verifying it (no write).
Demo> review

EXACT SYNTHETIC REVIEW
Operation: Verify the approved sample (no write)
Target and source: example/product | fixture issue 42@r1
Blockers: none
Scope: 0 added, 0 changed, 0 removed, 1 unchanged
Acceptance criteria: 0 added, 0 changed, 0 removed, 3 unchanged

Exact issue content (controls appear as <U+...>; a literal < is doubled):
Title: Project export
Body:
{
  "outcome": "Project owners can save a copy.",
  "scope": [
    {
      "id": "export",
      "statement": "Export the project summary."
    }
  ],
  "exclusions": [
    "Do not export attachments."
  ],
  "criteria": [
    {
      "id": "AC-1",
      "scopeId": "export",
      "requirementId": "format",
      "statement": "Downloading a summary returns CSV."
    },
    {
      "id": "AC-2",
      "scopeId": "export",
      "requirementId": "access",
      "statement": "Owners can download a summary."
    },
    {
      "id": "AC-3",
      "scopeId": "export",
      "requirementId": "empty",
      "statement": "An empty project exports a placeholder row."
    }
  ]
}

Next: type verify to check the existing approved sample. No write.
Type context to see the evidence and assumptions behind this review.
Demo> context
Evidence and assumptions for this specification
  Known: The summary already calculates project totals. (summary-fixture@v1)
  Assumption: Most summaries are small.
  From the request: The request suggests reusing the filename. (request@v1)
The specification and its approval status are unchanged.
Demo> verify
Approved sample verified. Nothing was written.
```
