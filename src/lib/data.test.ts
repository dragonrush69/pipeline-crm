import { describe, expect, test } from "vitest";
import { canChooseSalesContact, canEdit } from "./data";
import type { CurrentUser } from "@/lib/supabase/client";

const user = (role: CurrentUser["role"], id = "me", teamId: string | null = "east"): CurrentUser => ({ id, email: "x@y.z", fullName: null, role, teamId });

describe("screen permissions mirror the database", () => {
  test("[F-003] who can edit a record", () => {
    const mine = { owner_id: "me", team_id: "east" };
    const teammates = { owner_id: "sam", team_id: "east" };
    const otherTeam = { owner_id: "wes", team_id: "west" };
    expect([mine, teammates, otherTeam].map((r) => canEdit(user("rep"), r))).toEqual([true, false, false]);
    expect([mine, teammates, otherTeam].map((r) => canEdit(user("manager"), r))).toEqual([true, true, false]);
    expect([mine, teammates, otherTeam].map((r) => canEdit(user("viewer"), r))).toEqual([false, false, false]);
    expect([mine, teammates, otherTeam].map((r) => canEdit(user("admin"), r))).toEqual([true, true, true]);
  });
  test("[F-025] [F-022] only managers and admins choose the Sales Contact", () => {
    expect(["rep", "viewer", "manager", "admin"].map((r) => canChooseSalesContact(user(r as CurrentUser["role"])))).toEqual([false, false, true, true]);
  });
});
