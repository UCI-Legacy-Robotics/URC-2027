import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, WebSocket
from fastapi.testclient import TestClient

from app.messages import jetson_stats, pi_stats
from app.telemetry import INSTANCE_FIELDS, LatestKey, MessageListener
from app.telemetry_stream import TelemetryStream
from app.video_radio import VideoRadio

JETSON_FIELDS: dict[str, Any] = {
    "cpu_load": 20,
    "cpu_core_load": [10, 30, 255, 255, 255, 255, 255, 255],
    "gpu_load": 255,
    "ram_used": 1380,
    "ram_total": 7421,
    "swap_used": 0,
    "swap_total": 0,
    "cpu_temp": 4809,
    "gpu_temp": -500,
    "tj_temp": 32767,
    "power": 6720,
    "fan": 28,
    "disk_used": 33129,
    "disk_total": 936290,
    "nvpmodel": "MAXN_SUPER",
    "jetson_clocks": 1,
    "uptime": 701,
}

PI_FIELDS: dict[str, Any] = {
    "pi_id": 1,
    "cpu_load": 3,
    "cpu_core_load": [1, 2, 255, 7],
    "cpu_freq": 600,
    "ram_used": 681,
    "ram_total": 7802,
    "swap_used": 0,
    "swap_total": 0,
    "cpu_temp": 4382,
    "core_voltage": 914,
    "throttled": 0x50005,
    "disk_used": 6126,
    "disk_total": 59362,
    "uptime": 3939,
}


class FakeLink:
    def __init__(self) -> None:
        self.listeners: list[MessageListener] = []
        self.latest: dict[LatestKey, tuple[float, dict[str, Any]]] = {}
        self.state = "lost"

    def add_listener(self, listener: MessageListener) -> None:
        self.listeners.append(listener)

    def latest_all(self) -> list[tuple[str, float, dict[str, Any]]]:
        return [(key[0], *value) for key, value in self.latest.items()]

    def status(self) -> dict[str, Any]:
        return {"state": self.state, "lastSeenMs": None, "lossPercent": None}

    def receive(self, msg_type: str, fields: dict[str, Any]) -> None:
        now = time.monotonic()
        instance_field = INSTANCE_FIELDS.get(msg_type)
        instance = fields[instance_field] if instance_field else None
        self.latest[(msg_type, instance)] = (now, fields)
        for listener in self.listeners:
            listener(msg_type, now, fields)


def _client(link: FakeLink, video_radio: VideoRadio | None = None) -> TestClient:
    stream = TelemetryStream(link, video_radio, check_interval_s=0.02)  # type: ignore[arg-type]

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        stream.start()
        yield
        await stream.stop()

    app = FastAPI(lifespan=lifespan)

    @app.websocket("/ws")
    async def ws(websocket: WebSocket) -> None:
        await stream.serve(websocket)

    return TestClient(app)


def test_jetson_stats_in_display_units() -> None:
    data = jetson_stats(JETSON_FIELDS)
    assert data["cpuCorePercent"] == [10, 30, None, None, None, None, None, None]
    assert data["gpuPercent"] is None
    assert data["cpuTempC"] == 48.09
    assert data["gpuTempC"] == -5.0
    assert data["tjTempC"] is None
    assert data["powerW"] == 6.72
    assert data["jetsonClocks"] is True


def test_pi_stats_in_display_units() -> None:
    data = pi_stats(PI_FIELDS)
    assert data["pi"] == "can"
    assert data["cpuCorePercent"] == [1, 2, None, 7]
    assert data["cpuFreqMHz"] == 600
    assert data["cpuTempC"] == 43.82
    assert data["coreVolts"] == 0.914
    assert data["uptimeS"] == 3939
    # 0x50005: under-voltage and throttled, both now and since boot.
    assert data["throttle"] == {
        "now": {
            "underVoltage": True,
            "freqCapped": False,
            "throttled": True,
            "softTempLimit": False,
        },
        "sinceBoot": {
            "underVoltage": True,
            "freqCapped": False,
            "throttled": True,
            "softTempLimit": False,
        },
    }


def test_pi_stats_unread_values_are_null() -> None:
    data = pi_stats(
        {
            **PI_FIELDS,
            "pi_id": 7,
            "cpu_freq": 0xFFFF,
            "cpu_temp": 0x7FFF,
            "core_voltage": 0xFFFF,
            "throttled": 0xFFFFFFFF,
            "uptime": 0xFFFFFFFF,
        }
    )
    assert data["pi"] is None
    assert data["cpuFreqMHz"] is None
    assert data["cpuTempC"] is None
    assert data["coreVolts"] is None
    assert data["throttle"] is None
    assert data["uptimeS"] is None


def test_new_client_gets_the_latest_from_each_pi() -> None:
    link = FakeLink()
    link.receive("PI_STATS", {**PI_FIELDS, "pi_id": 0})
    link.receive("PI_STATS", PI_FIELDS)
    with _client(link) as client, client.websocket_connect("/ws") as ws:
        events = [ws.receive_json(), ws.receive_json()]
        assert [e["type"] for e in events] == ["piStats", "piStats"]
        assert sorted(e["data"]["pi"] for e in events) == ["can", "telem"]


def test_new_client_gets_latest_then_link() -> None:
    link = FakeLink()
    link.latest[("JETSON_STATS", None)] = (time.monotonic(), JETSON_FIELDS)
    link.latest[("UNSENT_MESSAGE", None)] = (time.monotonic(), {})
    with _client(link) as client, client.websocket_connect("/ws") as ws:
        first = ws.receive_json()
        assert first["type"] == "jetsonStats"
        assert first["data"]["nvpmodel"] == "MAXN_SUPER"
        assert ws.receive_json() == {
            "type": "link",
            "data": {"state": "lost", "lastSeenMs": None, "lossPercent": None},
        }


def test_new_client_gets_the_video_radio_after_the_link() -> None:
    link = FakeLink()
    with (
        _client(link, VideoRadio(None, "", "")) as client,
        client.websocket_connect("/ws") as ws,
    ):
        assert ws.receive_json()["type"] == "link"
        event = ws.receive_json()
        assert event["type"] == "videoRadio"
        assert event["data"]["state"] == "off"


def test_pushes_messages_and_link_changes() -> None:
    link = FakeLink()
    with _client(link) as client, client.websocket_connect("/ws") as ws:
        assert ws.receive_json()["type"] == "link"
        link.state = "ok"
        link.receive("JETSON_STATS", JETSON_FIELDS)
        events = [ws.receive_json(), ws.receive_json()]
        by_type = {event["type"]: event for event in events}
        assert by_type["jetsonStats"]["data"]["powerW"] == 6.72
        assert by_type["link"]["data"]["state"] == "ok"
