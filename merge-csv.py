import sys
import csv
from typing import Any

def main(files: list[str]) -> int:
    if len(files) == 0:
        print("Usage: merge-csv <csv1> <csv2> ...")
        print("Output is written to stdout")
        return 1

    rows: list[dict[str | Any, str | Any]] = []  # pyright: ignore[reportExplicitAny]
    fieldnames: list[str] = []
    for path in files:
        with open(path) as f:
            reader = csv.DictReader(f)
            for k in (reader.fieldnames or []):
                if k not in fieldnames:
                    fieldnames.append(k)
            for row in reader:
                rows.append(row)

    writer = csv.DictWriter(sys.stdout, fieldnames)
    writer.writeheader()
    writer.writerows(rows)
    return 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
