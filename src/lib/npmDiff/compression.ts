import { promisify } from "node:util";
import { brotliCompress, brotliDecompress, constants } from "node:zlib";

const brotliCompressAsync = promisify(brotliCompress);
const brotliDecompressAsync = promisify(brotliDecompress);

export async function compressToBase64(text: string): Promise<string> {
    const compressed = await brotliCompressAsync(text, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
    });

    return compressed.toString("base64");
}

export async function decompressFromBase64(base64: string): Promise<string> {
    const decompressed = await brotliDecompressAsync(
        Buffer.from(base64, "base64"),
    );

    return decompressed.toString("utf8");
}
