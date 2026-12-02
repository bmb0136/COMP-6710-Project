import { Project } from "ts-morph";
import * as path from "path";

export interface FunctionInfo {
  filePath: string;
  importPath: string;
  functionName: string;
  parameterTypes: string[];
  returnType: string;
  isAsync: boolean;
  isDefaultExport?: boolean;
  exportedName?: string;
  className?: string;
  isMethod?: boolean;
}

export async function scanRepository(repoPath: string): Promise<FunctionInfo[]> {
  const project = new Project();
  
  // Use glob patterns to exclude node_modules at the file discovery level
  await project.addSourceFilesAtPaths([
    path.join(repoPath, "**/*.ts"),
    `!${path.join(repoPath, "node_modules")}/**/*.ts`
  ]);

  const functions: FunctionInfo[] = [];
  for (const sourceFile of project.getSourceFiles()) {
    const filePath = sourceFile.getFilePath();
    
    // Robust check to exclude node_modules and declaration files
    const pathParts = filePath.split(path.sep);
    if (pathParts.includes("node_modules") || filePath.endsWith(".d.ts")) {
      continue;
    }

    const importPath = filePath.replace(/\\/g, "/").replace(/\.ts$/, ".js");

    for (const func of sourceFile.getFunctions()) {
      if (func.isExported()) {
        const name = func.getName();
        functions.push({
          filePath,
          importPath,
          functionName: name || "defaultFunc",
          parameterTypes: func.getParameters().map(p => p.getType().getText()),
          returnType: func.getReturnType().getText(),
          isAsync: func.isAsync(),
          isDefaultExport: !name,
          exportedName: name || "defaultFunc"
        });
      }
    }

    for (const cls of sourceFile.getClasses()) {
      if (cls.isExported()) {
        const className = cls.getName() || "DefaultClass";
        const isDefaultExport = cls.isDefaultExport();
        for (const method of cls.getMethods()) {
          const isPublic = method.getModifiers().some(m => m.getText() === 'public') || method.getModifiers().length === 0;
          if (isPublic) {
            functions.push({
              filePath,
              importPath,
              functionName: `${className}.${method.getName()}`,
              parameterTypes: method.getParameters().map(p => p.getType().getText()),
              returnType: method.getReturnType().getText(),
              isAsync: method.isAsync(),
              className: className,
              isMethod: true,
              exportedName: className,
              isDefaultExport: isDefaultExport
            });
          }
        }
      }
    }
  }
  return functions;
}
