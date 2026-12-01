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

export function generateTestCode(func: any): string {
  const genArgsList = func.parameterTypes.map((t: string) => getGeneratorForType(t));
  const pNames = func.parameterTypes.map((_: any, i: number) => `p${i}`).join(", ");
  const genArgs = genArgsList.length > 0 ? genArgsList.join(", ") : "";

  let callExpression = "";
  if (func.isMethod) {
    callExpression = `await new ${func.className}().${func.functionName.split(".")[1]}(${pNames});`;
  } else {
    callExpression = func.isAsync ? `await ${func.functionName}(${pNames});` : `${func.functionName}(${pNames});`;
  }

  // We use a dynamic import to avoid name collisions in the global scope
  // and to handle ESM properly.
  const importStatement = func.isDefaultExport
    ? `const { default: ${func.exportedName} } = await import('${func.importPath}');`
    : `const { ${func.exportedName} } = await import('${func.importPath}');`;

  const property = genArgs.length > 0
    ? `fc.asyncProperty(${genArgs}, async (${pNames}) => { 
        currentParams = [${pNames}];
        ${callExpression} 
      })`
    : `fc.asyncProperty(async () => { 
        currentParams = [];
        ${callExpression} 
      })`;

  return `
  {
    let currentParams: any[] = [];
    try {
      ${importStatement}
      const property = ${property};
      await fc.assert(property, { numRuns: 10 });
      console.log(JSON.stringify({ status: "Passed", filePath: "${func.filePath}", testCaseName: "${func.functionName}_test", functionName: "${func.functionName}", expectedValue: "N/A", providedValue: "N/A", errorMessage: "N/A", failureCategory: "N/A", parameters: [] }));
    } catch (e: any) {
      console.log(JSON.stringify({ status: "Failed", filePath: "${func.filePath}", testCaseName: "${func.functionName}_test", functionName: "${func.functionName}", expectedValue: "N/A", providedValue: "N/A", errorMessage: e.message.split('\\\\n')[0], failureCategory: e.name, parameters: currentParams }));
    }
  }
  `;
}