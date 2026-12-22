import libnpmdiff, { type Options } from "libnpmdiff";
import { cacheLife } from "next/cache";
import { compressText, decompressText } from "^/lib/utils/compressText";
import { hasErrorCode } from "^/lib/utils/hasErrorCode";
import type { NpmDiffError } from "./NpmDiffError";

type NpmDiffFailure = { ok: false } & NpmDiffError;

export type NpmDiffResult = { ok: true; diff: string } | NpmDiffFailure;

type CachedNpmDiffResult =
    { ok: true; compressedDiff: Uint8Array } | NpmDiffFailure;

interface ErrorETARGET {
    code: "ETARGET";
    type: "version";
    wanted: string;
    versions: string[];
    distTags: Record<string, string>;
    defaultTag: string;
}

interface Error404 {
    code: "E404";
    pkgid: string;
}

async function cachedNpmDiff(
    specs: [string, string],
    options: Options,
): Promise<CachedNpmDiffResult> {
    "use cache: remote";

    let startTime = 0;
    try {
        startTime = Date.now();
        const result = await libnpmdiff(specs, options);

        cacheLife("max");

        console.log("_doDiff", {
            specs,
            options,
            duration: Date.now() - startTime,
        });

        return { ok: true, compressedDiff: await compressText(result) };
    } catch (e: unknown) {
        console.error("_doDiff", {
            error: e,
            specs,
            options,
            duration: Date.now() - startTime,
        });

        const isEtarget = (e: unknown): e is ErrorETARGET =>
            hasErrorCode(e, "ETARGET");
        const isE404 = (e: unknown): e is Error404 => hasErrorCode(e, "E404");

        if (isEtarget(e)) {
            cacheLife("days");

            if (e.type === "version") {
                return {
                    ok: false,
                    kind: "not-found",
                    message: `Could not find version ${e.wanted}.`,
                };
            }

            return { ok: false, kind: "not-found", message: "Could not find" };
        }

        if (isE404(e)) {
            cacheLife("days");

            return {
                ok: false,
                kind: "not-found",
                message: `Could not find package that matches "${e.pkgid}"`,
            };
        }

        cacheLife("hours");

        return { ok: false, kind: "unknown", message: "Unknown error" };
    }
}

async function npmDiff(
    specs: [string, string],
    options: Options,
): Promise<NpmDiffResult> {
    const result = await cachedNpmDiff(specs, options);

    if (!result.ok) {
        return result;
    }

    return { ok: true, diff: await decompressText(result.compressedDiff) };
}

export default npmDiff;
