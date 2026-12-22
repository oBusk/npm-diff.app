import type { Options } from "libnpmdiff";
import cachedNpmDiff from "./cachedNpmDiff";
import computeNpmDiff, { type NpmDiffResult } from "./computeNpmDiff";
import { decompressDiff } from "./diffCompression";
import { takeOversizedDiff } from "./oversizedDiff";

async function npmDiff(
    specs: [string, string],
    options: Options,
): Promise<NpmDiffResult> {
    const cached = await cachedNpmDiff(specs, options);

    if (!cached.ok) {
        return cached;
    }

    if (cached.oversized) {
        const diff = takeOversizedDiff(specs, options);

        return diff === undefined
            ? computeNpmDiff(specs, options)
            : { ok: true, diff };
    }

    return { ok: true, diff: await decompressDiff(cached.compressed) };
}

export default npmDiff;
