import pytest

def titled(title):
    return pytest.mark.parametrize('_title', [pytest.param(None, id=title)])
