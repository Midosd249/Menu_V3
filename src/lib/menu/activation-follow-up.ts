import { normalizePhoneDigits } from "./public-actions.ts";

/**
 * Activation follow-up inbox (Phase 1): pure stage derivation and
 * owner-initiated contact-link builders. No message is ever sent by
 * the system; links are opened manually by the platform owner.
 */

export type ActivationStage =
  | "registered_no_workspace"
  | "workspace_no_products"
  | "products_unpublished"
  | "published";

export const ACTIVATION_STAGE_LABELS: Record<ActivationStage, string> = {
  registered_no_workspace: "سجّل ولم ينشئ مساحة",
  workspace_no_products: "مساحة بلا أصناف",
  products_unpublished: "أصناف بلا نشر",
  published: "منشور",
};

export function deriveActivationStage(input: {
  hasTenant: boolean;
  productCount: number;
  isPublished: boolean;
}): ActivationStage {
  if (!input.hasTenant) return "registered_no_workspace";
  if (input.isPublished) return "published";
  if (input.productCount > 0) return "products_unpublished";
  return "workspace_no_products";
}

export function isIncompleteStage(stage: ActivationStage): boolean {
  return stage !== "published";
}

function displayName(ownerName: string, restaurantName: string): string {
  return restaurantName.trim() || ownerName.trim() || "مطعمكم";
}

export function activationMessage(input: {
  stage: ActivationStage;
  ownerName: string;
  restaurantName: string;
}): string {
  const name = displayName(input.ownerName, input.restaurantName);
  const greeting = input.ownerName.trim()
    ? `مرحباً ${input.ownerName.trim()}، معك فريق Menuun.`
    : "مرحباً، معك فريق Menuun.";
  switch (input.stage) {
    case "registered_no_workspace":
      return `${greeting} لاحظنا أنك أنشأت حسابك ولم تكمل إعداد مساحة مطعمك بعد. الإعداد يأخذ دقائق، وإذا واجهتك أي خطوة صعبة يسعدنا مساعدتك مباشرة. هل تفضل أن نكمل معك الآن؟`;
    case "workspace_no_products":
      return `${greeting} مساحة «${name}» جاهزة وبقيت إضافة أصناف المنيو. يمكنك تصوير منيوك الحالي ورفعه ليُستخرج تلقائياً، أو إرساله لنا ونساعدك في إدخاله. ما الطريقة الأنسب لك؟`;
    case "products_unpublished":
      return `${greeting} منيو «${name}» فيه أصناف جاهزة لكنه غير منشور بعد، فلا يراه ضيوفك. خطوة النشر واحدة من إعدادات Studio، وإذا أردت نراجع المنيو معك قبل النشر.`;
    case "published":
      return `${greeting} منيو «${name}» منشور، شكراً لثقتك بـMenuun. إذا احتجت أي مساعدة في تطوير المنيو أو مشاركة رمز QR فنحن جاهزون.`;
  }
}

export function buildActivationWhatsAppUrl(input: {
  phone: string;
  stage: ActivationStage;
  ownerName: string;
  restaurantName: string;
}): string | null {
  const digits = normalizePhoneDigits(input.phone, "SA");
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(activationMessage(input))}`;
}

export function buildActivationMailtoUrl(input: {
  email: string;
  stage: ActivationStage;
  ownerName: string;
  restaurantName: string;
}): string | null {
  const email = input.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const name = displayName(input.ownerName, input.restaurantName);
  const subject =
    input.stage === "published"
      ? `Menuun — منيو «${name}»`
      : `Menuun — أكمل إعداد منيو «${name}»`;
  const body = `${activationMessage(input)}\n\nيمكنك المتابعة من حسابك في menuun.com، أو الرد على هذه الرسالة وسنساعدك.`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
