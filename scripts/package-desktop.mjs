import { packager } from "@electron/packager";
import { build } from "esbuild";
import { createHash } from "node:crypto";
import {
  readFileSync,
  readdirSync,
  rmSync,
  cpSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { join, resolve, sep } from "node:path";
const {
  version,
  devDependencies: { electron },
} = JSON.parse(readFileSync("package.json", "utf8"));
const dir = resolve(".cache/desktop-app");
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const renderer = "dist/desktop/renderer";
const manifest = {};
for (const file of readdirSync(renderer, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!file.isFile()) continue;
  const path = join(file.parentPath, file.name);
  const key = path
    .slice(renderer.length + 1)
    .split(sep)
    .join("/");
  if (key === "_app/version.json") continue;
  if (key !== "index.html" && !key.startsWith("_app/immutable/"))
    throw Error("Unexpected renderer output");
  manifest[key] = createHash("sha256")
    .update(readFileSync(path))
    .digest("base64");
  cpSync(path, join(dir, "renderer", key));
}
for (const name of ["preload", "main"])
  await build({
    entryPoints: ["src/desktop/" + name + ".ts"],
    bundle: true,
    platform: "node",
    format: "cjs",
    external: ["electron"],
    outfile: join(dir, name + ".cjs"),
    define: {
      preloadHash: JSON.stringify(
        name === "main"
          ? createHash("sha256")
              .update(readFileSync(join(dir, "preload.cjs")))
              .digest("base64")
          : "",
      ),
      packagedAssets: JSON.stringify(manifest),
      runtimeVersion: JSON.stringify(electron),
    },
  });
writeFileSync(
  join(dir, "package.json"),
  JSON.stringify({ name: "factory-control-room", version, main: "main.cjs" }),
);
for (const file of [
  "LICENSE",
  "control-room/vendor",
  "node_modules/svelte/LICENSE.md",
  "node_modules/@sveltejs/kit/LICENSE",
  "node_modules/electron/LICENSE",
  "node_modules/devalue/LICENSE",
  "node_modules/esm-env/LICENSE",
  "node_modules/clsx/license",
])
  cpSync(file, join(dir, "notices", file.replace("node_modules/", "")), {
    recursive: true,
  });
const [output] = await packager({
  dir,
  name: "Factory Control Room",
  appBundleId: "org.agentic-software-factory.control-room",
  out: "artifacts",
  electronVersion: electron,
  overwrite: true,
  prune: false,
  asar: false,
});
if (output.endsWith("-darwin-x64") || output.endsWith("-darwin-arm64"))
  cpSync(
    join(output, "LICENSES.chromium.html"),
    join(
      output,
      "Factory Control Room.app/Contents/Resources/LICENSES.chromium.html",
    ),
  );
