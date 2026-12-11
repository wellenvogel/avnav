"""Tests for Signal K configuration parsing."""
import pytest
from unittest.mock import  Mock
import unittest

from sqlalchemy.util import monkeypatch_proxied_specials

from avnav_worker import WorkerStatus
from handler.signalkhandler import Config, TimerHelper
from signalkhandler import AVNSignalKHandler
from test.pytest_helpers import titled


class SignalConfigTest(unittest.TestCase):
    @titled('Uses Signal K defaults')
    def test_config_uses_defaults(self):
        config = Config({})

        assert config.skHost == 'localhost'
        assert config.port == 3000
        assert config.period == 1
        assert config.chartQueryPeriod == 10
        assert config.proxyMode == 'sameHost'
        assert config.decode is False
        assert config.aisFetchPeriod is None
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
    def test_config_converts_periods_and_disables_unselected_features(self):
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
        assert config.chartQueryPeriod is None
        assert config.aisFetchPeriod == 15
        assert config.decode is True
        assert config.isLocal is False
        assert config.remoteId == 'signalk.example:4000'


    @titled('Parses notification lists and write options')
    def test_config_parses_notification_lists_and_write_options(self):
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
    def test_config_gates_write_options_when_writing_is_disabled(self):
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


    @titled('#740: aisFetchPeriod should be undefined when fetchAis is False')
    def test_aisFetch_undefined_when_disabled(self):
        config=Config({
            "aisQueryPeriod": 300,
            "fetchAis":False
        })
        assert config.aisFetchPeriod is None

    @titled('#740: chartQueryPeriod should be undefined when fetchCharts is False')
    def test_chartFetch_undefined_when_disabled(self):
        config=Config({
            "chartQueryPeriod": 300,
            "fetchCharts":False
        })
        assert config.chartQueryPeriod is None
    @titled('#740: Info set to disabled')
    def test_info_disabled_when_aisFetch_none(self):
        handler=AVNSignalKHandler({
            "aisQueryPeriod": 300,
            "fetchAis": False
        })
        with pytest.raises(Exception):
            handler._runI()
        assert handler.config.aisFetchPeriod is None
        assert handler.status.get('ais') != None
        assert handler.status.get('ais').status == WorkerStatus.INACTIVE

    @titled('#740: Info set to disabled')
    def test_info_disabled_when_chartFetch_none(self):
        handler=AVNSignalKHandler({
            "chartQueryPeriod": 300,
            "fetchCharts": False
        })
        with pytest.raises(Exception):
            handler._runI()
        assert handler.config.chartQueryPeriod is None
        assert handler.status.get('charts') != None
        assert handler.status.get('charts').status == WorkerStatus.INACTIVE

    def test_exception_invalid_aisPeriod(self):
        with pytest.raises(Exception):
            config=Config({
                "aisQueryPeriod": 0,
                "fetchAis": True
            })

    def test_exception_invalid_chartQueryPeriod(self):
        with pytest.raises(Exception):
            Config({
                "chartQueryPeriod": 0,
                "fetchCharts": True
            })

class SignalKTimerHelperTest(unittest.TestCase):
    def test_timer_runs_after_specified_interval(self):
        monkeypatch=pytest.MonkeyPatch()
        with monkeypatch.context() as m:
            m.setattr('time.monotonic', lambda : 10)
            callback=Mock()
            t = TimerHelper(interval=11, callback=callback)
            t.periodic()
            #do not run before the interval
            assert callback.call_count == 0
            t=TimerHelper(interval=8, callback=callback)
            t.periodic()
            #must have run after the interval
            assert callback.call_count == 1
    @titled('#740: timer does nothing when interval is None')
    def test_timer_does_nothing_with_undefined_value(self):
        monkeypatch = pytest.MonkeyPatch()
        with monkeypatch.context() as m:
            m.setattr('time.monotonic', lambda : 9999999999999)
            callback=Mock()
            t=TimerHelper(interval=None, callback=callback)
            t.periodic()
            assert callback.call_count == 0


#helper for more tests
class Navdata:
    def getExpiryPeriod(self):
        return 1000


class ExpectedException(Exception):
    pass
def raise_expected(*args, **kwargs):
    raise ExpectedException()
