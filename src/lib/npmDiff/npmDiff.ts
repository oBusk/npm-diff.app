import type { Options } from "libnpmdiff";
import { cacheLife } from "next/cache";
import computeNpmDiff, { type NpmDiffResult } from "./computeNpmDiff";

async function npmDiff(
    specs: [string, string],
    options: Options,
): Promise<NpmDiffResult> {
    "use cache: remote";

    const result = await computeNpmDiff(specs, options);

    if (result.ok) {
        cacheLife("max");
    } else if (result.kind === "not-found") {
        cacheLife("days");
    } else {
        cacheLife("hours");
    }

    return result;
}

export default npmDiff;
