# SQA Research Project

## How to use

- Extract the dataset into the `dataset/` subfolder. Each subfolder of `dataset/` should be a repo.
- Run `task2.sh` to generate the RUNNABLE.md file
- Run `task3.sh` to generate the Task 3 CSV
- Run `task4.sh` to generate the Task 4 CSV

Each of the task2-4 scripts have timeouts to prevent one repo from taking too long (or if it gets stuck in an infinite loop).

If you have a slow internet connection you may want to increase the timeout for `npm ci`. If you have a slower CPU you may want to increase the timeout for running/testing the repo.
