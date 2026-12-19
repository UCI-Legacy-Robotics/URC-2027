import contextlib
import socket
import time

import pytest
from pymavlink import mavutil  # type: ignore[import-untyped]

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


def _pi_stats(pi_id: int, seq: int = 0) -> bytes:
    mav = dialect.MAVLink(None, srcSystem=1, srcComponent=191)
    mav.seq = seq
    msg = dialect.MAVLink_pi_stats_message(
        pi_id, 3, [1, 2, 0, 7], 600, 681, 7802, 0, 0, 4382, 914, 0, 6126, 59362, 3939,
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
    status = link.status()
    assert status["state"] == "lost"
    assert status["lastSeenMs"] is None
    assert status["radio"] is None
    assert link.latest("JETSON_STATS") is None


def test_decodes_jetson_stats(link_and_sender) -> None:  # type: ignore[no-untyped-def]
    link, send = link_and_sender
    send(_jetson_stats(0))
    _wait_for(lambda: link.latest("JETSON_STATS") is not None)

    _received_at, fields = link.latest("JETSON_STATS")
    assert fields["cpu_core_load"][:2] == [10, 30]
    assert fields["nvpmodel"] == "MAXN_SUPER"
    assert link.status()["state"] == "ok"


def test_keeps_the_latest_from_each_pi(link_and_sender) -> None:  # type: ignore[no-untyped-def]
    link, send = link_and_sender
    send(_pi_stats(dialect.ROVER_PI_TELEM, seq=0))
    send(_pi_stats(dialect.ROVER_PI_CAN, seq=1))
    _wait_for(lambda: link.latest("PI_STATS", dialect.ROVER_PI_CAN) is not None)

    _received_at, fields = link.latest("PI_STATS", dialect.ROVER_PI_TELEM)
    assert fields["pi_id"] == dialect.ROVER_PI_TELEM
    assert sorted(f["pi_id"] for t, _, f in link.latest_all() if t == "PI_STATS") == [
        dialect.ROVER_PI_TELEM,
        dialect.ROVER_PI_CAN,
    ]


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


def _radio_status() -> bytes:
    mav = dialect.MAVLink(None, srcSystem=ord("3"), srcComponent=ord("D"))
    # rssi, remrssi, txbuf, noise, remnoise, rxerrors, fixed
    return bytes(
        dialect.MAVLink_radio_status_message(110, 105, 12, 46, 48, 3, 41).pack(mav)
    )


def test_reports_the_radios_own_status(link_and_sender) -> None:  # type: ignore[no-untyped-def]
    link, send = link_and_sender
    send(_radio_status())
    _wait_for(lambda: link.status()["radio"] is not None)

    radio = link.status()["radio"]
    assert radio["local"] == {"rssiDbm": -69.1, "noiseDbm": -102.8, "marginDb": 33.7}
    assert radio["remote"]["marginDb"] == 30.0
    assert radio["txBufferPercent"] == 88  # 12 % free
    assert (radio["rxErrors"], radio["corrected"]) == (3, 41)
    # The radio's own messages don't count as hearing from the rover.
    assert link.status()["lastSeenMs"] is None


def test_measures_data_rate(link_and_sender) -> None:  # type: ignore[no-untyped-def]
    link, send = link_and_sender
    # Three messages, measured over the 1.8 s since the first arrived.
    for seq in range(3):
        send(_jetson_stats(seq))
        time.sleep(0.6)
    status = link.status()
    assert status["messagesPerSecond"] == pytest.approx(3 / 1.8, rel=0.2)
    assert status["bytesPerSecond"] == pytest.approx(
        len(_jetson_stats(0)) * 3 / 1.8, rel=0.2
    )


def test_sends_a_ground_station_heartbeat() -> None:
    port = _free_udp_port()
    link = TelemetryLink(
        f"udpin:127.0.0.1:{port}",
        rover_system_id=1,
        base_system_id=255,
        heartbeat_interval_s=0.2,
    )
    link.start()
    rover = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    rover.settimeout(2.0)
    try:
        # Over UDP the base can only answer once the rover has sent something.
        rover.sendto(_jetson_stats(0), ("127.0.0.1", port))
        data, _ = rover.recvfrom(512)
    finally:
        rover.close()
        link.stop()

    (msg,) = dialect.MAVLink(None).parse_buffer(data)
    assert msg.get_type() == "HEARTBEAT"
    assert (msg.get_srcSystem(), msg.get_srcComponent()) == (
        255,
        dialect.MAV_COMP_ID_MISSIONPLANNER,
    )
    assert msg.type == dialect.MAV_TYPE_GCS


def test_starts_without_the_radio() -> None:
    link = TelemetryLink(
        "/dev/no-such-radio,57600", rover_system_id=1, base_system_id=255
    )
    link.start()
    try:
        assert link.status()["state"] == "lost"
    finally:
        link.stop()


def test_opens_the_link_once_it_becomes_available(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    real_connection = mavutil.mavlink_connection
    attempts = 0

    def unplugged_at_first(*args, **kwargs):  # type: ignore[no-untyped-def]
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise OSError(2, "No such file or directory")
        return real_connection(*args, **kwargs)

    monkeypatch.setattr(mavutil, "mavlink_connection", unplugged_at_first)
    port = _free_udp_port()
    link = TelemetryLink(
        f"udpin:127.0.0.1:{port}",
        rover_system_id=1,
        base_system_id=255,
        reopen_interval_s=0.1,
    )
    link.start()
    sender = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        _wait_for(lambda: attempts >= 2)

        # Keep sending until the reopened socket has bound and decoded one.
        def received() -> bool:
            sender.sendto(_jetson_stats(0), ("127.0.0.1", port))
            return link.latest("JETSON_STATS") is not None

        _wait_for(received)
        assert link.status()["state"] == "ok"
    finally:
        sender.close()
        link.stop()


def test_sends_manual_control_from_the_controller() -> None:
    fields = {"x": 500, "y": -250, "z": 0, "r": 1000, "buttons": 0b101}
    port = _free_udp_port()
    link = TelemetryLink(
        f"udpin:127.0.0.1:{port}",
        rover_system_id=1,
        base_system_id=255,
        control_source=lambda: fields,
        control_interval_s=0.05,
    )
    link.start()
    rover = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    rover.settimeout(2.0)
    received = []
    try:
        # Over UDP the base can only answer once the rover has sent something.
        rover.sendto(_jetson_stats(0), ("127.0.0.1", port))
        parser = dialect.MAVLink(None)
        while len(received) < 3:
            data, _ = rover.recvfrom(512)
            received += [
                m
                for m in parser.parse_buffer(data) or []
                if m.get_type() == "MANUAL_CONTROL"
            ]
    finally:
        rover.close()
        link.stop()

    msg = received[0]
    assert (msg.target, msg.x, msg.y, msg.z, msg.r, msg.buttons) == (
        1,
        500,
        -250,
        0,
        1000,
        5,
    )


def test_sends_no_manual_control_without_input() -> None:
    port = _free_udp_port()
    link = TelemetryLink(
        f"udpin:127.0.0.1:{port}",
        rover_system_id=1,
        base_system_id=255,
        control_source=lambda: None,
        control_interval_s=0.05,
    )
    link.start()
    rover = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    rover.settimeout(0.5)
    types = []
    try:
        rover.sendto(_jetson_stats(0), ("127.0.0.1", port))
        parser = dialect.MAVLink(None)
        with contextlib.suppress(TimeoutError):
            while True:
                data, _ = rover.recvfrom(512)
                types += [m.get_type() for m in parser.parse_buffer(data) or []]
    finally:
        rover.close()
        link.stop()

    assert "MANUAL_CONTROL" not in types
