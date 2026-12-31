import type { Options } from "libnpmdiff";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { gitDiffParse } from "^/lib/gitDiff";
import withDefaultPrefixes from "./withDefaultPrefixes";

const RUN_LIBNPMDIFF = `
    const [specs, options] = JSON.parse(process.argv[1]);
    require("libnpmdiff")(specs, options).then((diff) => process.stdout.write(diff));
`;

async function runLibnpmdiff(
    specs: [string, string],
    options: Options = {},
): Promise<string> {
    const { stdout } = await promisify(execFile)(process.execPath, [
        "-e",
        RUN_LIBNPMDIFF,
        JSON.stringify([specs, options]),
    ]);
    return stdout;
}

async function writePackage(
    root: string,
    version: string,
    files: string[],
    content = `${version}\n`,
): Promise<string> {
    const dir = path.join(root, version);
    await mkdir(dir, { recursive: true });
    await writeFile(
        path.join(dir, "package.json"),
        JSON.stringify({ name: "fixture", version }),
    );
    for (const file of files) {
        await writeFile(path.join(dir, file), content);
    }
    return `file:${dir}`;
}

const TEXT_NAMES = [
    "å 日本語.js",
    'quo"te.js',
    "back\\slash.js",
    "tab\tbed.js",
    "trailing space ",
];
const BINARY_NAME = "å.png";

const ADDED = TEXT_NAMES.map((name) => `added ${name}`);
const DELETED = [...TEXT_NAMES, BINARY_NAME].map((name) => `deleted ${name}`);
const MODIFIED = [...TEXT_NAMES, BINARY_NAME].map((name) => `modified ${name}`);

describe("libnpmdiff", () => {
    let root: string;
    let specs: [string, string];

    beforeAll(async () => {
        root = await mkdtemp(path.join(tmpdir(), "libnpmdiff-"));
        specs = [
            await writePackage(root, "1.0.0", [...DELETED, ...MODIFIED]),
            await writePackage(root, "2.0.0", [...ADDED, ...MODIFIED]),
        ];
    });

    afterAll(async () => {
        await rm(root, { recursive: true });
    });

    it("keeps special file names readable for the parser", async () => {
        const files = gitDiffParse(await runLibnpmdiff(specs)).map(
            ({ type, oldPath, newPath, hunks }) => ({
                type,
                oldPath,
                newPath,
                hunks: hunks.length,
            }),
        );
        const hunks = (file: string) => (file.endsWith(BINARY_NAME) ? 0 : 1);

        expect(files).toHaveLength(
            ADDED.length + DELETED.length + MODIFIED.length + 1,
        );
        expect(files).toEqual(
            expect.arrayContaining([
                ...ADDED.map((file) => ({
                    type: "add",
                    oldPath: "/dev/null",
                    newPath: file,
                    hunks: hunks(file),
                })),
                ...DELETED.map((file) => ({
                    type: "delete",
                    oldPath: file,
                    newPath: "/dev/null",
                    hunks: hunks(file),
                })),
                ...MODIFIED.map((file) => ({
                    type: "modify",
                    oldPath: file,
                    newPath: file,
                    hunks: hunks(file),
                })),
            ]),
        );
    });

    it.each([
        ["binary", "image.png", "binary"],
        ["empty", "empty.js", ""],
    ])(
        "lets the parser recognise an added or deleted %s file in last position",
        async (kind, file, content) => {
            const dir = path.join(root, kind);
            const without = await writePackage(dir, "1.0.0", []);
            const withFile = await writePackage(dir, "2.0.0", [file], content);

            const options = { diffFiles: [file] };

            const [added, deleted] = await Promise.all([
                runLibnpmdiff([without, withFile], options),
                runLibnpmdiff([withFile, without], options),
            ]);

            expect(gitDiffParse(added)).toMatchObject([
                {
                    type: "add",
                    oldPath: "/dev/null",
                    newPath: file,
                    hunks: [],
                },
            ]);
            expect(gitDiffParse(deleted)).toMatchObject([
                {
                    type: "delete",
                    oldPath: file,
                    newPath: "/dev/null",
                    hunks: [],
                },
            ]);
        },
    );

    it.each<[string, Options]>([
        ["diffNoPrefix", { diffNoPrefix: true }],
        ["custom prefixes", { diffSrcPrefix: "old/", diffDstPrefix: "new/" }],
    ])(
        "keeps file names whole for the parser when %s is requested",
        async (_, prefixOptions) => {
            const file = `modified ${TEXT_NAMES[0]}`;
            const diff = await runLibnpmdiff(
                specs,
                withDefaultPrefixes({ ...prefixOptions, diffFiles: [file] }),
            );

            expect(gitDiffParse(diff)).toMatchObject([
                { type: "modify", oldPath: file, newPath: file },
            ]);
        },
    );

    it("keeps the Index line when both prefixes are the same", async () => {
        const file = `modified ${TEXT_NAMES[0]}`;

        await expect(
            runLibnpmdiff(specs, { diffNoPrefix: true }),
        ).resolves.toContain(`\nIndex: ${file}\n--- ${file}\n+++ ${file}\n@@ `);
    });
});
