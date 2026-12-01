import { runGenerator } from "./index.js";
import * as path from "path";

const repoPath = process.argv[2];
const outputCsvPath = process.argv[3];
const mode = (process.argv[4] as "task3" | "task4") || "task3";

if (!repoPath || !outputCsvPath) {
  console.error("Usage: node cli.js <repoPath> <outputCsvPath> [mode]");
  process.exit(1);
}

runGenerator(path.resolve(repoPath), path.resolve(outputCsvPath), mode).catch(console.error);
