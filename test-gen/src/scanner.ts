import { Project } from "ts-morph";
import * as path from "path";

export interface FunctionInfo {
  filePath: string;
  importPath: string;
  functionName: string;
  parameterTypes: string[];
  isAsync: boolean;
  isDefaultExport?: boolean;
  exportedName?: string;
  className?: string;
  isMethod?: boolean;
}

export async function scanRepository(repoPath: string): Promise<FunctionInfo[]> {
  const project = new Project();
  await project.addSourceFilesAtPaths([path.join(repoPath, "**/*.ts")]);

  const functions: FunctionInfo[] = [];
  for (const sourceFile of project.getSourceFiles()) {
    const filePath = sourceFile.getFilePath();
    if (filePath.endsWith(".d.ts")) continue;

    const importPath = filePath.replace(/\\/g, "/").replace(/\.ts$/, ".js");

    for (const func of sourceFile.getFunctions()) {
      if (func.isExported()) {
        const name = func.getName();
        functions.push({
          filePath,
          importPath,
          functionName: name || "default",
          parameterTypes: func.getParameters().map(p => p.getType().getText()),
          isAsync: func.isAsync(),
          isDefaultExport: !name,
          exportedName: name || "default"
        });
      }
    }

    for (const cls of sourceFile.getClasses()) {
      if (cls.isExported()) {
        const className = cls.getName();
        const isDefaultExport = cls.isDefaultExport();
        for (const method of cls.getMethods()) {
          const isPublic = method.getModifiers().some(m => m.getText() === 'public') || method.getModifiers().length === 0;
          if (isPublic) {
            functions.push({
              filePath,
              importPath,
              functionName: `${className}.${method.getName()}`,
              parameterTypes: method.getParameters().map(p => p.getType().getText()),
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
