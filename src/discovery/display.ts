// The display encoding never changes the owner's bytes.
export const controls = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
export function safeInline(value: string) {
  return value
    .replaceAll("<", "<<")
    .replace(
      controls,
      (char) =>
        `<U+${char.codePointAt(0)?.toString(16).toUpperCase().padStart(4, "0")}>`,
    );
}
export function safeBody(body: string) {
  return body.split("\n").map(safeInline).join("\n");
}
