// Error text/stack can contain connection strings, SQL values, headers or input.
export function errorDiagnostic(error: unknown): { code?: string } {
  if (typeof error !== "object" || error === null || !("code" in error))
    return {};
  const { code } = error;
  return typeof code === "string" &&
    /^(?:[0-9A-Z]{5}|E[A-Z_]{2,30}|(?:ERR|FST|WS)_[A-Z_]{2,50})$/.test(code)
    ? { code }
    : {};
}
