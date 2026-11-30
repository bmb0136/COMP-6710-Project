import * as fc from "fast-check";

export function getGeneratorForType(type: string): string {
  if (type === "string") return "fc.string()";
  if (type === "number") return "fc.integer()";
  if (type === "boolean") return "fc.boolean()";
  if (type === "string[]") return "fc.array(fc.string())";
  if (type === "number[]") return "fc.array(fc.integer())";
  if (type === "boolean[]") return "fc.array(fc.boolean())";
  return "fc.anything()";
}

export function generateTestCode(
    filePath: string, 
    functionName: string, 
    parameterTypes: string[], 
    isAsync: boolean, 
    importPath: string
): string {
    const isMethod = functionName.includes(".");
    const [className, methodName] = isMethod ? functionName.split(".") : [null, functionName];
    
    let importPart = "";
    if (isMethod) {
        importPart = `import { ${className} } from "${importPath}";\n`;
    } else {
        importPart = `import { ${functionName} } from "${importPath}";\n`;
    }

    const generatorArgs = parameterTypes.map(t => getGeneratorForType(t)).join(", ");
    const paramNames = parameterTypes.map((_, i) => `p${i}`).join(", ");
    
    let testBody = "";
    if (isMethod) {
        testBody = `
    const instance = new ${className}();
    ${isAsync ? 'await' : ''}instance.${methodName}(${paramNames});
`;
    } else {
        testBody = `
    ${isAsync ? 'await' : ''}${functionName}(${paramNames});
`;
    }

    const property = isAsync 
        ? `fc.asyncProperty(${generatorArgs}, async (${paramNames}) => {${testBody}}) `
        : `fc.property(${generatorArgs}, (${paramNames}) => {${testBody}}) `;

    return `
  try {
    // Testing ${functionName}
    const property = ${property};
    await fc.assert(property);
    console.log(JSON.stringify({ status: "Passed", filePath: "${filePath}", testCaseName: "${functionName}_test", functionName: "${functionName}", expectedValue: "N/A", providedValue: "N/A", errorMessage: "N/A", failureCategory: "N/A", parameters: ${JSON.stringify(parameterTypes)} }));
  } catch (e: any) {
    console.log(JSON.stringify({ status: "Failed", filePath: "${filePath}", testCaseName: "${functionName}_test", functionName: "${functionName}", expectedValue: "N/A", providedValue: "N/A", errorMessage: e.message.split('\\n')[0], failureCategory: e.name, parameters: ${JSON.stringify(parameterTypes)} }));
  }
`;
}
