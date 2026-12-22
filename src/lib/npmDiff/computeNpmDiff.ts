import libnpmdiff, { type Options } from "libnpmdiff";
import { hasErrorCode } from "^/lib/utils/hasErrorCode";
import type { NpmDiffError } from "./NpmDiffError";

export type NpmDiffFailure = { ok: false } & NpmDiffError;

export type NpmDiffResult = { ok: true; diff: string } | NpmDiffFailure;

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

async function computeNpmDiff(
    specs: [string, string],
    options: Options,
): Promise<NpmDiffResult> {
    let startTime = 0;
    try {
        startTime = Date.now();
        const result = await libnpmdiff(specs, options);

        console.log("_doDiff", {
            specs,
            options,
            duration: Date.now() - startTime,
        });

        return { ok: true, diff: result };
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
            return {
                ok: false,
                kind: "not-found",
                message: `Could not find package that matches "${e.pkgid}"`,
            };
        }

        return { ok: false, kind: "unknown", message: "Unknown error" };
    }
}

export default computeNpmDiff;
