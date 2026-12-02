import { FunctionInfo } from "./scanner.js";

export type TestMode = "task3" | "task4";

export function getGeneratorForType(type: string): string {
  if (type === "string") return "fc.string()";
  if (type === "number") return "fc.integer()";
  if (type === "boolean") return "fc.boolean()";
  if (type === "string[]") return "fc.array(fc.string())";
  if (type === "number[]") return "fc.array(fc.integer())";
  if (type === "boolean[]") return "fc.array(fc.boolean())";
  if (type.includes("string")) return "fc.string()";
  if (type.includes("number")) return "fc.integer()";
  if (type.includes("boolean")) return "fc.boolean()";
  return "fc.anything()";
}

function getReturnCheck(returnType: string): { expectedDesc: string; assertionExpr: string } {
  let inner = (returnType || "unknown").trim();
  if (inner.startsWith("Promise<") && inner.endsWith(">")) {
    inner = inner.slice(8, -1).trim();
  }
  if (inner === "string") return { expectedDesc: "typeof === 'string'", assertionExpr: "typeof result === 'string'" };
  if (inner === "number") return { expectedDesc: "typeof === 'number' && !NaN", assertionExpr: "typeof result === 'number' && !Number.isNaN(result)" };
  if (inner === "boolean") return { expectedDesc: "typeof === 'boolean'", assertionExpr: "typeof result === 'boolean'" };
  if (inner.endsWith("[]") || inner.startsWith("Array<")) return { expectedDesc: "Array.isArray(result)", assertionExpr: "Array.isArray(result)" };
  if (inner === "void" || inner === "undefined") return { expectedDesc: "no exception (void)", assertionExpr: "true" };
  return { expectedDesc: `no exception (${inner.slice(0, 40)})`, assertionExpr: "true" };
}

export function generateTestCode(func: FunctionInfo, mode: TestMode): string {
  const argGenerators = func.parameterTypes.map(t => getGeneratorForType(t));
  const argNames = func.parameterTypes.map((_, i) => `arg${i}`);
  
  const propertyArgs = mode === "task4" ? ["s", "numCalls", ...argNames] : argNames;
  const propertyGenerators = (
    mode === "task4"
      ? ["fc.scheduler()", "fc.integer({ min: 1, max: 5 })", ...argGenerators]
      : (argGenerators.length > 0 ? argGenerators : ["fc.constant(undefined)"])
  ).join(", ");

  const isAsyncCall = func.isAsync || func.returnType.startsWith("Promise<");
  const rawCall = func.isMethod
    ? `instance.${func.functionName.split(".")[1]}(${argNames.join(", ")})`
    : `${func.exportedName}(${argNames.join(", ")})`;
  const callExpression = isAsyncCall ? `await ${rawCall}` : rawCall;

  const { expectedDesc, assertionExpr } = getReturnCheck(func.returnType);

  const importStatement = func.isDefaultExport
    ? `const ${func.exportedName} = (await import('${func.importPath}')).default;`
    : `const { ${func.exportedName} } = await import('${func.importPath}');`;

  const classInstantiation = func.isMethod 
    ? `const instance = new ${func.className}();` 
    : "";

  const body = mode === "task4"
    ? `${classInstantiation}
      const scheduledCall = s.scheduleFunction(async () => {
        return ${callExpression};
      });
      const calls = [];
      for (let i = 0; i < numCalls; i++) {
        calls.push(scheduledCall());
      }
      const results = await s.waitFor(Promise.all(calls));
      lastProvided = summarizeVal(results);`
    : `${classInstantiation}
      const result = ${callExpression};
      lastProvided = summarizeVal(result);
      if (!(${assertionExpr})) {
        throw new Error(\`Expected ${expectedDesc.replace(/`/g, "'")}, got \${lastProvided}\`);
      }`;

  const property = `fc.asyncProperty(${propertyGenerators}, async (${propertyArgs.join(", ")}) => {
    currentParams = [${argNames.join(", ")}];
    lastProvided = "N/A";
    try {
      ${body}
    } catch (err: any) {
      lastError = err;
      throw err;
    }
  })`;

  return `
  {
    const summarizeVal = (v: any): string => {
      if (v === undefined) return "undefined";
      if (v === null) return "null";
      try {
        const s = typeof v === "string" ? v : JSON.stringify(v);
        return s.length > 80 ? s.slice(0, 77) + "..." : s;
      } catch {
        return String(v);
      }
    };
    let currentParams: any[] = [];
    let lastProvided = "N/A";
    let lastError: any = null;
    const expectedValue = ${JSON.stringify(mode === "task4" ? "no race/error" : expectedDesc)};
    try {
      ${importStatement}
      const property = ${property};
      await fc.assert(property, { numRuns: 10 });
      console.log(JSON.stringify({ status: "Passed", filePath: ${JSON.stringify(func.filePath)}, testCaseName: ${JSON.stringify(`${func.functionName}_test`)}, functionName: ${JSON.stringify(func.functionName)}, expectedValue, providedValue: lastProvided, errorMessage: "N/A", failureCategory: "N/A", parameters: currentParams }));
    } catch (e: any) {
      const rootErr = lastError || e?.cause || e;
      const errMsg = (rootErr && rootErr.message ? String(rootErr.message) : String(rootErr)).split('\\n')[0];
      const errName = (rootErr && rootErr.name) ? String(rootErr.name) : "Error";
      const errStack = (rootErr && rootErr.stack) ? String(rootErr.stack) : (e && e.stack ? String(e.stack) : "");
      const providedValue = lastProvided !== "N/A" ? lastProvided : ("threw " + errName);
      console.log(JSON.stringify({ status: "Failed", filePath: ${JSON.stringify(func.filePath)}, testCaseName: ${JSON.stringify(`${func.functionName}_test`)}, functionName: ${JSON.stringify(func.functionName)}, expectedValue, providedValue, errorMessage: errMsg, stack: errStack, failureCategory: errName, parameters: currentParams }));
    }
  }
  `;
}
