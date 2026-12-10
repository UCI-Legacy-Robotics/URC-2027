import socket
import time

import pytest

from app.generated import rover as dialect
from app.telemetry import TelemetryLink


def _free_udp_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _jetson_stats(seq: int, system_id: int = 1) -> bytes:
    mav = dialect.MAVLink(None, srcSystem=system_id, srcComponent=191)
    mav.seq = seq
    msg = dialect.MAVLink_jetson_stats_message(
        20, [10, 30] + [255] * 6, 42, 2900, 7441, 0, 3719,
        4853, 4700, 32767, 7351, 35, 49591, 238418, b"MAXN_SUPER", 1, 3605,
    )  # fmt: skip
    return bytes(msg.pack(mav))


def _wait_for(condition, timeout_s: float = 2.0) -> None:  # type: ignore[no-untyped-def]
    deadline = time.monotonic() + timeout_s
    while not condition():
        if time.monotonic() > deadline:
            pytest.fail("timed out")
        time.sleep(0.02)


@pytest.fixture
def link_and_sender():  # type: ignore[no-untyped-def]
    port = _free_udp_port()
    link = TelemetryLink(
        f"udpin:127.0.0.1:{port}", rover_system_id=1, base_system_id=255
    )
    link.start()
    sender = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)

    def send(packet: bytes) -> None:
        sender.sendto(packet, ("127.0.0.1", port))

    yield link, send
    sender.close()
    link.stop()


def test_lost_before_anything_arrives(link_and_sender) -> None:  # type: ignore[no-untyped-def]
    link, _send = link_and_sender
    assert link.status() == {"state": "lost", "lastSeenMs": None, "lossPercent": None}
    assert link.latest("JETSON_STATS") is None


def test_decodes_jetson_stats(link_and_sender) -> None:  # type: ignore[no-untyped-def]
    link, send = link_and_sender
    send(_jetson_stats(0))
    _wait_for(lambda: link.latest("JETSON_STATS") is not None)

    _received_at, fields = link.latest("JETSON_STATS")
    assert fields["cpu_core_load"][:2] == [10, 30]
    assert fields["nvpmodel"] == "MAXN_SUPER"
    assert link.status()["state"] == "ok"


def test_ignores_other_systems(link_and_sender) -> None:  # type: ignore[no-untyped-def]
    link, send = link_and_sender
    send(_jetson_stats(0, system_id=42))
    time.sleep(0.3)
    assert link.latest("JETSON_STATS") is None


def test_sequence_gaps_count_as_loss(link_and_sender) -> None:  # type: ignore[no-untyped-def]
    link, send = link_and_sender
    for seq in (0, 1, 2, 6):  # 3, 4 and 5 lost
        send(_jetson_stats(seq))
    _wait_for(lambda: link.status()["lossPercent"] is not None)
    _wait_for(lambda: link.status()["lossPercent"] == pytest.approx(50.0))
    assert link.status()["state"] == "degraded"


def test_skips_bytes_that_are_not_mavlink(link_and_sender) -> None:  # type: ignore[no-untyped-def]
    link, send = link_and_sender
    send(b"\x00\x30garbage" + _jetson_stats(0))
    _wait_for(lambda: link.latest("JETSON_STATS") is not None)
