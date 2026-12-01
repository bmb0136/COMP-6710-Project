#!/usr/bin/env bash

TIMEOUT_CI="120s"

data_folder=$(mktemp -d)
 
docker build . -f Sandbox.Dockerfile -t sqa-sandbox || exit 1

i=0
while IFS= read -r repo; do
  i=$((i + 1))
  echo "Testing $repo..."
  printf '\e[36m'
  docker run --rm -v "$(pwd)/$repo/:/repo:ro" -v "$(pwd)/$data_folder/:/out" sqa-sandbox bash -c \
    "cp -r /repo . && cd repo && timeout $TIMEOUT_CI npm ci && cd /test-gen && node dist/cli.js /sandbox/repo /out/output-$i.csv; cat output.csv"
  printf '\e[0m'
done < ./RUNNABLE.md

python3 merge-csv.py "$data_folder/"*.csv > task3-out.csv

