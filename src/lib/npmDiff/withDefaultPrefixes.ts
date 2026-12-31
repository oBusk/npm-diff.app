import type Options from "./Options";

export default function withDefaultPrefixes({
    diffNoPrefix,
    diffSrcPrefix,
    diffDstPrefix,
    ...options
}: Options): Options {
    return options;
}
