import os

import httpx
from dotenv import load_dotenv

load_dotenv()


def unlock_achievement(achievement_id: str):
    response = httpx.post(
        "http://127.0.0.1:8000/api/achievements/unlock",
        headers={
            "X-API-Key": os.environ["ACHIEVEMENT_API_KEY"]
        },
        json={
            "id": achievement_id
        },
        timeout=10
    )

    response.raise_for_status()

    print(response.json())


if __name__ == "__main__":
    unlock_achievement("master")