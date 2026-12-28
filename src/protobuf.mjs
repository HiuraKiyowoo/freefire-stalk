/**
 * Minimal protobuf wire codec.
 *
 * Only needs to support the wire types Free Fire uses:
 *   - varint (uint32/uint64/int32/int64/bool/enum)
 *   - length-delimited (string/bytes/nested message/packed repeated)
 *   - 64-bit (double)
 *   - 32-bit (float)
 *
 * No protobuf runtime dependency.
 */

const WIRE_VARINT = 0;
const WIRE_FIXED64 = 1;
const WIRE_BYTES = 2;
const WIRE_FIXED32 = 5;

function toBigInt(value) {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value)) throw new TypeError('varint value must be an integer');
    return BigInt(value);
  }
  if (typeof value === 'string') return BigInt(value);
  if (typeof value === 'boolean') return value ? 1n : 0n;
  throw new TypeError(`unsupported varint value: ${typeof value}`);
}

export function encodeVarint(value) {
  let current = toBigInt(value);
  if (current < 0n) current = BigInt.asUintN(64, current);
  const bytes = [];
  while (current > 0x7fn) {
    bytes.push(Number(current & 0x7fn) | 0x80);
    current >>= 7n;
  }
  bytes.push(Number(current));
  return Buffer.from(bytes);
}

function encodeTag(fieldNumber, wireType) {
  return encodeVarint((BigInt(fieldNumber) << 3n) | BigInt(wireType));
}

/**
 * Encode a flat message from `{ fieldNumber: value }` or `[[fieldNumber, value], ...]`.
 * Numbers/booleans/BigInts become varints, strings/Buffers become length-delimited.
 */
export function encodeFields(input) {
  const entries = Array.isArray(input)
    ? input.map(([field, value]) => [Number(field), value])
    : Object.entries(input).map(([field, value]) => [Number(field), value]);
  entries.sort((a, b) => a[0] - b[0]);

  const chunks = [];
  for (const [fieldNumber, value] of entries) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        chunks.push(encodeField(fieldNumber, item));
      }
      continue;
    }
    chunks.push(encodeField(fieldNumber, value));
  }
  return Buffer.concat(chunks);
}

function encodeField(fieldNumber, value) {
  if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean') {
    return Buffer.concat([encodeTag(fieldNumber, WIRE_VARINT), encodeVarint(value)]);
  }
  if (typeof value === 'string') {
    const bytes = Buffer.from(value, 'utf8');
    return Buffer.concat([encodeTag(fieldNumber, WIRE_BYTES), encodeVarint(bytes.length), bytes]);
  }
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
    return Buffer.concat([encodeTag(fieldNumber, WIRE_BYTES), encodeVarint(bytes.length), bytes]);
  }
  throw new TypeError(`unsupported protobuf field value for field ${fieldNumber}: ${typeof value}`);
}

function readVarint(buf, start) {
  let offset = start;
  let result = 0n;
  let shift = 0n;
  while (offset < buf.length) {
    const byte = buf[offset++];
    result |= BigInt(byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return { value: result, offset };
    shift += 7n;
    if (shift > 70n) throw new Error('varint too long');
  }
  throw new Error('truncated varint');
}

function skipValue(buf, start, wireType) {
  if (wireType === WIRE_VARINT) return readVarint(buf, start).offset;
  if (wireType === WIRE_FIXED64) {
    if (start + 8 > buf.length) throw new Error('truncated fixed64');
    return start + 8;
  }
  if (wireType === WIRE_BYTES) {
    const length = readVarint(buf, start);
    const end = length.offset + Number(length.value);
    if (end > buf.length) throw new Error('truncated length-delimited field');
    return end;
  }
  if (wireType === WIRE_FIXED32) {
    if (start + 4 > buf.length) throw new Error('truncated fixed32');
    return start + 4;
  }
  throw new Error(`unsupported protobuf wire type ${wireType}`);
}

/**
 * Read a protobuf message without a schema.
 * Returns Map<fieldNumber, Array<{ wire, value }>> where varint values are BigInt,
 * length-delimited/fixed values are Buffers.
 */
export function parseFields(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const fields = new Map();
  let offset = 0;
  while (offset < buf.length) {
    const tag = readVarint(buf, offset);
    offset = tag.offset;
    const fieldNumber = Number(tag.value >> 3n);
    const wireType = Number(tag.value & 7n);
    if (fieldNumber === 0) break;

    let value;
    if (wireType === WIRE_VARINT) {
      const item = readVarint(buf, offset);
      value = item.value;
      offset = item.offset;
    } else if (wireType === WIRE_BYTES) {
      const length = readVarint(buf, offset);
      const start = length.offset;
      const end = start + Number(length.value);
      if (end > buf.length) throw new Error('truncated length-delimited field');
      value = buf.subarray(start, end);
      offset = end;
    } else if (wireType === WIRE_FIXED64) {
      if (offset + 8 > buf.length) throw new Error('truncated fixed64');
      value = buf.subarray(offset, offset + 8);
      offset += 8;
    } else if (wireType === WIRE_FIXED32) {
      if (offset + 4 > buf.length) throw new Error('truncated fixed32');
      value = buf.subarray(offset, offset + 4);
      offset += 4;
    } else {
      throw new Error(`unsupported protobuf wire type ${wireType}`);
    }

    const list = fields.get(fieldNumber) || [];
    list.push({ wire: wireType, value });
    fields.set(fieldNumber, list);
  }
  return fields;
}

function defaultFor(field) {
  if (field.repeated) return [];
  if (field.type === 'message') return null;
  if (field.type === 'string' || field.type === 'bytes') return '';
  if (field.type === 'bool') return false;
  if (field.type === 'enum') return field.enumMap?.[0] ?? 0;
  if (field.type === 'uint64' || field.type === 'int64') return '0';
  return 0;
}

function convertVarint(field, raw) {
  switch (field.type) {
    case 'uint64':
      return BigInt.asUintN(64, raw).toString();
    case 'int64':
      return BigInt.asIntN(64, raw).toString();
    case 'uint32':
      return Number(BigInt.asUintN(32, raw));
    case 'int32':
      return Number(BigInt.asIntN(32, raw));
    case 'bool':
      return raw !== 0n;
    case 'enum': {
      const code = Number(raw);
      return field.enumMap?.[code] ?? code;
    }
    default:
      return Number(raw);
  }
}

function assignValue(target, field, value) {
  if (field.repeated) target[field.name].push(value);
  else target[field.name] = value;
}

function decodePackedVarints(payload, field, target) {
  let offset = 0;
  while (offset < payload.length) {
    const item = readVarint(payload, offset);
    offset = item.offset;
    assignValue(target, field, convertVarint(field, item.value));
  }
}

const VARINT_TYPES = new Set(['uint32', 'uint64', 'int32', 'int64', 'bool', 'enum']);

/**
 * Decode a protobuf message using a small schema:
 *   schema[fieldNumber] = { name, type, repeated?, enumMap?, schema? }
 * `type` is a scalar name or 'message' (with `schema`).
 */
export function decodeMessage(buffer, schema) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const result = {};
  for (const [fieldNumber, field] of Object.entries(schema)) {
    if (fieldNumber === '$name') continue;
    result[field.name] = defaultFor(field);
  }

  let offset = 0;
  while (offset < buf.length) {
    const tag = readVarint(buf, offset);
    offset = tag.offset;
    const fieldNumber = Number(tag.value >> 3n);
    const wireType = Number(tag.value & 7n);
    if (fieldNumber === 0) break;

    const field = schema[fieldNumber];
    if (!field) {
      offset = skipValue(buf, offset, wireType);
      continue;
    }

    if (wireType === WIRE_VARINT) {
      if (!VARINT_TYPES.has(field.type)) {
        offset = skipValue(buf, offset, wireType);
        continue;
      }
      const item = readVarint(buf, offset);
      offset = item.offset;
      assignValue(result, field, convertVarint(field, item.value));
      continue;
    }

    if (wireType === WIRE_BYTES) {
      const length = readVarint(buf, offset);
      const start = length.offset;
      const end = start + Number(length.value);
      if (end > buf.length) throw new Error('truncated length-delimited field');
      const payload = buf.subarray(start, end);
      offset = end;

      if (field.type === 'string') {
        assignValue(result, field, payload.toString('utf8'));
      } else if (field.type === 'bytes') {
        assignValue(result, field, payload.toString('base64'));
      } else if (field.type === 'message') {
        assignValue(result, field, decodeMessage(payload, field.schema));
      } else if (field.repeated && VARINT_TYPES.has(field.type)) {
        // Packed repeated scalar/enum. Tolerate malformed packed payloads.
        try {
          decodePackedVarints(payload, field, result);
        } catch {
          // Unknown/mismatched field shape; ignore instead of breaking the whole profile.
        }
      } else {
        // Wire mismatch (e.g. schema drift after a game update). Skip safely.
      }
      continue;
    }

    if (wireType === WIRE_FIXED64) {
      if (offset + 8 > buf.length) throw new Error('truncated fixed64');
      const value = field.type === 'double' ? buf.readDoubleLE(offset) : null;
      offset += 8;
      if (value !== null) assignValue(result, field, value);
      continue;
    }

    if (wireType === WIRE_FIXED32) {
      if (offset + 4 > buf.length) throw new Error('truncated fixed32');
      const value = field.type === 'float' ? buf.readFloatLE(offset) : null;
      offset += 4;
      if (value !== null) assignValue(result, field, value);
      continue;
    }

    throw new Error(`unsupported protobuf wire type ${wireType}`);
  }

  return result;
}
