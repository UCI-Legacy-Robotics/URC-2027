import json
from pathlib import Path
from typing import Any

import pytest

from app.base_log import BaseLog, connect
from app.video_radio import LoginFailed, VideoRadio, link_stats

# The parts of an airOS 8.7.11 /status.cgi from the base NanoBeam that link_stats reads.
STATUS: dict[str, Any] = {
    "wireless": {
        "frequency": 5705,
        "chanbw": 20,
        "noisef": -93,
        "txpower": -4,
        "throughput": {"tx": 120, "rx": 18500},
        "sta": [
            {
                "signal": -36,
                "noisefloor": -93,
                "uptime": 1799,
                "rx_idx": 7,
                "rx_nss": 2,
                "tx_idx": 8,
                "tx_nss": 2,
                "dl_linkscore": 65,
                "ul_linkscore": 83,
                "airmax": {
                    "dl_capacity": 102700,
                    "ul_capacity": 129480,
                    "rx": {"cinr": 31},
                    "tx": {"cinr": 29},
                },
                "remote": {
                    "platform": "Rocket 5AC Lite",
                    "signal": -33,
                    "noisefloor": -95,
                    "tx_power": -4,
                    "cpuload": 13.7,
                    "temperature": 46,
                    "uptime": 1925,
                },
            }
        ],
    }
}


def test_link_stats_by_direction() -> None:
    stats = link_stats(STATUS)
    assert stats is not None
    assert stats["base"] == {
        "signalDbm": -36,
        "noiseDbm": -93,
        "marginDb": 57,
        "cinrDb": 31,
        "txPowerDbm": -4,
    }
    assert stats["rover"]["marginDb"] == 62
    assert stats["roverToBase"] == {
        "throughputMbps": 18.5,
        "capacityMbps": 102.7,
        "mcs": 7,
        "streams": 2,
        "linkScore": 65,
    }
    assert stats["baseToRover"]["capacityMbps"] == 129.5
    assert stats["roverRadio"]["temperatureC"] == 46


def test_no_link_without_a_station() -> None:
    assert link_stats({"wireless": {"sta": []}}) is None


class FakeClient:
    def __init__(self, result: dict[str, Any] | Exception) -> None:
        self.result = result

    def status(self) -> dict[str, Any]:
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


@pytest.mark.parametrize(
    ("result", "state"),
    [
        (STATUS, "ok"),
        ({"wireless": {"sta": []}}, "no-link"),
        (LoginFailed("the radio rejected the login (HTTP 403)"), "login-failed"),
        (OSError("timed out"), "unreachable"),
    ],
)
@pytest.mark.asyncio
async def test_poll_states(result: dict[str, Any] | Exception, state: str) -> None:
    radio = VideoRadio("192.168.1.20", "viewer", "secret")
    radio._client = FakeClient(result)  # type: ignore[assignment]
    await radio.poll_once()
    status = radio.status()
    assert status["state"] == state
    assert (status["link"] is not None) == (state == "ok")


def test_off_without_a_host() -> None:
    assert VideoRadio(None, "", "").status()["state"] == "off"


@pytest.mark.asyncio
async def test_each_poll_is_logged(tmp_path: Path) -> None:
    base_log = BaseLog(tmp_path / "base.sqlite3")
    base_log.start()
    radio = VideoRadio("192.168.1.20", "viewer", "secret", base_log=base_log)
    radio._client = FakeClient(STATUS)  # type: ignore[assignment]
    await radio.poll_once()
    radio._client = FakeClient(OSError("timed out"))  # type: ignore[assignment]
    await radio.poll_once()
    base_log.close()

    db = connect(tmp_path / "base.sqlite3")
    rows = db.execute("SELECT type, data FROM records ORDER BY t_ns").fetchall()
    assert [kind for kind, _ in rows] == ["videoRadio", "videoRadio"]
    assert [json.loads(data)["state"] for _, data in rows] == ["ok", "unreachable"]
    assert json.loads(rows[0][1])["link"]["base"]["signalDbm"] == -36
