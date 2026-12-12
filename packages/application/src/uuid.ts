const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeUuid(value: string): string | null {
  return value.length === 36 && uuidPattern.test(value)
    ? value.toLowerCase()
    : null;
}
