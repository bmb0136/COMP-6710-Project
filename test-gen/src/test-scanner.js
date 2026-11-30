import { scanRepository } from "./scanner.js";
import { fileURLToPath } from "url";
import * as path from "path";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoPath = path.resolve(__dirname, "..", "test-repo");
console.log(`Repo path: ${repoPath}`);
const functions = await scanRepository(repoPath);
console.log(JSON.stringify(functions, null, 2));
//# sourceMappingURL=test-scanner.js.map