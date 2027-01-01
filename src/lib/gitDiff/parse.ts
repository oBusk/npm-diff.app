import parser, { type File } from "gitdiff-parser";

const DEV_NULL = "/dev/null";

/**
 * The diff page shows added and deleted files differently from modified ones.
 * `gitdiff-parser` can't tell them apart in `npm diff` output, which lacks the
 * `/dev/null` paths that Git writes. Instead, we check the Unix file modes: an
 * added file only has a new mode, and a deleted file only has an old one.
 */
function withChangeType(file: File): File {
    if (file.newMode && !file.oldMode) {
        return { ...file, type: "add", oldPath: DEV_NULL };
    }
    if (file.oldMode && !file.newMode) {
        return { ...file, type: "delete", newPath: DEV_NULL };
    }
    return file;
}

export default function parse(diff: string | null): File[] {
    if (diff == null) {
        throw new Error("diff is null");
    } else if (diff == "") {
        return [];
    }

    return parser.parse(diff).map(withChangeType);
}
