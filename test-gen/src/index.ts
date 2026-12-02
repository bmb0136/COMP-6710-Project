import { scanRepository, type FunctionInfo } from "./scanner.js";
import { generateTestCode, type TestMode } from "./generator.js";
import * as path from "path";
import * as fs from "fs";
import { execSync } from "child_process";
import * as os from "os";

function escapeCsv(val: any): string {
  const s = typeof val === 'string' ? val : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `\"${s.replace(/\"/g, '\"\"')}\"`;
  }
  return s;
}

function extractLineNumber(stack: string, targetFilePath: string): string {
  if (!stack) return "NA";
  const lines = stack.split('\n');
  for (const line of lines) {
    if (line.includes(targetFilePath)) {
      const match = line.match(/:(\d+):/);
      if (match) {
        return match[1];
      }
    }
  }
  return "NA";
}

export async function runGenerator(repoPath: string, outputCsvPath: string, mode: TestMode = "task3") {
  const functions = await scanRepository(repoPath);
  console.log(`Found ${functions.length} functions in ${repoPath} (mode: ${mode})`);
  if (functions.length === 0) return;

  const repoNodeModules = path.join(repoPath, "node_modules");
  if (!fs.existsSync(repoNodeModules)) {
    console.log("node_modules not found in repo, running npm install...");
    try {
      execSync(`cd ${repoPath} && npm install --prefer-offline --no-audit`, { stdio: "inherit" });
    } catch (e) {
      console.error("Failed to install dependencies in repo:", e);
    }
  }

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
    devDependencies: { "typescript": "^5.0.0", "@types/node": "^20.0.0", "tsx": "^4.7.0" }
  }));
  execSync(`cd ${baseTempDir} && npm install`, { stdio: "ignore" });

  const vscodeDir = path.join(baseTempDir, "node_modules", "vscode");
  fs.mkdirSync(vscodeDir, { recursive: true });
  fs.writeFileSync(path.join(vscodeDir, "package.json"), JSON.stringify({ 
    name: "vscode", 
    version: "1.0.0", 
    type: "module", 
    main: "index.js" 
  }));
  fs.writeFileSync(path.join(vscodeDir, "index.js"), "export {};");

  const allResults: any[] = [];

  for (const importPath in groups) {
    const groupFunctions = groups[importPath];
    const groupDir = fs.mkdtempSync(path.join(baseTempDir, "group-"));
    
    const groupNodeModules = path.join(groupDir, "node_modules");
    fs.mkdirSync(groupNodeModules, { recursive: true });

    console.log(`Linking dependencies into ${groupNodeModules}...`);
    try {
      execSync(`cp -al ${repoNodeModules}/. ${groupNodeModules}/`, { stdio: "ignore" });
    } catch (e) {}

    try {
      execSync(`cp -al ${path.join(baseTempDir, "node_modules")}/. ${groupNodeModules}/`, { stdio: "ignore" });
    } catch (e) {}

    let code = `import * as fc from "fast-check";\n\nasync function run() {\n`;
    for (const f of groupFunctions) {
      code += generateTestCode(f, mode);
    }
    code += `}\nrun().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });\n`;

    const testFile = path.join(groupDir, "tests.ts");
    fs.writeFileSync(testFile, code);
    
    const env = { ...process.env, NODE_PATH: groupNodeModules };

    console.log(`Running tests for group ${importPath} with tsx...`);
    try {
      const tsxPath = path.join(groupNodeModules, ".bin", "tsx");
      const nodeCmd = `cd ${groupDir} && ${tsxPath} tests.ts`;
      console.log(`Running command: ${nodeCmd}`);
      const output = execSync(nodeCmd, { encoding: "utf8", env, timeout: 15000 });
      
      for (const line of output.split("\n")) {
        if (line.trim().startsWith("{")) {
          try {
            const res = JSON.parse(line);
            const paramsStr = Array.isArray(res.parameters) ? res.parameters.map((p: any) => String(p)).join("|") : String(res.parameters);
            allResults.push({
              ...res,
              paramsStr
            });
          } catch (e) {}
        }
      }
    } catch (e: any) {
      console.error(`Failed processing group ${importPath}: ${e.message}`);
      if (e.stdout) console.error("STDOUT:\n", e.stdout);
      if (e.stderr) console.error("STDERR:\n", e.stderr);
    }
  }

  if (mode === "task4") {
    const fileSummary: Record<string, { found: boolean, location: string, consequence: string }> = {};
    
    for (const res of allResults) {
      if (!fileSummary[res.filePath]) {
        fileSummary[res.filePath] = { found: false, location: "NA", consequence: "NA" };
      }
    }

    for (const res of allResults) {
      if (res.status === "Failed" && !fileSummary[res.filePath].found) {
        fileSummary[res.filePath].found = true;
        fileSummary[res.filePath].location = extractLineNumber(res.stack || "", res.filePath);
        fileSummary[res.filePath].consequence = res.errorMessage;
      }
    }

    const csvHeader = "FilePath,Found,Location,ObservedConsequence\n";
    const csvRows = Object.entries(fileSummary).map(([filePath, summary]) => [
      escapeCsv(filePath),
      summary.found ? "Y" : "N",
      escapeCsv(summary.location),
      escapeCsv(summary.consequence)
    ].join(",")).join("\n");

    fs.writeFileSync(outputCsvPath, csvHeader + csvRows + (csvRows ? "\n" : ""));
    console.log(`Results written to ${outputCsvPath}`);
  } else {
    const csvHeader = "FilePath,TestCaseName,FunctionName,Status,ExpectedValue,ProvidedValue,ErrorMessage,FailureCategory,InputParamater\n";
    const task3Rows: string[] = [];

    const resultsByFunc: Record<string, any[]> = {};
    for (const res of allResults) {
      const key = `${res.filePath}:${res.functionName}`;
      if (!resultsByFunc[key]) resultsByFunc[key] = [];
      resultsByFunc[key].push(res);
    }

    for (const f of functions) {
      const key = f.isMethod ? `${f.filePath}:${f.functionName}` : `${f.filePath}:${f.exportedName}`;
      const resList = resultsByFunc[key] || [];
      const numParams = f.parameterTypes.length;
      
      if (resList.length > 0) {
        const res = resList[0]; 
        if (numParams === 0) {
          task3Rows.push([
            escapeCsv(res.filePath),
            escapeCsv(res.testCaseName),
            escapeCsv(res.functionName),
            escapeCsv(res.status),
            escapeCsv(res.expectedValue),
            escapeCsv(res.providedValue),
            escapeCsv(res.errorMessage),
            escapeCsv(res.failureCategory),
            escapeCsv(res.paramsStr)
          ].join(","));
        } else {
          for (let i = 0; i < numParams; i++) {
            const val = (res.parameters && res.parameters[i] !== undefined) ? res.parameters[i] : "N/A";
            task3Rows.push([
              escapeCsv(res.filePath),
              escapeCsv(res.testCaseName),
              escapeCsv(res.functionName),
              escapeCsv(res.status),
              escapeCsv(res.expectedValue),
              escapeCsv(res.providedValue),
              escapeCsv(res.errorMessage),
              escapeCsv(res.failureCategory),
              escapeCsv(val)
            ].join(","));
          }
        }
      }
    }

    fs.writeFileSync(outputCsvPath, csvHeader + task3Rows.join("\n") + (task3Rows.length ? "\n" : ""));
    console.log(`Results written to ${outputCsvPath}`);
  }
}
