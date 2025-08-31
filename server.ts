import { sleep } from "bun";
import {
  ConfigurationEndPacket,
  decode_raw_packet,
  HandshakePacket,
  LoginLoginRequestPacket,
  LoginLoginSuccessAckPacket,
  LoginLoginSuccessResponsePacket,
  StatusPingRequestPacket,
  StatusPingResponsePacket,
  StatusResponse,
} from "./packet";
import { assert } from "./utils";

function numberToHex(num: number): string {
  return "0x" + num.toString(16).padStart(2, "0");
}

type ConnData = {
  mode: "handshake" | "status" | "login" | "configuration" | "play";
};

function handleStatusPackets(
  socket: Bun.Socket<ConnData>,
  packetID: number,
  payload: Buffer<ArrayBufferLike> | Uint8Array<ArrayBufferLike>
) {
  switch (packetID) {
    case 0x00:
      socket.write(
        StatusResponse.build({
          json: JSON.stringify({
            version: {
              name: "1.21.8",
              protocol: 772,
            },
            players: {
              max: 99,
              online: 1,
              sample: [
                {
                  name: "cakeless",
                  id: "0541ed27-7595-4e6a-9101-6c07f879b7b5",
                },
              ],
            },
            description: {
              text: "Hello, world! baby",
            },
            favicon: "data:image/png;base64,<data>",
            enforcesSecureChat: false,
          }),
        })
      );
      break;

    case 0x01:
      const { timestamp } = StatusPingRequestPacket.from(payload);
      socket.write(StatusPingResponsePacket.build({ timestamp }));
      break;

    default:
      throw new Error(`Unknown status packet ID: ${packetID}`);
  }
}

function handleLoginPackets(
  socket: Bun.Socket<ConnData>,
  packetID: number,
  payload: Buffer<ArrayBufferLike> | Uint8Array<ArrayBufferLike>
) {
  switch (packetID) {
    case LoginLoginRequestPacket.packetID:
      const { username, uuid } = LoginLoginRequestPacket.from(payload);
      console.log("Login request:", { username, uuid });
      socket.write(
        LoginLoginSuccessResponsePacket.build({
          uuid,
          username,
          properties: 0,
        })
      );

      break;

    case LoginLoginSuccessAckPacket.packetID:
      socket.data.mode = "configuration";
      break;

    default:
      throw new Error(`Unknown login packet ID: ${packetID}`);
  }
}

function handleConfigurationPackets(
  socket: Bun.Socket<ConnData>,
  packetID: number,
  payload: Buffer<ArrayBufferLike> | Uint8Array<ArrayBufferLike>
) {
  switch (packetID) {
    case 0x00:
      console.log("ignoring client_information packet");
      sleep(100).then(() => {
        socket.write(ConfigurationEndPacket.build({}));
      });
      break;

    case 0x02:
      console.log("ignoring custom_payload packet");
      break;

    case 0x03:
      socket.data.mode = "play";
      break;

    default:
      console.log("Unknown configuration packet:", packetID);
      throw new Error(`Unknown configuration packet ID: ${packetID}`);
  }
}

function handlePlayPackets(
  socket: Bun.Socket<ConnData>,
  packetID: number,
  payload: Buffer<ArrayBufferLike> | Uint8Array<ArrayBufferLike>
) {
  switch (packetID) {
    default:
      throw new Error(`Unknown play packet ID: ${packetID}`);
  }
}

Bun.listen<ConnData>({
  hostname: "127.0.0.1",
  port: 25555,
  socket: {
    data(socket, data) {
      const mode = socket.data.mode;
      if (mode === "handshake" && data[0] === 0xfe) {
        console.log("Ignoring legacy ping");
        return;
      }

      const [id, payload] = decode_raw_packet(data);

      switch (mode) {
        case "handshake":
          assert(id === HandshakePacket.packetID, "Expected handshake packet");
          const packet = HandshakePacket.from(payload);
          switch (packet.intent) {
            case 1:
              socket.data.mode = "status";
              break;
            case 2:
              socket.data.mode = "login";
              break;
            case 3:
              //   socket.data.mode = "transfer";
              console.log("transfer not supported");
              break;
            default:
              throw new Error(`Unknown handshake intent: ${packet.intent}`);
          }

          break;
        case "status":
          handleStatusPackets(socket, id, payload);
          break;
        case "login":
          handleLoginPackets(socket, id, payload);
          break;
        case "play":
          handlePlayPackets(socket, id, payload);
          break;

        case "configuration":
          handleConfigurationPackets(socket, id, payload);
          break;

        default:
          console.log("Unknown mode:", mode);
      }
    },
    open(socket) {
      socket.data = { mode: "handshake" };
      console.log("Socket opened");
    },
    close(socket, error) {
      console.log("Socket closed");
    },
    drain(socket) {
      console.log("Socket drained");
    },
    error(socket, error) {
      console.error("Socket error:", error);
    },
  },
});
