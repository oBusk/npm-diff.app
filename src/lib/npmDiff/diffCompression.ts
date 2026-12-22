import { promisify } from "node:util";
import { brotliCompress, brotliDecompress, constants } from "node:zlib";

const BROTLI_QUALITY = 9;

const compress = promisify(brotliCompress);
const decompress = promisify(brotliDecompress);

export async function compressDiff(diff: string): Promise<Uint8Array> {
    const compressed = await compress(diff, {
        params: { [constants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY },
    });

    return new Uint8Array(
        compressed.buffer,
        compressed.byteOffset,
        compressed.byteLength,
    );
}

export async function decompressDiff(compressed: Uint8Array): Promise<string> {
    return (await decompress(compressed)).toString("utf8");
}
