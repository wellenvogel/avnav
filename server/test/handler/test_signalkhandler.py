"""Tests for Signal K configuration parsing."""
import sys

from handler.signalkhandler import Config
from test.pytest_helpers import titled



@titled('Uses Signal K defaults')
def test_config_uses_defaults(_title):
    config = Config({})

    assert config.skHost == 'localhost'
    assert config.port == 3000
    assert config.period == 1
    assert config.chartQueryPeriod == 10
    assert config.proxyMode == 'sameHost'
    assert config.decode is False
    assert config.aisFetchPeriod == 0
    assert config.user == 'admin'
    assert config.write is False
    assert config.notifyReceive is False
    assert config.notifyWrite is False
    assert config.sendWp is False
    assert config.legPaths == 'both'
    assert config.skSource == 'avnav-avnav'
    assert config.isLocal is True
    assert config.remoteId == 'localhost:3000'
    assert config.blackList == {'server.newVersion'}
    assert config.whiteList == set()


@titled('Converts periods and disables unselected features')
def test_config_converts_periods_and_disables_unselected_features(_title):
    config = Config({
        'host': 'signalk.example',
        'port': 4000,
        'period': 2500,
        'fetchCharts': False,
        'chartQueryPeriod': 30,
        'fetchAis': True,
        'aisQueryPeriod': 15,
        'decodeData': True,
    })

    assert config.skHost == 'signalk.example'
    assert config.port == 4000
    assert config.period == 2.5
    assert config.chartQueryPeriod == 0
    assert config.aisFetchPeriod == 15
    assert config.decode is True
    assert config.isLocal is False
    assert config.remoteId == 'signalk.example:4000'


@titled('Parses notification lists and write options')
def test_config_parses_notification_lists_and_write_options(_title):
    config = Config({
        'sendData': True,
        'sendNotifications': False,
        'receiveNotifications': True,
        'sendWp': True,
        'notifyBlackList': ' server.newVersion, navigation.arrivalCircleEntered, ',
        'notifyWhiteList': 'mob, server.status,',
    })

    assert config.write is True
    assert config.notifyReceive is True
    assert config.notifyWrite is False
    assert config.sendWp is True
    assert config.blackList == {
        'server.newVersion',
        'navigation.arrivalCircleEntered',
    }
    assert config.whiteList == {'mob', 'server.status'}


@titled('Disables write options when sending is disabled')
def test_config_gates_write_options_when_writing_is_disabled(_title):
    config = Config({
        'sendData': False,
        'sendNotifications': True,
        'receiveNotifications': True,
        'sendWp': True,
    })

    assert config.write is False
    assert config.notifyReceive is False
    assert config.notifyWrite is False
    assert config.sendWp is False