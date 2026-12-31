import libnpmdiff, { type Options } from "libnpmdiff";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { gitDiffParse } from "^/lib/gitDiff";

jest.mock("libnpmdiff/lib/should-print-patch.js", () => async () => true);

const SPECIAL_NAMES = [
    "å 日本語.js",
    'quo"te.js',
    "back\\slash.js",
    "tab\tbed.js",
    "trailing space ",
    " leading space.js",
];

describe("libnpmdiff", () => {
    let root: string;

    beforeEach(async () => {
        root = await mkdtemp(path.join(tmpdir(), "libnpmdiff-"));
    });

    afterEach(async () => {
        await rm(root, { recursive: true });
    });

    async function packageDir(
        version: string,
        files: Record<string, string>,
    ): Promise<string> {
        const dir = path.join(root, version);
        await mkdir(dir);
        await writeFile(
            path.join(dir, "package.json"),
            JSON.stringify({ name: "fixture", version }),
        );
        for (const [name, content] of Object.entries(files)) {
            await writeFile(path.join(dir, name), content);
        }
        return `file:${dir}`;
    }

    async function diffFile(
        name: string,
        before: string | null,
        after: string | null,
        options: Options = {},
    ): Promise<string> {
        const diff = await libnpmdiff(
            [
                await packageDir(
                    "1.0.0",
                    before == null ? {} : { [name]: before },
                ),
                await packageDir(
                    "2.0.0",
                    after == null ? {} : { [name]: after },
                ),
            ],
            options,
        );
        const sections = diff.split(/^(?=diff --git )/m);
        const section = sections.find((s) => !s.includes("package.json"));
        if (section == null) {
            throw new Error(`No section for ${name} in ${diff}`);
        }
        return section;
    }

    it("resolves jsdiff 10", () => {
        const requireFromLibnpmdiff = createRequire(
            require.resolve("libnpmdiff"),
        );

        expect(requireFromLibnpmdiff("diff/package.json").version).toMatch(
            /^10\./,
        );
    });

    describe.each(SPECIAL_NAMES)("file named %j", (name) => {
        it("is parsed as modified", async () => {
            const diff = await diffFile(name, "a\n", "b\n");

            expect(diff).toContain(`\n--- a/${name}\n+++ b/${name}\n@@ `);
            expect(gitDiffParse(diff)).toEqual([
                expect.objectContaining({
                    type: "modify",
                    oldPath: name,
                    newPath: name,
                }),
            ]);
        });

        it("is parsed as added", async () => {
            expect(gitDiffParse(await diffFile(name, null, "b\n"))).toEqual([
                expect.objectContaining({ type: "add", newPath: name }),
            ]);
        });

        it("is parsed as deleted", async () => {
            expect(gitDiffParse(await diffFile(name, "a\n", null))).toEqual([
                expect.objectContaining({ type: "delete", oldPath: name }),
            ]);
        });
    });

    it("keeps the Index line when both prefixes are the same", async () => {
        await expect(
            diffFile("å.js", "a\n", "b\n", { diffNoPrefix: true }),
        ).resolves.toContain("\nIndex: å.js\n--- å.js\n+++ å.js\n@@ ");
    });
});
