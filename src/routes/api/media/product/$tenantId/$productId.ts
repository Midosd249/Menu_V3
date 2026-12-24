import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { decodeImageDataUrl } from "@/lib/menu/image";

/**
 * Uploaded product photos for published menus. The public menu payload
 * references this route (versioned with ?v=<product updated_at>) instead of
 * embedding the stored data URL in every document, so the image bytes are
 * browser/CDN cacheable for a year like tenant logo/cover media.
 */
export const Route = createFileRoute("/api/media/product/$tenantId/$productId")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { tenantId, productId } = params;
        if (!tenantId || !productId) {
          return new Response("Not found", { status: 404 });
        }

        try {
          const sql = await getSql();
          const rows = await sql<{ image_url: string | null }>`
            select p.image_url as image_url
            from products p
            join tenants t on t.id = p.tenant_id
            where p.id = ${productId}
              and p.tenant_id = ${tenantId}
              and t.is_active = true
              and t.is_published = true
            limit 1
          `;
          const firstRow = (Array.isArray(rows) ? rows[0] : rows) as { image_url?: unknown } | undefined;
          const decoded = decodeImageDataUrl(String(firstRow?.image_url ?? ""));
          if (!decoded) return new Response("Not found", { status: 404 });

          return new Response(decoded.bytes as unknown as BodyInit, {
            status: 200,
            headers: {
              "Content-Type": decoded.mime,
              "Cache-Control": "public, max-age=31536000, immutable",
              "X-Content-Type-Options": "nosniff",
            },
          });
        } catch (error) {
          console.error("product media route failed", error);
          return new Response("Not found", { status: 404 });
        }
      },
    },
  },
});
