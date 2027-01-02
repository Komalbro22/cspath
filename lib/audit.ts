export const AUDIT_ACTOR_TYPES = [
  "admin",
  "moderator",
  "contributor",
  "student",
  "api_key",
  "system",
] as const;

export type AuditActorType = (typeof AUDIT_ACTOR_TYPES)[number];

export const AUDIT_ACTIONS = [
  "create",
  "update",
  "delete",
  "publish",
  "unpublish",
  "approve",
  "reject",
  "role_change",
  "login",
  "other",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_RESOURCE_TYPES = [
  "chapter",
  "lecture",
  "note",
  "study_note",
  "question",
  "quiz_question",
  "format",
  "update",
  "submission",
  "report",
  "user",
  "course",
  "paper",
  "attempt",
  "elective_slot",
  "api_key",
  "contributor_points",
] as const;

export type AuditResourceType = (typeof AUDIT_RESOURCE_TYPES)[number];

export const AUDIT_HTML_TRUNCATE_LIMIT = 500;

const SENSITIVE_KEY_PATTERN =
  /(secret|password|passwd|token|api_?key|raw_?key|key_?hash|authorization|cookie|email_?body|service_?role)/i;

const HTML_OR_LONG_FIELDS = new Set([
  "body_html",
  "raw_html",
  "sanitized_html",
  "question_html",
  "answer_html",
  "explanation_html",
]);

export function truncateAuditValue(value: unknown, fieldName = ""): unknown {
  if (typeof value === "string") {
    const isHtmlField = HTML_OR_LONG_FIELDS.has(fieldName);
    const limit = isHtmlField ? AUDIT_HTML_TRUNCATE_LIMIT : 1000;
    if (value.length > limit) {
      return `${value.slice(0, limit)}… [truncated, ${value.length} chars]`;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => truncateAuditValue(item));
  }
  if (value && typeof value === "object") {
    return redactSensitiveFields(value as Record<string, unknown>);
  }
  return value;
}

export function isSensitiveAuditKey(key: string): boolean {
  // Safe display metadata is allowed explicitly.
  if (key === "api_key_name" || key === "api_key_id" || key === "key_prefix") {
    return false;
  }
  return SENSITIVE_KEY_PATTERN.test(key);
}

export function redactSensitiveFields(
  input: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (isSensitiveAuditKey(k)) {
      continue;
    }
    if (v === undefined) continue;
    out[k] = truncateAuditValue(v, k);
  }
  return out;
}

export function computeFieldDiff(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
  keys?: string[]
): Record<string, { old: unknown; new: unknown }> {
  const diff: Record<string, { old: unknown; new: unknown }> = {};
  const allKeys =
    keys ??
    Array.from(
      new Set([
        ...Object.keys(before ?? {}),
        ...Object.keys(after ?? {}),
      ])
    );

  for (const key of allKeys) {
    if (key === "updated_at" || key === "created_at") continue;
    if (isSensitiveAuditKey(key)) continue;

    const oldVal = before?.[key];
    const newVal = after?.[key];

    if (JSON.stringify(oldVal) === JSON.stringify(newVal)) continue;

    diff[key] = {
      old: oldVal === undefined ? null : truncateAuditValue(oldVal, key),
      new: newVal === undefined ? null : truncateAuditValue(newVal, key),
    };
  }
  return diff;
}

export function snapshotForCreate(
  row: Record<string, unknown>
): Record<string, unknown> {
  const safe = redactSensitiveFields(row);
  delete safe.created_at;
  delete safe.updated_at;
  return safe;
}

export function snapshotForDelete(
  row: Record<string, unknown>
): Record<string, unknown> {
  const safe = redactSensitiveFields(row);
  delete safe.created_at;
  delete safe.updated_at;
  return safe;
}

export function formatAuditActorLabel(entry: {
  actor_type: string;
  actor_name?: string | null;
  actor_email?: string | null;
  api_key_name?: string | null;
}): string {
  if (entry.actor_type === "api_key") {
    return `🤖 ${entry.api_key_name || "API Key"}`;
  }
  if (entry.actor_type === "system") {
    return "System";
  }
  const name = entry.actor_name?.trim();
  const email = entry.actor_email?.trim();
  if (name && email && name !== email) return `${name} (${email})`;
  return email || name || entry.actor_type;
}

export function summarizeAuditChanges(
  action: string,
  changes: unknown
): string {
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
    return "";
  }
  const entries = Object.entries(changes as Record<string, unknown>);
  if (entries.length === 0) return "";
  if (action === "update" || action === "role_change" || action === "publish" || action === "unpublish") {
    return entries
      .slice(0, 4)
      .map(([field]) => field)
      .join(", ") + (entries.length > 4 ? ` +${entries.length - 4} more` : "");
  }
  return entries
    .slice(0, 3)
    .map(([field]) => field)
    .join(", ") + (entries.length > 3 ? ` +${entries.length - 3} more` : "");
}

export function isAuditActorType(val: string): val is AuditActorType {
  return (AUDIT_ACTOR_TYPES as readonly string[]).includes(val);
}

export function isAuditAction(val: string): val is AuditAction {
  return (AUDIT_ACTIONS as readonly string[]).includes(val);
}

export function isAuditResourceType(val: string): val is AuditResourceType {
  return (AUDIT_RESOURCE_TYPES as readonly string[]).includes(val);
}
