// --------------------
// Utility Types

import { make_packet } from "./packet";
import { readLong, readVarInt, writeLong, writeVarInt } from "./packet-types";
import { assert, Uint8BufferSink } from "./utils";

// --------------------
type Simplify<T> = { [K in keyof T]: T[K] } & {};

type PacketFieldType =
  | "VarInt"
  | `String(${number})`
  | "UnsignedShort"
  | "Long"
  | "UUID";

type PacketField = {
  name: string;
  type: PacketFieldType;
};

// --------------------
// Packet Schema Type
// --------------------
type PacketSchema<TFields extends Record<string, any>> = {
  packetID: number;
  from: (data: Uint8Array) => Simplify<TFields>;
  build: (fields: Simplify<TFields>) => Uint8Array;
};

// --------------------
// Packet Schema Builder
// --------------------
export class PacketSchemaBuilder<TFields extends Record<string, any> = {}> {
  private fields: PacketField[] = [];
  public packetID: number;

  constructor(packetID: number) {
    this.packetID = packetID;
  }

  varInt<TName extends string>(
    name: TName
  ): PacketSchemaBuilder<TFields & { [K in TName]: number }> {
    this.fields.push({ name, type: "VarInt" });
    return this as any;
  }

  string<TName extends string, TLen extends number>(
    name: TName,
    length: TLen
  ): PacketSchemaBuilder<TFields & { [K in TName]: string }> {
    this.fields.push({ name, type: `String(${length})` });
    return this as any;
  }

  unsignedShort<TName extends string>(
    name: TName
  ): PacketSchemaBuilder<TFields & { [K in TName]: number }> {
    this.fields.push({ name, type: "UnsignedShort" });
    return this as any;
  }

  long<TName extends string>(
    name: TName
  ): PacketSchemaBuilder<TFields & { [K in TName]: bigint }> {
    this.fields.push({ name, type: "Long" });
    return this as any;
  }

  uuid<TName extends string>(
    name: TName
  ): PacketSchemaBuilder<TFields & { [K in TName]: string }> {
    this.fields.push({ name, type: "UUID" });
    return this as any;
  }

  build(): PacketSchema<TFields> {
    const bytesToHex = (b: number) => (b < 16 ? "0" : "") + b.toString(16);

    const uuidStringFromBytes = (bytes: Uint8Array) => {
      assert(bytes.length === 16, "UUID must be 16 bytes");
      // groups: 4,2,2,2,6 bytes
      const hex = Array.from(bytes, bytesToHex).join("");
      return (
        hex.slice(0, 8) +
        "-" +
        hex.slice(8, 12) +
        "-" +
        hex.slice(12, 16) +
        "-" +
        hex.slice(16, 20) +
        "-" +
        hex.slice(20, 32)
      );
    };

    const uuidBytesFromString = (s: string) => {
      const normalized = s.replace(/-/g, "").toLowerCase();
      assert(normalized.length === 32, "UUID string must have 32 hex chars");
      const bytes = new Uint8Array(16);
      for (let i = 0; i < 16; i++) {
        const hi = parseInt(normalized[2 * i], 16);
        const lo = parseInt(normalized[2 * i + 1], 16);
        assert(!Number.isNaN(hi) && !Number.isNaN(lo), "Invalid UUID hex");
        bytes[i] = (hi << 4) | lo;
      }
      return bytes;
    };

    return {
      packetID: this.packetID,
      from: (data: Uint8Array) => {
        const parsed = {} as Record<string, any>;
        let offset = 0;

        for (const { name, type } of this.fields) {
          if (type === "VarInt") {
            const [value, newOffset] = readVarInt(data, offset);
            parsed[name] = value;
            offset = newOffset;
          } else if (type === "UnsignedShort") {
            parsed[name] = (data[offset] << 8) | data[offset + 1];
            offset += 2;
          } else if (type.startsWith("String(")) {
            const maxLen = parseInt(type.slice(7, -1), 10);
            const [actualLen, afterLenOffset] = readVarInt(data, offset);
            assert(actualLen <= maxLen, `String length exceeds ${maxLen}`);
            parsed[name] = new TextDecoder().decode(
              data.subarray(afterLenOffset, afterLenOffset + actualLen)
            );
            offset = afterLenOffset + actualLen;
          } else if (type === "Long") {
            const [value, newOffset] = readLong(data, offset);
            parsed[name] = value;
            offset = newOffset;
          } else if (type === "UUID") {
            const bytes = data.subarray(offset, offset + 16);
            assert(bytes.length === 16, "Not enough bytes for UUID");
            parsed[name] = uuidStringFromBytes(bytes);
            offset += 16;
          } else {
            throw new Error("Unexpected type: " + type);
          }
        }

        return parsed as Simplify<TFields>;
      },
      build: (fields: Simplify<TFields>) => {
        const sink = Uint8BufferSink();

        for (const { name, type } of this.fields) {
          const val = fields[name];
          if (type === "VarInt") {
            writeVarInt(val, sink);
          } else if (type === "UnsignedShort") {
            sink.write(new Uint8Array([(val >> 8) & 0xff, val & 0xff]));
          } else if (type.startsWith("String(")) {
            const length = parseInt(type.slice(7, -1), 10);
            assert(val.length <= length, `String length exceeds ${length}`);
            const strBytes = new TextEncoder().encode(val);
            writeVarInt(strBytes.length, sink);
            sink.write(strBytes);
          } else if (type === "Long") {
            writeLong(val, sink);
          } else if (type === "UUID") {
            assert(
              typeof val === "string",
              "UUID field must be provided as a string"
            );
            // Accept canonical UUID string, validate and write 16 bytes
            const bytes = uuidBytesFromString(val);
            sink.write(bytes);
          } else {
            throw new Error("Unexpected type: " + type);
          }
        }

        const packet = make_packet(
          this.packetID,
          sink.end() as Uint8Array<ArrayBuffer>
        );
        return packet;
      },
    };
  }
}
