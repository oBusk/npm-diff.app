import parser, { type File } from "gitdiff-parser";

const DEV_NULL = "/dev/null";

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
