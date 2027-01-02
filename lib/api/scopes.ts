import crypto from "node:crypto";

export const API_SCOPES = [
  "courses:read",
  "chapters:read",
  "chapters:write",
  "notes:read",
  "notes:write",
  "study_notes:read",
  "study_notes:write",
  "questions:read",
  "questions:write",
  "formats:read",
  "formats:write",
  "quiz_questions:read",
  "quiz_questions:write",
  "lectures:read",
  "lectures:write",
  "lectures:freshness",
  "lectures:update_notes",
  "updates:read",
  "updates:write",
  "submissions:read",
  "submissions:write",
  "reports:read",
  "reports:write",
  "contributors:read",
  "contributors:write",
  "roles:write",
  "audit:read",
  "analytics:read",
  "admin:*",
] as const;

export type ApiScope = (typeof API_SCOPES)[number];

const SCOPE_SET: ReadonlySet<string> = new Set(API_SCOPES);

export function isApiScope(value: string): value is ApiScope {
  return SCOPE_SET.has(value);
}

export function normalizeScopes(input: string[]): ApiScope[] {
  const unique = new Set<ApiScope>();
  for (const s of input) {
    const trimmed = s.trim();
    if (isApiScope(trimmed)) unique.add(trimmed);
  }
  return Array.from(unique);
}

/**
 * Checks whether granted scopes satisfy a required scope.
 * - "admin:*" grants everything.
 * - "<resource>:write" also satisfies "<resource>:read".
 */
export function hasScope(granted: readonly string[], required: ApiScope): boolean {
  if (granted.includes("admin:*")) return true;
  if (granted.includes(required)) return true;
  if (required.endsWith(":read")) {
    const writeEquiv = required.replace(/:read$/, ":write");
    if (granted.includes(writeEquiv)) return true;
  }
  return false;
}

export function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

/**
 * Generates a high-entropy API key prefixed with `csp_live_`.
 * Returns rawKey (show ONCE), keyPrefix (safe display), and keyHash (SHA-256 to store).
 */
export function generateApiKey(): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const token = crypto.randomBytes(28).toString("base64url");
  const rawKey = `csp_live_${token}`;
  return {
    rawKey,
    keyPrefix: `${rawKey.slice(0, 15)}…`,
    keyHash: sha256Hex(rawKey),
  };
}

/** Constant-time string comparison for hashes when needed. */
export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(csp_live_[A-Za-z0-9_-]{20,})$/);
  return match ? match[1] : null;
}

/** Canonical JSON serializer for deterministic idempotency request hashing. */
export function stableJsonStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableJsonStringify(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJsonStringify(v)}`).join(",")}}`;
}
