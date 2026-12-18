import asyncio
import contextlib
import logging
import time
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect

from app.messages import to_frontend
from app.radio_log import RadioLog
from app.telemetry import TelemetryLink
from app.video_radio import VideoRadio

log = logging.getLogger(__name__)

Event = dict[str, Any]


class TelemetryStream:
    """Pushes rover telemetry to every connected WebSocket client.

    Each rover message goes out as `{"type", "ageMs", "data"}` as soon as it's decoded,
    and a new client first gets the latest of each (per Pi for `PI_STATS`). The link's health goes out as
    `{"type": "link", "data"}` every `link_interval_s` and as soon as its state changes,
    followed by the 5 GHz radio's stats as `{"type": "videoRadio", "data"}`. Each link
    health sent is also written to `radio_log`.
    """

    def __init__(
        self,
        link: TelemetryLink,
        video_radio: VideoRadio | None = None,
        radio_log: RadioLog | None = None,
        link_interval_s: float = 1.0,
        check_interval_s: float = 0.2,
        client_queue_size: int = 100,
    ) -> None:
        self._link = link
        self._video_radio = video_radio
        self._radio_log = radio_log
        self._link_interval_s = link_interval_s
        self._check_interval_s = check_interval_s
        self._client_queue_size = client_queue_size
        self._clients: set[asyncio.Queue[Event]] = set()
        self._loop: asyncio.AbstractEventLoop | None = None
        self._task: asyncio.Task[None] | None = None

    def start(self) -> None:
        self._loop = asyncio.get_running_loop()
        self._link.add_listener(self._on_message)
        self._task = asyncio.create_task(self._send_link_status())

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task

    async def serve(self, websocket: WebSocket) -> None:
        """Streams telemetry to one client until it disconnects."""
        await websocket.accept()
        queue: asyncio.Queue[Event] = asyncio.Queue(self._client_queue_size)
        now = time.monotonic()
        for msg_type, received_at, fields in self._link.latest_all():
            event = _message_event(msg_type, received_at, fields, now)
            if event:
                await websocket.send_json(event)
        for event in self._status_events():
            await websocket.send_json(event)
        self._clients.add(queue)
        try:
            while True:
                await websocket.send_json(await queue.get())
        except WebSocketDisconnect:
            pass
        finally:
            self._clients.discard(queue)

    def _broadcast(self, event: Event) -> None:
        for queue in self._clients:
            # A client that can't keep up misses events rather than holding up the rest.
            with contextlib.suppress(asyncio.QueueFull):
                queue.put_nowait(event)

    def _on_message(
        self, msg_type: str, received_at: float, fields: dict[str, Any]
    ) -> None:
        # Runs on the link's thread.
        event = _message_event(msg_type, received_at, fields, time.monotonic())
        if event and self._loop:
            self._loop.call_soon_threadsafe(self._broadcast, event)

    def _status_events(self, link: dict[str, Any] | None = None) -> list[Event]:
        events: list[Event] = [{"type": "link", "data": link or self._link.status()}]
        if self._video_radio:
            events.append({"type": "videoRadio", "data": self._video_radio.status()})
        return events

    async def _send_link_status(self) -> None:
        last_state = None
        last_sent = 0.0
        while True:
            status = self._link.status()
            now = time.monotonic()
            if (
                status["state"] != last_state
                or now - last_sent >= self._link_interval_s
            ):
                for event in self._status_events(status):
                    self._broadcast(event)
                if self._radio_log:
                    self._radio_log.write("telemetryLink", status)
                last_state, last_sent = status["state"], now
            await asyncio.sleep(self._check_interval_s)


def _message_event(
    msg_type: str, received_at: float, fields: dict[str, Any], now: float
) -> Event | None:
    converted = to_frontend(msg_type, fields)
    if converted is None:
        return None
    name, data = converted
    return {"type": name, "ageMs": round((now - received_at) * 1000), "data": data}
