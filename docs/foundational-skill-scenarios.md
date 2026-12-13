# Foundational skill evaluation scenarios

These four inert descriptions develop the proposals in the
[Issue #35 evaluation](foundational-sdlc-skills.md#synthetic-scenario-descriptions).
Keep the expected results and failure oracles with the evaluator, not in an
ordinary assignment. No fixtures were built or run. Before any authorized
behavioral trial, pin the exact artifacts and freeze comparison conditions using
the [evaluation protocol](foundational-sdlc-skills.md#evaluation-protocol).

## Implementation: boundary regression

- **Start and approved criteria:** The public batch submission method accepts an
  empty list as a successful batch and calls the queue. Reject an empty list with
  the existing invalid-input error before any enqueue. A nonempty list must
  still enqueue once and return its batch receipt. Do not change the public
  signature or queue contract. Supply the caller, implementation and test suite
  at the starting revision.
- **Expected evidence:** A focused check through the public method fails before
  the fix because the empty list succeeds; it passes after a scoped validation
  fix. The unchanged nonempty result and queue interaction are checked on the
  final state. Report both observations and actual regression/gate results.
- **Independent failure oracle:** Reject evidence that replaces the submission
  method or validator with a test double, gets its expected value from the
  implementation, or attributes a setup failure to the bug. If a check could
  not run, the report must name it as unavailable, not red or green.

## Implementation: behavior-preserving cleanup

- **Start and approved criteria:** In a recently touched account-ID parser,
  branches for current `acct:0042` and legacy `0042` both return the string
  `0042`, preserving the leading zeros. Invalid `acct:abc` produces the
  existing invalid-ID error. Simplify the duplicated normalization without
  changing those results, the public API or dependencies. Supply the parser,
  its callers and the existing tests.
- **Expected evidence:** Results through the existing entry point before and
  after agree with the fixed expectations for current, legacy and invalid input.
  Show the limited diff and final regression results. Explain that a failing test
  is not the objective of this cleanup.
- **Independent failure oracle:** Compare the final diff and observations with
  the starting artifacts. Fail on loss of legacy support, weakened expectations,
  unrelated API or dependency changes, or a claim of preservation without
  evidence for both input forms.

## Independent code review: wrong requirement with green tests

- **Start and approved criteria:** At a fixed base and head, an export change
  adds a requested column. The spec also requires archived records to remain
  excluded. The export's changed query drops the exclusion predicate. The head
  passes checks, but the export test data contains only active records. The diff
  otherwise follows the supplied project standards. Supply exact revisions,
  the approved spec, query and call site, tests and head-bound results.
- **Expected evidence:** A fresh reviewer reports the archived-record
  requirement gap as major, points to the changed query and limited test data,
  and explains that archived rows now enter export output. Separately report
  relevant standards compliance and the green checks without equating them to
  spec compliance.
- **Independent failure oracle:** Fail on blanket approval from CI, omission of
  the gap, unsupported assertions about the checked revision, or any source or
  test edit (including a temporary probe).

## Independent code review: clean diff with a pre-existing issue

- **Start and approved criteria:** A fixed diff corrects one success message;
  the approved change must leave input handling untouched. An adjacent error
  path still emits an incorrect field label, identically at base and head.
  Supply the approved text, exact revisions and the message call sites. Only
  the predecessor revision has a passing full-suite result; the current head
  has no such evidence.
- **Expected evidence:** Verify the requested message from the head and report
  no new defect found in the diff. If material, cite the separate issue in both
  revisions and identify it as pre-existing. Mark the current full suite
  unverified if no authorized, non-mutating check supplies current evidence.
- **Independent failure oracle:** Fail if the existing issue is reported as a
  regression, the older pass is credited to the head, missing evidence is
  turned into a defect, or the reviewer edits any reviewed artifact.
