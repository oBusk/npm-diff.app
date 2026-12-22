import libnpmdiff from "libnpmdiff";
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
        ["an empty diff", ""],
        ["non-ASCII text", "+const a = 'åäö 📦🔃';\n"],
        ["a multi-megabyte diff", "+const a = 1;\n".repeat(300_000)],
    ])("returns %s unchanged", async (_, diff) => {
        libnpmdiffMock.mockResolvedValue(diff);

        expect(await npmDiff(SPECS, {})).toEqual({ ok: true, diff });
    });

    it("passes errors through", async () => {
        libnpmdiffMock.mockRejectedValue(
            Object.assign(new Error(), { code: "E404", pkgid: "a@2.0.0" }),
        );

        expect(await npmDiff(SPECS, {})).toEqual({
            ok: false,
            kind: "not-found",
            message: 'Could not find package that matches "a@2.0.0"',
        });
    });
});
