/** A problem the caller can fix; the HTTP edge reports it as 400. */
export class InputError extends Error {}

/** The resource doesn't exist or the caller may not know that it does (404). */
export class NotFoundError extends Error {}

/** The caller is authenticated but lacks the required scope (403). */
export class ForbiddenError extends Error {}

/** The resource exists but isn't in a state that allows this yet (409). */
export class ConflictError extends Error {}

/** The resource existed and is gone for good (410), e.g. a relayed file. */
export class GoneError extends Error {}
