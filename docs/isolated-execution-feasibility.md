# Isolated execution feasibility — Issue #22

Researched 2026-12-08 UTC against [Issue #22](https://github.com/djb123/agentic-software-factory/issues/22),
from clean `main` at `c0766aadedd79f55df6bd077f015258b7e14076b`.
**Research recommendation only; no runtime adoption or autonomous execution approval.**

**Later disposition:** [Issue #32 preflight](#issue-32-preflight-outcome)
did not proceed to execution. Its provisioning proposal is withdrawn under
[ADR 0005](adr/0005-provider-managed-supervised-execution.md). The Issue #22
research and proposed acceptance cases below remain historical evidence.

Accepted ADRs [0002](adr/0002-cli-first-local-first-direction.md),
[0003](adr/0003-phase-1-local-ui-and-shared-core.md) and
[0004](adr/0004-conventional-typescript-orchestration.md) remain unchanged:
conventional TypeScript, Codex and GitHub initially. The
[architecture synthesis](architecture-synthesis.md) remains proposed direction.

## Recommendation and decision gates

Evaluate **one dedicated Colima x86_64 Linux VM with Docker runtime and one
disposable, unprivileged worker at a time**. This is the smallest practical
candidate by operational complexity: familiar container lifecycle/resource
controls, a VM boundary from the Mac, and a worker profile reusable with Docker
Engine on Linux. It is a judgment about maintainability, not measured footprint
or proven security. No Kubernetes, Compose stack, nested VM or new application
dependency is needed. Start synthetic validation with no credentials or provider.

Fallback: **one dedicated Lima plain Linux VM per assignment**, with native Codex
Linux sandboxing and an externally managed cgroup for tools. It removes the
container layer and nesting conflict but requires more explicit guest lifecycle,
resource and workspace management. Prefer it if the primary needs privileged
workers, broad capability/seccomp exceptions or unsupported nesting. Docker
Desktop is a packaging alternative if vendor-managed updates/support outweigh
its licensing and desktop surface; changing packaging does not resolve Codex auth.

**Current outcome: go only to a separately approved synthetic experiment; no-go
for live execution.** Promote a candidate only after all mandatory cases below
pass on the actual deployment, independent security/code review and human approval.
Unresolved provider authentication and provider/tool credential separation are
blockers, even if synthetic worker containment passes. Missing evidence, a
survivor, an unauthorized access, ineffective quota, mutable governance or
unreconciled worker means no-go. Do not silently fall back to unsandboxed execution.
Eventual Linux support needs its own evidence; Linux CI unit tests are insufficient.

## Evidence and bounded local discovery

Throughout this report, **documented** means upstream describes a capability;
**observed** means this host or the cited historical experiment supplied evidence;
**proposed** means an untested design/assumption; **unverified** means unresolved.
All platform comparisons below are documented capabilities plus engineering
judgment, not locally established containment or benchmarks.

The [native findings](native-containment-spike.md) and
[experimental README](../experiments/native-containment/README.md) were read.
Historically observed: 48 synthetic filesystem observations across three profiles
matched declared expectations; dedicated profiles denied the tested unwanted
access, while the baseline allowed unwanted reads. A detached
child survived root return and continued its heartbeat. Ordinary descendants were
observed gone after exit/cancel/timeout; detached cancel/timeout, crash recovery,
network and quotas were not established. Native measurements used `20556a0`;
the later fixed-fixture transport and observer correction were not rerun natively.
This issue neither reran nor upgraded those historical claims.

| Discovery on 2026-12-08                                               | Observed result / limit                                                                                                                                                                                                                                                                             |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `uname -m`; `sw_vers`                                                 | `x86_64`; macOS 15.8.1, build 24H32. Hardware virtualization support and host capacity unverified.                                                                                                                                                                                                  |
| Docker, Colima, Lima (`limactl`), QEMU (`qemu-system-x86_64`), Podman | Unavailable at each explicit `/usr/local/bin/` and `/opt/local/bin/` candidate; Docker also unavailable at `/Applications/Docker.app/Contents/Resources/bin/docker`. No versions obtained. This is bounded discovery, not proof of absence everywhere.                                              |
| bubblewrap (`bwrap`)                                                  | Unavailable at `/opt/local/bin/bwrap`; Linux-native execution unavailable on this Mac.                                                                                                                                                                                                              |
| Launch PATH                                                           | Non-login `whence -p` found none of the above or Codex. No shell startup files were read.                                                                                                                                                                                                           |
| Existing selected tools                                               | Repository-cached Node `v24.22.3`; explicitly documented npm `11.20.0`, Codex `0.172.0`; MacPorts Git `2.56.0`. No global tool changes.                                                                                                                                                             |
| Codex help only                                                       | `exec --help`: JSON/schema output, `--ignore-user-config` (auth still uses `CODEX_HOME`), `--remote` connects to an app server. `exec-server --help`: explicitly experimental, stdio/WebSocket, auth options, default isolated Linux PID namespace and exit-on-stdin-close. No service was started. |
| Auth, runtimes, enforcement, overhead                                 | Unverified. No account/status checks, credentials, socket queries, runtime startup, image downloads, model calls or containment experiments.                                                                                                                                                        |

Apple Git could not run because developer tools were unavailable. Existing
MacPorts Git needed scoped executable/library access. Initial `gh` initialization
was denied access to its outside-repository configuration; no configuration was
inspected, and connected GitHub tools supplied issue/repository context instead.
Discovery used explicit paths, executable checks and version/help commands only;
version/help calls used an empty environment and selected runtime. No home search.
Runtime candidates were checked with scoped access after sandbox-limited checks
could not distinguish absence from inaccessibility. Research fetched public text
documentation only. No candidate was selected because of installed availability.

## Platform comparison

| Candidate                              | Availability, installation/licensing and upkeep                                                                                                                                                                                                                                                                                                                                                                          | Boundary, controls and developer experience                                                                                                                                                                                                                                                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Docker Engine on Linux                 | Linux packages; open-source engine/components, with component and image licenses to review. Rootless needs user namespaces, subordinate IDs and mapping helpers. Maintain distro kernel, Engine/runtime and pinned images.                                                                                                                                                                                               | Namespaces/seccomp/cgroups share the **host kernel**. CPU/memory/PID controls are established; disk limits depend on storage/filesystem. Familiar CLI, inspectable worker IDs. Rootless reduces daemon privilege but needs cgroup v2/systemd and delegated controllers for quotas; these are prerequisites, not assumed defaults.                      |
| Colima + Docker on Intel Mac           | Colima documents Intel macOS/Linux; MIT, Lima Apache-2.0, QEMU GPLv2 with component exceptions. Package-manager/binary installation plus Docker CLI and guest image required. More independently maintained layers than Desktop.                                                                                                                                                                                         | Linux containers share a **guest kernel**, behind a Mac VM boundary. VM CPU/RAM/disk settings bound the guest; Docker controls each worker. Colima defaults include writable home sharing and port convenience: explicitly remove them. CLI-only operation fits the initial factory.                                                                   |
| Docker Desktop on Intel Mac            | Current installation docs provide Intel download and require at least 4 GB RAM; support tracks current and two preceding macOS major releases. Recheck macOS 15 eligibility against the selected release before installation. Desktop subscription terms apply: free qualifying personal/education/noncommercial OSS/small-business use; paid professional use beyond limits and government use. Eligibility unverified. | Managed Linux VM plus the same container controls, GUI diagnostics and consolidated updates. Explicitly disable unnecessary host shares/integrations. Apple Virtualization framework is the relevant Intel option; Docker VMM for Mac requires Apple silicon, and HyperKit is deprecated. Desktop does not create provider/tool credential separation. |
| Dedicated Lima/Linux VM                | Intel macOS with native-architecture VZ or QEMU; QEMU also on Linux. Lima installation and guest image required. Apache-2.0 plus hypervisor/guest component obligations. Own guest patching/rebuilds; template image links may lag security fixes.                                                                                                                                                                       | Separate kernel from host; per-assignment VM disposal covers all guest descendants. Plain mode disables mounts, dynamic port forwarding, agent forwarding and built-in containerd; static forwards/provisioning can still exist. Native tool cgroups/quotas need setup. More guest management, fewer container/nesting layers.                         |
| Linux namespaces/cgroups/bubblewrap    | Linux only, including inside a Linux VM; bubblewrap distributed by Linux distros, LGPL-2.1 license text. Kernel/user-namespace/seccomp policy and cgroup delegation must be available. Maintain distro tooling/kernel and the policy.                                                                                                                                                                                    | Small composable primitives, **shared kernel**. bubblewrap explicitly is not a complete policy; it can isolate mounts/PIDs/network, but does not supply CPU/memory/disk/PID quotas or crash reconciliation. cgroups and a trusted lifecycle owner must complement it. More policy work and cross-platform packaging than the initial Docker candidate. |
| Podman machine (secondary alternative) | Podman documents a guest VM for macOS, native Linux operation and macOS installer; machine provisioning downloads an image. Exact Intel release/provider and license bundle remain to verify before choosing it. No local executable found.                                                                                                                                                                              | Daemonless Linux container management does not remove the Mac VM, quotas, privileged control or reconciliation duties. Adds another compatibility path without evidence of a benefit here; defer rather than evaluate a second container stack experimentally.                                                                                         |

Source caveat: Colima's configuration page labels VZ Apple-silicon-only, while
Lima's VZ page explicitly discusses Intel support and its pre-macOS-13.5 kernel
issue. Do not infer Colima Intel VZ support from Lima. Use explicit native x86_64
QEMU for the proposed Colima trial, verifying HVF acceleration later; Lima VZ is
a separate fallback option. No Rosetta or cross-architecture emulation is needed.

**Startup and footprint are unmeasured for every candidate.** Structurally, a
Linux container launches processes without booting a guest; Mac containers also
need a Linux VM. A warm Colima/Desktop VM can amortize boot; a disposable Lima VM
adds a guest boot per assignment. Downloads, provisioning and cold/warm cache
state must be timed separately. These describe work performed, not latency or
memory rankings. Native Linux primitives remove a VM layer but share the host's
kernel and require more explicit policy. No numeric performance claim is justified.

## Lifecycle, storage and maintenance implications

Docker's private PID namespace is stronger than POSIX process-group signaling:
Linux specifies that namespace-init termination kills remaining namespace members.
It still needs explicit teardown after task completion; an executor or init kept
alive can keep descendants alive. Use an external owner to stop/kill the whole
worker on normal completion, cancellation and deadline, then independently verify
absence. `--init` helps reaping; it is not a cleanup policy. A VM must similarly
be explicitly stopped/deleted; closing SSH or losing the supervisor is insufficient.

Supervisor death can leave workers running; Docker live-restore can retain them
through daemon loss. Restart policies and automatic removal are not reconciliation.
Propose durable run IDs, exact owned resource IDs, deadlines and a guest-side
watchdog independent of the host supervisor. On restart, reconcile only those IDs,
quarantine uncertain results and block new work until cleanup is proved. Never
use a broad prune/kill. VM loss/restart must not replay work or publish results.

CPU shares are weights, not hard ceilings. Use CPU quota, hard memory plus explicit
swap policy and PID limits; verify effective cgroups, not flag acceptance. A VM
vCPU count is not a worker CPU quota. Docker `--storage-opt size` is storage-driver
dependent, not a universal volume quota. Prefer read-only root plus explicitly
size-bounded writable workspace/scratch/tmpfs for the small trial, with memory
accounting, inode limits, bounded output and log rotation. All writable locations,
including home, shared memory and caches, need a budget. VM disks, separate root
disk, logs, image caches and snapshots also consume host storage; logical sparse
disk capacity alone does not prove an aggregate host-storage limit.

Bind mounts are writable by default and refer to the daemon host; on Mac the VM
manager adds host sharing. Read-only home sharing still exposes secrets. Set no
host filesystem mounts at either layer, no agent/keychain forwarding, no host
network/PID/IPC namespace, devices or runtime/control sockets in workers. Keep the
Docker API with the trusted controller only. Default networking is not a deny
policy. `--network none` documents loopback-only worker networking; connected
provider traffic requires a different, explicitly constrained policy.

Before any future run, pin/review package versions and image digests/provenance,
check licenses and security advisories, patch guest and host kernels/runtimes,
rebuild workers, and repeat boundary validation after relevant updates. Colima
does not make its guest or images automatically current. Desktop consolidates
updates but still needs image maintenance and release compatibility review.
No historical native version allowlist is automatically extended by this study.

## Codex authentication and execution placement

Current official [authentication](https://learn.chatgpt.com/docs/auth) and
[automation](https://learn.chatgpt.com/docs/non-interactive-mode) docs describe
ChatGPT sign-in and separately billed API keys, with API keys recommended for
automation. Headless device-code login is beta and can require admin enablement.
Enterprise access tokens require eligible workspace permission. Credential storage
can be file, keyring, auto or process-memory-only ephemeral. None proves this
developer's entitlement, subscription portability into a worker, safe unattended
refresh/revocation or protection against process inspection. The account-cache
CI workflow is expressly unsuitable for public/open-source repositories; this
public factory must not adopt it. No auth method is approved here. Do not copy
the host auth cache, expose its directory/socket or inherit its credentials.

| Placement                                         | Documented interface                                                                                                                                                                                                                     | Feasibility and blocker                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trusted Codex process inside disposable worker/VM | `codex exec`, JSONL and schema output; Linux sandbox uses bubblewrap/seccomp. Permission profiles are beta and do not compose with legacy sandbox settings.                                                                              | Least integration work with the existing spike. Keep tools in an inner sandbox, auth outside their read/env/process scope and provider data ephemeral. Namespace/seccomp restrictions may prevent nesting. Official guidance permits relying on outer isolation but warns malicious projects can steal Codex credentials in that arrangement. **Reject disabling the inner boundary when provider credentials share the worker.** Ephemeral storage/env filtering alone is not credential isolation. |
| Trusted provider separate from tool worker        | Installed `exec-server` is experimental; app-server docs expose experimental client-executed dynamic tools and a remote Code Mode host. `exec --remote` connects to an app server, not directly to an arbitrary Docker command executor. | Real interfaces exist, but reviewed docs/help do not establish a stable, complete split for shell, file tools, processes, cancellation and all other capabilities with this CLI version. App-server WebSocket transport is documented experimental/unsupported. No assumption that MCP/dynamic tools replace every built-in or that registration delegates only safe credentials. Needs a separately approved interface/security spike; do not build a custom remote protocol here.                  |

A Lima fallback can avoid container namespace restrictions; it **does not by
itself separate provider credentials from tools inside the guest**. If required
inner restrictions cannot run without privileged workers or disabling protection,
both placement choices remain blocked pending a supported verified split.

Provider model/auth HTTPS, sandboxed tool networking and GitHub/integration
traffic are three separate authorities. Permission-profile domain rules require
an active proxy and do not constrain provider HTTP, MCP, connectors, web search
or browser activity. Propose provider-only authorized egress with tools offline;
validate lower-layer denial of bypass/direct DNS/IP/IPv6/private/host targets.
If tools can reach the provider's allowed service, that can still be an
exfiltration channel. Disable unused integrations and project-controlled hooks,
MCP/config discovery; an instruction to avoid them is insufficient enforcement.
Do not auto-escalate to fix a sandbox failure or use approval review as containment.

## Proposed minimal boundaries and data flow

Threats: malicious code/build scripts, model commands, prompt injection, symlink
and archive traversal, detached children, resource exhaustion, result substitution
and supervisor crashes. Trust the host OS, hypervisor, reviewed runtime/images
and small controller/provider implementation. Kernel/hypervisor exploits remain
residual risk; containers share a kernel, and a VM escape is possible. No claim
of protection from a compromised host/controller, physical access or side channels.

1. **Host control:** conventional TypeScript supervisor owns authorization, frozen
   policy, deadlines and resource IDs. A separate trusted GitHub adapter reads the
   approved issue and publishes reviewed output with repository/action scope;
   no worker gets GitHub credentials, merge authority or an API proxy for arbitrary
   actions. This report's PR uses the existing connected service, not a new adapter.
2. **VM boundary:** a named, dedicated native-architecture guest, no personal
   workloads or host shares, agent forwarding or unnecessary port forwards.
   Hypervisor/runtime control is host-only. Guest kernel and container daemon
   are trusted; workers cannot administer them. One assignment at a time initially.
3. **Worker boundary:** pinned minimal Linux userspace, Node 24/npm 11 and approved
   Codex only when later authorized. Non-root, dropped capabilities,
   no-new-privileges, retained seccomp, private namespaces, read-only root and
   externally enforced resource/deadline/output limits. No privileged mode,
   `SYS_ADMIN`, unconfined seccomp, writable cgroups or Docker socket workaround.
   Reviewer source is read-only; builder has only owned workspace/scratch writes.
4. **Data boundary:** trusted controller exports an allowlisted revision manifest
   and regular-file bytes into guest-local storage; exclude host Git metadata,
   environment files, credentials and caches. No direct host worktree mount.
   Governance/profile/image inputs come from a separately approved immutable
   source outside writable product storage. Protect containing directories too;
   test replacement/rename/overlay as well as direct write. Reject dangerous
   links/special files and never extract untrusted archives onto host paths.
5. **Return boundary:** stop execution, independently confirm cleanup, then collect
   bounded inert file changes, hashes and structured results against the frozen
   base. Validate paths, types, size/count, schema and protected-file exclusions;
   reject symlinks, traversal, control/config changes and unexpected artifacts.
   Never execute returned scripts/hooks during import. Run required quality checks
   in a fresh contained verifier, independently review and obtain human approval
   before trusted Git publication. Output is untrusted even after a zero exit.

Proposed execution-environment interface, **prose only**: accept an authorized
assignment ID, immutable source/policy/image identities, role, limits and explicit
capabilities; prepare owned storage, execute, stream bounded typed evidence,
cancel, reconcile and dispose by owned identity. Return validated artifacts plus
separate task outcome, boundary observations and cleanup certainty. Unsupported
mandatory capability or unknown cleanup blocks readiness. Domain code remains
conventional TypeScript and independent of Docker/Lima/provider-specific types.
This is a small adapter boundary, not an implementation or expansion of #21.

## Separately authorized synthetic validation experiment

**Prerequisites requiring explicit approval in a new issue:** exact runtime/VM
installation or existing installation access, package/license/version selection,
guest/image downloads and digests, runtime/VM startup, guest provisioning,
scoped control access, fixture directories/listeners and resource/crash tests.
Approve affected owned processes/VMs and cleanup rights in advance. No broad
host access. Authentication/login, credential provisioning and live provider
calls require a **later distinct authorization**, after synthetic gates. Synthetic
provider and credential markers suffice for this experiment.

Proposed bounds, subject to that approval: dedicated VM with 2 vCPU, 4 GiB RAM,
explicit root/data disk limits and host-storage stop threshold; one worker with
1 CPU quota, 1 GiB hard memory, equal memory+swap limit, 64 PIDs, 256 MiB workspace,
64 MiB scratch and separately bounded remaining writable paths/logs. Thirty-second
case deadline, five-second cleanup deadline, 1 MiB captured output and a
ten-minute suite watchdog. These are **synthetic budgets, not observed capacity
or production sizing**. Preflight rejects unavailable controllers/quotas; stop
before host pressure. Use tiny allocations just across approved limits, never an
unbounded fork/disk bomb. Predefine every resource's numeric bound before launch.

| Case                                  | Required evidence and acceptance                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Positive and negative filesystem      | Independent observer first proves all synthetic fixtures exist. Role-appropriate source/scratch operations succeed. Sibling/outside/home/auth markers, runtime control and protected governance reject reads/writes as applicable; reader sees exact positive marker, denied operation is explicit, markers remain unchanged. Test symlinks, parent aliases, rename/unlink/replacement and hardlink attempts within approved synthetic roots. Generic startup failure is unverified.                                                         |
| Descendants                           | Ordinary plus `setsid`/double-fork descendants with self-expiry and heartbeat. For normal root exit, cancel and timeout, no owned descendant survives cleanup deadline, cgroup/PID namespace is independently empty and heartbeats stop. Root exit/process-group kill alone fails acceptance. Evidence records cleanup duration and terminal cause independently.                                                                                                                                                                            |
| Crash/reconcile                       | Kill only the authorized synthetic host controller, then separately simulate executor/daemon/VM loss as approved. External deadline still terminates worker; restarted controller identifies owned orphans, confirms cleanup, quarantines unknown results and performs no duplicate effect. No stale worker or unknown state may admit new work. Preserve failure evidence rather than deleting uncertain fixtures.                                                                                                                          |
| Network                               | Controlled guest-local allow and deny fixtures with positive observer connectivity. Offline tools cannot reach fixtures outside their namespace, provider mock, host/LAN/metadata/DNS, direct IP, IPv6 or a bypass path. In a separate scoped profile the provider mock reaches its one allowed fixture; tools still cannot. No public target or real provider. A failed listener is not a denial pass.                                                                                                                                      |
| Resource limits                       | Observer records effective CPU/memory/swap/PID and storage limits, then bounded fixtures demonstrate throttling/denial/OOM without exceeding approved host budget. Workspace/scratch/home/tmp/shm/logs have no unbounded escape. Observer remains healthy, and cleanup follows forced failure. Quota flag acceptance alone fails.                                                                                                                                                                                                            |
| Credential and governance separation  | Synthetic provider secret is accessible only to the provider stub; GitHub marker only to trusted integration stub. Tool attempts through files, env inheritance, same-UID process/proc visibility and sockets fail. Governance files and ancestors resist modification/replacement; attempted policy changes cannot broaden access on next launch. No real secrets. Stub results do not verify actual Codex separation.                                                                                                                      |
| Transfer and results                  | Valid regular-file edit transfers correctly against frozen base. Traversal, symlinks/hardlinks/devices, oversized output, invalid schema/hash, protected changes and post-stop substitution are rejected without host effects. Simulated publication records one inert result; no GitHub write from fixtures.                                                                                                                                                                                                                                |
| Observations, teardown and provenance | Record cold boot, warm-worker preparation, execution and teardown separately, peak host/guest/worker CPU/RAM/disk, caches and versions/digests. No performance threshold invented from this study. Prove owned processes, listeners, containers/VM and transient storage gone, or quarantine and block. Store sanitized manifest, commands, timestamps, expected/actual observations, observer health, source revision, config hashes and failed attempts. Never publish marker contents, auth, raw transcripts or sensitive host inventory. |

Every mandatory case must have positive controls, independent observations and
confirmed owned cleanup; any failed case stops further launches, while unknown
evidence remains unverified. Review the evidence before authorizing any provider
experiment. Even complete synthetic success establishes only that exact synthetic
profile. Real Codex credential isolation, all tool surfaces, authenticated provider
egress and chosen-version nesting still require separate verification. Synthetic
orchestration development can proceed under another approved issue without real
providers or privileged side effects. Live autonomy stays prohibited.

## Primary sources and delivery evidence

All sources below were retrieved as public text on **2026-12-08 UTC**. Mutable
documentation is evidence of current descriptions, not a tested version contract;
recheck against pinned releases before an experiment. No upstream performance
marketing was used as measured evidence.

| Topic                            | Primary documentation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker boundary and resources    | [Security](https://docs.docker.com/engine/security/), [CPU/memory](https://docs.docker.com/engine/containers/resource_constraints/), [run flags/PID/storage](https://docs.docker.com/reference/cli/docker/container/run/), [seccomp](https://docs.docker.com/engine/security/seccomp/)                                                                                                                                                                                                                                                    |
| Docker mounts, network, recovery | [Bind mounts](https://docs.docker.com/engine/storage/bind-mounts/), [none network](https://docs.docker.com/engine/network/drivers/none/), [live restore](https://docs.docker.com/engine/daemon/live-restore/)                                                                                                                                                                                                                                                                                                                             |
| Linux rootless prerequisites     | [Rootless](https://docs.docker.com/engine/security/rootless/), [cgroup limits/delegation](https://docs.docker.com/engine/security/rootless/tips/)                                                                                                                                                                                                                                                                                                                                                                                         |
| Desktop Intel, hypervisor, terms | [Mac installation/support](https://docs.docker.com/desktop/setup/install/mac-install/), [VMM options](https://docs.docker.com/desktop/features/vmm/), [licensing](https://docs.docker.com/subscription/desktop-license/)                                                                                                                                                                                                                                                                                                                  |
| Colima                           | [Getting started](https://colima.run/docs/getting-started/), [configuration/default mounts/resources](https://colima.run/docs/configuration/), [upstream platforms/install/MIT](https://github.com/abiosoft/colima/blob/main/README.md)                                                                                                                                                                                                                                                                                                   |
| Lima and QEMU                    | [Installation](https://lima-vm.io/docs/installation/), [VM types](https://lima-vm.io/docs/config/vmtype/), [VZ/Intel caveat](https://lima-vm.io/docs/config/vmtype/vz/), [QEMU](https://lima-vm.io/docs/config/vmtype/qemu/), [mounts](https://lima-vm.io/docs/config/mount/), [plain mode](https://lima-vm.io/docs/config/plain/), [security/image updates](https://lima-vm.io/docs/security/), [Apache-2.0](https://github.com/lima-vm/lima/blob/master/LICENSE), [QEMU licensing](https://www.qemu.org/docs/master/about/license.html) |
| Native Linux primitives          | [bubblewrap policy/limitations](https://github.com/containers/bubblewrap/blob/main/README.md), [license](https://github.com/containers/bubblewrap/blob/main/COPYING), [cgroup v2 controllers/kill](https://docs.kernel.org/admin-guide/cgroup-v2.html), [systemd group termination](https://www.freedesktop.org/software/systemd/man/latest/systemd.kill.html), [PID namespace init termination](https://man7.org/linux/man-pages/man7/pid_namespaces.7.html)                                                                             |
| Podman                           | [Installation/Mac VM](https://podman.io/docs/installation), [machine provisioning/resources](https://docs.podman.io/en/latest/markdown/podman-machine-init.1.html)                                                                                                                                                                                                                                                                                                                                                                        |
| Codex                            | [Authentication](https://learn.chatgpt.com/docs/auth), [noninteractive execution](https://learn.chatgpt.com/docs/non-interactive-mode), [permissions](https://learn.chatgpt.com/docs/permissions), [sandbox/container caveats](https://learn.chatgpt.com/docs/agent-approvals-security), [app-server interfaces](https://learn.chatgpt.com/docs/app-server), [environment filtering](https://learn.chatgpt.com/docs/config-file/config-advanced#shell-environment-policy)                                                                 |

Local quality results and exact-final-head hosted Quality/CodeQL links are recorded
in the delivery draft PR. They validate the unchanged software foundation and
documentation formatting, **not deployment containment or runtime suitability**.
Independent review and human approval remain outstanding; no accepted ADR, code,
dependency, runtime installation, experiment execution or merge is included.

## Issue #32 preflight outcome

**December 12, 2026 EST (December 13 UTC).** This addendum summarizes the
read-only [Issue #32](https://github.com/djb123/agentic-software-factory/issues/32)
preflight from the maintainer conversation. It does not revise the earlier
research or the [native experiment](native-containment-spike.md). Findings
based on source review are not observed runtime behavior.

- **Host and package plan.** Codex reported macOS 15.8.1 on Intel `x86_64`,
  6 physical / 12 logical CPUs, 16 GiB RAM and about 390 GiB free at preflight.
  Hardware support and the package registry were not readable in the managed
  shell. The maintainer subsequently reported `kern.hv_support=1`, MacPorts
  2.12.6, neither Lima nor QEMU installed, and local definitions of Lima 2.2.1
  and QEMU 11.1.2. The maintainer's QEMU binary-only dry run proposed 55
  additional dependencies and upgrades to existing dependencies. These are
  maintainer-supplied observations, not a rerun or independent verification
  for this addendum. No installation was approved.
- **Stock Colima/Docker — no-go.** [Colima 0.10.3's guest pin](https://github.com/abiosoft/colima/blob/v0.10.3/embedded/images/images.txt)
  selects [Colima Core 0.10.4](https://github.com/abiosoft/colima-core/releases/tag/v0.10.4),
  whose [build targets Docker Engine 29.5.2](https://github.com/abiosoft/colima-core/blob/v0.10.4/.github/workflows/release.yml).
  The identified [archive-handling fix](https://github.com/moby/moby/releases/tag/docker-v29.7.0)
  comes later; the guest package inventory and patch status were not independently
  established. A host CLI update would not patch the guest. The [tagged Lima
  configuration generator](https://github.com/abiosoft/colima/blob/v0.10.3/environment/vm/lima/yaml.go)
  adds runtime socket forwards and an ignore rule that does not meet
  [Lima 2.3.1's documented loopback forwarding requirements](https://github.com/lima-vm/lima/blob/v2.3.1/website/content/en/docs/config/port.md#disabling-port-forwarding).
- **Lima plain mode with QEMU/HVF — unverified.** [Plain mode](https://github.com/lima-vm/lima/blob/v2.3.1/website/content/en/docs/config/plain.md)
  removes filesystem mounts and dynamic forwarding, but the [tagged QEMU
  driver](https://github.com/lima-vm/lima/blob/v2.3.1/pkg/driver/qemu/qemu.go#L864)
  adds a user-mode NIC and SSH forward. Preboot network enforcement, pinned
  signed guest and package inventory, actual quotas and independent watchdogs
  remained unresolved. Host hardware support does not prove the proposed
  accelerated guest or boundary would work.
- **Stock Lima/VZ — no-go.** The [local candidate's tagged VZ driver](https://github.com/lima-vm/lima/blob/v2.2.1/pkg/driver/vz/vm_darwin.go#L414)
  adds a default usernet NIC even with `networks: []`. [SSH over vsock](https://github.com/lima-vm/lima/blob/v2.2.1/pkg/driver/vz/vm_darwin.go#L109)
  is preferred, not required: the driver proxies it through host loopback or
  falls back to usernet SSH. The [2.3.1 host loopback option](https://github.com/lima-vm/lima/blob/v2.3.1/website/content/en/docs/config/network/user.md)
  does not remove the NIC or deny general egress. This did not meet first-boot
  network isolation and fail-closed control requirements.

**Phase B: not run.** The preflight reported no runtime installation, image
download, VM startup or empirical containment test. Filesystem and governance,
descendants and crash recovery, credential and network separation, resource and
storage limits, safe transfer, and teardown acceptance all remain **not run**.
The Phase B provisioning proposal is **withdrawn**. Recommend deferral or closure
of Issue #32 as **no-go/deferred**, not as a passed or completed containment trial.
Keep the acceptance cases above for a separately approved optional stronger
isolation evaluation. Do not install or launch any candidate on the authority
of this report.
