// Managed menu setup offer ("نجهّز منيوك عنك") — Phase 4.
// The WhatsApp number is the same support number already published in the
// marketing footer (a source-contract test keeps the two in sync).
//
// OWNER DECISIONS STILL OPEN (do not treat as final):
// - Price: intentionally not shown; the offer asks for a quote until Ahmed
//   approves a fixed price.
// - Turnaround: 48 hours is proposed copy, editable in one place below.

export const SUPPORT_WHATSAPP_NUMBER = "966549598318";

/** Proposed turnaround in hours; owner-editable, not yet an approved promise. */
export const MANAGED_SETUP_TURNAROUND_HOURS = 48;

export function managedSetupWhatsAppUrl(lang: "ar" | "en"): string {
  const message =
    lang === "ar"
      ? "مرحباً Menuun، أريد خدمة تجهيز المنيو عني. سأرسل صور أو ملف المنيو الحالي هنا."
      : "Hello Menuun, I would like the managed menu setup service. I will send photos or a file of my current menu here.";
  return `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
