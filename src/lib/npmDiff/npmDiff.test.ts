import libnpmdiff from "libnpmdiff";
import { compressToBase64 } from "./compression";
import npmDiff from "./npmDiff";

jest.mock("libnpmdiff", () => ({ __esModule: true, default: jest.fn() }));

const libnpmdiffMock = jest.mocked(libnpmdiff);
const SPECS: [string, string] = ["a@1.0.0", "a@2.0.0"];

describe("npmDiff", () => {
    beforeEach(() => {
        jest.spyOn(console, "log").mockImplementation(() => {});
        jest.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it.each([
        ["an ordinary diff", "-const a = 1;\n+const a = 2;\n"],
        ["non-ASCII text and CRLF", "-// å 日本語\r\n+// 📦🔃\r\n"],
        ["an empty diff", ""],
    ])("returns %s unchanged", async (_, diff) => {
        libnpmdiffMock.mockResolvedValue(diff);

        await expect(npmDiff(SPECS, {})).resolves.toEqual({ ok: true, diff });
    });

    it("returns not-found when the package does not exist", async () => {
        libnpmdiffMock.mockRejectedValue(
            Object.assign(new Error(), { code: "E404", pkgid: "a@1.0.0" }),
        );

        await expect(npmDiff(SPECS, {})).resolves.toEqual({
            ok: false,
            kind: "not-found",
            message: 'Could not find package that matches "a@1.0.0"',
        });
    });
});

describe("compressToBase64", () => {
    it("returns ASCII, since Vercel's remote cache corrupts binary values", async () => {
        const compressed = await compressToBase64("// 日本語 📦");

        expect(compressed).toMatch(/^[A-Za-z0-9+/]+=*$/);
    });

    it("shrinks a repetitive diff", async () => {
        const diff = "+const value = 1;\n".repeat(10_000);

        expect((await compressToBase64(diff)).length).toBeLessThan(
            diff.length / 100,
        );
    });
});
