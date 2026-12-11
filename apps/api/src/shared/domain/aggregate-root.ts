import { DomainEvent } from './domain-event';

/** Aggregates record events while they change; the application layer releases and publishes them. */
export abstract class AggregateRoot {
  private recordedEvents: DomainEvent[] = [];

  protected recordThat(event: DomainEvent): void {
    this.recordedEvents.push(event);
  }

  releaseEvents(): DomainEvent[] {
    const events = this.recordedEvents;
    this.recordedEvents = [];
    return events;
  }
}
