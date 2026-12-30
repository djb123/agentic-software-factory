# Local desktop simulation

## Build and run

On the target OS and CPU, use Node.js 24 and npm 11 in the repository root.
For repository-local browser downloads, set `PLAYWRIGHT_BROWSERS_PATH` to
`.cache/playwright` under the checkout before installing and running the browser suite.
Installation and packaging need registry access and the matching Electron
download. Run the packaged test with a focused graphical desktop.

```sh
npm ci
npm run check
npm exec -- playwright-core install chromium --only-shell
npm run test:control-room:browser
npm run package:desktop
npm run test:desktop
```

The packager replaces its generated target under `artifacts/`. Keep the entire
target together. On Intel macOS open
`artifacts/Factory Control Room-darwin-x64/Factory Control Room.app` in Finder.
Other hosts use the host platform and architecture suffix. In Explorer open
`Factory Control Room.exe`. In a Linux desktop file manager launch
`Factory Control Room`. Stop and record any OS trust or Chromium sandbox
failure. Never disable a protection. These are unsigned local builds for
personal testing. No installer, signing, redistribution or update flow is approved.

Open Discovery and follow the [sample walkthrough](control-room-slice-2.md)
starting at Sample idea. Use fictional text. Try Cancel sample, Keep working,
then Discard sample and open 42@r1. Setup describes the offline fixtures.
No account, terminal, external browser, pairing or installed runtime is
needed at launch. A CLI or paired browser has its own independent state.

Work is temporary and accessible indefinitely to anyone at the unlocked
window. Lock the OS or quit before leaving. Blur, lock and suspend hide the
view until a fresh read. Reopen review explicitly. Use Check again if
verification fails. Reload simulation (Command/Ctrl+R), close and quit warn
while a sample is active. A crash or forced termination can discard everything
without warning. There is no recovery or guarantee of memory erasure.

## Build boundary

The static adapter builds a separate SvelteKit route. The staging directory
contains the prerendered document and immutable client assets, bundled main
and sandbox preload, package metadata and notices. The main bundle pins the
runtime version and hashes of preload and assets. It serves only the fixed
manifest through the window's nonpersistent session. These checks detect
missing or mismatched resources. They cannot authenticate a locally replaced
main executable. No dev server or production HTTP listener runs.

The preload exposes state and nine fixed operations. Main admits one
synchronous turn at a time, up to 60 calls per rolling second and 32 KiB
per command. The view reconciles by number and verifies uncertain retained
commands by fingerprint before reporting success. An evicted outcome is
unavailable. The document keeps the last 256 receipts and 32 activity entries.
No answer or review body is stored in either history. The privileged owner
selects untimed simulation with an in-process symbol. Shared input limits,
revision checks and the eight-proposal budget still apply.

## Evidence and remaining checks

| Target                          | Observed                                                                                                                                                                                                                                                                                                                                          | Still to verify                                                                                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS 15.8.1 (24H32), Intel x64 | Electron 45.8.3, Chromium 156.0.8078.159, embedded Node 24.24.0. Built with Node 24.22.1 and npm 11.19.1. Finder opened a read-only copy under `Offline – Équipe`. AppKit reported the app active and accepted activation and quit. Three helpers including the renderer started. No IP sockets in a process snapshot. All four processes exited. | Physical Dock click and Command-Q, physical sleep and screen lock, real hour idle, isolated offline clean machine, VoiceOver and full visual acceptance. |
| macOS arm64                     | Untested                                                                                                                                                                                                                                                                                                                                          | Repeat the macOS matrix including OS trust and helper launch.                                                                                            |
| Windows x64/arm64               | Untested                                                                                                                                                                                                                                                                                                                                          | Standard user Explorer launch, drive and Unicode paths, DLLs, sandbox, Alt-F4 and exit.                                                                  |
| Linux x64/arm64                 | Untested                                                                                                                                                                                                                                                                                                                                          | Record distribution, display backend, libraries, execution bits, file manager launch, sandbox and exit.                                                  |

The [packaged suite](../tests/desktop.packaged.mjs) uses Playwright's
Electron driver with Chromium sandboxing enabled. Driver debugging connections
are test-only. It exercises real window IPC, the walkthrough, hostile text,
permission and CSP denials, invalid input, foreign-window rejection, power
events, replay after eviction, cancellation, reload, close and renderer crash.
Native dialog choices and power events are scripted. Controlled elapsed time
in [owner tests](../tests/desktop.test.ts) covers idle and sleep intervals.
The [parity suite](../tests/control-room-discovery.test.ts) compares both owner
policies with direct controller and headless CLI results. These checks do not
establish system-wide network isolation or qualify any untested platform.
See the [migration matrix](desktop-control-room.md) for full acceptance.
