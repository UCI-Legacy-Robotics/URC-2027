import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware

from app.mediamtx import MediaMtx
from app.rover_link import RoverLink
from app.settings import Settings
from app.telemetry import TelemetryLink
from app.telemetry_stream import TelemetryStream
from app.video_radio import VideoRadio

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
    telemetry = TelemetryLink(
        settings.telemetry_connection, settings.rover_system_id, settings.base_system_id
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
    app.state.video = video
    app.state.rover = rover
    app.state.stream = stream
    yield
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


@app.websocket("/ws/telemetry")
async def telemetry_ws(websocket: WebSocket) -> None:
    """Rover telemetry and the telemetry link's health. Read-only: accepts no commands."""
    await app.state.stream.serve(websocket)
