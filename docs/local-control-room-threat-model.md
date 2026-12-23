# Phase 1 Control Room threat model

Accepted design for [Issue #54](https://github.com/djb123/agentic-software-factory/issues/54);
see [ADR 0007](adr/0007-local-control-room-boundary.md) and the
[implementation specification](local-control-room.md). This model protects a
short-lived synthetic session. It is not a security assessment of an existing
server, a live provider profile or a guarantee of host containment.

## Trust boundary and threats

The foreground CLI and the built listener/handler are trusted to start the
service, authorize a browser and own its fixture. The browser document is a
presentation client; a valid session permits it to ask for synthetic actions,
not to supply authority or prove which person is present. Browser input,
headers, other tabs/origins, display text and local clients are untrusted.

Protect pairing/session credentials, user text and exact review material,
decision integrity, the fixture's single write and availability of the
foreground CLI. No provider/GitHub credentials, arbitrary files, shell
commands, live targets or real publication permissions enter this design.

| Threat                                                                                 | Proposed control and remaining limitation                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hostile website sends commands or reads state (CSRF, fetch, forms, embeds, preflights) | Non-ambient bearer for every private route, exact Origin on every POST, JSON-only POST, no CORS grants, and no private data in pages/assets or unauthenticated errors. Use same-origin resource policy and anti-framing. Do not rely on browser private-network policies or Fetch Metadata alone.                                                                                                                         |
| Host/local port confusion, DNS rebinding or proxy authority spoofing                   | Numeric IPv4 loopback only; validate actual bound authority on every request before framework/asset handling. Reject aliases, different ports, duplicated or malformed authority, forwarded authority and unsupported request forms. The expected origin is derived from the bound listener, never the request.                                                                                                           |
| Local client forges browser-looking headers or tries codes                             | Headers constrain browsers, not arbitrary clients. An unpredictable, short-lived one-use code from the private terminal is required even for local clients; proof of possession is required after pairing. Limit guesses and connections; local denial of service remains possible.                                                                                                                                       |
| Stale screen, repeated or overlapping approval or publish, lost response               | Same-owner serialization, session/core revision and launcher version checks, exact-review binding, bounded receipts and one-shot writer; no retry after an uncertain write/read-back. A paired client that intentionally issues valid current synthetic intents can still operate its fixture.                                                                                                                            |
| Credential exposure and malicious content                                              | No URL secrets, access logs, third-party resources, browser storage, HTML rendering of input or service worker. Use CSP, no caching for sensitive data, plain rendered projections and separate server imports. XSS at the paired origin or a privileged browser extension/debugger could still act with the paired document's authority.                                                                                 |
| Host sharing, malicious same-user process or stolen credential                         | HTTP is local only and not encrypted. Someone who reads the terminal, clipboard, process/browser memory or loopback traffic may acquire authority. Ordinary local applications cannot be assumed untrusted-but-contained, and authenticated requests are not proof of human identity. Shared OS/browser accounts, malware, privileged host/network observers and user-installed proxies are outside the claimed boundary. |
| Local resource exhaustion or orphaned service                                          | Cap parsing, sockets, commands, guessing and lifetime; no detached server, worker or persistent state. A hostile local process may still deny service within or outside these limits. These application limits are not OS quotas.                                                                                                                                                                                         |

## Pairing and revocation

- Generate at least 128 bits of uniform CSPRNG entropy for a human-pasteable
  one-time code (e.g. grouped base32); generate a distinct 256-bit random
  session bearer only on successful redemption. Compare digests using
  constant-time comparison for equal-length buffers. Expire the code after
  2 minutes or 5 failed well-formed attempts, whichever comes first. The attempt
  budget and redemption are atomic; the terminal is the only way to issue a
  replacement. Pairing rejection must not distinguish wrong, consumed or
  expired codes in a way that reveals secrets.
- Display the code only on the private interactive terminal, never as a launch
  argument, shell command, environment value, access log, ordinary stdout/stderr
  stream, telemetry or disk file. The terminal display is an intentional
  disclosure to its operator: clear/overwrite the display when possible without
  claiming scrollback erasure. Allow paste by choice (clipboard histories are
  a residual risk); never populate or read the clipboard programmatically.
  The operator can reveal the field (screen exposure risk). Remask and clear
  on submission. Group exactly 32 hex digits locally; only the existing grouped
  proof crosses the wire. Local syntax checks are not enforcement. A lost
  redemption reply may leave a live bearer; never replay. Terminal replacement
  revokes the previous code and bearer before attempting fresh issuance.
- Submit the code once in the plain HTTP loopback POST body, clear the input,
  and return the opaque bearer once in the noncacheable JSON response. Retain a
  digest server-side; keep only the raw bearer in the active document's JS
  memory and send it only as an `Authorization: Bearer` header to the exact
  origin with credentials omitted and redirects disallowed. No cookies,
  URLs/fragments, history state, web storage, SSR payload, service worker or
  automatic token transfer. No raw code, bearer, auth header, body, review
  record, raw failure/stack, or provider/repository environment data in
  diagnostics. Sanitized stable codes, phase and bound port suffice.
- Terminal reissue, shutdown, bearer expiry or process exit invalidate the
  previous credential and issued display sequence immediately server-side.
  That stops further use; it does not erase information already delivered or
  rendered in an inactive tab. On focus or return to visibility, revalidate
  with the protected state query before revealing private views or allowing
  actions. On detected revocation or expiry, clear private UI state and the
  bearer and ignore late responses for it. A failed connection leaves views
  and actions unavailable, not presumed revoked. New document, reload or a
  restored back/forward document needs explicit terminal re-pairing; drop
  credentials and private projections on page departure and render restored
  documents unpaired. Do not rely on page events to revoke the server bearer;
  it expires or is revoked at the server. No cross-tab synchronization or
  storage; a second unpaired tab can read only the shell, never fixture state.
- The process expires after 10 minutes idle (from readiness, successful pairing,
  accepted activity or a newly accepted explicit command) or 60 minutes absolute. The paired
  bearer expires with that deadline; terminal code reissue, reading,
  duplication, polling and failed requests do not extend it. Independently
  apply the current five-minute demo lifetime from fixture start. Use
  monotonic server time, check at every admission and on bounded timers.
  Rejected/expired browser requests cannot mutate. An entered synchronous
  command settles its one known result; revocation or disconnect does not undo
  an admitted write.

### Private deadline disclosure (#68)

Only authenticated no-store state (including command projections) or successful activity exposes the [versioned timing block](local-control-room.md#protected-timing-68).
A bearer can infer approximate launch age and reset count. Never expose these
in shell data, errors, URLs, storage or logs. No wall timestamps or client
authority: one server monotonic sample governs admission and all durations.
Pair retains only its effective bound alongside the bearer. Reads do not renew.
Hide private timing with the projection on uncertainty, reject stale replies,
and forget both with access. Local estimates can end early or pause during sleep;
require a protected read on return.

### Local simulation renewal decision

[ADR 0008](adr/0008-active-use-renewal.md) additionally permits a newly
admitted [activity signal](control-room-session.md#server-admission-not-a-heartbeat)
to reset idle only. The linked admission checks, cooldown, replay rules and
per-bearer budget apply in addition to the gate below. Timing stays private; cadence may reveal approximate activity.
A stolen bearer can sustain access until the original hour cap unless revoked.
The maintainer accepted this risk only for local simulation. Require a new decision before
live integrations. Neither reads nor retries renew; sample expiry is unchanged.

## Request admission

Perform these checks on the actual Node request before any asset route or
framework handler. Read the peer address from the socket; require IPv4
loopback and one exact raw `Host: 127.0.0.1:<bound-port>` authority. Ignore
no alternate identity source: reject forwarded authority headers and reject
missing, duplicate, invalid or nonmatching Host. Use only supported HTTP/1.1
origin-form requests with canonical route paths; reject absolute authority
targets, method overrides, ambiguous paths, upgrade/CONNECT and unknown
routes. Never use incoming headers to compute the expected origin or a
redirect. Pin the handler's origin and body cap to launcher values; do not
accept environment or dotenv settings that override origin, forwarded header
names, listener or resource policy. Framework CSRF settings are not a substitute
for this gate.

| Route                           | Allow                                                                                                                                                                                                                                        | Reject or ignore                                                                                                                                                                                                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shell and fixed asset allowlist | GET/HEAD for the unpaired static app shell and known immutable build assets. The shell contains no SSR session or dynamic readiness data and need not authenticate to display pairing UI. All go through the host/peer gate.                 | Origin if present must equal the local origin; top-level navigation without Origin can show only the shell. No directory reads, repository files, private/source map assets, arbitrary SPA fallbacks for data paths or unguarded framework-generated data endpoints. |
| `POST /api/v1/pair`             | Exact single `Origin` equal to `http://127.0.0.1:<bound-port>`, JSON content type, valid unconsumed terminal code.                                                                                                                           | Missing or `null` Origin, cross-origin requests (even another loopback port), form or plain-text bodies, invalid code; no credentials in query parameters.                                                                                                           |
| `GET /api/v1/state`             | Valid bearer on every request. Origin may be absent for same-origin GET, but when present it must be a single exact match. A present Fetch Metadata site value must be same-origin on all API requests; absence does not waive other checks. | No credential fallback or state change via GET/HEAD. No public status endpoint with fixture data, private SSR/prefetch, read-side renewal or write side effects.                                                                                                     |
| `POST /api/v1/activity`         | Exact Origin, current bearer, strict JSON ≤1 KiB, expected idle generation only.                                                                                                                                                             | Reject stale, expired, early or excess signals. No workflow effects.                                                                                                                                                                                                 |
| `POST /api/v1/commands`         | Exact Origin, valid bearer, JSON content type, strict envelope, under limits, current server ownership and explicit intent.                                                                                                                  | Reject missing/null/malformed/duplicated/mismatched Origin or bearer, stale ownership and extra fields. Reject all preflights and do not emit cross-origin allow headers, including on errors.                                                                       |

Do not serve alternate URLs for development assets or implicit routes. On
responses use a restrictive CSP compatible with built assets (same-origin
connect, no third-party resources, nonce/hash for generated inline code if
needed, no untrusted HTML, no framing, no objects or base URL changes),
`Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`,
and `X-Content-Type-Options: nosniff`. Disallow framing with
`frame-ancestors 'none'`. Shell, pairing, private responses and errors use
`Cache-Control: no-store`; only known content-addressed public assets may
cache. Set correct media types and no permissive CORS. No external network
requests from the app. Render all fixture/user text via escaped text bindings
and disclose exact text only on explicit review. Distinguish actual control
characters from literal escape-like text using the
[exact review presentation rules](local-control-room.md#exact-review-presentation);
HTML escaping alone does not make bidi or other invisible controls safe to
review. Confirm these controls on
built adapter output, not just the source or the dev server.

Verified terminal evidence uses only the same authenticated, noncacheable state
query. The one launch-local terminal slot exposes the bounded stored projection
only; it never invokes a writer, verification or a new fixture read. Missing
evidence is unavailable, not inferred from a receipt. See
[recovery and retention](local-control-room.md#recovering-verified-evidence).

## Starter limits and required evidence

| Resource | Proposed initial ceiling                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Input    | Headers 8 KiB and at most 32 fields; pairing body 1 KiB and command body 32 KiB, enforced on streamed bytes before JSON parse, not only on Content-Length. Require valid UTF-8, JSON objects of bounded depth (8), and strict declared keys; reject malformed or ambiguous framing, compressed bodies and oversized input without echo. Use the CLI's core settings: 8 questions, 3 options each, 1,024 UTF-8 bytes per string, 16,000 bytes of context, 8 proposal attempts, 5 minutes. |
| HTTP     | 16 simultaneous connections, 5 seconds to receive headers and the full request, 2 seconds keep-alive idle; at most one admitted command at a time, no unbounded queue, timely overflow rejection/close. Identify and enforce an absolute request deadline even for partial bodies.                                                                                                                                                                                                       |
| State    | One active fixture and one previous summary; last 32 status events; at most 256 command IDs/receipts per launch, no eviction. Limit private JSON replies to 256 KiB; don't truncate exact review bytes or hide an applied command. Report an explicit unavailable-detail error and retain the minimal outcome/receipt if presentation exceeds the limit.                                                                                                                                 |

These numbers are reviewable defaults, not benchmarks. Verify them with
clock-driven tests and bounded negative cases only in approved implementation
work, including built-shell host checks, disallowed origins and web request
types, credentials not reaching other origins or logs, failed/expired/replayed
pairings, tab-switch races, request limits and aborts, and listener cleanup.
Record OS/browser/adapter versions and limitations. Existing repository checks
for this documentation PR are not security probes or browser validation.

Never reuse this boundary as permission to run a real agent or fetch/write a
real issue. Local execution, shared credentials and worktrees do not separate
agent and human authority. Keep provider permissions, work-item publication,
plan approval, dispatch and human merge authority separate under
[the security policy](../SECURITY.md#execution-modes-and-authorization).
