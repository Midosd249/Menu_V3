import type { ComponentPropsWithoutRef } from "react";
import logoAr from "../../assets/brand/menuun/final/menuun-logo-ar.svg";
import logoEn from "../../assets/brand/menuun/final/menuun-logo-en.svg";

type MenuunLogoProps = Omit<ComponentPropsWithoutRef<"img">, "src" | "alt"> & {
  lang: "ar" | "en";
  /** Set when a labelled ancestor (e.g. a home link) already names the logo,
   * so assistive tech does not announce the same brand twice on one page. */
  decorative?: boolean;
};

export function MenuunLogo({ lang, decorative = false, ...props }: MenuunLogoProps) {
  return (
    <img
      {...props}
      src={lang === "ar" ? logoAr : logoEn}
      alt={decorative ? "" : lang === "ar" ? "Menuun — منيو رقمي للمطاعم والكافيهات" : "Menuun"}
      aria-hidden={decorative || undefined}
      role="img"
    />
  );
}
