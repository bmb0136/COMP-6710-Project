# Test Generator

This tool automatically generates property-based tests for TypeScript repositories using `fast-check`. It scans a given TypeScript repository, identifies exported functions and methods, and generates a test suite that fuzzes these functions with randomized inputs.

## Installation

Ensure you have [Node.js](https://nodejs.org/) installed.

1. Clone this repository.
2. Navigate to the `test-gen` directory.
3. Install the dependencies:

```bash
npm install
```

## Usage

The generator is a CLI tool that takes two arguments: the path to the repository to test and the output path for the CSV results.

```bash
node src/cli.js <repo_path> <output_csv_path>
```

### Arguments

- `<repo_path>`: The absolute or relative path to the TypeScript repository you want to test.
- `<output_csv_path>`: The path where the generated CSV file should be written.

### Example

To run the generator against a local repository:

```bash
node src/cli.js ../my-vscode-extension ../results.csv
```

## How it Works

1. **Scanning**: The tool uses `ts-morph` to parse the target repository and find all exported functions and methods.
2. **Type Mapping**: It maps TypeScript types (like `string`, `number`, `boolean`) to corresponding `fast-check` generators.
3. **Test Generation**: It generates a temporary TypeScript test file that imports the target functions and uses `fast-check`'s `fc.property` (or `fc.asyncProperty` for async functions) to perform fuzz testing.
4. **Execution**: It uses `esbuild` to bundle the generated tests and `node` to execute them.
5. **Reporting**: It captures the results of each test and writes them into a CSV file with the required format.

## Output Format

The generated CSV file contains the following columns:

- `FilePath`: The full file path where the function is located.
- `TestCaseName`: A unique name for the test case.
- `FunctionName`: The name of the function being tested.
- `Status`: Whether the test `Passed` or `Failed`.
- `ExpectedValue`: Always `N/A` for robustness testing.
- `ProvidedValue`: Always `N/A` for robustness testing.
- `ErrorMessage`: The first line of the error message if the status is `Failed`.
- `FailureCategory`: The type of error (e.g., `TypeError`) if the status is `Failed`.
- `InputParamater`: The name of the parameter being tested (repeated for functions with multiple parameters).
