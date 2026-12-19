import asyncio
import logging
import sys
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from app.mediamtx import MediaMtx
from app.rover_link import RoverLink
from app.settings import Settings
from app.telemetry import TelemetryLink
from app.telemetry_stream import TelemetryStream
from app.video_radio import VideoRadio

# evdev is Linux-only. Elsewhere the backend runs without a controller.
if sys.platform == "linux":
    from app.gamepad import Gamepad, manual_control_fields

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = Settings()
    video = MediaMtx(
        settings.mediamtx_bin,
        settings.mediamtx_config,
        settings.rover_host,
        settings.mediamtx_restart_delay_s,
    )
    rover = RoverLink(
        settings.rover_host, settings.rover_rtsp_port, settings.rover_stream_paths
    )
    gamepad = (
        Gamepad(
            settings.gamepad_device,
            settings.gamepad_deadzone,
            settings.gamepad_deadman_threshold,
        )
        if sys.platform == "linux"
        else None
    )
    telemetry = TelemetryLink(
        settings.telemetry_connection,
        settings.rover_system_id,
        settings.base_system_id,
        control_source=(
            (lambda: manual_control_fields(gamepad.snapshot())) if gamepad else None
        ),
        control_interval_s=1 / settings.manual_control_rate_hz,
    )
    video_radio = VideoRadio(
        settings.video_radio_host,
        settings.video_radio_user,
        settings.video_radio_password.get_secret_value(),
    )
    stream = TelemetryStream(telemetry, video_radio)
    video.start()
    rover.start()
    telemetry.start()
    video_radio.start()
    stream.start()
    if gamepad:
        gamepad.start()
    app.state.video = video
    app.state.rover = rover
    app.state.stream = stream
    app.state.gamepad = gamepad
    app.state.gamepad_interval_s = 1 / settings.manual_control_rate_hz
    yield
    if gamepad:
        gamepad.stop()
    await stream.stop()
    await video_radio.stop()
    telemetry.stop()
    await rover.stop()
    await video.stop()


app = FastAPI(title="Legacy Robotics base station", lifespan=lifespan)
# The UI is loaded from Electron's file:// or the dev server, not from this origin.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET"])


@app.get("/api/health")
def health() -> dict[str, bool]:
    return {"mediamtx": app.state.video.running}


@app.get("/api/video/stats/{path:path}")
async def video_stats(path: str) -> dict[str, Any]:
    return await app.state.video.path_stats(path)


@app.get("/api/video/link")
def video_link() -> dict[str, Any]:
    """The 5 GHz video link as the base sees it, and whether the base MediaMTX runs."""
    return {**app.state.rover.status(), "mediamtx": app.state.video.running}


@app.get("/api/gamepad")
def gamepad_status() -> dict[str, Any]:
    """The base laptop's Xbox controller: whether it's connected, whether the deadman
    switch is held, and its axes and buttons."""
    if app.state.gamepad is None:
        return {
            "connected": False,
            "name": None,
            "deadman": False,
            "axes": None,
            "buttons": None,
        }
    return app.state.gamepad.snapshot()


@app.websocket("/ws/gamepad")
async def gamepad_ws(websocket: WebSocket) -> None:
    """`/api/gamepad` pushed at the rate MANUAL_CONTROL goes to the rover, so a client
    sees every input the rover gets. Read-only: accepts no commands."""
    await websocket.accept()
    try:
        while True:
            await websocket.send_json(gamepad_status())
            await asyncio.sleep(app.state.gamepad_interval_s)
    except WebSocketDisconnect:
        pass


@app.get("/debug/gamepad")
def gamepad_debug_page() -> FileResponse:
    """A page that shows `/ws/gamepad` live, for bench testing the controller."""
    return FileResponse(Path(__file__).parent / "gamepad_debug.html")


@app.websocket("/ws/telemetry")
async def telemetry_ws(websocket: WebSocket) -> None:
    """Rover telemetry and the telemetry link's health. Read-only: accepts no commands."""
    await app.state.stream.serve(websocket)
