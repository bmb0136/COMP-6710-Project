import { scanRepository } from "./scanner.js";
import * as path from "path";
import * as fs from "fs";
import { execSync } from "child_process";
import * as os from "os";
export async function runGenerator(repoPath, outputCsvPath) {
    const functions = await scanRepository(repoPath);
    console.log(`Found ${functions.length} functions to test.`);
    if (functions.length === 0) {
        console.log("No functions found. Exiting.");
        return;
    }
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "test-gen-"));
    console.log(`Created temp directory: ${tempDir}`);
    const importsByFile = new Map();
    for (const func of functions) {
        const isMethod = func.functionName.includes(".");
        const [className, methodName] = isMethod ? func.functionName.split(".") : [null, func.functionName];
        const importPath = func.filePath.replace(/\\/g, "/").replace(/\.ts$/, ".js");
        if (!importsByFile.has(importPath))
            importsByFile.set(importPath, new Set());
        if (isMethod && className) {
            importsByFile.get(importPath).add(className);
        }
        else {
            importsByFile.get(importPath).add(func.functionName);
        }
    }
    let testCode = `import * as fc from "fast-check";\n`;
    for (const [importPath, names] of importsByFile.entries()) {
        const nameList = Array.from(names).join(", ");
        testCode += `import { ${nameList} } from "${importPath}";\n`;
    }
    testCode += `\nasync function run() {\n`;
    for (const func of functions) {
        testCode += `  try {\n`;
        testCode += `    // Testing ${func.functionName}\n`;
        testCode += `    const property = ${getPropertyExpression(func)};\n`;
        testCode += `    await fc.assert(property, { numRuns: 10 });\n`;
        testCode += `    console.log(JSON.stringify({ status: "Passed", filePath: "${func.filePath}", testCaseName: "${func.functionName}_test", functionName: "${func.functionName}", expectedValue: "N/A", providedValue: "N/A", errorMessage: "N/A", failureCategory: "N/A", parameters: ${JSON.stringify(func.parameterTypes)} }));\n`;
        testCode += `  } catch (e: any) {\n`;
        testCode += `    console.log(JSON.stringify({ status: "Failed", filePath: "${func.filePath}", testCaseName: "${func.functionName}_test", functionName: "${func.functionName}", expectedValue: "N/A", providedValue: "N/A", errorMessage: e.message.split('\\n')[0], failureCategory: e.name, parameters: ${JSON.stringify(func.parameterTypes)} }));\n`;
        testCode += `  }\n`;
    }
    testCode += `}\n\nrun().catch(err => console.error(err));\n`;
    fs.writeFileSync(path.join(tempDir, "tests.ts"), testCode);
    fs.writeFileSync(path.join(tempDir, "package.json"), JSON.stringify({ type: "module", dependencies: { "fast-check": "^4.11.0" } }));
    console.log("Installing dependencies in temp directory...");
    execSync(`cd ${tempDir} && npm install`, { stdio: "inherit" });
    console.log("Running tests...");
    try {
        const esbuildCmd = `cd ${tempDir} && ${path.join(process.cwd(), "node_modules", ".bin", "esbuild")} tests.ts --bundle --platform=node --format=esm --outfile=dist/tests.js --external:fast-check`;
        execSync(esbuildCmd, { stdio: "inherit" });
        const nodeCmd = `cd ${tempDir} && node dist/tests.js`;
        console.log(`Running command: ${nodeCmd}`);
        const output = execSync(nodeCmd, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
        const lines = output.split("\n");
        const csvHeader = "FilePath,TestCaseName,FunctionName,Status,ExpectedValue,ProvidedValue,ErrorMessage,FailureCategory,InputParamater\n";
        let csvContent = csvHeader;
        for (const line of lines) {
            if (line.trim().startsWith("{")) {
                try {
                    const res = JSON.parse(line);
                    for (const param of res.parameters) {
                        const row = [
                            res.filePath,
                            res.testCaseName,
                            res.functionName,
                            res.status,
                            res.expectedValue,
                            res.providedValue,
                            res.errorMessage,
                            res.failureCategory,
                            param
                        ].join(",");
                        csvContent += row + "\n";
                    }
                }
                catch (e) {
                    // skip
                }
            }
        }
        fs.writeFileSync(outputCsvPath, csvContent);
        console.log(`Results written to ${outputCsvPath}`);
    }
    catch (e) {
        console.error("Error running tests:", e.message);
    }
}
function getPropertyExpression(func) {
    const isMethod = func.functionName.includes(".");
    const parts = func.functionName.split(".");
    const className = isMethod ? parts[0] : null;
    const methodName = isMethod ? parts[1] : func.functionName;
    const generatorArgs = func.parameterTypes.map(t => getGeneratorForType(t)).join(", ");
    const paramNames = func.parameterTypes.map((_, i) => `p${i}`).join(", ");
    if (isMethod && className) {
        return `fc.asyncProperty(${generatorArgs}, async (${paramNames}) => { const instance = new ${className}(); await instance.${methodName}(${paramNames}); })`;
    }
    else {
        return func.isAsync
            ? `fc.asyncProperty(${generatorArgs}, async (${paramNames}) => { await ${func.functionName}(${paramNames}); })`
            : `fc.property(${generatorArgs}, (${paramNames}) => { ${func.functionName}(${paramNames}); })`;
    }
}
function getGeneratorForType(type) {
    if (type === "string")
        return "fc.string()";
    if (type === "number")
        return "fc.integer({ min: 0, max: 1000 })";
    if (type === "boolean")
        return "fc.boolean()";
    if (type === "string[]")
        return "fc.array(fc.string())";
    if (type === "number[]")
        return "fc.array(fc.integer({ min: 0, max: 1000 }))";
    if (type === "boolean[]")
        return "fc.array(fc.boolean())";
    return "fc.anything()";
}
//# sourceMappingURL=index.js.map