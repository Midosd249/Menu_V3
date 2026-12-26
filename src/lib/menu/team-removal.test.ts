import test from "node:test";
import assert from "node:assert/strict";
import { evaluateTeamRemoval } from "./team-removal.ts";

test("owner can remove a non-owner member", () => {
  assert.deepEqual(
    evaluateTeamRemoval({ actorUserId: "owner-1", targetUserId: "editor-1", targetRole: "editor", activeOwnerCount: 1 }),
    { allowed: true },
  );
});

test("self-removal is refused even for an owner", () => {
  const decision = evaluateTeamRemoval({ actorUserId: "owner-1", targetUserId: "owner-1", targetRole: "owner", activeOwnerCount: 2 });
  assert.equal(decision.allowed, false);
  if (!decision.allowed) assert.equal(decision.code, "self");
});

test("last active owner cannot be removed", () => {
  const decision = evaluateTeamRemoval({ actorUserId: "admin-1", targetUserId: "owner-1", targetRole: "owner", activeOwnerCount: 1 });
  assert.equal(decision.allowed, false);
  if (!decision.allowed) assert.equal(decision.code, "last_owner");
});

test("missing member is not_found", () => {
  const decision = evaluateTeamRemoval({ actorUserId: "owner-1", targetUserId: "ghost", targetRole: null, activeOwnerCount: 1 });
  assert.equal(decision.allowed, false);
  if (!decision.allowed) assert.equal(decision.code, "not_found");
});
