// Support-request core (pure, testable): reasons, masking, signed session
// payload. Purpose per Ahmed 2027-01-02: full managed menu setup after the
// client supplies complete information, fixes, training, complaints —
// No other purpose is offered here.
export const SUPPORT_REASONS = ["managed_setup", "fix", "training", "complaint", "other"] as const;
export type SupportReason = (typeof SUPPORT_REASONS)[number];
export const SUPPORT_REASON_LABELS: Record<SupportReason, { ar: string; en: string }> = {
  managed_setup: { ar: "عمل منيوّي كاملاً عني بعد إعطائكم المعلومات كاملة", en: "Build my full menu for me after I supply complete information" },
  fix: { ar: "إصلاح مشكلة", en: "Fix a problem" },
  training: { ar: "تدريب على الاستخدام", en: "Training" },
  complaint: { ar: "شكوى", en: "Complaint" },
  other: { ar: "أخرى", en: "Other" },
};
export const SUPPORT_MODES = ["view", "edit"] as const;
export type SupportMode = (typeof SUPPORT_MODES)[number];
export const SUPPORT_HOURS = [24, 48, 168] as const;
export type SupportHours = (typeof SUPPORT_HOURS)[number];

export function defaultSupportMode(reason: SupportReason): SupportMode {
  return reason === "managed_setup" || reason === "fix" ? "edit" : "view";
}

/** Mask a customer phone/email for support mode: last 3 digits only. */
export function maskCustomerContact(value: string | null | undefined): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  if (raw.includes("@")) {
    const [name, domain] = raw.split("@");
    return `${name.slice(0, 1)}•••@${domain ?? ""}`;
  }
  const digits = raw.replace(/\D/g, "");
  if (digits.length <= 3) return "•••";
  return `••••••${digits.slice(-3)}`;
}

export type SupportSessionPayload = { grantId: string; tenantId: string; userId: string; exp: number };

export function encodeSupportSession(payload: SupportSessionPayload, sign: (data: string) => string): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${sign(body)}`;
}

export function decodeSupportSession(
  value: string | null | undefined,
  sign: (data: string) => string,
  now = Date.now(),
): SupportSessionPayload | null {
  if (!value) return null;
  const [body, signature, ...rest] = value.split(".");
  if (!body || !signature || rest.length) return null;
  const expected = sign(body);
  if (expected.length !== signature.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  if (diff !== 0) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SupportSessionPayload;
    if (!parsed.grantId || !parsed.tenantId || !parsed.userId || typeof parsed.exp !== "number") return null;
    if (parsed.exp <= now) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isSupportRole(role: string | null | undefined): boolean {
  return role === "support_view" || role === "support_edit";
}
