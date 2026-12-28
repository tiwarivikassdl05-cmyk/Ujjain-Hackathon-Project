import os
import json
import pytest
from unittest import mock

# Import the helper directly
from packages.cv_pipeline.main import _fetch_latest_sequence

# Helper to set environment variables for tests
def set_env(monkeypatch, **kwargs):
    for k, v in kwargs.items():
        monkeypatch.setenv(k, v)

# Mock httpx.Client to control responses
class MockResponse:
    def __init__(self, status_code=200, json_data=None):
        self.status_code = status_code
        self._json = json_data or {}
    def json(self):
        return self._json

class MockClient:
    def __init__(self, responses):
        self._responses = responses
        self._calls = []
    def __enter__(self):
        return self
    def __exit__(self, exc_type, exc, tb):
        pass
    def post(self, url, json=None):
        self._calls.append(('POST', url, json))
        return self._responses.get('post', MockResponse())
    def get(self, url, headers=None):
        self._calls.append(('GET', url, headers))
        return self._responses.get('get', MockResponse())

def test_fetch_success(monkeypatch):
    set_env(monkeypatch, MINEGUARD_BACKEND_URL='http://testhost', MINEGUARD_USERNAME='user', MINEGUARD_PASSWORD='pass')
    responses = {
        'post': MockResponse(200, {'access_token': 'dummy'}),
        'get': MockResponse(200, {'sequence_no': 1234}),
    }
    monkeypatch.setattr('httpx.Client', lambda *a, **kw: MockClient(responses))
    assert _fetch_latest_sequence('dev1') == 1234

def test_fetch_404(monkeypatch):
    set_env(monkeypatch, MINEGUARD_BACKEND_URL='http://testhost', MINEGUARD_USERNAME='user', MINEGUARD_PASSWORD='pass')
    responses = {
        'post': MockResponse(200, {'access_token': 'dummy'}),
        'get': MockResponse(404, {}),
    }
    monkeypatch.setattr('httpx.Client', lambda *a, **kw: MockClient(responses))
    assert _fetch_latest_sequence('dev2') == 0

def test_fetch_auth_failure(monkeypatch):
    set_env(monkeypatch, MINEGUARD_BACKEND_URL='http://testhost', MINEGUARD_USERNAME='user', MINEGUARD_PASSWORD='pass')
    responses = {'post': MockResponse(401, {})}
    monkeypatch.setattr('httpx.Client', lambda *a, **kw: MockClient(responses))
    assert _fetch_latest_sequence('dev3') == 0

def test_fetch_malformed(monkeypatch):
    set_env(monkeypatch, MINEGUARD_BACKEND_URL='http://testhost', MINEGUARD_USERNAME='user', MINEGUARD_PASSWORD='pass')
    responses = {
        'post': MockResponse(200, {'access_token': 'dummy'}),
        'get': MockResponse(200, {'no_seq': 999}),
    }
    monkeypatch.setattr('httpx.Client', lambda *a, **kw: MockClient(responses))
    assert _fetch_latest_sequence('dev4') == 0

def test_fetch_exception(monkeypatch):
    set_env(monkeypatch, MINEGUARD_BACKEND_URL='http://testhost', MINEGUARD_USERNAME='user', MINEGUARD_PASSWORD='pass')
    class BadClient:
        def __init__(self, *a, **kw):
            raise RuntimeError('boom')
        def __enter__(self):
            return self
        def __exit__(self, *a):
            pass
    monkeypatch.setattr('httpx.Client', BadClient)
    assert _fetch_latest_sequence('dev5') == 0

