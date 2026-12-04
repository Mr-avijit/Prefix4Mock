// backend/src/utils/payout-serializer.ts
/**
 * Dedicated BigInt-Safe Serializer for Partner Payout DTOs.
 *
 * Ensures every *_paise / *Paise field serializes strictly as a decimal string
 * without modifying global BigInt.prototype.toJSON in response.ts and without
 * coercing monetary amounts into IEEE-754 JavaScript numbers.
 */

const PAISE_KEY_REGEX = /(?:_paise|Paise)$/;

/**
 * Converts a single BigInt / safe integer / numeric string paise value to a decimal string,
 * preserving null and undefined untouched.
 */
export function serializePaiseValue(
  value: bigint | number | string | null | undefined,
  fieldName = "paise"
): string | null | undefined {
  if (value === null) return null;
  if (value === undefined) return undefined;

  if (typeof value === "bigint") {
    return value.toString(10);
  }

  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      throw new TypeError(
        `Unsafe numeric value received for '${fieldName}'; expected bigint or integer decimal string`
      );
    }
    return String(value);
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) {
      throw new TypeError(`Invalid paise string '${value}' for field '${fieldName}'`);
    }
    return BigInt(trimmed).toString(10);
  }

  throw new TypeError(`Unsupported paise type '${typeof value}' for field '${fieldName}'`);
}

/**
 * Recursively serializes payout DTO structures into JSON-safe objects where:
 * - Any bigint value is converted to a decimal string
 * - Any *_paise / *Paise field is converted strictly to a decimal string (or null/undefined)
 * - Original input objects and arrays are never mutated
 */
export function serializePayoutDto<T>(input: T, seen = new WeakSet()): T {
  if (input === null || input === undefined) {
    return input;
  }

  if (typeof input === "bigint") {
    return input.toString(10) as unknown as T;
  }

  if (input instanceof Date || typeof input !== "object") {
    return input;
  }

  if (seen.has(input as object)) {
    throw new Error("Circular reference encountered while serializing payout DTO");
  }
  seen.add(input as object);

  if (Array.isArray(input)) {
    return input.map((item) => serializePayoutDto(item, seen)) as unknown as T;
  }

  const out: Record<string, any> = {};
  for (const [key, val] of Object.entries(input as Record<string, any>)) {
    if (PAISE_KEY_REGEX.test(key)) {
      out[key] = serializePaiseValue(val, key);
    } else if (typeof val === "bigint") {
      out[key] = val.toString(10);
    } else if (val && typeof val === "object" && !(val instanceof Date)) {
      out[key] = serializePayoutDto(val, seen);
    } else {
      out[key] = val;
    }
  }

  return out as T;
}
