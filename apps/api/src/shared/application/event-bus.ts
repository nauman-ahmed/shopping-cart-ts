import { DomainEvent, EventType } from '../domain/domain-event';

export type EventHandler<E extends DomainEvent> = (event: E) => Promise<void>;

/** Publishes domain events to the handlers of other modules, inside the current transaction. */
export interface EventBus {
  publish(...events: DomainEvent[]): Promise<void>;
  subscribe<E extends DomainEvent>(type: EventType<E>, handler: EventHandler<E>): void;
}
