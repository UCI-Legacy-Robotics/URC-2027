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


class TelemetryLink:
    """Reads MAVLink from the rover on the telemetry link and keeps the latest of each
    message, plus the link's health.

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
    ) -> None:
        self._connection = connection
        self._rover_system_id = rover_system_id
        self._base_system_id = base_system_id
        self._degraded_after_s = degraded_after_s
        self._lost_after_s = lost_after_s
        self._degraded_loss_percent = degraded_loss_percent
        self._loss_window_s = loss_window_s
        self._lock = threading.Lock()
        self._latest: dict[str, tuple[float, dict[str, Any]]] = {}
        self._last_seen: float | None = None
        self._counts: deque[tuple[float, int, int]] = deque()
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
        self._link.mav = dialect.MAVLink(self._link, srcSystem=self._base_system_id)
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

    def latest_all(self) -> dict[str, tuple[float, dict[str, Any]]]:
        """The newest message of each type from the rover, with its arrival time."""
        with self._lock:
            return dict(self._latest)

    def latest(self, msg_type: str) -> tuple[float, dict[str, Any]] | None:
        """The newest message of `msg_type` from the rover, with its monotonic
        arrival time, or None if none has arrived."""
        with self._lock:
            return self._latest.get(msg_type)

    def status(self) -> dict[str, Any]:
        now = time.monotonic()
        with self._lock:
            last_seen = self._last_seen
            loss = self._loss_percent(now)
        if last_seen is None:
            return {"state": "lost", "lastSeenMs": None, "lossPercent": None}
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

    def _run(self) -> None:
        assert self._link is not None
        while not self._stopping.is_set():
            try:
                msg = self._link.recv_match(blocking=True, timeout=0.5)
            except (OSError, dialect.MAVError) as err:
                log.warning("telemetry link read failed: %s", err)
                self._stopping.wait(1.0)
                continue
            if msg is None or msg.get_type() == "BAD_DATA":
                continue
            if msg.get_srcSystem() != self._rover_system_id:
                continue
            now = time.monotonic()
            msg_type, fields = msg.get_type(), msg.to_dict()
            with self._lock:
                self._latest[msg_type] = (now, fields)
                self._last_seen = now
                self._counts.append((now, self._link.mav_count, self._link.mav_loss))
            for listener in self._listeners:
                listener(msg_type, now, fields)
