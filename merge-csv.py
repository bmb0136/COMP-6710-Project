import csv
import glob
import sys
from typing import Any

def main(files: list[str]) -> int:
    if len(files) == 0:
        print("Usage: merge-csv <csv1> <csv2> ...")
        print("Output is written to stdout")
        return 1

    expanded_paths = [
        x
        for pattern in files
        for x in (
            glob.glob(pattern)
            if "*" in pattern else
            [pattern]
        )
    ]

    rows: list[dict[str | Any, str | Any]] = []  # pyright: ignore[reportExplicitAny]
    fieldnames: list[str] = []
    for path in expanded_paths:
        with open(path) as f:
            reader = csv.DictReader(f)
            for k in (reader.fieldnames or []):
                if k not in fieldnames:
                    fieldnames.append(k)
            for row in reader:
                rows.append({ k: str(v).replace("\n", " ").strip() for k, v in row.items() })

    writer = csv.DictWriter(sys.stdout, fieldnames)
    writer.writeheader()
    writer.writerows(rows)
    return 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
