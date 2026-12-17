import { createHash } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  opendirSync,
  readSync,
  realpathSync,
} from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import {
  hasFields,
  isIdList,
  isReference,
  listOf,
  uniqueBy,
} from "../domain/boundary.js";
import type { Assignment, VersionedReference } from "../domain/contracts.js";
import {
  foundationalLicenseSha256,
  foundationalSkillIndex,
  type FoundationalSkillEntry,
} from "./foundational-index.js";
import {
  selectAssignmentSkills,
  type ReviewedSkill,
  type SkillSelection,
} from "./select-assignment-skills.js";

const maxSkillFileBytes = 4096;
const maxLicenseFileBytes = 12288;
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const approvedIds = new Set<string>(
  foundationalSkillIndex.map(({ ref }) => ref.id),
);
const packageFiles = ["SKILL.md", "LICENSE"] as const;
type PackageFile = (typeof packageFiles)[number];

type FileFailure =
  | "unreadable-package-file"
  | "package-file-too-large"
  | "invalid-utf8"
  | "content-mismatch";

type CatalogFailure =
  | { readonly code: "invalid-catalog-index" | "invalid-catalog-root" }
  | { readonly code: "invalid-package-inventory"; readonly skillId: string }
  | {
      readonly code:
        | FileFailure
        | "invalid-frontmatter"
        | "unsupported-instruction-reference";
      readonly skillId: string;
      readonly file: PackageFile;
    };

export type FoundationalCatalogResult =
  | { readonly status: "blocked"; readonly reason: CatalogFailure }
  | {
      readonly status: "validated";
      readonly knownSkills: readonly VersionedReference[];
      /** No filesystem access: selection uses the private, validated snapshot. */
      select(
        assignment: Pick<Assignment, "responsibilities" | "skills">,
        routes: unknown,
        budget: unknown,
      ): SkillSelection;
    };

function blocked(reason: CatalogFailure): FoundationalCatalogResult {
  return { status: "blocked", reason };
}

function isDescription(value: unknown): value is string {
  return (
    typeof value === "string" && value.length <= 256 && value.trim().length > 0
  );
}

function isIndexEntry(value: unknown): value is FoundationalSkillEntry {
  return (
    hasFields(value, [
      "ref",
      "packagePath",
      "skillSha256",
      "authoringIssue",
      "relevantResponsibilities",
      "contextNeeds",
      "evidence",
    ]) &&
    isReference(value.ref) &&
    approvedIds.has(value.ref.id) &&
    /^(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})$/u.test(
      value.ref.version,
    ) &&
    value.packagePath === `skills/${value.ref.id}` &&
    typeof value.skillSha256 === "string" &&
    /^[0-9a-f]{64}$/u.test(value.skillSha256) &&
    (value.authoringIssue === 37 ||
      value.authoringIssue === 39 ||
      value.authoringIssue === 61) &&
    Array.isArray(value.relevantResponsibilities) &&
    value.relevantResponsibilities.length <= 4 &&
    isIdList(value.relevantResponsibilities) &&
    isDescription(value.contextNeeds) &&
    isDescription(value.evidence)
  );
}

function isCatalogRoot(root: string): boolean {
  try {
    return (
      isAbsolute(root) &&
      resolve(root) === root &&
      realpathSync(root) === root &&
      lstatSync(join(root, "skills")).isDirectory() &&
      Boolean(constants.O_NOFOLLOW && constants.O_NONBLOCK)
    );
  } catch {
    return false;
  }
}

function hasExactInventory(path: string): boolean {
  try {
    if (!lstatSync(path).isDirectory()) return false;
    const directory = opendirSync(path, { bufferSize: 3 });
    try {
      const names = new Set<string>(packageFiles);
      for (let i = 0; i < packageFiles.length; i++) {
        const entry = directory.readSync();
        if (!entry?.isFile() || !names.delete(entry.name)) return false;
      }
      return directory.readSync() === null;
    } finally {
      directory.closeSync();
    }
  } catch {
    return false;
  }
}

function readReviewedText(
  path: string,
  maxBytes: number,
  sha256: string,
): { text: string } | { code: FileFailure } {
  let bytes: Buffer;
  try {
    const fd = openSync(
      path,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      const stat = fstatSync(fd);
      if (!stat.isFile() || stat.nlink !== 1)
        return { code: "unreadable-package-file" };
      if (stat.size > maxBytes) return { code: "package-file-too-large" };
      const buffer = Buffer.alloc(maxBytes + 1);
      let size = 0;
      while (size < buffer.length) {
        const read = readSync(fd, buffer, size, buffer.length - size, null);
        if (read === 0) break;
        size += read;
      }
      if (size > maxBytes) return { code: "package-file-too-large" };
      bytes = buffer.subarray(0, size);
    } finally {
      closeSync(fd);
    }
  } catch {
    return { code: "unreadable-package-file" };
  }
  let text: string;
  try {
    text = decoder.decode(bytes);
  } catch {
    return { code: "invalid-utf8" };
  }
  if (createHash("sha256").update(bytes).digest("hex") !== sha256) {
    return { code: "content-mismatch" };
  }
  return { text };
}

// A literal subset for these authored files, not a YAML parser. No extra keys,
// alternate indentation, comments, aliases, folding, or implicit scalar types.
const frontmatter =
  /^---\nname: (?<name>[a-z][a-z0-9-]{0,63})\ndescription: (?<description>[A-Za-z][A-Za-z0-9 ,.'();/-]{0,1023})\nlicense: Apache-2\.0\nmetadata:\n {2}author: Agentic Software Factory contributors\n {2}version: "(?<version>[0-9.]+)"\n---\n/u;

function hasUnsupportedReferences(body: string): boolean {
  // No Markdown links, HTML, escapes, code blocks, URIs or explicit package paths.
  const prose = body.replace(/`[A-Za-z][A-Za-z0-9-]*`/gu, "");
  return (
    /[[\]<>\\`]/u.test(prose) ||
    /\b(?:[a-z][a-z0-9+.-]*:\/\/|(?:https?|file|mailto):)/iu.test(prose) ||
    /(?:^|\s)(?:\.{1,2}\/|\/)|\b(?:references|scripts|assets)\/|\b[\w-]+\.[a-z][a-z0-9]+\b/iu.test(
      prose,
    )
  );
}

/** Read only the reviewed package paths under a canonical trusted checkout. */
export function loadFoundationalSkillCatalog(
  repositoryRoot: string,
  index: unknown = foundationalSkillIndex,
): FoundationalCatalogResult {
  if (
    !Array.isArray(index) ||
    index.length !== approvedIds.size ||
    !listOf(index, isIndexEntry) ||
    !uniqueBy(index, ({ ref }) => ref.id)
  ) {
    return blocked({ code: "invalid-catalog-index" });
  }
  if (!isCatalogRoot(repositoryRoot))
    return blocked({ code: "invalid-catalog-root" });

  const catalog = new Map<string, ReviewedSkill>();
  const entries = new Map(index.map((entry) => [entry.ref.id, entry]));
  for (const [skillId, entry] of [...entries].sort(([a], [b]) =>
    a < b ? -1 : 1,
  )) {
    const { ref, skillSha256, relevantResponsibilities } = entry;
    const packageDirectory = join(repositoryRoot, entry.packagePath);
    if (!hasExactInventory(packageDirectory)) {
      return blocked({ code: "invalid-package-inventory", skillId });
    }
    const skill = readReviewedText(
      join(packageDirectory, "SKILL.md"),
      maxSkillFileBytes,
      skillSha256,
    );
    if ("code" in skill)
      return blocked({ code: skill.code, skillId, file: "SKILL.md" });
    const license = readReviewedText(
      join(packageDirectory, "LICENSE"),
      maxLicenseFileBytes,
      foundationalLicenseSha256,
    );
    if ("code" in license)
      return blocked({ code: license.code, skillId, file: "LICENSE" });

    const match = frontmatter.exec(skill.text);
    const body = match ? skill.text.slice(match[0].length) : "";
    if (
      !match?.groups?.description?.trimEnd().includes(" ") ||
      match.groups.name !== ref.id ||
      match.groups.version !== ref.version ||
      body.trim().length === 0 ||
      /\p{Cc}/u.test(body.replace(/[\n\t]/gu, ""))
    ) {
      return blocked({
        code: "invalid-frontmatter",
        skillId,
        file: "SKILL.md",
      });
    }
    if (hasUnsupportedReferences(body)) {
      return blocked({
        code: "unsupported-instruction-reference",
        skillId,
        file: "SKILL.md",
      });
    }
    catalog.set(skillId, {
      ref: { ...ref },
      content: { skillSha256, licenseSha256: foundationalLicenseSha256 },
      bytes: Buffer.byteLength(body, "utf8"),
      body,
      relevantResponsibilities: [...relevantResponsibilities],
    });
  }
  return {
    status: "validated",
    knownSkills: [...catalog.values()].map(({ ref }) => ({ ...ref })),
    select: (assignment, routes, budget) =>
      selectAssignmentSkills(catalog, assignment, routes, budget),
  };
}
