# Agents hints

## PRs

Follow the [PR hints](PRHints.md).

## Android and Python

There are 2 server implementations - one at android and the other at server. Any changes that influence the API between the browser part (viewer) and the server need to be handled in both of them.

## Viewer
For any new file typescript must be used. Other files will be migrated to typescript step by step.
For test setup refer to [test-setup.md](viewer/info/test-setup.md).

## Python
Currently the code needs to be compatible to Python down to 3.9.

## Environments
The python code needs to run on linux (x86, arm) and on Windows.

## Important

  * before changing files always present the planned changes and wait for confirmation (unless explicitely allowed otherwise)
  * do not change the API between viewer and server without confirmation
  * always verify proposals beforehand
  * if you are not certain ask back, do not go for assumptions
  * whenever changes are planned - always try to improve the structure/code and avoid additional pathes, configurations or special handlings as much as possible
  * when renaming files use git mv to keep the history
