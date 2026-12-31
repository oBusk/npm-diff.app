import { gitDiffParse } from "^/lib/gitDiff";

const ADDED_IMAGE = `diff --git a/new.png b/new.png
new file mode 100644
index v1.0.0..v2.0.0 
--- a/new.png
+++ b/new.png`;

const DELETED_IMAGE = `diff --git a/old.png b/old.png
deleted file mode 100644
index v1.0.0..v2.0.0 
--- a/old.png
+++ b/old.png`;

const MODIFIED_TEXT = `diff --git a/index.js b/index.js
index v1.0.0..v2.0.0 100644
--- a/index.js
+++ b/index.js
@@ -1,1 +1,1 @@
-1
+2`;

const summarize = (diff: string) =>
    gitDiffParse(diff).map(({ type, oldPath, newPath }) => ({
        type,
        oldPath,
        newPath,
    }));

const MODIFIED_TEXT_FILE = {
    type: "modify",
    oldPath: "index.js",
    newPath: "index.js",
};

describe("gitDiffParse", () => {
    describe.each([
        [
            "an added file without diff lines",
            ADDED_IMAGE,
            { type: "add", oldPath: "/dev/null", newPath: "new.png" },
        ],
        [
            "a deleted file without diff lines",
            DELETED_IMAGE,
            { type: "delete", oldPath: "old.png", newPath: "/dev/null" },
        ],
    ])("%s", (_, diff, file) => {
        it("is recognised when it is the only file", () => {
            expect(summarize(diff)).toEqual([file]);
        });

        it("is recognised when it is last", () => {
            expect(summarize(`${MODIFIED_TEXT}\n${diff}`)).toEqual([
                MODIFIED_TEXT_FILE,
                file,
            ]);
        });

        it("is recognised when it is not last", () => {
            expect(summarize(`${diff}\n${MODIFIED_TEXT}`)).toEqual([
                file,
                MODIFIED_TEXT_FILE,
            ]);
        });
    });

    it.each([
        ["no prefixes", "", ""],
        ["custom prefixes", "old/", "new/"],
    ])("recognises added and deleted files with %s", (_, src, dst) => {
        const diff = `diff --git ${src}added.js ${dst}added.js
new file mode 100644
index v1.0.0..v2.0.0 
--- ${src}added.js
+++ ${dst}added.js
@@ -0,0 +1,1 @@
+1
diff --git ${src}deleted.js ${dst}deleted.js
deleted file mode 100644
index v1.0.0..v2.0.0 
--- ${src}deleted.js
+++ ${dst}deleted.js
@@ -1,1 +0,0 @@
-1`;

        expect(gitDiffParse(diff).map(({ type }) => type)).toEqual([
            "add",
            "delete",
        ]);
    });

    it("keeps a file with a changed mode as modified", () => {
        const diff = `diff --git a/cli.js b/cli.js
old mode 100644
new mode 100755
index v1.0.0..v2.0.0 
--- a/cli.js
+++ b/cli.js`;

        expect(summarize(diff)).toEqual([
            { type: "modify", oldPath: "cli.js", newPath: "cli.js" },
        ]);
    });
});
