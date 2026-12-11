import { ApiError } from '../api/client';
import type { OrderStatus } from '../api/types';
import { STATUS_LABEL } from '../format';

export function ErrorMessage({ error }: { error: unknown }) {
  if (!error) return null;
  const message =
    error instanceof ApiError
      ? error.code === 'INSUFFICIENT_STOCK'
        ? `Not enough stock: ${error.message}`
        : error.message
      : 'Could not reach the shop. Is the API running?';
  return (
    <p className="alert" role="alert">
      {message}
    </p>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <p className="muted" aria-busy="true">
      {label}
    </p>
  );
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`badge badge-${status.toLowerCase()}`}>{STATUS_LABEL[status]}</span>;
}

export function QuantityStepper({
  value,
  onChange,
  max,
  disabled,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  max?: number;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(value - 1)} disabled={disabled || value <= 1} aria-label="Decrease quantity">
        −
      </button>
      <span aria-live="polite">{value}</span>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={disabled || (max !== undefined && value >= max)}
        aria-label="Increase quantity"
      >
        +
      </button>
    </div>
  );
}
