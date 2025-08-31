export function assert(cond: boolean, message: string) {
  if (!cond) {
    console.error(message);
    throw new Error(message);
  }
}

export type TUint8BufferSink = ReturnType<typeof Uint8BufferSink>;
export function Uint8BufferSink() {
  const sink = new Bun.ArrayBufferSink();
  sink.start({
    asUint8Array: true,
  });

  return sink;
}
