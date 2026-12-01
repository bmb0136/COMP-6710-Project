import { scanRepository, type FunctionInfo } from "./scanner.js";
import { generateTestCode } from "./generator.js";
import * as path from "path";
import * as fs from "fs";
import { execSync } from "child_process";
import * as os from "os";

function escapeCsv(val: any): string {
  const s = typeof val === 'string' ? val : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function runGenerator(repoPath: string, outputCsvPath: string) {
  const functions = await scanRepository(repoPath);
  if (functions.length === 0) return;

  // Group functions by importPath to isolate compilation errors
  const groups: Record<string, FunctionInfo[]> = {};
  for (const f of functions) {
    if (!groups[f.importPath]) {
      groups[f.importPath] = [];
    }
    groups[f.importPath].push(f);
  }

  const baseTempDir = fs.mkdtempSync(path.join(os.tmpdir(), "test-gen-base-"));
  console.log(`Installing common dependencies in ${baseTempDir}...`);
  
  fs.writeFileSync(path.join(baseTempDir, "package.json"), JSON.stringify({ 
    type: "module", 
    dependencies: { "fast-check": "^4.11.0" },
    devDependencies: { "typescript": "^5.0.0" }
  }));
  execSync(`cd ${baseTempDir} && npm install`, { stdio: "ignore" });

  const allResults: any[] = [];

  for (const importPath in groups) {
    const groupFunctions = groups[importPath];
    const groupDir = fs.mkdtempSync(path.join(baseTempDir, "group-"));
    
    // Symlink node_modules from baseTempDir to groupDir
    try {
      fs.symlinkSync(path.join(baseTempDir, "node_modules"), path.join(groupDir, "node_modules"), 'dir');
    } catch (e) {
      // If symlink fails, we might need to fallback to copy or something, but symlink should work on Linux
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
      devDependencies: { "typescript": "^5.0.0" }
    }));
    
    fs.writeFileSync(path.join(groupDir, "tsconfig.json"), JSON.stringify({
      compilerOptions: {
        experimentalDecorators: true,
        emitDecoratorMetadata: true,
        module: "NodeNext",
        moduleResolution: "NodeNext",
        target: "ESNext",
        esModuleInterop: true,
        skipLibCheck: true,
        outDir: "dist"
      }
    }));

    const repoNodeModules = path.join(repoPath, "node_modules");
    const env = { ...process.env, NODE_PATH: repoNodeModules };

    console.log(`Compiling tests for group ${importPath}...`);
    try {
      const tscPath = path.join(groupDir, "node_modules", ".bin", "tsc");
      execSync(`cd ${groupDir} && ${tscPath} --project tsconfig.json`, { stdio: "ignore", env });

      const nodeCmd = `cd ${groupDir} && node dist/tests.js`;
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
