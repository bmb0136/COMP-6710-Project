import { Project } from "ts-morph";
import * as path from "path";
import { existsSync } from "fs";

export interface FunctionInfo {
  filePath: string;
  functionName: string;
  parameterTypes: string[];
  isAsync: boolean;
}

export async function scanRepository(repoPath: string): Promise<FunctionInfo[]> {
  const project = new Project();
  
  const globPattern = path.join(repoPath, "**/*.ts");
  console.log(`Adding files with pattern: ${globPattern}`);
  await project.addSourceFilesAtPaths([globPattern]);

  console.log(`Source files found: ${project.getSourceFiles().length}`);

  const functions: FunctionInfo[] = [];

  for (const sourceFile of project.getSourceFiles()) {
    const filePath = sourceFile.getFilePath();
    
    if (filePath.endsWith(".d.ts")) {
        continue;
    }

    console.log(`Scanning file: ${filePath}`);

    const allFunctions = sourceFile.getFunctions();
    console.log(`Functions in ${filePath}: ${allFunctions.length}`);
    for (const func of allFunctions) {
        const isExported = (func as any).isExported ? (func as any).isExported() : false;
        console.log(`  Function: ${func.getName()}, isExported: ${isExported}`);
        if (isExported) {
            functions.push({
                filePath,
                functionName: func.getName() || "anonymous",
                parameterTypes: func.getParameters().map(p => p.getType().getText()),
                isAsync: func.isAsync()
            });
        }
    }

    const allClasses = sourceFile.getClasses();
    console.log(`Classes in ${filePath}: ${allClasses.length}`);
    for (const cls of allClasses) {
        const isClassExported = cls.isExported();
        console.log(`  Class: ${cls.getName()}, isExported: ${isClassExported}`);
        if (isClassExported) {
            const methods = cls.getMethods();
            console.log(`    Methods in ${cls.getName()}: ${methods.length}`);
            for (const method of methods) {
                const isMethodExported = (method as any).isExported ? (method as any).isExported() : false;
                if (isMethodExported) { console.log("FOO"); }
                console.log(`      Method: ${method.getName()}, isExported: ${isMethodExported}`);
                functions.push({
                    filePath,
                    functionName: `${cls.getName()}.${method.getName()}`,
                    parameterTypes: method.getParameters().map(p => p.getType().getText()),
                    isAsync: method.isAsync()
                });
            }
        }
    }
  }

  return functions;
}
