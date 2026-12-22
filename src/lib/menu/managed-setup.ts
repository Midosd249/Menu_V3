// Managed menu setup offer ("نجهّز منيوك عنك") — Phase 4.
// The WhatsApp number is the same support number already published in the
// marketing footer (a source-contract test keeps the two in sync).
//
// Owner-approved 2026-12-22: ready within 48 hours of receiving the complete
// menu, quote-only («اطلب عرضاً») with no displayed price. Price stays
// unshown until Ahmed approves a fixed price.

export const SUPPORT_WHATSAPP_NUMBER = "966549598318";

/** Owner-approved turnaround promise in hours (approved 2026-12-22). */
export const MANAGED_SETUP_TURNAROUND_HOURS = 48;

export function managedSetupWhatsAppUrl(lang: "ar" | "en"): string {
  const message =
    lang === "ar"
      ? "مرحباً Menuun، أريد خدمة تجهيز المنيو عني. سأرسل صور أو ملف المنيو الحالي هنا."
      : "Hello Menuun, I would like the managed menu setup service. I will send photos or a file of my current menu here.";
  return `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
