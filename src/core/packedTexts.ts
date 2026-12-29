import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';

const FAST = { params: { [constants.BROTLI_PARAM_QUALITY]: 1 } };

// An exact copy, as a Buffer keeps the whole 64 kB block alive that Node cut it from.
export function pack(...texts: string[]): Uint8Array {
    return new Uint8Array(brotliCompressSync(JSON.stringify(texts), FAST));
}

export function unpack(packed: Uint8Array): string[] {
    return JSON.parse(brotliDecompressSync(packed).toString());
}
