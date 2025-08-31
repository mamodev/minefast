const sock = await Bun.connect({
  hostname: "localhost",
  port: 25566,
  socket: {
    data(socket, data) {
      console.log(data);
    },
    open(socket) {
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
