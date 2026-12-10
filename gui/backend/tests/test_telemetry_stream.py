import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, WebSocket
from fastapi.testclient import TestClient

from app.messages import jetson_stats
from app.telemetry import MessageListener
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


class FakeLink:
    def __init__(self) -> None:
        self.listeners: list[MessageListener] = []
        self.latest: dict[str, tuple[float, dict[str, Any]]] = {}
        self.state = "lost"

    def add_listener(self, listener: MessageListener) -> None:
        self.listeners.append(listener)

    def latest_all(self) -> dict[str, tuple[float, dict[str, Any]]]:
        return dict(self.latest)

    def status(self) -> dict[str, Any]:
        return {"state": self.state, "lastSeenMs": None, "lossPercent": None}

    def receive(self, msg_type: str, fields: dict[str, Any]) -> None:
        now = time.monotonic()
        self.latest[msg_type] = (now, fields)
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


def test_new_client_gets_latest_then_link() -> None:
    link = FakeLink()
    link.latest["JETSON_STATS"] = (time.monotonic(), JETSON_FIELDS)
    link.latest["UNSENT_MESSAGE"] = (time.monotonic(), {})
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
