import { BadRequestException, NotFoundException, PipeTransform } from '@nestjs/common';
import { z } from 'zod';

/** Validates a request body against a zod schema; invalid input becomes 400 INVALID_INPUT. */
export class ZodBody<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value ?? {});
    if (result.success) return result.data;
    throw new BadRequestException(result.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join(' '));
  }
}

/** Route ids must be positive integers; anything else is simply an unknown resource. */
export class IdParam implements PipeTransform<string, number> {
  transform(value: string): number {
    if (!/^[1-9]\d{0,9}$/.test(value)) throw new NotFoundException('Not found');
    return Number(value);
  }
}

export const euros = (money: { cents: number }): number => money.cents / 100;
