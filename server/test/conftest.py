def pytest_configure(config):
  config.addinivalue_line(
      "markers", "title(text): add a custom display title to test output"
  )


def pytest_collection_modifyitems(items):
  for item in items:
    marker = item.get_closest_marker("title")
    if marker and marker.args:
      title = marker.args[0]
      # Append [title] directly to pytest's test output ID
      item._nodeid = f"{item.nodeid}[{title}]"
