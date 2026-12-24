import { MapPin, MessageCircle, Phone } from "lucide-react";
import { FacebookBrandIcon, InstagramBrandIcon, SnapchatBrandIcon, TikTokBrandIcon, WebsiteIcon } from "@/components/brand-icons";
import { recordPublicEvent } from "@/lib/menu/public";
import { ACTIVE_EXPERIMENT } from "@/lib/menu/experiment";
import { getPublicActions } from "@/lib/menu/public-actions";
import type { Branch, Lang, PublicTenant } from "@/lib/menu/types";
import { cn } from "@/lib/utils";

type PublicActionLinksProps = {
  tenant: PublicTenant;
  branch: Branch;
  lang: Lang;
  preview?: boolean;
  className?: string;
  experimentVariant?: "control" | "prominent";
  /** Icon-only buttons (WhatsApp keeps its label) for compact menu headers. */
  compact?: boolean;
};

const ICONS = { whatsapp: MessageCircle, location: MapPin, phone: Phone, website: WebsiteIcon, instagram: InstagramBrandIcon, snapchat: SnapchatBrandIcon, facebook: FacebookBrandIcon, tiktok: TikTokBrandIcon };

export function PublicActionLinks({ tenant, branch, lang, preview = false, className, experimentVariant = "control", compact = false }: PublicActionLinksProps) {
  const actions = getPublicActions(tenant, branch, lang);

  if (!actions.length) return null;

  return (
    <nav aria-label={lang === "ar" ? "تواصل ومعلومات الفرع" : "Contact and branch information"} className={cn("flex flex-wrap items-center gap-2", className)}>
      {actions.map((action) => {
        const Icon = ICONS[action.key];
        const isExperimentTreatment = !preview && action.key === "whatsapp" && experimentVariant === "prominent";
        return (
          <a
            key={action.key}
            data-action-key={action.key}
            data-experiment={!preview && action.key === "whatsapp" ? ACTIVE_EXPERIMENT : undefined}
            data-experiment-variant={!preview && action.key === "whatsapp" ? experimentVariant : undefined}
            href={action.href}
            target={action.external ? "_blank" : undefined}
            rel={action.external ? "noopener noreferrer" : undefined}
            onClick={() => {
              if (!preview && action.key === "whatsapp") {
                void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, eventType: "whatsapp", lang } });
              }
            }}
            aria-label={compact && action.key !== "whatsapp" ? action.label : undefined}
            title={compact && action.key !== "whatsapp" ? action.label : undefined}
            className={cn(
              "inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-paper/70 px-4 text-sm font-medium text-ink-soft transition hover:-translate-y-0.5 hover:border-ink/30 hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
              compact && action.key !== "whatsapp" && "size-11 justify-center px-0",
              action.key === "whatsapp" && "border-accent/35 text-accent",
              isExperimentTreatment && "font-semibold shadow-sm",
            )}
          >
            <Icon className={compact && action.key !== "whatsapp" ? "size-5" : "size-4"} aria-hidden />
            {compact && action.key !== "whatsapp" ? null : <span>{action.label}</span>}
          </a>
        );
      })}
    </nav>
  );
}
