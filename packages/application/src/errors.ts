/** A problem the caller can fix; the HTTP edge reports it as 400. */
export class InputError extends Error {}

/** The resource doesn't exist or the caller may not know that it does (404). */
export class NotFoundError extends Error {}

/** The caller is authenticated but lacks the required scope (403). */
export class ForbiddenError extends Error {}
