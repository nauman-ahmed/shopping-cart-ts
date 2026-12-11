import { EventBus, EventHandler } from '../application/event-bus';
import { DomainEvent, EventType } from '../domain/domain-event';
import { Database } from './database';

/**
 * Synchronous event bus with a transactional outbox:
 * 1. every event is stored in outbox_events, in the same transaction as the change
 * 2. in-process handlers run right away, in subscription order; if one throws, the whole transaction rolls back
 * A separate worker could later forward unpublished outbox rows to a message broker.
 */
export class OutboxEventBus implements EventBus {
  private readonly handlers: Array<{ type: EventType<DomainEvent>; handler: EventHandler<DomainEvent> }> = [];

  constructor(private readonly db: Database) {}

  subscribe<E extends DomainEvent>(type: EventType<E>, handler: EventHandler<E>): void {
    this.handlers.push({ type, handler: handler as EventHandler<DomainEvent> });
  }

  async publish(...events: DomainEvent[]): Promise<void> {
    if (events.length > 0 && !this.db.inTransaction()) {
      throw new Error('Domain events must be published inside a transaction');
    }
    for (const event of events) {
      await this.db.query('INSERT INTO outbox_events (event_name, payload, occurred_at) VALUES ($1, $2, $3)', [
        event.eventName,
        JSON.stringify(event.payload()),
        event.occurredAt,
      ]);
      for (const { type, handler } of this.handlers) {
        if (event instanceof type) await handler(event);
      }
    }
  }
}
