import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { requirePlatformAdmin } from "@/lib/auth/platform-admin.server";
import { getSql } from "@/lib/db";
import type { FnResult } from "./types";
import { deleteWorkspaceCore, type WorkspaceDeleteResult } from "./platform-workspace-delete.server";

export type { WorkspaceDeleteResult };

export const deletePlatformWorkspace = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({
    tenantId: z.string().min(1).max(128),
    confirmation: z.string().min(1).max(200),
  }))
  .handler(async ({ context, data }): Promise<FnResult<WorkspaceDeleteResult>> => {
    try {
      await requirePlatformAdmin(context.userId);
    } catch (error) {
      if (error instanceof Error && error.message === "PLATFORM_ADMIN_REQUIRED") {
        return { ok: false, code: "forbidden", error: "هذه العملية مخصصة لمالك المنصة" };
      }
      console.error("workspace delete authorization failed", error);
      return { ok: false, code: "unavailable", error: "تعذر التحقق من صلاحيات مالك المنصة" };
    }
    try {
      const sql = await getSql();
      return await deleteWorkspaceCore(sql, context.userId, data.tenantId, data.confirmation);
    } catch (error) {
      console.error("deletePlatformWorkspace failed", error);
      return { ok: false, code: "unavailable", error: "تعذر حذف مساحة العمل" };
    }
  });
