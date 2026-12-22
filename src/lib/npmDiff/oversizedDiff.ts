import type { Options } from "libnpmdiff";

let latest: { key: string; diff: string } | undefined;

const toKey = (specs: [string, string], options: Options) =>
    JSON.stringify([specs, options]);

export function handOffOversizedDiff(
    specs: [string, string],
    options: Options,
    diff: string,
): void {
    latest = { key: toKey(specs, options), diff };
}

export function takeOversizedDiff(
    specs: [string, string],
    options: Options,
): string | undefined {
    if (latest?.key !== toKey(specs, options)) {
        return undefined;
    }

    const { diff } = latest;
    latest = undefined;
    return diff;
}
