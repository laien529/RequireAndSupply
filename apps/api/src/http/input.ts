import { DomainError } from '@creator-collab/shared';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type JsonObject = Record<string, unknown>;

export function objectInput(value: unknown): JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw invalidInput('请求体必须是对象');
  }

  return value as JsonObject;
}

export function requiredString(input: JsonObject, field: string, maximum = 500): string {
  const value = input[field];
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > maximum) {
    throw invalidInput(`${field} 无效`);
  }

  return value.trim();
}

export function optionalString(
  input: JsonObject,
  field: string,
  maximum = 500,
): string | undefined {
  const value = input[field];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > maximum) {
    throw invalidInput(`${field} 无效`);
  }

  return value.trim();
}

export function requiredUuid(input: JsonObject, field: string): string {
  const value = requiredString(input, field, 36);
  if (!uuidPattern.test(value)) {
    throw invalidInput(`${field} 必须是 UUID`);
  }
  return value;
}

export function optionalUuid(input: JsonObject, field: string): string | undefined {
  const value = input[field];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string' || !uuidPattern.test(value)) {
    throw invalidInput(`${field} 必须是 UUID`);
  }
  return value;
}

export function pathUuid(value: string, field: string): string {
  if (!uuidPattern.test(value)) {
    throw invalidInput(`${field} 必须是 UUID`);
  }
  return value;
}

export function requiredInteger(
  input: JsonObject,
  field: string,
  minimum: number,
  maximum: number,
): number {
  const value = input[field];
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > maximum) {
    throw invalidInput(`${field} 无效`);
  }
  return value;
}

export function requiredIsoDate(input: JsonObject, field: string): Date {
  const value = requiredString(input, field, 40);
  const date = new Date(value);
  if (Number.isNaN(date.valueOf()) || !value.endsWith('Z')) {
    throw invalidInput(`${field} 必须是 ISO 8601 UTC 时间`);
  }
  return date;
}

export function optionalIsoDate(input: JsonObject, field: string): Date | undefined {
  const value = input[field];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw invalidInput(`${field} 必须是 ISO 8601 UTC 时间`);
  }
  return requiredIsoDate({ [field]: value }, field);
}

export function idempotencyKey(value: string | undefined): string {
  if (!value || value.length < 8 || value.length > 128) {
    throw new DomainError({
      code: 'IDEMPOTENCY_KEY_REQUIRED',
      title: '关键操作需要 Idempotency-Key',
      status: 400,
    });
  }
  return value;
}

export function requiredStringArray(input: JsonObject, field: string, maximumItems = 10): string[] {
  const value = input[field];
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > maximumItems ||
    value.some((item) => typeof item !== 'string' || item.trim().length === 0 || item.length > 100)
  ) {
    throw invalidInput(`${field} 无效`);
  }
  return [...new Set(value.map((item) => item.trim()))];
}

export function optionalStringArray(
  input: JsonObject,
  field: string,
  maximumItems = 10,
): string[] | undefined {
  const value = input[field];
  if (value === undefined) {
    return undefined;
  }
  return requiredStringArray({ [field]: value }, field, maximumItems);
}

function invalidInput(detail: string): DomainError {
  return new DomainError({ code: 'VALIDATION_ERROR', title: '请求参数无效', detail, status: 400 });
}
