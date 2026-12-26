import type { Role } from "./types";

// Pure removal guard so the protections are unit-testable without a DB.
// Policy (batch A, 2026-12-26): co-owner removal policy is Ahmed's later
// decision (batch D), so the UI hides removal for owners; the server still
// protects the last active owner and self-removal regardless of caller.
export type TeamRemovalDecision =
  | { allowed: true }
  | { allowed: false; code: "self" | "not_found" | "last_owner"; error: string };

export function evaluateTeamRemoval(input: {
  actorUserId: string;
  targetUserId: string;
  targetRole: Role | null;
  activeOwnerCount: number;
}): TeamRemovalDecision {
  if (input.targetUserId === input.actorUserId) {
    return { allowed: false, code: "self", error: "لا يمكنك إزالة نفسك من النشاط" };
  }
  if (!input.targetRole) {
    return { allowed: false, code: "not_found", error: "عضو الفريق غير موجود" };
  }
  if (input.targetRole === "owner" && input.activeOwnerCount <= 1) {
    return { allowed: false, code: "last_owner", error: "لا يمكن إزالة آخر مالك للنشاط" };
  }
  return { allowed: true };
}
