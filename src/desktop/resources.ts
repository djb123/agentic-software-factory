import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, extname } from "node:path";

export const entry = "factory://app/index.html";
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};
export function digest(bytes: Uint8Array | string) {
  return createHash("sha256").update(bytes).digest("base64");
}
export function resources(root: string, manifest: Record<string, string>) {
  const assets = new Map<
    string,
    { bytes: Uint8Array<ArrayBuffer>; type: string }
  >();
  for (const [path, hash] of Object.entries(manifest)) {
    const type = mime[extname(path)];
    if (
      !type ||
      (path !== "index.html" &&
        !/^_app\/immutable\/(assets|entry|nodes|chunks)\/[a-zA-Z0-9._-]+\.(js|css|woff2|svg)$/u.test(
          path,
        ))
    )
      throw Error();
    const bytes = readFileSync(join(root, path));
    if (digest(bytes) !== hash) throw Error();
    assets.set("factory://app/" + path, { bytes: new Uint8Array(bytes), type });
  }
  const html = new TextDecoder().decode(assets.get(entry)!.bytes);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gu)];
  if (scripts.length !== 1) throw Error();
  const hash = "'sha256-" + digest(scripts[0]![1]!) + "'";
  if (!html.includes(hash)) throw Error();
  const csp =
    "default-src 'none'; script-src 'self' " +
    hash +
    "; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'; webrtc 'block'";
  return {
    has: (url: string) => assets.has(url),
    respond({ url, method }: Pick<Request, "url" | "method">) {
      const item = assets.get(url);
      if (!item || method !== "GET") return new Response(null, { status: 403 });
      return new Response(item.bytes, {
        headers: {
          "Content-Type": item.type,
          "Content-Security-Policy": csp,
          "X-Content-Type-Options": "nosniff",
          "X-DNS-Prefetch-Control": "off",
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      });
    },
  };
}
