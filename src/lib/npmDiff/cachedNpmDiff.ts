import type { Options } from "libnpmdiff";
import { cacheLife } from "next/cache";
import computeNpmDiff, { type NpmDiffFailure } from "./computeNpmDiff";
import { compressDiff } from "./diffCompression";
import { handOffOversizedDiff } from "./oversizedDiff";

const MAX_ITEM_BYTES = 2_000_000;
const RESERVED_ENVELOPE_BYTES = 1_000;
const MAX_COMPRESSED_BYTES = MAX_ITEM_BYTES - RESERVED_ENVELOPE_BYTES;

export type CachedNpmDiff =
    | { ok: true; oversized: false; compressed: Uint8Array }
    | { ok: true; oversized: true }
    | NpmDiffFailure;

async function cachedNpmDiff(
    specs: [string, string],
    options: Options,
): Promise<CachedNpmDiff> {
    "use cache: remote";

    const result = await computeNpmDiff(specs, options);

    if (!result.ok) {
        if (result.kind === "not-found") {
            cacheLife("days");
        } else {
            cacheLife("hours");
        }

        return result;
    }

    cacheLife("max");

    const compressed = await compressDiff(result.diff);

    if (compressed.byteLength > MAX_COMPRESSED_BYTES) {
        handOffOversizedDiff(specs, options, result.diff);
        return { ok: true, oversized: true };
    }

    return { ok: true, oversized: false, compressed };
}

export default cachedNpmDiff;
