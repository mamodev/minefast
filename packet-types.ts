import type { TUint8BufferSink } from "./utils";

const SEGMENT = 0x7f;
const CONT = 0x80;

// --------------------
// Helpers for Long
// --------------------
export function readLong(data: Uint8Array, offset: number): [bigint, number] {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const value = view.getBigInt64(offset, false); // big-endian
  return [value, offset + 8];
}

export function writeLong(value: bigint, sink: TUint8BufferSink) {
  const buf = new ArrayBuffer(8);
  const view = new DataView(buf);
  view.setBigInt64(0, value, false); // big-endian
  sink.write(new Uint8Array(buf));
}

export function readVarInt(buf: Uint8Array, offset = 0) {
  let value = 0;
  let shift = 0;

  while (true) {
    if (offset >= buf.length) throw new Error("EOF VarInt");
    const b = buf[offset++];

    value |= (b & SEGMENT) << shift;

    if ((b & CONT) === 0) break;
    shift += 7;
    if (shift >= 32) throw new Error("VarInt too big");
  }

  // convert to signed 32-bit
  value = value | 0;
  return [value, offset] as const;
}

export function writeVarInt(value: number, sink: Bun.ArrayBufferSink) {
  let v = value | 0; // int32
  let u = v >>> 0; // work as unsigned

  while (true) {
    if ((u & ~SEGMENT) === 0) {
      sink.write(new Uint8Array([u]));
      break;
    }
    sink.write(new Uint8Array([(u & SEGMENT) | CONT]));
    u >>>= 7;
  }
}

export function writeVarLong(value: bigint): Uint8Array {
  let v = value & ((1n << 64n) - 1n); // two's complement window
  const out: number[] = [];

  while (true) {
    if ((v & ~BigInt(SEGMENT)) === 0n) {
      out.push(Number(v));
      break;
    }
    out.push(Number((v & BigInt(SEGMENT)) | BigInt(CONT)));
    v >>= 7n;
  }

  if (out.length > 10) throw new Error("VarLong too big");
  return Uint8Array.from(out);
}

export function readVarLong(
  buf: Uint8Array,
  offset = 0
): { value: bigint; offset: number } {
  let value = 0n;
  let shift = 0n;

  while (true) {
    if (offset >= buf.length) throw new Error("EOF VarLong");
    const b = buf[offset++];

    value |= BigInt(b & SEGMENT) << shift;

    if ((b & CONT) === 0) break;
    shift += 7n;
    if (shift >= 64n) throw new Error("VarLong too big");
  }

  // convert to signed 64-bit
  if (value & (1n << 63n)) value -= 1n << 64n;
  return { value, offset };
}
