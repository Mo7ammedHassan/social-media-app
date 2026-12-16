export type CursorPaginationParseResult =
  | { ok: true; limit: number; cursor?: number }
  | { ok: false; message: string };

/**
 * Parses cursor-based pagination query params (`limit` 1..50 default 10, positive int `cursor`).
 * Treats omitted or empty/whitespace-only query strings (e.g. `?cursor=`) as omitted,
 * while rejecting explicit invalid values (`0`, negative, float, non-numeric).
 */
export const parseCursorPaginationQuery = (
  query: Record<string, unknown>,
  defaultLimit = 10,
  maxLimit = 50,
): CursorPaginationParseResult => {
  let limit = defaultLimit;
  if (query.limit !== undefined) {
    if (typeof query.limit !== "string") {
      return {
        ok: false,
        message: `Limit must be an integer between 1 and ${maxLimit}`,
      };
    }
    const trimmed = query.limit.trim();
    if (trimmed !== "") {
      limit = Number(trimmed);
      if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) {
        return {
          ok: false,
          message: `Limit must be an integer between 1 and ${maxLimit}`,
        };
      }
    }
  }

  let cursor: number | undefined;
  if (query.cursor !== undefined) {
    if (typeof query.cursor !== "string") {
      return {
        ok: false,
        message: "A valid cursor is required",
      };
    }
    const trimmed = query.cursor.trim();
    if (trimmed !== "") {
      cursor = Number(trimmed);
      if (!Number.isInteger(cursor) || cursor <= 0) {
        return {
          ok: false,
          message: "A valid cursor is required",
        };
      }
    }
  }

  return { ok: true, limit, cursor };
};
