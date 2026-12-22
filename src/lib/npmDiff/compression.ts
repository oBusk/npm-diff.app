import { promisify } from "node:util";
import { brotliCompress, brotliDecompress, constants } from "node:zlib";

const brotliCompressAsync = promisify(brotliCompress);
const brotliDecompressAsync = promisify(brotliDecompress);

export async function compress(text: string): Promise<Uint8Array> {
    const compressed = await brotliCompressAsync(text, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
    });

    return new Uint8Array(compressed);
}

export async function decompress(compressed: Uint8Array): Promise<string> {
    const decompressed = await brotliDecompressAsync(compressed);

    return decompressed.toString("utf8");
}
