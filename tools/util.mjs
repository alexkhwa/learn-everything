import { readFileSync } from "node:fs";

/** Read and parse a JSON file. */
export const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
