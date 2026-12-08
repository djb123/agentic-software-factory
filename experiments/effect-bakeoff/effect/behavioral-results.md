# Candidate B behavioral evidence

December 7, 2026; common scenarios and assertions unchanged.

- Initial checkpoint `3db3be75ed4d27edf69a4b821fcc38d077d6b36c`, original foundation
  `5ac0b5b9d8faa75dd42220e202c882c0d62e831e`: **56/61**, after the original local
  candidate corrections. The five failures and original diagnostic evidence remain
  in that checkpoint's candidate README.
- Controlled rerun at post-correction merge
  `41ac5e9443b8ac792fee2ef5c5aaa36313f72613`, before implementation changes:
  **61/61 passed** on corrected foundation
  `a02166352da036d1b0c9bf0f2d60e917b84d2dc0`.
- Final local candidate validation after private-test corrections: **61/61 passed**.
  All 16 mandatory IDs pass, including every listed variant. Source commit and
  final delivery head are recorded in the draft PR; no performance score is implied.

Reproduce: `npm test -- experiments/effect-bakeoff/effect/workflow.test.ts`.
The table reports the controlled rerun and final local runs separately.

|  ID | Exact shared case                                                                  | Controlled rerun | Final local |
| --: | ---------------------------------------------------------------------------------- | ---------------- | ----------- |
|   1 | successful end-to-end workflow                                                     | Pass             | Pass        |
|   2 | transient failure then retry                                                       | Pass             | Pass        |
|   3 | retry exhaustion                                                                   | Pass             | Pass        |
|   4 | permanent failure without retry                                                    | Pass             | Pass        |
|   5 | invalid structured response                                                        | Pass             | Pass        |
|   6 | agent execution timeout                                                            | Pass             | Pass        |
|   7 | cancellation before execution                                                      | Pass             | Pass        |
|   8 | cancellation during execution                                                      | Pass             | Pass        |
|   9 | review execution failure cancels sibling                                           | Pass             | Pass        |
|  10 | cleanup after success                                                              | Pass             | Pass        |
|  11 | cleanup after failure                                                              | Pass             | Pass        |
|  11 | cleanup after timeout                                                              | Pass             | Pass        |
|  11 | cleanup after cancellation                                                         | Pass             | Pass        |
|  12 | failed gate then successful revision                                               | Pass             | Pass        |
|  13 | revision limit escalates                                                           | Pass             | Pass        |
|  14 | known event and token metrics                                                      | Pass             | Pass        |
|  14 | unavailable token metrics remain unavailable                                       | Pass             | Pass        |
|  15 | cleanup failure after success                                                      | Pass             | Pass        |
|  15 | cleanup failure retains primary failure                                            | Pass             | Pass        |
|  16 | unexpected agent exception is actionable                                           | Pass             | Pass        |
|  16 | unexpected acquisition exception                                                   | Pass             | Pass        |
|  16 | unexpected cleanup exception                                                       | Pass             | Pass        |
|   4 | acquisition failure transfers no ownership                                         | Pass             | Pass        |
|  12 | ordinary blocking findings trigger revision                                        | Pass             | Pass        |
|   1 | minor findings permit human review                                                 | Pass             | Pass        |
|  15 | cleanup has independent bounded deadline                                           | Pass             | Pass        |
|   6 | overall deadline bounds revision work                                              | Pass             | Pass        |
|   4 | permanent failure cannot opt into retry                                            | Pass             | Pass        |
|   4 | transient code alone does not authorize retry                                      | Pass             | Pass        |
|   7 | invalid input fails before acquisition                                             | Pass             | Pass        |
|   8 | cancellation during backoff never starts retry                                     | Pass             | Pass        |
|   6 | response at exact operation deadline times out                                     | Pass             | Pass        |
|   8 | same-checkpoint human cancellation precedes timeout                                | Pass             | Pass        |
|  11 | later cancellation does not overwrite latched failure or cancel cleanup            | Pass             | Pass        |
|   2 | review retries while sibling remains useful                                        | Pass             | Pass        |
|   5 | invalid reviewer response cancels sibling                                          | Pass             | Pass        |
|   4 | quality gate execution failure is terminal                                         | Pass             | Pass        |
|   2 | acquisition transient failure then exact retry                                     | Pass             | Pass        |
|   3 | acquisition retry exhaustion                                                       | Pass             | Pass        |
|   6 | acquisition timeout at fifty milliseconds                                          | Pass             | Pass        |
|   6 | acquisition at exact deadline cannot progress and cleans any transferred ownership | Pass             | Pass        |
|   1 | acquisition one millisecond before deadline succeeds                               | Pass             | Pass        |
|   8 | cancellation during acquisition transfers no ownership                             | Pass             | Pass        |
|   8 | cancellation during acquisition backoff prevents retry                             | Pass             | Pass        |
|   2 | gate transient failure then exact retry                                            | Pass             | Pass        |
|   3 | gate retry exhaustion                                                              | Pass             | Pass        |
|   6 | gate timeout at fifty milliseconds                                                 | Pass             | Pass        |
|   6 | gate response at exact deadline times out                                          | Pass             | Pass        |
|   1 | gate one millisecond before deadline succeeds                                      | Pass             | Pass        |
|   8 | cancellation during gate execution                                                 | Pass             | Pass        |
|   8 | cancellation during gate backoff prevents retry                                    | Pass             | Pass        |
|  16 | unexpected gate exception is actionable                                            | Pass             | Pass        |
|  12 | gate retry counters reset independently for each revision                          | Pass             | Pass        |
|   6 | builder operation deadline is enforced                                             | Pass             | Pass        |
|   6 | code review timeout cancels its running sibling                                    | Pass             | Pass        |
|   6 | QA operation deadline is enforced after its sibling completes                      | Pass             | Pass        |
|   3 | review task exhaustion cancels its sibling after exact bounded retries             | Pass             | Pass        |
|   2 | QA task can retry while code review remains useful                                 | Pass             | Pass        |
|   6 | agent timeout uses the retried attempt deadline                                    | Pass             | Pass        |
|   6 | acquisition timeout uses the retried attempt deadline                              | Pass             | Pass        |
|   6 | gate timeout uses the retried attempt deadline                                     | Pass             | Pass        |
