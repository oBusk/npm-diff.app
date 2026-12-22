import libnpmdiff from "libnpmdiff";
import { cacheLife } from "next/cache";
import { randomBytes } from "node:crypto";
import cachedNpmDiff, { type CachedNpmDiff } from "./cachedNpmDiff";
import npmDiff from "./npmDiff";

jest.mock("libnpmdiff", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("./cachedNpmDiff", () => ({ __esModule: true, default: jest.fn() }));

const libnpmdiffMock = jest.mocked(libnpmdiff);
const cacheLifeMock = jest.mocked(cacheLife);
const { default: computeCacheEntry } = jest.requireActual<{
    default: typeof cachedNpmDiff;
}>("./cachedNpmDiff");

const SPECS: [string, string] = ["a@1.0.0", "a@2.0.0"];
const OTHER_SPECS: [string, string] = ["b@1.0.0", "b@2.0.0"];

const cache = new Map<string, Promise<CachedNpmDiff>>();

const cacheEntry = (specs: [string, string]) =>
    cache.get(JSON.stringify([specs, {}]));

const incompressible = (bytes: number) => randomBytes(bytes).toString("base64");

beforeEach(() => {
    cache.clear();
    libnpmdiffMock.mockReset();
    cacheLifeMock.mockReset();
    jest.mocked(cachedNpmDiff).mockImplementation((specs, options) => {
        const key = JSON.stringify([specs, options]);
        const entry = cache.get(key) ?? computeCacheEntry(specs, options);
        cache.set(key, entry);
        return entry;
    });
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("npmDiff", () => {
    it.each([
        ["an ordinary diff", "diff --git a/x b/x\n-old\n+new\n"],
        ["an empty diff", ""],
        ["non-ASCII text", "\uFEFF+åäö 漢字 👩‍👩‍👧 \u2028\0\r\n"],
        ["a multi-megabyte diff", "+const answer = 42; // é\n".repeat(200_000)],
    ])("returns %s unchanged, computed and from cache", async (_, diff) => {
        libnpmdiffMock.mockResolvedValue(diff);

        const computed = await npmDiff(SPECS, {});
        const fromCache = await npmDiff(SPECS, {});

        expect(computed.ok && computed.diff === diff).toBe(true);
        expect(fromCache).toEqual(computed);
        expect(libnpmdiffMock).toHaveBeenCalledTimes(1);
        expect(cacheLifeMock.mock.calls).toEqual([["max"]]);
    });

    it("caches a compressed entry far smaller than the diff", async () => {
        const diff = "+const answer = 42;\n".repeat(300_000);
        libnpmdiffMock.mockResolvedValue(diff);

        await npmDiff(SPECS, {});

        const entry = await cacheEntry(SPECS);
        expect(entry).toMatchObject({ ok: true, oversized: false });
        expect(
            entry?.ok && !entry.oversized && entry.compressed.byteLength,
        ).toBeLessThan(8_000);
    });

    it.each([
        [
            "a missing version",
            { code: "ETARGET", type: "version", wanted: "9.9.9" },
            "not-found",
            "Could not find version 9.9.9.",
            "days",
        ],
        [
            "another missing target",
            { code: "ETARGET", type: "range" },
            "not-found",
            "Could not find",
            "days",
        ],
        [
            "a missing package",
            { code: "E404", pkgid: "a@1.0.0" },
            "not-found",
            'Could not find package that matches "a@1.0.0"',
            "days",
        ],
        [
            "an unexpected error",
            { code: "ECONNRESET" },
            "unknown",
            "Unknown error",
            "hours",
        ],
    ])(
        "returns and caches the error for %s",
        async (_, error, kind, message, life) => {
            libnpmdiffMock.mockRejectedValue(
                Object.assign(new Error("failed"), error),
            );

            const expected = { ok: false, kind, message };
            expect(await npmDiff(SPECS, {})).toEqual(expected);
            expect(await npmDiff(SPECS, {})).toEqual(expected);
            expect(libnpmdiffMock).toHaveBeenCalledTimes(1);
            expect(cacheLifeMock.mock.calls).toEqual([[life]]);
        },
    );

    describe("when the diff is too large even compressed", () => {
        it("caches only a marker, and computes the diff once per view", async () => {
            const diff = incompressible(2_100_000);
            libnpmdiffMock.mockResolvedValue(diff);

            const first = await npmDiff(SPECS, {});
            expect(first.ok && first.diff === diff).toBe(true);
            expect(libnpmdiffMock).toHaveBeenCalledTimes(1);
            expect(await cacheEntry(SPECS)).toEqual({
                ok: true,
                oversized: true,
            });

            const second = await npmDiff(SPECS, {});
            expect(second.ok && second.diff === diff).toBe(true);
            expect(libnpmdiffMock).toHaveBeenCalledTimes(2);
            expect(cacheLifeMock.mock.calls).toEqual([["max"]]);
        });

        it("returns the right diff to each of several concurrent views", async () => {
            const diffs: Record<string, string> = {
                [SPECS[0]]: incompressible(2_100_000),
                [OTHER_SPECS[0]]: incompressible(2_100_000),
            };
            libnpmdiffMock.mockImplementation(async ([a]) => diffs[a]);

            const views = [SPECS, OTHER_SPECS, SPECS];
            const results = await Promise.all(
                views.map((specs) => npmDiff(specs, {})),
            );

            results.forEach((result, i) => {
                expect(result.ok && result.diff === diffs[views[i][0]]).toBe(
                    true,
                );
            });
        });

        it("does not cache an error from recomputing the diff", async () => {
            libnpmdiffMock.mockResolvedValueOnce(incompressible(2_100_000));
            await npmDiff(SPECS, {});

            libnpmdiffMock.mockRejectedValueOnce(new Error("offline"));
            expect(await npmDiff(SPECS, {})).toEqual({
                ok: false,
                kind: "unknown",
                message: "Unknown error",
            });

            libnpmdiffMock.mockResolvedValueOnce("recovered");
            expect(await npmDiff(SPECS, {})).toEqual({
                ok: true,
                diff: "recovered",
            });
        });
    });
});
