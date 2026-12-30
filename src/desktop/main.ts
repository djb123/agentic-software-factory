import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  powerMonitor,
  protocol,
  session,
  type IpcMainInvokeEvent,
} from "electron";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { decodeCommand, discoveryOwner } from "../control-room/discovery.js";
import { desktopSimulation } from "../discovery/policy.js";
import { operations, actionType, type Operation } from "./bridge.js";
import { readFileSync } from "node:fs";
import { digest, resources, entry } from "./resources.js";

declare const packagedAssets: Record<string, string>;
declare const preloadHash: string;
declare const runtimeVersion: string;
app.enableSandbox();
protocol.registerSchemesAsPrivileged([
  {
    scheme: "factory",
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);
function fail() {
  dialog.showErrorBox(
    "Factory unavailable",
    "Could not open the packaged simulation. Rebuild the complete app for this computer.",
  );
  app.exit(1);
}
async function launch() {
  if (process.versions.electron !== runtimeVersion) throw Error();
  const root = app.getAppPath();
  if (digest(readFileSync(join(root, "preload.cjs"))) !== preloadHash)
    throw Error();
  const assets = resources(join(root, "renderer"), packagedAssets);
  const isolated = session.fromPartition("factory-" + randomUUID(), {
    cache: false,
  });
  isolated.setPermissionCheckHandler(() => false);
  isolated.setPermissionRequestHandler((_contents, _permission, reply) =>
    reply(false),
  );
  isolated.on("will-download", (event) => event.preventDefault());
  isolated.protocol.handle("factory", assets.respond);
  let entering = false;
  let loading = false;
  let loadId = 0;
  isolated.webRequest.onBeforeRequest((request, reply) => {
    const document = request.resourceType === "mainFrame";
    const allowed =
      request.method === "GET" &&
      assets.has(request.url) &&
      (document
        ? entering && request.url === entry
        : request.url !== entry && request.resourceType !== "subFrame");
    if (document && allowed) entering = false;
    reply({ cancel: !allowed });
  });
  const win = new BrowserWindow({
    width: 1200,
    height: 860,
    show: false,
    backgroundColor: "#15191a",
    webPreferences: {
      session: isolated,
      preload: join(root, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      webSecurity: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webviewTag: false,
      spellcheck: false,
      disableDialogs: true,
      devTools: false,
    },
  });
  const wc = win.webContents;
  wc.setWindowOpenHandler(() => ({ action: "deny" }));
  wc.on("will-frame-navigate", (event) => event.preventDefault());
  wc.on("will-redirect", (event) => event.preventDefault());
  wc.on("will-attach-webview", (event) => event.preventDefault());
  wc.on("preload-error", fail);
  let owner: ReturnType<typeof discoveryOwner> | undefined;
  let committed: Electron.WebFrameMain | undefined;
  let token = "";
  let epoch = 0;
  let validated = false;
  let suspended = false;
  let locked = false;
  let closing = false;
  let prompting = false;
  let active = false;
  function available() {
    return (
      !closing &&
      !prompting &&
      !suspended &&
      !locked &&
      win.isFocused() &&
      win.isVisible() &&
      !win.isMinimized()
    );
  }
  function transition() {
    validated = false;
    epoch++;
    if (owner && committed && !committed.detached && wc.mainFrame === committed)
      committed.send(
        "factory:access",
        token,
        epoch,
        available() && wc.getURL() === entry && !wc.isLoadingMainFrame(),
      );
  }
  function revoke() {
    validated = false;
    epoch++;
    token = "";
    owner = undefined;
    committed = undefined;
  }
  win.on("focus", transition);
  win.on("blur", transition);
  win.on("hide", transition);
  win.on("show", transition);
  win.on("minimize", transition);
  win.on("restore", transition);
  powerMonitor.on("suspend", () => {
    suspended = true;
    transition();
  });
  powerMonitor.on("resume", () => {
    suspended = false;
    transition();
  });
  powerMonitor.on("lock-screen", () => {
    locked = true;
    transition();
  });
  powerMonitor.on("unlock-screen", () => {
    locked = false;
    transition();
  });
  function trusted(
    event: IpcMainInvokeEvent,
    generation: unknown,
    stamp: unknown,
  ) {
    const frame = event.senderFrame;
    return (
      owner &&
      generation === token &&
      stamp === epoch &&
      available() &&
      !wc.isDestroyed() &&
      event.sender === wc &&
      !!frame &&
      !frame.detached &&
      frame === committed &&
      frame === wc.mainFrame &&
      frame.top === frame &&
      frame.url === entry &&
      wc.getURL() === entry &&
      !wc.isLoadingMainFrame()
    );
  }
  // All operations, including reads and teardown, run synchronously in one main turn.
  let calls: number[] = [];
  function handle(op: Operation | "state") {
    wc.ipc.handle("factory:" + op, (event, ...args: unknown[]) => {
      const [generation, stamp, body] = args;
      const live = () => trusted(event, generation, stamp);
      try {
        if (!owner || !live() || args.length !== 3) return null;
        const at = performance.now();
        calls = calls.filter((time) => at - time < 1000);
        if (calls.length >= 60) return null;
        calls.push(at);
        if (op === "state") {
          if (body !== "") return null;
          validated = false;
          const state = { ...owner.state(at), nextNumber: owner.nextNumber() };
          if (!live()) return null;
          validated = true;
          return state;
        }
        if (
          !validated ||
          typeof body !== "string" ||
          Buffer.byteLength(body) > 32768
        )
          return null;
        const command = decodeCommand(body);
        if (!command || command.action.type !== actionType(op) || !live())
          return null;
        const result = owner.execute(command, at);
        if (result.accepted) {
          if (op === "start") active = true;
          if (op === "cancel") active = false;
        }
        return live() ? result : null;
      } catch {
        return null;
      }
    });
  }
  handle("state");
  for (const op of operations) handle(op);
  function confirmLoss(action: string) {
    if (prompting || closing) return false;
    if (!active) return true;
    prompting = true;
    const discard =
      dialog.showMessageBoxSync(win, {
        type: "warning",
        buttons: ["Keep working", action],
        defaultId: 0,
        cancelId: 0,
        message: "Discard the sample and all unconfirmed edits?",
        detail: "This work exists only in this window and cannot be recovered.",
      }) === 1;
    prompting = false;
    if (!discard) transition();
    return discard;
  }
  async function open() {
    if (loading || closing) return;
    loading = true;
    const id = ++loadId;
    revoke();
    active = false;
    entering = true;
    try {
      await wc.loadURL(entry);
    } catch {
      if (id === loadId && !closing) throw Error();
      return;
    }
    if (id !== loadId) return;
    loading = false;
    if (closing || wc.isDestroyed()) return;
    if (wc.getURL() !== entry) throw Error();
    entering = false;
    committed = wc.mainFrame;
    owner = discoveryOwner(desktopSimulation);
    token = randomUUID();
    win.show();
    win.focus();
    transition();
  }
  wc.on("did-start-navigation", (event) => {
    if (
      event.isMainFrame &&
      owner &&
      (!event.isSameDocument || event.url !== entry)
    ) {
      validated = false;
      committed?.send("factory:access", token, ++epoch, false);
    }
  });
  wc.on("did-navigate-in-page", (_event, url, main) => {
    if (main && owner && url !== entry) transition();
  });
  wc.on("did-stop-loading", () => {
    if (owner && !validated) transition();
  });
  wc.on("render-process-gone", () => {
    loadId++;
    loading = false;
    entering = false;
    revoke();
    active = false;
    if (closing) return;
    if (
      dialog.showMessageBoxSync({
        buttons: ["Quit", "Start empty"],
        message: "The window stopped. Temporary work was lost.",
      }) === 1
    )
      void open().catch(fail);
    else app.quit();
  });
  win.on("close", (event) => {
    if (!confirmLoss("Discard and quit")) {
      event.preventDefault();
      return;
    }
    closing = true;
    revoke();
  });
  win.on("closed", () => app.quit());
  app.on("activate", () => {
    if (!closing) {
      win.restore();
      win.show();
      win.focus();
    }
  });
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "Factory",
        submenu: [
          {
            label: "Reload simulation",
            accelerator: "CmdOrCtrl+R",
            click: () => {
              if (confirmLoss("Discard and reload")) void open().catch(fail);
            },
          },
          { role: "quit" },
        ],
      },
      {
        label: "Edit",
        submenu: [
          { role: "undo" },
          { role: "redo" },
          { role: "cut" },
          { role: "copy" },
          { role: "paste" },
          { role: "selectAll" },
        ],
      },
      {
        label: "View",
        submenu: [
          { role: "zoomIn" },
          { role: "zoomOut" },
          { role: "resetZoom" },
          { role: "minimize" },
          { role: "close" },
        ],
      },
    ]),
  );
  await open();
}
void app.whenReady().then(launch).catch(fail);
