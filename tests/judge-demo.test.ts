import { describe, expect, it, vi } from "vitest";
import {
  AC_WALA_PROFILE,
  ensureJudgeAuthUser,
  JUDGE_DEMO_EMAIL,
  restoreJudgeDemoWorkspace,
  seedAcWalaJudgeDataset,
} from "@/lib/judge-demo";

describe("Permanent Judge Demo Account & Workspace", () => {
  it("reuses existing whiteghostinj@gmail.com auth user without creating duplicates or resetting password", async () => {
    const inviteSpy = vi.fn();
    const mockAdmin = {
      auth: {
        admin: {
          listUsers: vi.fn().mockResolvedValue({
            data: { users: [{ id: "existing-judge-uid", email: JUDGE_DEMO_EMAIL }] },
            error: null,
          }),
          inviteUserByEmail: inviteSpy,
        },
      },
    } as unknown as Parameters<typeof ensureJudgeAuthUser>[0];

    const res = await ensureJudgeAuthUser(mockAdmin);
    expect(res.created).toBe(false);
    expect(res.userId).toBe("existing-judge-uid");
    expect(inviteSpy).not.toHaveBeenCalled();
  });

  it("invites whiteghostinj@gmail.com when absent instead of hardcoding a password", async () => {
    const inviteSpy = vi.fn().mockResolvedValue({
      data: { user: { id: "new-judge-uid", email: JUDGE_DEMO_EMAIL } },
      error: null,
    });
    const mockAdmin = {
      auth: {
        admin: {
          listUsers: vi.fn().mockResolvedValue({ data: { users: [] }, error: null }),
          inviteUserByEmail: inviteSpy,
        },
      },
    } as unknown as Parameters<typeof ensureJudgeAuthUser>[0];

    const res = await ensureJudgeAuthUser(mockAdmin);
    expect(res.created).toBe(true);
    expect(res.userId).toBe("new-judge-uid");
    expect(inviteSpy).toHaveBeenCalledWith(
      JUDGE_DEMO_EMAIL,
      expect.objectContaining({ redirectTo: expect.stringContaining("/reset-password") })
    );
  });

  it("skips seeding when demo_seed_id records already exist (idempotent)", async () => {
    const insertSpy = vi.fn();
    const mockAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            not: () => Promise.resolve({ count: 14 }),
          }),
        }),
        insert: insertSpy,
      }),
    } as unknown as Parameters<typeof seedAcWalaJudgeDataset>[0];

    const res = await seedAcWalaJudgeDataset(mockAdmin, "biz-ac-wala", "judge-uid");
    expect(res.skipped).toBe(true);
    expect(res.leadsSeeded).toBe(0);
    expect(insertSpy).not.toHaveBeenCalled();
  });

  it("scopes restoreJudgeDemoWorkspace deletion strictly to business_id and demo_seed_id", async () => {
    const deletedTables: string[] = [];
    const notCalls: Array<{ table: string; col: string }> = [];

    const mockAdmin = {
      from: (table: string) => ({
        delete: () => ({
          eq: () => ({
            not: (col: string) => {
              deletedTables.push(table);
              notCalls.push({ table, col });
              return Promise.resolve({ error: null });
            },
            or: () => {
              deletedTables.push(table);
              return Promise.resolve({ error: null });
            },
          }),
        }),
        select: () => ({
          eq: () => ({
            not: () => Promise.resolve({ count: 14 }), // skip re-insert in unit check
          }),
        }),
      }),
    } as unknown as Parameters<typeof restoreJudgeDemoWorkspace>[0];

    await restoreJudgeDemoWorkspace(mockAdmin, "biz-ac-wala", "judge-uid");
    expect(deletedTables).toContain("leads");
    expect(deletedTables).toContain("payments");
    expect(deletedTables).toContain("conversations");
    expect(notCalls.every((c) => c.col === "demo_seed_id")).toBe(true);
  });

  it("configures Ac wala profile with demo & system-managed flags", () => {
    expect(AC_WALA_PROFILE.name).toBe("Ac wala");
    expect(AC_WALA_PROFILE.is_demo).toBe(true);
    expect(AC_WALA_PROFILE.is_system_managed).toBe(true);
    expect(AC_WALA_PROFILE.entry_token).toBe("demo");
    expect(AC_WALA_PROFILE.currency).toBe("INR");
  });
});
