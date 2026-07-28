export interface DomainEventEnvelope<TPayload> {
  eventId: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  aggregateVersion: number;
  occurredAt: string;
  payload: TPayload;
  traceId: string;
}
