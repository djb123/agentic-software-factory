# Candidate B source accounting

Method: [measure.ts](measure.ts), nonblank physical lines v1; Node 24.22.1.
Counts include imports/comments/braces and exclude blank lines, generated files,
distributions, lockfiles and caches. All rows are tracked candidate-private files.
The content measured here is committed with the final candidate. Its immutable
SHA is recorded in the delivery PR; this document cannot contain its own hash.

| File                     | Classification                        | Nonblank lines |
| ------------------------ | ------------------------------------- | -------------: |
| `README.md`              | candidate documentation               |            208 |
| `behavioral-results.md`  | candidate documentation               |             78 |
| `benchmark.test.ts`      | candidate tests and measurement tools |             55 |
| `integration.test.ts`    | candidate tests and measurement tools |            419 |
| `measure.ts`             | candidate tests and measurement tools |             46 |
| `source-measurements.md` | candidate documentation               |             29 |
| `workflow.test.ts`       | candidate tests and measurement tools |              3 |
| `workflow.ts`            | candidate implementation              |            529 |

| Group                                 | Nonblank lines |
| ------------------------------------- | -------------: |
| candidate documentation               |            315 |
| candidate tests and measurement tools |            523 |
| candidate implementation              |            529 |
| shared implementation                 |            817 |
| shared tests                          |           3490 |

The common source/test manifest is enumerated in the script's JSON output from
`git ls-files` for `experiments/effect-bakeoff/shared` and
`experiments/effect-bakeoff/tests`. It is unchanged from approved corrected
foundation `a02166352da036d1b0c9bf0f2d60e917b84d2dc0` and is accounted separately.
Candidate configuration changes: zero. Additional packages/closure/lockfile
entries: zero. Source size alone does not establish quality or maintainability.
