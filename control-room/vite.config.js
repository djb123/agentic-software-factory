import { fileURLToPath, URL } from "node:url";
import staticAdapter from "@sveltejs/adapter-static";
import adapter from "@sveltejs/adapter-node";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite";

// Kit 3.5.3 emits a style attribute on its hydration announcer. Preserve the
// live region, but put its visually-hidden rules in the local stylesheet.
const externalAnnouncerStyle = {
  name: "factory-external-announcer-style",
  apply: "build",
  enforce: "pre",
  transform(source, id) {
    if (!id.endsWith("/@sveltejs/kit/src/runtime/components/root.svelte"))
      return;
    const inline =
      /\s+style="position: absolute; left: 0; top: 0; clip: rect\(0 0 0 0\); clip-path: inset\(50%\); overflow: hidden; white-space: nowrap; width: 1px; height: 1px"/u;
    if (!source.includes('id="svelte-announcer"') || !inline.test(source))
      this.error(
        "Recheck the SvelteKit announcer before building the Control Room",
      );
    return { code: source.replace(inline, ""), map: null };
  },
};

export default defineConfig(({ mode }) => {
  const desktop = mode === "desktop";
  return {
    root: fileURLToPath(new URL(".", import.meta.url)),
    plugins: [
      externalAnnouncerStyle,
      sveltekit({
        adapter: desktop
          ? staticAdapter({
              pages: fileURLToPath(
                new URL("../dist/desktop/renderer", import.meta.url),
              ),
            })
          : adapter({
              out: fileURLToPath(
                new URL("../dist/control-room/web/", import.meta.url),
              ),
              envPrefix: "FACTORY_CONTROL_ROOM_",
              precompress: false,
            }),
        outDir: desktop
          ? "../.cache/desktop-kit"
          : "../.cache/control-room-kit",
        files: {
          src: ".",
          assets: "static",
          ...(desktop
            ? { routes: "desktop", hooks: { server: "desktop/hooks.server" } }
            : {}),
        },
        env: { dir: "../.cache/control-room-kit" },
        csp: { mode: "hash", directives: { "script-src": ["self"] } },
        serviceWorker: { register: false },
        version: { pollInterval: 0 },
      }),
    ],
    build: { sourcemap: false, assetsInlineLimit: 0 },
  };
});
