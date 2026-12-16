import logging
import threading
import time
from collections import deque
from collections.abc import Callable
from typing import Any, Literal

from pymavlink import mavutil  # type: ignore[import-untyped]

from app.generated import rover as dialect

log = logging.getLogger(__name__)

LinkState = Literal["ok", "degraded", "lost"]

MessageListener = Callable[[str, float, dict[str, Any]], None]
"""Called with a message's type, monotonic arrival time and fields."""

LatestKey = tuple[str, int | None]
"""A message type and, for a type that several rover computers send, which one sent it."""

INSTANCE_FIELDS = {"PI_STATS": "pi_id"}
"""Messages sent by more than one rover computer, and the field that tells them apart.
The latest is kept for each."""

RADIO_SOURCE = (ord("3"), ord("D"))
"""System and component ID the RFD900x (SiK firmware) sends its own RADIO_STATUS from."""


def _sik_dbm(value: int) -> float | None:
    """SiK's RSSI and noise units to dBm. UINT8_MAX means unknown."""
    return None if value == 255 else round(value / 1.9 - 127, 1)


def _sik_end(rssi: int, noise: int) -> dict[str, float | None]:
    margin = None if 255 in (rssi, noise) else round((rssi - noise) / 1.9, 1)
    return {"rssiDbm": _sik_dbm(rssi), "noiseDbm": _sik_dbm(noise), "marginDb": margin}


def _radio_status(fields: dict[str, Any], age_s: float) -> dict[str, Any]:
    """RADIO_STATUS from the base's radio: `local` is what the base radio hears, `remote`
    what the rover's radio hears. Margin is signal above the noise floor."""
    return {
        "ageMs": round(age_s * 1000),
        "local": _sik_end(fields["rssi"], fields["noise"]),
        "remote": _sik_end(fields["remrssi"], fields["remnoise"]),
        # RADIO_STATUS reports the free space; we show how full it is.
        "txBufferPercent": 100 - fields["txbuf"],
        "rxErrors": fields["rxerrors"],
        "corrected": fields["fixed"],
    }


class TelemetryLink:
    """Reads MAVLink from the rover on the telemetry link and keeps the latest of each
    message, plus the link's health: loss, data rate and, when the radio sends it, its own
    RADIO_STATUS. Sends a ground-station HEARTBEAT once a second.

    The link is `degraded` once nothing has arrived for `degraded_after_s` or more than
    `degraded_loss_percent` of packets were lost over the last `loss_window_s`, and
    `lost` once nothing has arrived for `lost_after_s`. Loss is counted from gaps in
    the MAVLink sequence numbers.
    """

    def __init__(
        self,
        connection: str,
        rover_system_id: int,
        base_system_id: int,
        degraded_after_s: float = 2.5,
        lost_after_s: float = 5.0,
        degraded_loss_percent: float = 20.0,
        loss_window_s: float = 10.0,
        heartbeat_interval_s: float = 1.0,
    ) -> None:
        self._connection = connection
        self._rover_system_id = rover_system_id
        self._base_system_id = base_system_id
        self._degraded_after_s = degraded_after_s
        self._lost_after_s = lost_after_s
        self._degraded_loss_percent = degraded_loss_percent
        self._loss_window_s = loss_window_s
        self._heartbeat_interval_s = heartbeat_interval_s
        self._next_heartbeat = 0.0
        self._lock = threading.Lock()
        self._latest: dict[LatestKey, tuple[float, dict[str, Any]]] = {}
        self._last_seen: float | None = None
        self._counts: deque[tuple[float, int, int]] = deque()
        self._received: deque[tuple[float, int]] = deque()
        self._radio: tuple[float, dict[str, Any]] | None = None
        self._sources: set[tuple[int, int]] = set()
        self._stopping = threading.Event()
        self._thread: threading.Thread | None = None
        self._link: mavutil.mavfile | None = None
        self._logged_state: LinkState | None = None
        self._listeners: list[MessageListener] = []

    def start(self) -> None:
        self._link = mavutil.mavlink_connection(
            self._connection, source_system=self._base_system_id
        )
        # mavutil only knows the dialects bundled with pymavlink, so swap in ours.
        self._link.mav = dialect.MAVLink(
            self._link,
            srcSystem=self._base_system_id,
            srcComponent=dialect.MAV_COMP_ID_MISSIONPLANNER,
        )
        # A serial radio delivers stray bytes and partial packets. mavutil sets this on the
        # decoder it creates; without it, the first non-MAVLink byte raises.
        self._link.mav.robust_parsing = True
        # Otherwise mavutil replaces it with its own dialect on the first packet when it
        # detects the MAVLink version.
        self._link.first_byte = False
        log.info("telemetry link listening on %s", self._connection)
        self._thread = threading.Thread(target=self._run, name="telemetry", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stopping.set()
        if self._thread:
            self._thread.join(timeout=2.0)
        if self._link:
            self._link.close()

    def add_listener(self, listener: MessageListener) -> None:
        """Calls `listener` for every message from the rover, on the link's thread."""
        self._listeners.append(listener)

    def latest_all(self) -> list[tuple[str, float, dict[str, Any]]]:
        """The newest message of each type (and instance, see `INSTANCE_FIELDS`) from
        the rover, as (type, arrival time, fields)."""
        with self._lock:
            return [(key[0], *value) for key, value in self._latest.items()]

    def latest(
        self, msg_type: str, instance: int | None = None
    ) -> tuple[float, dict[str, Any]] | None:
        """The newest message of `msg_type` (and `instance`, see `INSTANCE_FIELDS`) from
        the rover, with its monotonic arrival time, or None if none has arrived."""
        with self._lock:
            return self._latest.get((msg_type, instance))

    def status(self) -> dict[str, Any]:
        now = time.monotonic()
        with self._lock:
            last_seen = self._last_seen
            loss = self._loss_percent(now)
            rates = self._rates(now)
            radio = self._radio
        extra = {
            **rates,
            "radio": _radio_status(radio[1], now - radio[0]) if radio else None,
        }
        if last_seen is None:
            return {"state": "lost", "lastSeenMs": None, "lossPercent": None, **extra}
        since = now - last_seen
        state: LinkState
        if since >= self._lost_after_s:
            state = "lost"
        elif since >= self._degraded_after_s or (
            loss is not None and loss > self._degraded_loss_percent
        ):
            state = "degraded"
        else:
            state = "ok"
        if state != self._logged_state:
            log.info("telemetry link %s", state)
            self._logged_state = state
        return {
            "state": state,
            "lastSeenMs": round(since * 1000),
            "lossPercent": loss,
            **extra,
        }

    def _rates(self, now: float) -> dict[str, float | None]:
        """Messages and bytes per second from the rover over the last `loss_window_s`."""
        while self._received and now - self._received[0][0] > self._loss_window_s:
            self._received.popleft()
        if not self._received:
            return {"messagesPerSecond": 0.0, "bytesPerSecond": 0.0}
        span = min(self._loss_window_s, now - self._received[0][0])
        if span < 1.0:
            return {"messagesPerSecond": None, "bytesPerSecond": None}
        total = sum(size for _, size in self._received)
        return {
            "messagesPerSecond": round(len(self._received) / span, 1),
            "bytesPerSecond": round(total / span),
        }

    def _loss_percent(self, now: float) -> float | None:
        while self._counts and now - self._counts[0][0] > self._loss_window_s:
            self._counts.popleft()
        if len(self._counts) < 2:
            return None
        _, first_count, first_loss = self._counts[0]
        _, last_count, last_loss = self._counts[-1]
        received = last_count - first_count
        lost = last_loss - first_loss
        if received + lost == 0:
            return None
        return round(100 * lost / (received + lost), 1)

    def _send_heartbeat(self) -> None:
        """A ground-station HEARTBEAT every `heartbeat_interval_s`. The RFD900x only sends its
        RADIO_STATUS once it has seen MAVLink from this side. Sent from the read thread so
        nothing else writes to the link. The rover doesn't act on it yet."""
        now = time.monotonic()
        if now < self._next_heartbeat:
            return
        self._next_heartbeat = now + self._heartbeat_interval_s
        assert self._link is not None
        try:
            self._link.mav.heartbeat_send(
                dialect.MAV_TYPE_GCS,
                dialect.MAV_AUTOPILOT_INVALID,
                0,
                0,
                dialect.MAV_STATE_ACTIVE,
            )
        except OSError as err:
            log.warning("telemetry link heartbeat failed: %s", err)

    def _run(self) -> None:
        assert self._link is not None
        while not self._stopping.is_set():
            self._send_heartbeat()
            try:
                msg = self._link.recv_match(blocking=True, timeout=0.5)
            except (OSError, dialect.MAVError) as err:
                log.warning("telemetry link read failed: %s", err)
                self._stopping.wait(1.0)
                continue
            if msg is None or msg.get_type() == "BAD_DATA":
                continue
            now = time.monotonic()
            msg_type, fields = msg.get_type(), msg.to_dict()
            source = (msg.get_srcSystem(), msg.get_srcComponent())
            if source not in self._sources:
                self._sources.add(source)
                log.info(
                    "telemetry link: first %s from system %d component %d",
                    msg_type,
                    *source,
                )
            if source == RADIO_SOURCE:
                if msg_type == "RADIO_STATUS":
                    with self._lock:
                        self._radio = (now, fields)
                continue
            if source[0] != self._rover_system_id:
                continue
            with self._lock:
                instance_field = INSTANCE_FIELDS.get(msg_type)
                instance = fields[instance_field] if instance_field else None
                self._latest[(msg_type, instance)] = (now, fields)
                self._last_seen = now
                self._counts.append((now, self._link.mav_count, self._link.mav_loss))
                self._received.append((now, len(msg.get_msgbuf())))
            for listener in self._listeners:
                listener(msg_type, now, fields)
