export interface ReliefMesh {
  vertexCount: number;
  indexCount: number;
  frame: [number, number, number, number];
  low: [number, number, number];
  high: [number, number, number];
  positions: Int16Array;
  normals: Int8Array;
  indices: Uint16Array;
}

const HEADER_BYTES = 52;
const MAGIC = 0x31525048;

function padded(bytes: number): number {
  return bytes + ((4 - (bytes % 4)) % 4);
}

export function readRelief(buffer: ArrayBuffer): ReliefMesh | null {
  if (buffer.byteLength < HEADER_BYTES) return null;
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== MAGIC) return null;
  const vertexCount = view.getUint32(4, true);
  const indexCount = view.getUint32(8, true);
  if (vertexCount === 0 || vertexCount > 65535 || indexCount === 0 || indexCount % 3 !== 0) return null;
  const positionsAt = HEADER_BYTES;
  const normalsAt = positionsAt + padded(vertexCount * 6);
  const indicesAt = normalsAt + vertexCount * 4;
  if (buffer.byteLength !== indicesAt + padded(indexCount * 2)) return null;
  const numbers = Array.from({ length: 10 }, (_, index) => view.getFloat32(12 + index * 4, true));
  if (numbers.some((value) => !Number.isFinite(value))) return null;
  return {
    vertexCount,
    indexCount,
    frame: [numbers[0]!, numbers[1]!, numbers[2]!, numbers[3]!],
    low: [numbers[4]!, numbers[5]!, numbers[6]!],
    high: [numbers[7]!, numbers[8]!, numbers[9]!],
    positions: new Int16Array(buffer, positionsAt, vertexCount * 3),
    normals: new Int8Array(buffer, normalsAt, vertexCount * 4),
    indices: new Uint16Array(buffer, indicesAt, indexCount),
  };
}
