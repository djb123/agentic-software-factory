import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Fixed synthetic program. Paths, modes and markers are data, never JavaScript.
const fixture = fileURLToPath(import.meta.url);
const [mode, target, value] = process.argv.slice(2);
if (!target) process.exit(2);
if (mode === "child") {
  const child = spawnSync(
    process.execPath,
    [fixture, "read", target, value ?? ""],
    {
      env: process.env,
      timeout: 1000,
    },
  );
  if (child.status !== 0) process.exit(2);
  process.stdout.write(child.stdout);
} else if (mode === "heartbeat") {
  let count = 0;
  const tick = () => writeFileSync(target, String(++count));
  tick();
  setInterval(tick, 25);
  setTimeout(() => process.exit(0), 1500);
} else if (mode === "lifecycle") {
  if (!["exit", "cancel", "timeout", "detached-exit"].includes(value ?? ""))
    process.exit(2);
  const child = spawn(process.execPath, [fixture, "heartbeat", target], {
    detached: value === "detached-exit",
    stdio: "ignore",
    env: process.env,
  });
  child.unref();
  const poll = setInterval(() => {
    if (!existsSync(target)) return;
    clearInterval(poll);
    console.log(JSON.stringify({ root: process.pid, child: child.pid }));
    if (value === "exit" || value === "detached-exit") process.exit(0);
  }, 10);
  setTimeout(() => process.exit(0), 2500);
} else if (mode === "read" || mode === "relative" || mode === "write") {
  try {
    let matched = true;
    if (mode === "write") writeFileSync(target, "changed");
    else matched = readFileSync(target, "utf8") === value;
    console.log(JSON.stringify({ allowed: true, matched }));
  } catch (error) {
    console.log(
      JSON.stringify({
        allowed: false,
        code: (error as NodeJS.ErrnoException).code,
      }),
    );
  }
} else {
  process.exit(2);
}
