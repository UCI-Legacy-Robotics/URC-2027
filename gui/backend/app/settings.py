import re
from pathlib import Path

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent

_HOST = re.compile(r"^[A-Za-z0-9.-]+$")


class Settings(BaseSettings):
    """Backend settings, read from `BASE_*` environment variables or `gui/backend/.env`."""

    model_config = SettingsConfigDict(env_prefix="BASE_", env_file=BACKEND_DIR / ".env")

    rover_host: str = "192.168.1.67"
    """The rover's IP or hostname on the 5 GHz video link."""
    rover_rtsp_port: int = 8554
    rover_stream_paths: list[str] = ["rover/front", "rover/arm"]
    """The rover's camera streams. The backend probes each to judge the 5 GHz link and
    which cameras are streaming. Keep in step with the paths in mediamtx/mediamtx.yml."""

    telemetry_connection: str = "udpin:0.0.0.0:14550"
    """pymavlink connection string for the telemetry link: `udpin:<addr>:<port>` while
    the rover sends over UDP, or the RFD900x's serial device, e.g. `/dev/ttyUSB0,57600`."""
    rover_system_id: int = 1
    base_system_id: int = 255

    gamepad_device: str | None = None
    """The Xbox controller's evdev path, e.g. `/dev/input/by-id/...-event-joystick`.
    Unset uses the first controller found."""
    gamepad_deadzone: float = 0.1
    """Stick travel from center, as a fraction of full tilt, read as zero."""
    gamepad_deadman_threshold: float = 0.5
    """How far the left trigger (the deadman switch) must be pressed, from 0 to 1, for
    stick and trigger input to reach the rover."""
    manual_control_rate_hz: float = 20.0
    """How often the controller is sent to the rover as MANUAL_CONTROL while connected."""

    video_radio_host: str | None = None
    """The base 5 GHz radio (airOS 8), e.g. 192.168.1.20. Unset turns off its stats."""
    video_radio_user: str = ""
    """A read-only airOS account: the backend only reads /status.cgi."""
    video_radio_password: SecretStr = SecretStr("")

    log_enabled: bool = True
    """Record the 900 MHz and 5 GHz radio stats to the log database."""
    log_db: Path = BACKEND_DIR / "logs" / "base.sqlite3"
    """SQLite database every backend run appends to."""

    mediamtx_bin: Path = BACKEND_DIR / "bin" / "mediamtx"
    mediamtx_config: Path = BACKEND_DIR / "mediamtx" / "mediamtx.yml"
    mediamtx_restart_delay_s: float = 2.0

    @field_validator("rover_host")
    @classmethod
    def _plain_host(cls, value: str) -> str:
        # Substituted into MediaMTX's YAML config, so nothing but a bare host.
        if not _HOST.match(value):
            raise ValueError(f"not an IP or hostname: {value!r}")
        return value
