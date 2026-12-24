import libnpmdiff, { type Options } from "libnpmdiff";
import { cacheLife } from "next/cache";
import { hasErrorCode } from "^/lib/utils/hasErrorCode";
import { compressToBase64, decompressFromBase64 } from "./compression";
import type { NpmDiffError } from "./NpmDiffError";

type Failure = { ok: false } & NpmDiffError;

export type NpmDiffResult = { ok: true; diff: string } | Failure;

type CompressedNpmDiffResult = { ok: true; compressedDiff: string } | Failure;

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

async function compressedNpmDiff(
    specs: [string, string],
    options: Options,
): Promise<CompressedNpmDiffResult> {
    "use cache: remote";

    let startTime = 0;
    try {
        startTime = Date.now();
        const diff = await libnpmdiff(specs, options);
        const duration = Date.now() - startTime;
        const compressedDiff = await compressToBase64(diff);

        cacheLife("max");

        console.log("_doDiff", {
            specs,
            options,
            duration,
            bytes: Buffer.byteLength(diff),
            compressedBytes: compressedDiff.length,
        });

        return { ok: true, compressedDiff };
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
    const result = await compressedNpmDiff(specs, options);

    if (!result.ok) {
        return result;
    }

    return {
        ok: true,
        diff: await decompressFromBase64(result.compressedDiff),
    };
}

export default npmDiff;
