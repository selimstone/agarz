import { db } from "@agarz/database";
import { accountActivityLogs } from "@agarz/database/schema";

export type AccountActivityInput = {
  actorUserId?: string | null;
  subjectUserId?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  outcome?: "success" | "failed";
  source?: string | null;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
};

/**
 * Writes append-only account activity. The API never exposes mutation routes
 * for this table; database trigger and grants also prevent direct edits.
 */
export async function recordAccountActivity(
  input: AccountActivityInput,
): Promise<boolean> {
  try {
    await db.insert(accountActivityLogs).values({
      actorUserId: input.actorUserId ?? null,
      subjectUserId: input.subjectUserId ?? input.actorUserId ?? null,
      action: input.action.slice(0, 100),
      targetType: input.targetType?.slice(0, 64) ?? null,
      targetId: input.targetId?.slice(0, 120) ?? null,
      outcome: input.outcome ?? "success",
      source: input.source?.slice(0, 80) ?? null,
      beforeState: input.beforeState ?? null,
      afterState: input.afterState ?? null,
      metadata: input.metadata ?? {},
    });
    return true;
  } catch (error) {
    console.error("Account activity could not be recorded", error);
    return false;
  }
}
