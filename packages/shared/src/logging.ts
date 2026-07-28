export interface LogContext {
  traceId: string;
  actorUserId?: string;
  organizationId?: string;
}

export function createLogRecord(
  event: string,
  context: LogContext,
  fields: Record<string, unknown> = {},
): Record<string, unknown> {
  return { event, ...context, ...fields };
}
