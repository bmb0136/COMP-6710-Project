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

export function generateTestCode(func: FunctionInfo, mode: TestMode): string {
  const argGenerators = func.parameterTypes.map(t => getGeneratorForType(t));
  const argNames = func.parameterTypes.map((_, i) => `arg${i}`);
  
  const propertyArgs = ["numCalls", ...argNames];
  const propertyGenerators = ["fc.integer({ min: 1, max: 5 })", ...argGenerators].join(", ");

  let callExpression = "";
  if (func.isMethod) {
    callExpression = `await instance.${func.functionName.split(".")[1]}(${argNames.join(", ")})`;
  } else {
    callExpression = func.isAsync ? `await ${func.exportedName}(${argNames.join(", ")})` : `${func.exportedName}(${argNames.join(", ")})`;
  }

  const importStatement = func.isDefaultExport
    ? `const ${func.exportedName} = (await import('${func.importPath}')).default;`
    : `const { ${func.exportedName} } = await import('${func.importPath}');`;

  const classInstantiation = func.isMethod 
    ? `const instance = new ${func.className}();` 
    : "";

  let property = "";
  if (mode === "task4") {
    property = `fc.asyncProperty(${propertyGenerators}, async (${propertyArgs.join(", ")}) => {
    ${classInstantiation}
    const s = fc.scheduler();
    const calls = [];
    for (let i = 0; i < numCalls; i++) {
      calls.push(s.scheduleFunction(async () => {
        ${callExpression}
      }));
    }
    await s.waitFor(Promise.allSettled(calls));
  })`;
  } else {
    property = `fc.asyncProperty(${propertyGenerators}, async (${propertyArgs.join(", ")}) => {
    ${classInstantiation}
    ${callExpression}
  })`;
  }

  return `
  {
    try {
      ${importStatement}
      ${classInstantiation}
      const property = ${property};
      await fc.assert(property, { numRuns: 10 });
      console.log(JSON.stringify({ status: "Passed", filePath: "${func.filePath}", testCaseName: "${func.functionName}_test", functionName: "${func.functionName}", expectedValue: "N/A", providedValue: "N/A", errorMessage: "N/A", failureCategory: "N/A", parameters: [] }));
    } catch (e: any) {
      console.log(JSON.stringify({ 
        status: "Failed", 
        filePath: "${func.filePath}", 
        testCaseName: "${func.functionName}_test", 
        functionName: "${func.functionName}", 
        expectedValue: "N/A", 
        providedValue: "N/A", 
        errorMessage: e.message, 
        stack: e.stack,
        failureCategory: e.name, 
        parameters: [] 
      }));
    }
  }
  `;
}
