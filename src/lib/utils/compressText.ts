import { promisify } from "node:util";
import { constants, zstdCompress, zstdDecompress } from "node:zlib";

const compress = promisify(zstdCompress);
const decompress = promisify(zstdDecompress);

export async function compressText(text: string): Promise<Uint8Array> {
    return new Uint8Array(
        await compress(text, {
            params: { [constants.ZSTD_c_compressionLevel]: 9 },
        }),
    );
}

export async function decompressText(compressed: Uint8Array): Promise<string> {
    return (await decompress(compressed)).toString("utf8");
}
