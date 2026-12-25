# Hints for AvNav PRs

Basically those hints are intended to be followed by AI created PRs - but human users should also consider them as far as they apply.

## Basics

Keep the PR as small as possible and focus on fixing one issue in one PR. This makes it much easier to merge the PR within a short time frame.
If the PR does not simply correct a small bug or adds a local functionality please get in contact with me first to have a small architectural discussion. This could prevent a lot of work that needs to be redone later.

## Tests
For viewer corrections (i.e. the java script part that runs in the browser) there is a [vitest](https://vitest.dev/) based testsuite (currently under construction). When implementing tests integrate them into this test suite. Follow the [hints](viewer/info/test-setup.md). Preferrably implement module tests (located at tests/local) that run on nodejs. For tests created for a PR, include `pr_<id>` at the beginning of the describe or test title (potentially you first need to create the PR without the tests to already know about the PR ID). If correcting an issue, you can instead include `#<id>`. Tests unrelated to an issue or PR do not need an identifier.

For the server (python) part tests are running using pytest. Follow the [test hints](server/test/Readme.md).

Until there is no prepared testsuite for a part that you can integrate with, place tests in a separate subdirectory of the test directory (look at android/server). The name of the subdirectory below "test" should be `pr_<someuniquename>`. If you address issues that the PR corrects just add those issues as comments to files in the test directory so that later searches can find them.

When creating tests try to avoid (as far as possible) directly accessing libraries normally being embedded in AvNav and not being visible at the plugin api as this can change.

## Feature parity Python-Android
If you are adding features to the server parts try to provide implementations both for android (Java) and python.

If you cannot provide one of the implementations just note this (including a short reason).

## Documentation
If the user documentation is concerned either directly provide some changes to files below newDoc or add some documentation to the PR itself. When providing changes in newDoc you only need to provide the german part (english is generated). 

## Explanations
Keep the explanations short and focus on readability for humans. If some sepcial algorithms are used provide some links that explain them.

## Bug fixes

When the PR is adressing an issue being reported the following hints should be considered:

 * start with a root cause analysis and provide a short explanation of the root cause in the PR description
 * this typically needs to include a "real world scenario" that will trigger the issue
 * to decide about possible fix options consider the rules in [Agents.md](Agents.md).
   This means especially that fixes should try to simplify the code and avoid extra pathes.
 * When looking for fixing options it is always important to check if similar problems could occur in other parts of the code and 
   if the fix should be applied there as well.
 * If the fix requires some restructuring - see above, get in contact first for architectural decisions.
 * A fix should at first address the root cause. There could be other fixes to make code more robust or to avoid similar problems in the future. 
   Those should be considered as additional fixes and not as part of the root cause fix.
   Example: if an error occurs during reading of a file that has been created by AvNav itself it's very
   likely that the root cause is not in the reading part but in the writing part. 
   So the fix should address the writing part and not the reading part. 
   The reading part could be made more robust as an additional fix.
 * provide a short description of the fix and how it addresses the root cause
 * provide compact tests that trigger the error and verify the correction