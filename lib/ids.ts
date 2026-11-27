const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Dependency-free so it can be used outside Next.js (e.g. scripts/). */
export function isUuid(value: string) {
  return UUID.test(value);
}
