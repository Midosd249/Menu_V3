import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { decodeImageDataUrl } from "@/lib/menu/image";

const MEDIA_KINDS = {
  logo: "logo_url",
  cover: "cover_url",
} as const;

export const Route = createFileRoute("/api/media/tenant/$tenantId/$kind")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const tenantId = params.tenantId;
        const kind = params.kind as keyof typeof MEDIA_KINDS;

        if (!tenantId || !kind || !(kind in MEDIA_KINDS)) {
          return new Response("Not found", { status: 404 });
        }

        try {
          const sql = await getSql();
          const rows = kind === "logo"
            ? await sql<{ image_url: string | null }>`
                select logo_url as image_url
                from tenants
                where id = ${tenantId}
                  and is_active = true
                  and is_published = true
                limit 1
              `
            : await sql<{ image_url: string | null }[]>`
                select cover_url as image_url
                from tenants
                where id = ${tenantId}
                  and is_active = true
                  and is_published = true
                limit 1
              `;
          const firstRow = (Array.isArray(rows) ? rows[0] : rows) as { image_url?: unknown } | undefined;
          const image = String(firstRow?.image_url ?? "");
          const decoded = decodeImageDataUrl(image);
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
          console.error("tenant media route failed", error);
          return new Response("Not found", { status: 404 });
        }
      },
    },
  },
});