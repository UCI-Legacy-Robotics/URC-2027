from typing import Any

from fastapi.testclient import TestClient

from app.main import app


class FakeGamepad:
    def __init__(self) -> None:
        self.reads = 0

    def snapshot(self) -> dict[str, Any]:
        self.reads += 1
        return {
            "connected": True,
            "name": "pad",
            "deadman": self.reads > 1,
            "axes": {"leftY": 0.5},
            "buttons": {"a": False},
        }


def test_gamepad_ws_pushes_each_snapshot() -> None:
    # Not entered as a context manager, so the lifespan (radio, MediaMTX) doesn't start.
    client = TestClient(app)
    app.state.gamepad = FakeGamepad()
    app.state.gamepad_interval_s = 0.01
    with client.websocket_connect("/ws/gamepad") as ws:
        first, second = ws.receive_json(), ws.receive_json()
    assert first["connected"] is True
    assert first["deadman"] is False
    assert second["deadman"] is True


def test_gamepad_ws_without_a_controller() -> None:
    client = TestClient(app)
    app.state.gamepad = None
    app.state.gamepad_interval_s = 0.01
    with client.websocket_connect("/ws/gamepad") as ws:
        assert ws.receive_json() == {
            "connected": False,
            "name": None,
            "deadman": False,
            "axes": None,
            "buttons": None,
        }
