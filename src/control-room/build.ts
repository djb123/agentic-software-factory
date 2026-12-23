import { createHash } from "node:crypto";
import { lstat, readFile } from "node:fs/promises";
import { buildId, manifestHash } from "./build-id.js";
import type { PageHandler } from "./http.js";

const directory = new URL("./web/", import.meta.url);
const filePath = /^(?:[a-z0-9_.-]+\/)*[a-z0-9_.-]+$/iu;
const assetUrl =
  /^\/_app\/immutable\/(?:assets\/(?:manrope|plex-mono)\.[A-Za-z0-9_-]{8,}\.woff2|assets\/(?:factory-at-dusk|factory-mark|owners|members|summary|totals)\.[A-Za-z0-9_-]{8,}\.svg|chunks\/[A-Za-z0-9_-]{8,}\.js|(?:assets|entry|nodes)\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{8,}\.(?:js|css))$/u;
const hexHash = /^[a-f0-9]{64}$/u;

interface Manifest {
  id: string;
  files: Record<string, string>;
  assets: string[];
  bootstrap: string;
}

export function hash(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

export async function inspectBuild() {
  if (!buildId) throw new Error();
  const bytes = await readFile(new URL("launch.json", directory));
  if (hash(bytes) !== manifestHash) throw new Error();
  const manifest = JSON.parse(bytes.toString("utf8")) as Manifest;
  const shellHash = manifest.files?.["prerendered/index.html"];
  if (
    !shellHash ||
    manifest.id !== buildId ||
    !Array.isArray(manifest.assets) ||
    typeof manifest.files !== "object" ||
    !/^[A-Za-z0-9+/]{43}=$/u.test(manifest.bootstrap) ||
    !hexHash.test(shellHash) ||
    !hexHash.test(manifest.files["handler.js"] ?? "") ||
    manifest.assets.some(
      (path) =>
        !assetUrl.test(path) || !Object.hasOwn(manifest.files, "client" + path),
    )
  )
    throw new Error();
  for (const [path, expected] of Object.entries(manifest.files)) {
    if (
      !filePath.test(path) ||
      path.split("/").some((part) => part === "." || part === "..") ||
      !hexHash.test(expected) ||
      path.endsWith(".map")
    )
      throw new Error();
    const file = new URL(path, directory);
    if (
      !(await lstat(file)).isFile() ||
      hash(await readFile(file)) !== expected
    )
      throw new Error();
  }
  const policy = [
    "default-src 'none'",
    `script-src 'self' 'sha256-${manifest.bootstrap}'`,
    "style-src 'self'",
    "connect-src 'self'",
    "img-src 'self'",
    "font-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
  return {
    assets: new Set(manifest.assets),
    policy,
    shellHash,
  };
}

export async function loadHandler(origin: string) {
  // This CLI invocation has no other workflow or app code. Limit the adapter's
  // initialization environment to the two reviewed inputs; never load .env.
  const original = process.env;
  process.env = {
    NODE_ENV: "production",
    FACTORY_CONTROL_ROOM_ORIGIN: origin,
    FACTORY_CONTROL_ROOM_BODY_SIZE_LIMIT: "0",
  };
  try {
    const module = (await import(new URL("handler.js", directory).href)) as {
      handler?: PageHandler;
    };
    if (!module.handler) throw new Error();
    return module.handler;
  } finally {
    process.env = original;
  }
}
