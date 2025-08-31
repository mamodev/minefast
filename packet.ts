import { PacketSchemaBuilder } from "./packet-builder";
import { readVarInt, writeVarInt } from "./packet-types";
import { assert, Uint8BufferSink } from "./utils";

export function make_packet(
  id: number,
  data: Uint8Array
): Uint8Array<ArrayBuffer> {
  const buff = Uint8BufferSink();
  writeVarInt(data.length + 1, buff);
  writeVarInt(id, buff);
  buff.write(data);
  return buff.end() as Uint8Array<ArrayBuffer>;
}

export function decode_raw_packet(data: Buffer<ArrayBufferLike> | Uint8Array) {
  const [len, offset] = readVarInt(data);

  assert(len + offset <= data.length, "Packet length exceeds data length");
  assert(len > 0, "Packet length must be positive");
  assert(data.length - offset == len, "Data length mismatch");

  const [id, offset2] = readVarInt(data, offset);
  const payload = data.subarray(offset2);
  return [id, payload] as const;
}

export const ConfigurationEndPacket = new PacketSchemaBuilder(0x03).build();

export const LoginLoginRequestPacket = new PacketSchemaBuilder(0x00)
  .string("username", 16)
  .uuid("uuid")
  .build();

export const LoginLoginSuccessResponsePacket = new PacketSchemaBuilder(0x02)
  .uuid("uuid")
  .string("username", 16)
  .varInt("properties")
  .build();

export const LoginLoginSuccessAckPacket = new PacketSchemaBuilder(0x03).build();

export const StatusPingRequestPacket = new PacketSchemaBuilder(0x01)
  .long("timestamp")
  .build();

export const StatusPingResponsePacket = new PacketSchemaBuilder(0x01)
  .long("timestamp")
  .build();

export const StatusResponse = new PacketSchemaBuilder(0x00)
  .string("json", 32767)
  .build();

export const HandshakePacket = new PacketSchemaBuilder(0x00)
  .varInt("protocolVersion")
  .string("serverAddress", 255)
  .unsignedShort("serverPort")
  .varInt("intent")
  .build();

// Tests

let buff = HandshakePacket.build({
  protocolVersion: 1,
  serverAddress: "localhost",
  serverPort: 25565,
  intent: 0,
});

HandshakePacket.from(decode_raw_packet(buff)[1]);
HandshakePacket.build(HandshakePacket.from(decode_raw_packet(buff)[1]));

// Status Response
buff = StatusResponse.build({
  json: JSON.stringify({ status: "ok" }),
});

StatusResponse.from(decode_raw_packet(buff)[1]);
StatusResponse.build(StatusResponse.from(decode_raw_packet(buff)[1]));

// StatusPingPacket
buff = StatusPingRequestPacket.build({
  timestamp: BigInt(20),
});

StatusPingRequestPacket.from(decode_raw_packet(buff)[1]);
StatusPingRequestPacket.build(
  StatusPingRequestPacket.from(decode_raw_packet(buff)[1])
);
