import { test, expect } from "@playwright/test";

const BASE_URL = process.env.MENUUN_BRAND_BASE_URL ?? "http://127.0.0.1:8081";
const MARKETING_FOOTER = 'footer:not(.menuq-live-footer)';

async function expectFooterContract(page: import("@playwright/test").Page, language: "ar" | "en") {
  const footer = page.locator(MARKETING_FOOTER);
  const links = language === "ar"
    ? ["الباقات والأسعار", "المعاينة", "تسجيل الدخول", "شروط الاستخدام", "سياسة الخصوصية"]
    : ["Pricing", "Preview", "Sign in", "Terms of Service", "Privacy Policy"];

  await expect(footer).toContainText(language === "ar" ? "تواصل معنا" : "Contact");
  for (const label of links) await expect(footer).toContainText(label);
  const emailLink = footer.locator('a[href="mailto:ahmed.mohamed@menuun.com"]');
  await expect(emailLink).toHaveCount(1);
  await expect(emailLink).toHaveAccessibleName(language === "ar" ? "إرسال بريد إلكتروني" : "Send email");
  await expect(emailLink.locator("svg")).toBeVisible();
  const whatsappLink = footer.locator('a[href="https://wa.me/966549598318"]');
  await expect(whatsappLink).toHaveCount(1);
  await expect(whatsappLink).toHaveAccessibleName(language === "ar" ? "التواصل عبر واتساب" : "Contact us on WhatsApp");
  await expect(whatsappLink.locator("svg")).toBeVisible();
  await expect(footer.locator('a[href="/terms"]')).toHaveCount(1);
  await expect(footer.locator('a[href="/privacy"]')).toHaveCount(1);
  await expect(footer).not.toContainText("ahmed.mohamed@menuun.com");
  await expect(footer).not.toContainText("+966 54 959 8318");
  await expect(footer).toContainText(/© \d{4} Menuun/);
}

test.describe("Menuun customer-facing brand surfaces", () => {
  test("homepage renders the approved Menuun brand and footer in Arabic and English", async ({ page }) => {
    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("header a[aria-label=\"Menuun\"] img")).toBeVisible();
    await expect(page.getByRole("img", { name: /Menuun.*منيو رقمي للمطاعم والكافيهات/ })).toHaveCount(1);
    await expectFooterContract(page, "ar");
    await expect(page.locator("body")).not.toContainText("Menu V3");

    await page.goto(`${BASE_URL}/?lang=en`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.locator("header a[aria-label=\"Menuun\"] img")).toBeVisible();
    await expectFooterContract(page, "en");
    await expect(page.locator("body")).not.toContainText("Menu V3");
  });

  test("login renders the Menuun identity and footer in Arabic and English", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("img", { name: /Menuun.*منيو رقمي للمطاعم والكافيهات/ })).toBeVisible();
    await expectFooterContract(page, "ar");
    await expect(page.locator("body")).not.toContainText("Menu V3");

    await page.goto(`${BASE_URL}/login?lang=en`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("img", { name: "Menuun" })).toBeVisible();
    await expectFooterContract(page, "en");
    await expect(page.locator("body")).not.toContainText("Menu V3");
  });
});

const THEME_MATRIX_ROUTES = ["/", "/pricing", "/login", "/terms", "/privacy"] as const;
const THEME_MATRIX_LANGUAGES = ["ar", "en"] as const;
const THEME_MATRIX_THEMES = ["light", "dark"] as const;

for (const route of THEME_MATRIX_ROUTES) {
  for (const language of THEME_MATRIX_LANGUAGES) {
    for (const theme of THEME_MATRIX_THEMES) {
      test(`theme toggle is ready and language-independent on ${route} (${language}, ${theme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: "dark" });
        await page.addInitScript((preference) => localStorage.setItem("menu-theme", preference), theme);
        const query = language === "en" ? "?lang=en" : "";
        await page.goto(`${BASE_URL}${route}${query}`, { waitUntil: "domcontentloaded" });

        await expect(page.locator("html")).toHaveAttribute("dir", language === "ar" ? "rtl" : "ltr");
        await expect(page.locator("html")).toHaveAttribute("data-platform-theme", theme);

        const label = language === "ar"
          ? (theme === "dark" ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن")
          : (theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
        // The SSR control may be visible before React attaches its click handler.
        const toggle = page.locator("button[data-theme-toggle-ready]");
        await expect(toggle).toBeVisible();
        await expect(toggle, `Theme toggle readiness failed for ${route} (${language}, ${theme})`)
          .toHaveAttribute("data-theme-toggle-ready", "true", { timeout: 10000 });
        await expect(toggle).toHaveAttribute("aria-label", label);

        await toggle.click();
        const nextTheme = theme === "dark" ? "light" : "dark";
        await expect(page.locator("html")).toHaveAttribute("data-platform-theme", nextTheme);
        await expect.poll(() => page.evaluate(() => localStorage.getItem("menu-theme"))).toBe(nextTheme);
      });
    }
  }
}

test("theme preference survives route navigation and reload without resetting storage", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(`${BASE_URL}/pricing`, { waitUntil: "domcontentloaded" });

  // Seed the persisted preference once, then reload so the real root bootstrap
  // consumes it. Do not use addInitScript here: it runs on every navigation and
  // would overwrite the user's changed preference on the next document load.
  await page.evaluate(() => localStorage.setItem("menu-theme", "dark"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-platform-theme", "dark");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("menu-theme"))).toBe("dark");

  const toggle = page.locator("button[data-theme-toggle-ready]");
  await expect(toggle).toHaveAttribute("data-theme-toggle-ready", "true", { timeout: 10000 });
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-platform-theme", "light");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("menu-theme"))).toBe("light");

  await page.goto(`${BASE_URL}/terms?lang=en`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("html")).toHaveAttribute("data-platform-theme", "light");
  await expect(page.locator("button[data-theme-toggle-ready]")).toHaveAttribute("data-theme-toggle-ready", "true", { timeout: 10000 });
  await expect.poll(() => page.evaluate(() => localStorage.getItem("menu-theme"))).toBe("light");

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-platform-theme", "light");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("menu-theme"))).toBe("light");
});


test("dark homepage full-page screenshot preserves the embedded demo and footer contrast", async ({ page }, testInfo) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => localStorage.setItem("menu-theme", "dark"));
  await page.goto(BASE_URL, { waitUntil: "networkidle" });
  await expect(page.locator("html")).toHaveAttribute("data-platform-theme", "dark");

  const demo = page.locator(".menuq-live-menu");
  await expect(demo).toBeVisible();
  await expect(demo.locator(".menuq-live-intro h3")).toBeVisible();
  await expect(demo.locator(".menuq-live-product strong").first()).toBeVisible();
  const demoColors = await demo.evaluate((element) => ({
    title: getComputedStyle(element.querySelector(".menuq-live-intro h3")!).color,
    headerBackground: getComputedStyle(element.querySelector("header")!).backgroundColor,
    productText: getComputedStyle(element.querySelector(".menuq-live-product h5")!).color,
    productBackground: getComputedStyle(element.querySelector(".menuq-live-product")!).backgroundColor,
  }));
  expect(demoColors.title).toBe("rgb(23, 33, 29)");
  expect(demoColors.headerBackground).toBe("rgb(255, 253, 248)");
  expect(demoColors.productText).toBe("rgb(23, 33, 29)");
  expect(demoColors.productBackground).toBe("rgb(255, 255, 255)");

  const footerColors = await page.locator(MARKETING_FOOTER).evaluate((footer) => ({
    background: getComputedStyle(footer).backgroundColor,
    link: getComputedStyle(footer.querySelector("a")!).color,
  }));
  expect(footerColors.background).toBe("rgb(23, 27, 34)");
  expect(footerColors.link).toBe("rgb(208, 213, 221)");

  const footerLogo = page.locator('.menuq-home footer:not(.menuq-live-footer) a[aria-label="Menuun"]');
  await expect(footerLogo).toBeVisible();
  await expect(footerLogo).toHaveCSS("background-color", "rgb(255, 253, 248)");
  await expect(footerLogo).toHaveCSS("border-top-left-radius", "10.4px");

  await page.screenshot({ path: testInfo.outputPath("homepage-dark-full-page.png"), fullPage: true, animations: "disabled" });

  await page.goto(`${BASE_URL}/studio`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-platform-theme", "dark");
  await page.screenshot({ path: testInfo.outputPath("studio-dark-full-page.png"), fullPage: true, animations: "disabled" });
});


test("dark homepage keeps the original Menuun wordmark legible on a light brand plate", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("menu-theme", "dark"));
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-platform-theme", "dark");

  const logoLink = page.locator('.menuq-home > header a[aria-label="Menuun"]');
  const logo = logoLink.locator("img");
  await expect(logo).toBeVisible();
  await expect(logoLink).toHaveCSS("background-color", "rgb(255, 253, 248)");
  await expect(logoLink).toHaveCSS("border-top-left-radius", "10.4px");
  await expect(logoLink).toHaveCSS("padding-left", "8px");
});


test("dark login links remain visible, underlined, and high-contrast in Arabic and English", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => localStorage.setItem("menu-theme", "dark"));

  for (const language of ["ar", "en"] as const) {
    await page.goto(`${BASE_URL}/login${language === "en" ? "?lang=en" : ""}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("data-platform-theme", "dark");
    const links = page.locator("[data-auth-page] [data-auth-link]");
    await expect(links).toHaveCount(3);
    for (const link of await links.all()) {
      await expect(link).toBeVisible();
      await expect(link).toHaveCSS("color", "rgb(208, 213, 221)");
      await expect(link).toHaveCSS("text-decoration-line", "underline");
      const ratio = await link.evaluate((element) => {
        const channels = (value: string) => value.match(/\d+/g)!.slice(0, 3).map(Number);
        const foreground = channels(getComputedStyle(element).color);
        const background = channels(getComputedStyle(element.closest("[data-auth-page]")!).backgroundColor);
        const luminance = (rgb: number[]) => rgb.map((value) => value / 255).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
        const a = luminance(foreground);
        const b = luminance(background);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${BASE_URL}/login?lang=en`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("[data-auth-page] [data-auth-link]").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
});


test("login footer links remain reachable on short mobile viewports in light and dark themes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 650 });
  for (const theme of ["light", "dark"] as const) {
    for (const language of ["ar", "en"] as const) {
      const query = language === "en" ? "?lang=en" : "";
      await page.goto(`${BASE_URL}/login${query}`, { waitUntil: "domcontentloaded" });
      await page.evaluate((value) => localStorage.setItem("menu-theme", value), theme);
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.locator("html")).toHaveAttribute("data-platform-theme", theme);
      const footer = page.locator(MARKETING_FOOTER);
      const finalLink = footer.locator('a[href="/privacy"]');
      await expect(finalLink).toBeAttached();
      const documentBounds = await footer.evaluate((element) => ({
        bottom: element.getBoundingClientRect().bottom + window.scrollY,
        documentHeight: document.documentElement.scrollHeight,
      }));
      expect(documentBounds.bottom).toBeLessThanOrEqual(documentBounds.documentHeight + 1);
      await finalLink.scrollIntoViewIfNeeded();
      const linkBounds = await finalLink.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom, viewportHeight: window.innerHeight };
      });
      expect(linkBounds.top).toBeGreaterThanOrEqual(0);
      expect(linkBounds.bottom).toBeLessThanOrEqual(linkBounds.viewportHeight);
      const copyright = footer.locator("p").filter({ hasText: /Menuun/ }).last();
      await copyright.scrollIntoViewIfNeeded();
      await expect(copyright).toBeInViewport();
    }
  }
});


test("dark login footer text keeps accessible contrast on its light brand surface in Arabic and English", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("menu-theme", "dark"));

  for (const language of ["ar", "en"] as const) {
    await page.goto(`${BASE_URL}/login${language === "en" ? "?lang=en" : ""}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("data-platform-theme", "dark");

    const footer = page.locator("[data-auth-page] footer:not(.menuq-live-footer)");
    const background = await footer.evaluate((element) => getComputedStyle(element).backgroundColor);
    const contrastRatio = (foregroundColor: string, backgroundColor: string) => {
      const channels = (value: string) => value.match(/\d+/g)!.slice(0, 3).map(Number);
      const luminance = (rgb: number[]) => rgb
        .map((value) => value / 255)
        .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
        .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
      const foreground = luminance(channels(foregroundColor));
      const backdrop = luminance(channels(backgroundColor));
      return (Math.max(foreground, backdrop) + 0.05) / (Math.min(foreground, backdrop) + 0.05);
    };

    const assertReadableText = async (elements: import("@playwright/test").Locator) => {
      for (const element of await elements.all()) {
        await expect(element).toBeVisible();
        const color = await element.evaluate((node) => getComputedStyle(node).color);
        expect(contrastRatio(color, background)).toBeGreaterThanOrEqual(4.5);
      }
    };

    const textLinks = footer.locator('a:not([aria-label="Menuun"])');
    await expect(textLinks).toHaveCount(7);
    await assertReadableText(textLinks);
    await assertReadableText(footer.locator("a span"));
    await expect(footer.locator("h2")).toHaveCount(2);
    await assertReadableText(footer.locator("h2"));
    const footerCopy = footer.locator("p");
    await expect(footerCopy).toHaveCount(2);
    await assertReadableText(footerCopy);
  }
});
