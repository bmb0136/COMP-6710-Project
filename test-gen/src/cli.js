import { runGenerator } from "./index.js";
import * as path from "path";
const args = process.argv.slice(2);
if (args.length < 2) {
    console.log("Usage: node src/cli.js <repo_path> <output_csv_path>");
    process.exit(1);
}
const repoPath = path.resolve(args[0]);
const outputCsvPath = path.resolve(args[1]);
runGenerator(repoPath, outputCsvPath).catch(err => {
    console.error(err);
    process.exit(1);
});
//# sourceMappingURL=cli.js.map