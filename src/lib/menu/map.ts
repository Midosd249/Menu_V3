import { isThemeKey, DEFAULT_THEME_KEY } from "../theme/index.ts";
import { bool, num } from "../utils.ts";
import { getPublicProductMediaUrl, getPublicTenantMediaUrl } from "./image.ts";
import type { Branch, BranchHour, Category, CaffeineBasis, Product, PublicTenant, Tenant } from "./types";

function str(value: unknown): string {
  return value == null ? "" : String(value);
}

function stringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(str).map((v) => v.trim()).filter(Boolean);
  return [];
}

export function mapTenant(row: Record<string, unknown>): Tenant {
  const rawTheme = row.theme_key;
  return {
    id: str(row.id),
    ownerUserId: str(row.owner_user_id),
    slug: str(row.slug),
    nameAr: str(row.name_ar),
    nameEn: str(row.name_en),
    taglineAr: str(row.tagline_ar),
    taglineEn: str(row.tagline_en),
    logoUrl: str(row.logo_url),
    coverUrl: str(row.cover_url),
    instagramUrl: str(row.instagram_url),
    websiteUrl: str(row.website_url),
    snapchatUrl: str(row.snapchat_url),
    facebookUrl: str(row.facebook_url),
    tiktokUrl: str(row.tiktok_url),
    vatRegistrationNumber: str(row.vat_registration_number),
    whatsapp: str(row.whatsapp),
    whatsappTemplate: str(row.whatsapp_template) || "السلام عليكم، أريد الاستفسار عن {product} من {restaurant}.",
    primaryColor: str(row.primary_color) || "#171411",
    accentColor: str(row.accent_color) || "#8f4e32",
    themeKey: isThemeKey(rawTheme) ? rawTheme : DEFAULT_THEME_KEY,
    currency: str(row.currency) || "SAR",
    city: str(row.city),
    country: str(row.country) || "SA",
    isPublished: bool(row.is_published),
    ratingsEnabled: row.ratings_enabled !== false,
    loyaltyEnabled: row.loyalty_enabled === true,
    isActive: bool(row.is_active),
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
  };
}

export function mapPublicTenant(row: Record<string, unknown>): PublicTenant {
  const tenant = mapTenant(row);
  return {
    id: tenant.id,
    slug: tenant.slug,
    nameAr: tenant.nameAr,
    nameEn: tenant.nameEn,
    taglineAr: tenant.taglineAr,
    taglineEn: tenant.taglineEn,
    logoUrl: getPublicTenantMediaUrl(tenant.logoUrl, tenant.id, "logo", tenant.updatedAt) ?? "",
    coverUrl: getPublicTenantMediaUrl(tenant.coverUrl, tenant.id, "cover", tenant.updatedAt) ?? "",
    instagramUrl: tenant.instagramUrl,
    websiteUrl: tenant.websiteUrl,
    snapchatUrl: tenant.snapchatUrl,
    facebookUrl: tenant.facebookUrl,
    tiktokUrl: tenant.tiktokUrl,
    whatsapp: tenant.whatsapp,
    whatsappTemplate: tenant.whatsappTemplate,
    primaryColor: tenant.primaryColor,
    accentColor: tenant.accentColor,
    themeKey: tenant.themeKey,
    currency: tenant.currency,
    city: tenant.city,
    country: tenant.country,
  };
}

export function mapBranch(row: Record<string, unknown>): Branch {
  return {
    id: str(row.id),
    tenantId: str(row.tenant_id),
    slug: str(row.slug),
    nameAr: str(row.name_ar),
    nameEn: str(row.name_en),
    addressAr: str(row.address_ar),
    addressEn: str(row.address_en),
    mapsUrl: str(row.maps_url),
    phone: str(row.phone),
    isActive: bool(row.is_active),
  };
}

export function mapHour(row: Record<string, unknown>): BranchHour {
  return {
    branchId: str(row.branch_id),
    weekday: num(row.weekday),
    opensAt: row.opens_at == null ? null : str(row.opens_at).slice(0, 5),
    closesAt: row.closes_at == null ? null : str(row.closes_at).slice(0, 5),
    isClosed: bool(row.is_closed),
  };
}

export function mapCategory(row: Record<string, unknown>): Category {
  return {
    id: str(row.id),
    tenantId: str(row.tenant_id),
    sortOrder: num(row.sort_order),
    nameAr: str(row.name_ar),
    nameEn: str(row.name_en),
    isActive: bool(row.is_active),
    isSample: bool(row.is_sample),
  };
}

export function mapProduct(row: Record<string, unknown>): Product {
  const caloriesRaw = row.calories;
  const caffeineBasis = row.caffeine_basis === "per_100ml" || row.caffeine_basis === "per_cup" ? row.caffeine_basis as CaffeineBasis : null;
  return {
    id: str(row.id),
    tenantId: str(row.tenant_id),
    categoryId: row.category_id == null ? null : str(row.category_id),
    sortOrder: num(row.sort_order),
    nameAr: str(row.name_ar),
    nameEn: str(row.name_en),
    descriptionAr: str(row.description_ar),
    descriptionEn: str(row.description_en),
    price: num(row.price),
    currency: str(row.currency) || "SAR",
    imageUrl: str(row.image_url),
    calories: caloriesRaw == null || caloriesRaw === "" ? null : num(caloriesRaw),
    sodiumMg: row.sodium_mg == null || row.sodium_mg === "" ? null : num(row.sodium_mg),
    caffeineMg: row.caffeine_mg == null || row.caffeine_mg === "" ? null : num(row.caffeine_mg),
    caffeineBasis,
    isAvailable: bool(row.is_available),
    isFeatured: bool(row.is_featured),
    featuredRank: row.featured_rank == null || row.featured_rank === "" ? null : num(row.featured_rank),
    isSample: bool(row.is_sample),
    allergens: str(row.allergens),
    tags: stringArray(row.tags),
    dietaryLabels: stringArray(row.dietary_labels),
  };
}

/**
 * Public-menu product projection: uploaded (data URL) product photos are
 * served through the cached /api/media/product route instead of being
 * embedded in every menu document. External URLs and empty values pass
 * through unchanged; the owner projection (mapProduct) keeps the stored
 * value so Studio editing/preview of unpublished menus is unaffected.
 */
export function mapPublicProduct(row: Record<string, unknown>): Product {
  const product = mapProduct(row);
  return {
    ...product,
    imageUrl: getPublicProductMediaUrl(product.imageUrl, product.tenantId, product.id, str(row.updated_at)) ?? "",
  };
}
