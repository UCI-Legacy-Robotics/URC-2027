import json
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, WebSocket
from fastapi.testclient import TestClient

from app.base_log import BaseLog, connect
from app.mediamtx import MediaMtx
from app.messages import jetson_stats, pi_stats, wheel_status
from app.rover_link import RoverLink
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

WHEEL_FIELDS: dict[str, Any] = {
    "position": [12346, 12000, -500, 0, 0x7FFFFFFF, 11000],
    "velocity": [500, 490, -250, 0, 0x7FFF, 480],
    "current": [314, 290, 340, 0, 0x7FFF, 620],
    "temperature": [3450, 3300, 3600, 0, 0x7FFF, 5100],
    "error_flags": [0, 0, 0, 0b10, 0xFFFF, 0b1_0000_0001],
    "motor_state": [1, 1, 1, 3, 0xFF, 2],
    "control_mode": [3, 3, 3, 0, 0xFF, 3],
    "can_state": [0, 0, 0, 2, 0xFF, 1],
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


def _client(
    link: FakeLink,
    video_radio: VideoRadio | None = None,
    base_log: BaseLog | None = None,
    video: MediaMtx | None = None,
    rover: RoverLink | None = None,
) -> TestClient:
    stream = TelemetryStream(
        link,  # type: ignore[arg-type]
        video_radio,
        base_log,
        video,
        rover,
        link_interval_s=0.1,
        check_interval_s=0.02,
    )

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        # Opened on the event loop's thread, as in app.main: the log writes from it.
        if base_log:
            base_log.start()
        stream.start()
        yield
        await stream.stop()
        if base_log:
            base_log.close()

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


def test_wheel_status_in_display_units() -> None:
    wheels = wheel_status(WHEEL_FIELDS)["wheels"]
    assert [w["wheel"] for w in wheels] == [
        "leftFront",
        "rightFront",
        "leftMiddle",
        "rightMiddle",
        "leftBack",
        "rightBack",
    ]
    assert wheels[0] == {
        "wheel": "leftFront",
        "reporting": True,
        "positionRev": 12.346,
        "velocityRevS": 0.5,
        "speedMS": 0.361,
        "currentA": 3.14,
        "tempC": 34.5,
        "motorState": "enabled",
        "controlMode": "velocity",
        "canState": "normal",
        "errors": [],
        "warnings": [],
    }
    assert wheels[2]["velocityRevS"] == -0.25
    assert wheels[2]["speedMS"] == -0.181
    assert wheels[2]["positionRev"] == -0.5
    assert wheels[3]["motorState"] == "fault"
    assert wheels[3]["canState"] == "hardBlock"
    assert wheels[3]["errors"] == ["overTemp"]
    assert wheels[5]["motorState"] == "estop"
    assert wheels[5]["errors"] == ["estop"]
    assert wheels[5]["warnings"] == ["overCurrent"]


def test_wheel_status_silent_wheel_is_null() -> None:
    wheel = wheel_status(WHEEL_FIELDS)["wheels"][4]
    assert wheel["reporting"] is False
    assert all(
        wheel[k] is None
        for k in (
            "positionRev",
            "velocityRevS",
            "speedMS",
            "currentA",
            "tempC",
            "motorState",
            "controlMode",
            "canState",
            "errors",
            "warnings",
        )
    )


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


def _video(tmp_path: Path) -> MediaMtx:
    # No binary and nothing on the API port: MediaMTX is down.
    return MediaMtx(
        tmp_path / "mediamtx",
        tmp_path / "mediamtx.yml",
        "127.0.0.1",
        1.0,
        api_url="http://127.0.0.1:1",
    )


def test_new_client_gets_the_video_link_after_the_link(tmp_path: Path) -> None:
    link = FakeLink()
    rover = RoverLink("192.0.2.1", 8554, ["rover/front", "rover/arm"])
    with (
        _client(link, video=_video(tmp_path), rover=rover) as client,
        client.websocket_connect("/ws") as ws,
    ):
        assert ws.receive_json()["type"] == "link"
        event = ws.receive_json()
        assert event["type"] == "videoLink"
        assert event["data"]["state"] == "unknown"
        assert event["data"]["streams"] == {}
        assert event["data"]["mediamtx"] is False


def test_pushes_video_stats_for_each_rover_path(tmp_path: Path) -> None:
    link = FakeLink()
    video = _video(tmp_path)
    video.record_log_line("[path rover/arm] [RTSP source] 3 RTP packets lost")
    rover = RoverLink("192.0.2.1", 8554, ["rover/front", "rover/arm"])
    with (
        _client(link, video=video, rover=rover) as client,
        client.websocket_connect("/ws") as ws,
    ):
        event = ws.receive_json()
        while event["type"] != "videoStats":
            event = ws.receive_json()
        assert event["data"] == {
            "rover/front": {"rtpPacketsLost": 0, "ready": False},
            "rover/arm": {"rtpPacketsLost": 3, "ready": False},
        }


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


def test_link_status_is_logged_each_time_it_is_sent(tmp_path: Path) -> None:
    base_log = BaseLog(tmp_path / "base.sqlite3")
    link = FakeLink()
    with _client(link, base_log=base_log):
        time.sleep(0.05)
        link.state = "ok"
        time.sleep(0.3)

    db = connect(tmp_path / "base.sqlite3")
    rows = db.execute("SELECT type, data FROM records ORDER BY t_ns").fetchall()
    assert {kind for kind, _ in rows} == {"telemetryLink"}
    states = [json.loads(data)["state"] for _, data in rows]
    assert states[0] == "lost"
    assert "ok" in states
    # A state change plus one every link_interval_s, not every check.
    assert len(states) < 8
