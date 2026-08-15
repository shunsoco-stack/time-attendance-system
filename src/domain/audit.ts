import type { AuditAction, AuditLog, MutationContext } from "./types";
import { ensureTimestamp } from "./time";

export function createAuditLog(input: {
  readonly context: MutationContext;
  readonly action: AuditAction;
  readonly entityType: AuditLog["entityType"];
  readonly entityId: string;
  readonly summary: string;
  readonly before: unknown;
  readonly after: unknown;
}): AuditLog {
  ensureTimestamp(input.context.at);
  return {
    id: input.context.auditId,
    actorUserId: input.context.actor.id,
    occurredAt: input.context.at,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    summary: input.summary,
    before: input.before,
    after: input.after,
  };
}
