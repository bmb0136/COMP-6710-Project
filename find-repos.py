import glob
import json
import os
import sys
from collections import Counter

DATASET_PATH = os.path.realpath("./dataset")
OUTPUT_PATH = "candidates.json"

def main() -> int:
    if not os.path.exists(DATASET_PATH) or not os.path.isdir(DATASET_PATH):
        print(f"Dataset not found, please extract it to {DATASET_PATH}")
        return 1

    # Find all repos w/ >= 5% TS files
    candidate_repos: list[str] = []
    for repo in glob.glob(os.path.join(DATASET_PATH, "*"), recursive=False):
        files_by_ext = Counter([
            extension
            for file in glob.glob(os.path.join(repo, "**", "*"))
            if (extension := os.path.splitext(file)[1].lower()[1:])
        ])

        total_files = sum(files_by_ext.values())
        if total_files == 0:
            continue

        if (files_by_ext["ts"] + files_by_ext["tsx"]) / total_files >= 0.05:
            candidate_repos.append(repo)
    print(f"Found {len(candidate_repos)} repos w/ >= 5% TypeScript")

    with open(OUTPUT_PATH, "w") as f:
        json.dump(candidate_repos, f)

    return 0

if __name__ == "__main__":
    sys.exit(main())

