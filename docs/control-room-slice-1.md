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

[Simar UI CSS provenance, notices and migration](../control-room/vendor/simar-ui/README.md)
are separate from the npm dependency graph. Registry advisory review found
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
