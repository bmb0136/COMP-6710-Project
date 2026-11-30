#!/usr/bin/env bash

python3 find-repos.py || exit 1
docker build . -f Sandbox.Dockerfile -t sqa-sandbox || exit 1

rm RUNNABLE.md 2>/dev/null
touch RUNNABLE.md

total=$(wc -l ./candidates.txt | cut -d' ' -f1)
count=0
runnable=0
skipped=0
failed=0
while IFS= read -r repo; do
  count=$((count + 1))
  echo "Checking $repo... ($count/$total; $runnable runnable; $skipped skipped; $failed failed)"

  # Skip repos that would end up downloading vscode (too slow)
  #if grep "@vscode/test-electron" "$repo/package.json" >/dev/null 2>&1; then
  #  echo -e "\e[31mSkipped: test require slow vscode download\e[0m"
  #  skipped=$((skipped + 1))
  #  continue
  #fi

  # Skip repos w/o a `npm test` script
  if ! python3 check-npm-test.py "$repo"; then
    echo -e "\e[31mSkipped: no 'npm test'\e[0m"
    skipped=$((skipped + 1))
    continue
  fi

  # Attempt to "execute" the code
  echo -e '\e[36mChecking...' # make docker output different
  if docker run --rm -v "$(pwd)/$repo:/app:ro" -w /sandbox sqa-sandbox bash -c "cp -r /app/* /sandbox/ && time timeout 60s npm ci && time timeout 15s npm run test"; then
    echo "$repo" >> RUNNABLE.md
    runnable=$((runnable + 1))
  else
    failed=$((failed + 1))
  fi
  printf '\e[0m'
done < ./candidates.txt

echo "Found $runnable runnable repos"
