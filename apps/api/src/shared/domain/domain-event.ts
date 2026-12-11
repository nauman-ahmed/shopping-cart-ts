export interface DomainEvent {
  readonly eventName: string;
  readonly occurredAt: Date;
  payload(): Record<string, unknown>;
}

/** A constructor of an event class, used to subscribe handlers by type. */
export type EventType<E extends DomainEvent> = abstract new (...args: never[]) => E;
