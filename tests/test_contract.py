"""REST/WebSocket contract tests.

These deliberately replace the database-facing functions. The suite is
discoverable by pytest and by unittest; it never writes real history records.
Run from the project root, where server.py, events.py and api.py are located.
"""

import copy
import os
import unittest
from contextlib import ExitStack
from unittest.mock import patch

from fastapi import WebSocketDisconnect
from fastapi.testclient import TestClient


API_URL = "/api/achievements/unlock"
ORIGIN = {"origin": "http://127.0.0.1:8000"}
TEST_KEY = "achievement-alert-test-key"

SETTINGS = {
    "volume": 25,
    "duration": 5,
    "particles": 150,
    "position": "bottom-left",
    "theme": "classic-rpg",
}

CUSTOM = {
    "title": "Первый релиз",
    "description": "Тестовое пользовательское достижение",
    "icon": "🚀",
    "rarity": "epic",
    "reward": 750,
}


class ContractTests(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)

        # Import app modules only after setting isolated configuration.
        # Port 1 is intentionally not the real database port.
        self.stack.enter_context(patch.dict(os.environ, {
            "POSTGRES_DB": "achievement_alert_test",
            "POSTGRES_USER": "test_user",
            "POSTGRES_PASSWORD": "test_only",
            "POSTGRES_HOST": "127.0.0.1",
            "POSTGRES_PORT": "1",
            "ACHIEVEMENT_API_KEY": TEST_KEY,
        }))

        import api
        import events
        import server
        from sqlalchemy.exc import SQLAlchemyError

        self.records = []
        self.history_queries = []
        self.fail_storage = False

        async def fake_record(achievement_id, data):
            if self.fail_storage:
                raise SQLAlchemyError("simulated storage failure")
            self.records.append((achievement_id, copy.deepcopy(data)))

        async def fake_get_history(rarity=None, limit=100):
            self.history_queries.append((rarity, limit))
            return {
                "stats": {
                    "total_count": 0,
                    "total_xp": 0,
                    "legendary_count": 0,
                },
                "items": [],
            }

        service = events.EventService()

        # All three imported references must use the same fresh service.
        self.stack.enter_context(patch.object(events, "event_service", service))
        self.stack.enter_context(patch.object(api, "event_service", service))
        self.stack.enter_context(patch.object(server, "event_service", service))
        self.stack.enter_context(patch.object(events, "record_achievement", fake_record))
        self.stack.enter_context(patch.object(server, "get_history", fake_get_history))

        self.client = self.stack.enter_context(TestClient(server.app))
        self.headers = {"X-API-Key": TEST_KEY}

    def unlock(self, body):
        return self.client.post(API_URL, json=body, headers=self.headers)

    def socket(self, role):
        return self.client.websocket_connect(f"/ws?role={role}", headers=ORIGIN)

    def test_default_catalog(self):
        response = self.client.get("/api/achievements/defaults")
        self.assertEqual(response.status_code, 200)
        items = response.json()["items"]
        self.assertEqual(
            {item["id"]: item["reward"] for item in items},
            {"first_commit": 50, "bug_hunter": 150, "creator": 500, "master": 1000},
        )

    def test_missing_and_wrong_api_key(self):
        for headers in ({}, {"X-API-Key": "wrong-key"}):
            with self.subTest(headers=headers):
                response = self.client.post(API_URL, json={"id": "master"}, headers=headers)
                self.assertEqual(response.status_code, 401)
        self.assertEqual(self.records, [])

    def test_not_configured_api_key(self):
        with patch.dict(os.environ, {"ACHIEVEMENT_API_KEY": ""}):
            response = self.unlock({"id": "master"})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(self.records, [])

    def test_unknown_id(self):
        response = self.unlock({"id": "missing-id"})
        self.assertEqual(response.status_code, 404)
        self.assertEqual(self.records, [])

    def test_invalid_custom_payload(self):
        for change in (
            {"title": "   "},
            {"reward": -1},
            {"reward": 100001},
            {"reward": "750"},
            {"rarity": "unknown"},
            {"unexpected": True},
        ):
            with self.subTest(change=change):
                response = self.unlock({
                    "id": "custom_test",
                    "achievement": {**CUSTOM, **change},
                })
                self.assertEqual(response.status_code, 422)
        self.assertEqual(self.records, [])

    def test_default_without_overlay_is_still_recorded(self):
        response = self.unlock({"id": "master"})
        self.assertEqual(response.status_code, 202)
        self.assertEqual(response.json(), {
            "status": "accepted",
            "id": "master",
            "overlays_notified": 0,
        })
        self.assertEqual(len(self.records), 1)
        self.assertEqual(self.records[0][0], "master")
        self.assertEqual(self.records[0][1]["reward"], 1000)

    def test_custom_payload(self):
        response = self.unlock({"id": "custom_test", "achievement": CUSTOM})
        self.assertEqual(response.status_code, 202)
        self.assertEqual(self.records, [("custom_test", CUSTOM)])

    def test_history_route_passes_filter_and_limit(self):
        response = self.client.get("/api/history?rarity=epic&limit=20")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.history_queries, [("epic", 20)])
        self.assertEqual(response.json()["items"], [])
        self.assertEqual(self.client.get("/api/history?rarity=unknown").status_code, 422)
        self.assertEqual(self.client.get("/api/history?limit=501").status_code, 422)

    def test_rest_broadcast_and_history_refresh(self):
        with self.socket("control") as control, self.socket("control") as other:
            with self.socket("overlay") as overlay, self.socket("overlay") as other_overlay:
                control.send_json({"type": "settings", "settings": SETTINGS})
                for connection in (overlay, other_overlay):
                    self.assertEqual(
                        connection.receive_json(),
                        {"type": "settings", "settings": SETTINGS},
                    )

                response = self.unlock({"id": "custom_test", "achievement": CUSTOM})
                self.assertEqual(response.status_code, 202)
                self.assertEqual(response.json()["overlays_notified"], 2)

                for connection in (overlay, other_overlay):
                    self.assertEqual(connection.receive_json(), {
                        "type": "unlock",
                        "id": "custom_test",
                        "achievement": CUSTOM,
                        "settings": SETTINGS,
                    })

                for connection in (control, other):
                    self.assertEqual(connection.receive_json(), {"type": "history_updated"})

        self.assertEqual(self.records, [("custom_test", CUSTOM)])

    def test_websocket_legacy_trigger(self):
        with self.socket("control") as control, self.socket("overlay") as overlay:
            control.send_json({
                "type": "unlock",
                "id": "first_commit",
                "settings": SETTINGS,
            })
            event = overlay.receive_json()
            self.assertEqual(event["type"], "unlock")
            self.assertEqual(event["id"], "first_commit")
            self.assertEqual(event["achievement"]["reward"], 50)
            self.assertEqual(event["settings"], SETTINGS)
            self.assertEqual(control.receive_json(), {"type": "history_updated"})
        self.assertEqual(len(self.records), 1)

    def test_storage_failure_does_not_emit_alert(self):
        with self.socket("control") as control, self.socket("overlay") as overlay:
            self.fail_storage = True
            response = self.unlock({"id": "master"})
            self.assertEqual(response.status_code, 503)
            self.assertEqual(self.records, [])

            # The next successful event must be the first notification read.
            self.fail_storage = False
            response = self.unlock({"id": "first_commit"})
            self.assertEqual(response.status_code, 202)
            self.assertEqual(overlay.receive_json()["id"], "first_commit")
            self.assertEqual(control.receive_json(), {"type": "history_updated"})
        self.assertEqual(len(self.records), 1)

    def test_websocket_storage_failure_notifies_controller(self):
        with self.socket("control") as control:
            self.fail_storage = True
            control.send_json({
                "type": "unlock",
                "id": "master",
                "settings": SETTINGS,
            })
            self.assertEqual(control.receive_json()["type"], "history_error")
        self.assertEqual(self.records, [])

    def test_overlay_reconnect_receives_settings_not_history(self):
        with self.socket("control") as control:
            with self.socket("overlay") as overlay:
                control.send_json({"type": "settings", "settings": SETTINGS})
                self.assertEqual(overlay.receive_json()["settings"], SETTINGS)

            response = self.unlock({"id": "master"})
            self.assertEqual(response.status_code, 202)
            self.assertEqual(response.json()["overlays_notified"], 0)
            self.assertEqual(control.receive_json()["type"], "history_updated")

            with self.socket("overlay") as overlay:
                self.assertEqual(overlay.receive_json(), {
                    "type": "settings",
                    "settings": SETTINGS,
                })
                response = self.unlock({"id": "creator"})
                self.assertEqual(response.status_code, 202)
                self.assertEqual(overlay.receive_json()["id"], "creator")
                self.assertEqual(control.receive_json()["type"], "history_updated")

        self.assertEqual([row[0] for row in self.records], ["master", "creator"])

    def test_rejects_invalid_websocket_origin_and_role(self):
        for url, headers in (
            ("/ws?role=control", {"origin": "http://outside.invalid"}),
            ("/ws?role=invalid", ORIGIN),
        ):
            with self.subTest(url=url):
                with self.assertRaises(WebSocketDisconnect):
                    with self.client.websocket_connect(url, headers=headers):
                        pass

    def test_openapi_advertises_api_key_schema(self):
        schema = self.client.get("/openapi.json").json()
        self.assertEqual(schema["paths"][API_URL]["post"]["security"], [
            {"AchievementApiKey": []},
        ])
        key_scheme = schema["components"]["securitySchemes"]["AchievementApiKey"]
        self.assertEqual(key_scheme["name"], "X-API-Key")
        self.assertEqual(key_scheme["in"], "header")


if __name__ == "__main__":
    unittest.main()
