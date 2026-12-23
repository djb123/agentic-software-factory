import { createHash, randomUUID } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath, URL } from "node:url";

const directory = new URL("../dist/control-room/web/", import.meta.url);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const shellPath = "prerendered/index.html";
const assetPattern =
  /^client\/_app\/immutable\/(?:assets\/(?:manrope|plex-mono)\.[A-Za-z0-9_-]{8,}\.woff2|assets\/(?:factory-at-dusk|factory-mark|owners|members|summary|totals)\.[A-Za-z0-9_-]{8,}\.svg|chunks\/[A-Za-z0-9_-]{8,}\.js|(?:assets|entry|nodes)\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{8,}\.(?:js|css))$/u;

const paths = (
  await readdir(directory, { recursive: true, withFileTypes: true })
)
  .filter((entry) => !entry.isDirectory())
  .map((entry) => {
    if (!entry.isFile())
      throw new Error("Unexpected non-file in the Control Room build");
    return relative(
      fileURLToPath(directory),
      join(entry.parentPath, entry.name),
    )
      .split(sep)
      .join("/");
  })
  .sort();

const files = Object.fromEntries(
  await Promise.all(
    paths.map(async (path) => [
      path,
      digest(await readFile(new URL(path, directory))),
    ]),
  ),
);
const shell = await readFile(new URL(shellPath, directory), "utf8");
if (!shell.includes('id="pair-heading"') || !paths.includes("handler.js"))
  throw new Error("Built Control Room page or handler is missing");

// Consume the pinned compiler's CSP hash instead of parsing inline script tags.
const bootstrap =
  /<meta http-equiv="content-security-policy" content="script-src 'self' 'sha256-([A-Za-z0-9+/]{43}=)'">/u.exec(
    shell,
  )?.[1];
if (!bootstrap)
  throw new Error("Missing SvelteKit bootstrap hash in the built Control Room");

const assets = paths.filter((path) =>
  path.startsWith("client/_app/immutable/"),
);
if (assets.some((path) => !assetPattern.test(path)))
  throw new Error("Unexpected client artifact in the immutable directory");
if (
  !assets.some((path) => path.endsWith(".js")) ||
  !assets.some((path) => path.endsWith(".css"))
)
  throw new Error("Built Control Room client entry or stylesheet is missing");
if (paths.some((path) => path.endsWith(".map")))
  throw new Error("Unexpected Control Room source map");

const build = {
  id: randomUUID(),
  files,
  assets: assets.map((path) => path.slice("client".length)),
  bootstrap,
};
const manifest = JSON.stringify(build);
await writeFile(new URL("launch.json", directory), manifest);
await writeFile(
  new URL("../build-id.js", directory),
  `export const buildId = ${JSON.stringify(build.id)};\nexport const manifestHash = ${JSON.stringify(digest(manifest))};\n`,
);
