## Python tests

### Structure 

Python tests use pytest. When creating new tests put
them below this directory and repeat the source structure from server.

Example:

 * src: server/handler/signalkhandler.py
 * test: test/handler/signalkhandler.py

### Writing

When writing tests describe wht they are doing. 
If not obvious add some comments in the test method.

You can use classes that subclass `unittest.Testcase` or
simple methods named `test...`.

### Marking

When creating PRs or fixing issues decorate your tests
with `titled` and add the issue as `#123` or the pr as `pr456`.

Example:

```
@titled("#123: test that the timer does not fire")
def test_timer_does_not_fire():
...
```

If there are still not tests for a particular module,
and you are creating a pr you can also put your tests
in a subdirectory of test named `pr_###`.
