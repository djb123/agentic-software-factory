# Simar UI CSS (temporary vendoring)

Simar UI by **Chris Simari**. The maintainer approved temporarily vendoring
only the compiled stylesheet for [Issue #56](https://github.com/djb123/agentic-software-factory/issues/56)
because the unscoped npm registry package returned 404.

- Source: [`dist/simar-ui.min.css` at commit `4d6bcb5`](https://github.com/roboteight/simar-ui/blob/4d6bcb5cba9d93a25c271b17b6ce5e1182e14cc4/dist/simar-ui.min.css).
- Version declared by the [pinned upstream manifest](https://github.com/roboteight/simar-ui/blob/4d6bcb5cba9d93a25c271b17b6ce5e1182e14cc4/package.json): 1.2.1.
- SHA-256 (original bytes, including UTF-8 BOM):
  `a089b9735caf04f99cda284474d17799d80fcfe365b6fc2bdb3cf39a282baaed`.
- Upstream [MIT license](LICENSE) and [third-party notices](THIRD_PARTY_LICENSES.md)
  are preserved. The demo, JavaScript, icons, fonts, maps and charts are not
  vendored. The stylesheet has no `@import` or `url()` rules.

When a normal npm release exists, verify the exact published version, tarball
integrity and provenance, CSS export, files, scripts, notices, and advisory
impact. Replace the local stylesheet import with the verified stylesheet-only
export (not the package root), pin and lock the npm version, retain applicable
notices, and repeat build, CSP, browser request and accessibility checks before
removing this temporary copy.
