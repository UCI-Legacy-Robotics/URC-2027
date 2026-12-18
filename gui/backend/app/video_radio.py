import asyncio
import contextlib
import http.cookiejar
import json
import logging
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Literal

from app.radio_log import RadioLog

log = logging.getLogger(__name__)

RadioState = Literal["off", "unknown", "ok", "no-link", "unreachable", "login-failed"]


class LoginFailed(Exception):
    pass


def _margin(signal: float | None, noise: float | None) -> float | None:
    return None if signal is None or noise is None else signal - noise


def _mbps(kbps: float | None) -> float | None:
    return None if kbps is None else round(kbps / 1000, 1)


def link_stats(status: dict[str, Any]) -> dict[str, Any] | None:
    """The 5 GHz link from an airOS 8 `/status.cgi` read on the base radio, or None when
    the base has no link to the rover radio.

    The base NanoBeam is the station and the rover Rocket the access point, so the
    station's "downlink" and `rx` are rover to base: the direction video travels.
    """
    wireless = status["wireless"]
    if not wireless.get("sta"):
        return None
    sta = wireless["sta"][0]
    remote = sta.get("remote", {})
    airmax = sta.get("airmax", {})
    local_noise = sta.get("noisefloor", wireless.get("noisef"))
    return {
        "frequencyMhz": wireless.get("frequency"),
        "channelWidthMhz": wireless.get("chanbw"),
        "linkUptimeS": sta.get("uptime"),
        "base": {
            "signalDbm": sta.get("signal"),
            "noiseDbm": local_noise,
            "marginDb": _margin(sta.get("signal"), local_noise),
            "cinrDb": airmax.get("rx", {}).get("cinr"),
            "txPowerDbm": wireless.get("txpower"),
        },
        "rover": {
            "signalDbm": remote.get("signal"),
            "noiseDbm": remote.get("noisefloor"),
            "marginDb": _margin(remote.get("signal"), remote.get("noisefloor")),
            "cinrDb": airmax.get("tx", {}).get("cinr"),
            "txPowerDbm": remote.get("tx_power"),
        },
        "roverToBase": {
            "throughputMbps": _mbps(wireless.get("throughput", {}).get("rx")),
            "capacityMbps": _mbps(airmax.get("dl_capacity")),
            "mcs": sta.get("rx_idx"),
            "streams": sta.get("rx_nss"),
            "linkScore": sta.get("dl_linkscore"),
        },
        "baseToRover": {
            "throughputMbps": _mbps(wireless.get("throughput", {}).get("tx")),
            "capacityMbps": _mbps(airmax.get("ul_capacity")),
            "mcs": sta.get("tx_idx"),
            "streams": sta.get("tx_nss"),
            "linkScore": sta.get("ul_linkscore"),
        },
        "roverRadio": {
            "model": remote.get("platform"),
            "cpuPercent": remote.get("cpuload"),
            "temperatureC": remote.get("temperature"),
            "uptimeS": remote.get("uptime"),
        },
    }


class AirOsClient:
    """Reads `/status.cgi` from an airOS 8 radio over its web interface, signing in when
    the session is missing or has expired. Blocking: call it from a worker thread.
    """

    def __init__(self, host: str, user: str, password: str, timeout_s: float) -> None:
        self._base = f"https://{host}"
        self._user = user
        self._password = password
        self._timeout_s = timeout_s
        # The radio serves a self-signed certificate; it's on the base's closed network.
        context = ssl.create_default_context()
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE
        self._jar = http.cookiejar.CookieJar()
        self._opener = urllib.request.build_opener(
            urllib.request.HTTPSHandler(context=context),
            urllib.request.HTTPCookieProcessor(self._jar),
        )
        self._signed_in = False

    def status(self) -> dict[str, Any]:
        if not self._signed_in:
            self._sign_in()
        try:
            return self._get_status()
        except (urllib.error.HTTPError, ValueError):
            # An expired session gets a 401/403 or the login page instead of JSON.
            self._signed_in = False
            self._sign_in()
            return self._get_status()

    def _get_status(self) -> dict[str, Any]:
        with self._opener.open(
            f"{self._base}/status.cgi", timeout=self._timeout_s
        ) as r:
            data: dict[str, Any] = json.load(r)
        return data

    def _sign_in(self) -> None:
        self._jar.clear()
        body = urllib.parse.urlencode(
            {"username": self._user, "password": self._password}
        ).encode()
        request = urllib.request.Request(
            f"{self._base}/api/auth",
            body,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        try:
            with self._opener.open(request, timeout=self._timeout_s):
                pass
        except urllib.error.HTTPError as err:
            if err.code in (401, 403):
                raise LoginFailed(
                    f"the radio rejected the login (HTTP {err.code})"
                ) from err
            raise
        self._signed_in = True


class VideoRadio:
    """Polls the base 5 GHz radio (airOS 8) every `interval_s` for the link's signal,
    capacity and throughput, writing each poll's status to `radio_log`. Turned off when
    no host is configured.
    """

    def __init__(
        self,
        host: str | None,
        user: str,
        password: str,
        interval_s: float = 2.0,
        timeout_s: float = 2.0,
        radio_log: RadioLog | None = None,
    ) -> None:
        self._host = host
        self._radio_log = radio_log
        self._interval_s = interval_s
        self._client = AirOsClient(host, user, password, timeout_s) if host else None
        self._state: RadioState = "off" if host is None else "unknown"
        self._detail: str | None = None
        self._stats: dict[str, Any] | None = None
        self._updated_at: float | None = None
        self._task: asyncio.Task[None] | None = None

    def start(self) -> None:
        if self._client:
            self._task = asyncio.create_task(self._run())

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task

    def status(self) -> dict[str, Any]:
        age = None
        if self._updated_at is not None:
            age = round((time.monotonic() - self._updated_at) * 1000)
        return {
            "state": self._state,
            "detail": self._detail,
            "host": self._host,
            "ageMs": age,
            "link": self._stats,
        }

    async def poll_once(self) -> None:
        assert self._client is not None
        state: RadioState
        detail: str | None
        stats: dict[str, Any] | None
        try:
            raw = await asyncio.to_thread(self._client.status)
        except LoginFailed as err:
            state, detail, stats = "login-failed", str(err), None
        except (OSError, ValueError, KeyError) as err:
            state, detail, stats = "unreachable", str(err), None
        else:
            stats = link_stats(raw)
            state = "ok" if stats else "no-link"
            detail = None
            self._updated_at = time.monotonic()
        if state != self._state:
            log.info("5 GHz radio %s%s", state, f" ({detail})" if detail else "")
        self._state, self._detail, self._stats = state, detail, stats
        if self._radio_log:
            self._radio_log.write("videoRadio", self.status())

    async def _run(self) -> None:
        while True:
            await self.poll_once()
            # airOS can lock out a login after repeated failures, so retry those slowly.
            wait = 30.0 if self._state == "login-failed" else self._interval_s
            await asyncio.sleep(wait)
