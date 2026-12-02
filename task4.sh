#!/usr/bin/env bash

TIMEOUT_CI="120s"
TIMEOUT_RUN="120s"

mkdir tmp4

docker build . -f Sandbox.Dockerfile -t sqa-sandbox || exit 1

i=0
while IFS= read -r repo; do
  i=$((i + 1))
  echo "Testing $repo..."
  printf '\e[36m'
  docker run --rm -v "$(pwd)/$repo/:/repo:ro" -v "$(pwd)/tmp4/:/out" sqa-sandbox bash -c \
    "mkdir -p '$repo' && cp -r /repo/ '$repo' && cd '$repo/repo' && timeout $TIMEOUT_CI npm ci && cd /test-gen && timeout $TIMEOUT_RUN node dist/cli.js '/sandbox/$repo/repo' /out/output-$i.csv task4"
  printf '\e[0m'
done < ./RUNNABLE.md

python3 merge-csv.py tmp4/*.csv > task4-out.csv

#rm -rf tmp4
