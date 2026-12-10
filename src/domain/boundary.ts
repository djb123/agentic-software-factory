import type { VersionedReference } from "./contracts.js";

export function hasFields(
  value: unknown,
  required: readonly string[],
  optional: readonly string[] = [],
): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return (
    (prototype === Object.prototype || prototype === null) &&
    required.every((key) => Object.hasOwn(value, key)) &&
    Reflect.ownKeys(value).every((key) => {
      const field = Object.getOwnPropertyDescriptor(value, key);
      return (
        typeof key === "string" &&
        (required.includes(key) || optional.includes(key)) &&
        field?.enumerable === true &&
        Object.hasOwn(field, "value")
      );
    })
  );
}

export function listOf<T>(
  value: unknown,
  isItem: (item: unknown) => item is T,
): value is readonly T[] {
  if (
    !Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Array.prototype ||
    Reflect.ownKeys(value).length !== value.length + 1
  ) {
    return false;
  }
  for (let index = 0; index < value.length; index++) {
    const item = Object.getOwnPropertyDescriptor(value, index);
    if (
      item?.enumerable !== true ||
      !Object.hasOwn(item, "value") ||
      !isItem(item.value)
    ) {
      return false;
    }
  }
  return true;
}

export function isId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/u.test(value)
  );
}

export function uniqueBy<T>(
  values: readonly T[],
  key: (value: T) => string,
): boolean {
  return new Set(values.map(key)).size === values.length;
}

export function isIdList(value: unknown): value is readonly string[] {
  return listOf(value, isId) && new Set(value).size === value.length;
}

export function isReference(value: unknown): value is VersionedReference {
  return (
    hasFields(value, ["id", "version"]) && isId(value.id) && isId(value.version)
  );
}

export function isReferenceList(
  value: unknown,
): value is readonly VersionedReference[] {
  return listOf(value, isReference) && uniqueBy(value, (ref) => ref.id);
}

export function hasReference(
  references: readonly VersionedReference[],
  candidate: VersionedReference,
): boolean {
  return references.some(
    (ref) => ref.id === candidate.id && ref.version === candidate.version,
  );
}

export function isPositiveInteger(value: unknown): value is number {
  return isNonnegativeInteger(value) && value > 0;
}

export function isNonnegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
