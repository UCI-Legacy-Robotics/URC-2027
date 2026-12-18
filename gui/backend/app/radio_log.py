import contextlib
import json
import logging
import time
from pathlib import Path
from typing import Any, Literal, TextIO

log = logging.getLogger(__name__)

RecordType = Literal["telemetryLink", "videoRadio"]
"""`telemetryLink` is the 900 MHz link's status, `videoRadio` the 5 GHz radio's."""


class RadioLog:
    """Appends the 900 MHz and 5 GHz radio stats to a JSON Lines file, one per backend
    run, named by its UTC start time. Each line is `{"t", "type", "data"}`: `t` is the
    base's UTC clock in nanoseconds when the sample was written, `data` the same object
    the WebSocket sends. Turned off when `directory` is None.

    A folder or file that can't be written stops the log with a warning; the backend
    carries on without it.
    """

    def __init__(self, directory: Path | None) -> None:
        self._directory = directory
        self._file: TextIO | None = None

    @property
    def path(self) -> Path | None:
        return Path(self._file.name) if self._file else None

    def start(self) -> None:
        if self._directory is None:
            return
        name = time.strftime("radio-%Y%m%dT%H%M%SZ.jsonl", time.gmtime())
        try:
            self._directory.mkdir(parents=True, exist_ok=True)
            # Line buffered, so a crash loses at most the line being written.
            self._file = open(self._directory / name, "a", buffering=1)  # noqa: SIM115
        except OSError as err:
            log.warning("radio log off: can't open %s (%s)", self._directory, err)
            return
        log.info("radio log %s", self._file.name)

    def write(self, record_type: RecordType, data: dict[str, Any]) -> None:
        if self._file is None:
            return
        line = json.dumps(
            {"t": time.time_ns(), "type": record_type, "data": data},
            separators=(",", ":"),
        )
        try:
            self._file.write(line + "\n")
        except OSError as err:
            log.warning("radio log off: can't write %s (%s)", self._file.name, err)
            self.close()

    def close(self) -> None:
        if self._file:
            # Closing flushes, which fails again on the error that stopped the log.
            with contextlib.suppress(OSError):
                self._file.close()
            self._file = None
