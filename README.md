# SQA Research Project

## How to use

- Extract the dataset into the `dataset/` subfolder. Each subfolder of `dataset/` should be a repo.
- Run `runnable.sh` to generate the RUNNABLE.md file
    - Warning: this will override the current one!
    - Note: this takes a very long time (~35m on my machine)
    - If the checks are timing out, you can adjust the them at the top of the script
    - E.g., if your internet is slow (making `npm ci` take longer) or CPU is slow (making `npm test` take longer)

