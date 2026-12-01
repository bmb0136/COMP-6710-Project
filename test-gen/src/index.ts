import { scanRepository, type FunctionInfo } from "./scanner.js";
import { generateTestCode } from "./generator.js";
import * as path from "path";
import * as fs from "fs";
import { execSync } from "child_process";
import * as os from "os";

function escapeCsv(val: any): string {
  const s = typeof val === 'string' ? val : String(val);
  if (s.includes(',') || s.includes('\"') || s.includes('\\n')) {
    return `\"${s.replace(/\"/g, '\"\"')}\"`;
  }
  return s;
}

export async function runGenerator(repoPath: string, outputCsvPath: string) {
  const functions = await scanRepository(repoPath);
  console.log(`Found ${functions.length} functions in ${repoPath}`);
  if (functions.length === 0) return;

  // Ensure node_modules exists in the repo
  const repoNodeModules = path.join(repoPath, "node_modules");
  if (!fs.existsSync(repoNodeModules)) {
    console.log("node_modules not found in repo, running npm install...");
    try {
      execSync(`cd ${repoPath} && npm install --prefer-offline --no-audit`, { stdio: "inherit" });
    } catch (e) {
      console.error("Failed to install dependencies in repo:", e);
    }
  }

  // Group functions by importPath to isolate compilation errors
  const groups: Record<string, FunctionInfo[]> = {};
  for (const f of functions) {
    if (!groups[f.importPath]) {
      groups[f.importPath] = [];
    }
    groups[f.importPath].push(f);
  }
  console.log(`Grouped into ${Object.keys(groups).length} unique modules.`);

  const baseTempDir = fs.mkdtempSync(path.join(os.tmpdir(), "test-gen-base-"));
  console.log(`Using base temp dir: ${baseTempDir}`);
  
  console.log(`Installing common dependencies in ${baseTempDir}...`);
  fs.writeFileSync(path.join(baseTempDir, "package.json"), JSON.stringify({ 
    type: "module", 
    dependencies: { "fast-check": "^4.11.0" },
    devDependencies: { "typescript": "^5.0.0", "@types/node": "^20.0.0", "esbuild": "^0.20.0" }
  }));
  execSync(`cd ${baseTempDir} && npm install`, { stdio: "ignore" });

  const allResults: any[] = [];

  for (const importPath in groups) {
    const groupFunctions = groups[importPath];
    const groupDir = fs.mkdtempSync(path.join(baseTempDir, "group-"));
    
    const groupNodeModules = path.join(groupDir, "node_modules");
    fs.mkdirSync(groupNodeModules, { recursive: true });

    console.log(`Copying dependencies into ${groupNodeModules}...`);
    // Copy base dependencies
    try {
      execSync(`cp -a ${path.join(baseTempDir, "node_modules")}/. ${groupNodeModules}/`, { stdio: "ignore" });
    } catch (e) {
      // ignore errors if some files already exist or fail
    }

    // Copy repo dependencies
    try {
      execSync(`cp -a ${repoNodeModules}/. ${groupNodeModules}/`, { stdio: "ignore" });
    } catch (e) {
      // ignore errors if some files already exist or fail
    }

    let code = `import * as fc from "fast-check";\n\nasync function run() {\n`;
    for (const f of groupFunctions) {
      code += generateTestCode(f);
    }
    code += `}\nrun().catch(console.error);\n`;

    const testFile = path.join(groupDir, "tests.ts");
    fs.writeFileSync(testFile, code);
    fs.writeFileSync(path.join(groupDir, "package.json"), JSON.stringify({ 
      type: "module", 
      dependencies: { "fast-check": "^4.11.0" },
      devDependencies: { "typescript": "^5.0.0", "@types/node": "^20.0.0", "esbuild": "^0.20.0" }
    }));
    
    const env = { ...process.env, NODE_PATH: groupNodeModules };

    console.log(`Bundling tests for group ${importPath} with esbuild...`);
    try {
      const esbuildPath = path.join(groupNodeModules, ".bin", "esbuild");
      
      // Create a dummy vscode package to prevent ERR_MODULE_NOT_FOUND at runtime
      const vscodeDir = path.join(groupNodeModules, "vscode");
      fs.mkdirSync(vscodeDir, { recursive: true });
      fs.writeFileSync(path.join(vscodeDir, "package.json"), JSON.stringify({ 
        name: "vscode", 
        version: "1.0.0", 
        type: "module", 
        main: "index.js" 
      }));
      fs.writeFileSync(path.join(vscodeDir, "index.js"), "export {};");

      // We use esbuild to bundle the test file. 
      // This avoids the need to type-check the entire repository.
      // We mark 'vscode' as external and use --packages=external to treat all node_modules as external.
      execSync(`cd ${groupDir} && ${esbuildPath} tests.ts --bundle --platform=node --format=esm --outfile=dist/tests.js --packages=external --external:vscode`, { env });

      const nodeCmd = `cd ${groupDir} && node dist/tests.js`;
      console.log(`Running command: ${nodeCmd}`);
      const output = execSync(nodeCmd, { encoding: "utf8", env });
      
      for (const line of output.split("\n")) {
        if (line.trim().startsWith("{")) {
          try {
            const res = JSON.parse(line);
            const paramsStr = Array.isArray(res.parameters) ? res.parameters.map((p: any) => String(p)).join("|") : String(res.parameters);
            allResults.push({
              ...res,
              paramsStr
            });
          } catch (e) {
            // Skip lines that aren't valid JSON
          }
        }
      }
    } catch (e: any) {
      console.error(`Failed processing group ${importPath}: ${e.message}`);
      if (e.stdout) console.error("STDOUT:\n", e.stdout);
      if (e.stderr) console.error("STDERR:\n", e.stderr);
    }
  }

  const csvHeader = "FilePath,TestCaseName,FunctionName,Status,ExpectedValue,ProvidedValue,ErrorMessage,FailureCategory,InputParamater\n";
  let csv = csvHeader;
  for (const res of allResults) {
    csv += [
      escapeCsv(res.filePath),
      escapeCsv(res.testCaseName),
      escapeCsv(res.functionName),
      escapeCsv(res.status),
      escapeCsv(res.expectedValue),
      escapeCsv(res.providedValue),
      escapeCsv(res.errorMessage),
      escapeCsv(res.failureCategory),
      escapeCsv(res.paramsStr)
    ].join(",") + "\n";
  }
  fs.writeFileSync(outputCsvPath, csv);
  console.log(`Results written to ${outputCsvPath}`);
}
