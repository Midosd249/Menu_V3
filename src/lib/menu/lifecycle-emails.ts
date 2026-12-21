// Pure lifecycle-email rules and templates for customer activation.
//
// This module has no server, database, or environment imports so eligibility
// and copy can be unit-tested directly. Sending, claiming, and persistence
// live in lifecycle-emails.server.ts.

export type LifecycleEmailKind = "welcome" | "unpublished_reminder" | "trial_ending";

export const LIFECYCLE_EMAIL_KINDS: LifecycleEmailKind[] = [
  "welcome",
  "unpublished_reminder",
  "trial_ending",
];

export type LifecycleCandidate = {
  userId: string;
  email: string;
  emailVerified: boolean;
  ownerName: string;
  banned: boolean;
  isPlatformAdmin: boolean;
  optedOut: boolean;
  tenantId: string;
  restaurantName: string;
  tenantCreatedAt: Date;
  isPublished: boolean;
  subscriptionStatus: string | null;
  trialEndsAt: Date | null;
  sentKinds: ReadonlySet<LifecycleEmailKind>;
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// Welcome only while the workspace is fresh; older tenants must not receive a
// stale welcome when the cron first starts running.
export const WELCOME_WINDOW_MS = 24 * HOUR_MS;
// Reminder from ~24h after workspace creation while still unpublished, with
// an upper bound so long-abandoned accounts are not emailed out of the blue.
export const REMINDER_MIN_AGE_MS = 24 * HOUR_MS;
export const REMINDER_MAX_AGE_MS = 14 * DAY_MS;
// Trial warning inside the final 3 days of the 14-day Pro trial.
export const TRIAL_WARNING_WINDOW_MS = 3 * DAY_MS;

/**
 * Returns at most one email kind due for this candidate right now.
 * Priority: trial_ending > unpublished_reminder > welcome, so a customer
 * never receives two lifecycle emails from the same run.
 */
export function dueLifecycleEmail(
  candidate: LifecycleCandidate,
  now: Date,
): LifecycleEmailKind | null {
  if (candidate.banned || candidate.isPlatformAdmin || candidate.optedOut) return null;
  if (!candidate.emailVerified || !candidate.email.includes("@")) return null;

  const tenantAgeMs = now.getTime() - candidate.tenantCreatedAt.getTime();
  if (tenantAgeMs < 0) return null;

  if (
    candidate.subscriptionStatus === "trialing" &&
    candidate.trialEndsAt &&
    !candidate.sentKinds.has("trial_ending")
  ) {
    const msUntilTrialEnd = candidate.trialEndsAt.getTime() - now.getTime();
    if (msUntilTrialEnd > 0 && msUntilTrialEnd <= TRIAL_WARNING_WINDOW_MS) {
      return "trial_ending";
    }
  }

  if (
    !candidate.isPublished &&
    !candidate.sentKinds.has("unpublished_reminder") &&
    tenantAgeMs >= REMINDER_MIN_AGE_MS &&
    tenantAgeMs <= REMINDER_MAX_AGE_MS
  ) {
    return "unpublished_reminder";
  }

  if (!candidate.sentKinds.has("welcome") && tenantAgeMs < WELCOME_WINDOW_MS) {
    return "welcome";
  }

  return null;
}

export type LifecycleEmailContent = {
  to: string;
  subject: string;
  preview: string;
  heading: string;
  body: string;
  actionLabel: string;
  actionUrl: string;
  footer: string;
};

export type LifecycleEmailContext = {
  lang: "ar" | "en";
  ownerName: string;
  restaurantName: string;
  appUrl: string;
  unsubscribeUrl: string;
  supportWhatsAppNumber: string;
  trialEndsAt?: Date | null;
};

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}

export function buildLifecycleEmail(
  kind: LifecycleEmailKind,
  to: string,
  context: LifecycleEmailContext,
): LifecycleEmailContent {
  const ar = context.lang === "ar";
  const appUrl = context.appUrl.replace(/\/+$/, "");
  const name = firstName(context.ownerName);
  const restaurant = context.restaurantName.trim();
  const greeting = ar
    ? `مرحباً${name ? ` ${name}` : ""}،`
    : `Hi${name ? ` ${name}` : ""},`;
  const footer = ar
    ? `تصلك هذه الرسالة لأن لديك حساباً في Menuun. لإيقاف رسائل المتابعة: ${context.unsubscribeUrl}`
    : `You receive this email because you have a Menuun account. To stop follow-up emails: ${context.unsubscribeUrl}`;

  if (kind === "welcome") {
    return {
      to,
      subject: ar
        ? `مساحة ${restaurant} جاهزة — صوّر منيوك ونجهزه معاً`
        : `Your ${restaurant} workspace is ready — photograph your menu`,
      preview: ar
        ? "أسرع طريقة لإكمال منيوك: صورة واحدة من المنيو الحالي."
        : "The fastest way to finish your menu: one photo of your current menu.",
      heading: ar ? "مساحة عملك جاهزة" : "Your workspace is ready",
      body: ar
        ? `${greeting} أنشأت مساحة ${restaurant} في Menuun، وبدأت تجربتك المجانية لخطة Pro لمدة 14 يوماً. أسرع خطوة تالية: صوّر منيوك الحالي وارفعه، وسيستخرج النظام الأصناف والأسعار تلقائياً لتراجعها قبل الحفظ. يمكنك أيضاً الإدخال يدوياً أو استيراد ملف CSV.`
        : `${greeting} you created the ${restaurant} workspace on Menuun, and your 14-day Pro trial has started. The fastest next step: photograph your current menu and upload it — items and prices are extracted automatically for your review before saving. You can also add items manually or import a CSV file.`,
      actionLabel: ar ? "استيراد المنيو من صورة" : "Import menu from a photo",
      actionUrl: `${appUrl}/studio/import`,
      footer,
    };
  }

  if (kind === "unpublished_reminder") {
    return {
      to,
      subject: ar
        ? `منيو ${restaurant} لم يُنشر بعد — خطوة واحدة تفصلك`
        : `Your ${restaurant} menu is not published yet — one step away`,
      preview: ar
        ? "أكمل الأصناف وانشر منيوك ليصل لعملائك عبر QR."
        : "Finish your items and publish so customers can reach your menu by QR.",
      heading: ar ? "منيوك بانتظار النشر" : "Your menu is waiting to be published",
      body: ar
        ? `${greeting} مساحة ${restaurant} جاهزة لكن المنيو لم يُنشر بعد، لذلك لا يستطيع عملاؤك رؤيته. إن لم تكمل الأصناف، صوّر منيوك الحالي وارفعه للاستخراج التلقائي، ثم راجع وانشر. يمكنك النشر حتى بعدد قليل من الأصناف وإكمال الباقي لاحقاً.`
        : `${greeting} the ${restaurant} workspace is ready but the menu is not published yet, so customers cannot see it. If your items are incomplete, photograph your current menu for automatic extraction, then review and publish. You can publish with just a few items and complete the rest later.`,
      actionLabel: ar ? "إكمال المنيو والنشر" : "Finish and publish your menu",
      actionUrl: `${appUrl}/studio`,
      footer,
    };
  }

  const trialEndLabel = context.trialEndsAt
    ? new Intl.DateTimeFormat(ar ? "ar-SA" : "en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Riyadh",
      }).format(context.trialEndsAt)
    : "";
  const upgradeMessage = ar
    ? `مرحباً، أريد ترقية حساب ${restaurant} في Menuun إلى خطة Pro بعد انتهاء التجربة.`
    : `Hi, I would like to upgrade the ${restaurant} Menuun account to Pro after the trial.`;
  return {
    to,
    subject: ar
      ? `تجربة Pro لمطعم ${restaurant} تنتهي قريباً`
      : `The Pro trial for ${restaurant} ends soon`,
    preview: ar
      ? "راسلنا عبر واتساب للترقية دون انقطاع."
      : "Message us on WhatsApp to upgrade without interruption.",
    heading: ar ? "تجربتك المجانية تنتهي قريباً" : "Your free trial ends soon",
    body: ar
      ? `${greeting} تجربة Pro المجانية لحساب ${restaurant}${trialEndLabel ? ` تنتهي بتاريخ ${trialEndLabel}` : " تنتهي قريباً"}. للاستمرار دون انقطاع، راسلنا عبر واتساب وسنفعّل اشتراكك يدوياً. منيوك وبياناتك محفوظة كما هي.`
      : `${greeting} the free Pro trial for ${restaurant}${trialEndLabel ? ` ends on ${trialEndLabel}` : " ends soon"}. To continue without interruption, message us on WhatsApp and we will activate your subscription manually. Your menu and data stay exactly as they are.`,
    actionLabel: ar ? "الترقية عبر واتساب" : "Upgrade via WhatsApp",
    actionUrl: `https://wa.me/${context.supportWhatsAppNumber}?text=${encodeURIComponent(upgradeMessage)}`,
    footer,
  };
}

/**
 * Constant-time check of a Vercel Cron `Authorization: Bearer <CRON_SECRET>`
 * header. Fails closed when the secret is missing or too short.
 */
export function isAuthorizedCronRequest(
  authorizationHeader: string | null,
  secret: string | undefined,
): boolean {
  if (!secret || secret.trim().length < 16) return false;
  if (!authorizationHeader) return false;
  const expected = `Bearer ${secret.trim()}`;
  if (authorizationHeader.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= authorizationHeader.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}
