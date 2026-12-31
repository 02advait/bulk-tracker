from __future__ import annotations

import datetime as dt
import json
from pathlib import Path
from typing import Any

DEFAULT_PATH = Path("skincare_state_v1_6.json")


def is_scheduled_today(schedule: str, today: dt.date | None = None) -> bool:
    if schedule == "daily":
        return True
    if schedule == "MWFSun":
        d = today or dt.date.today()
        return d.weekday() in (0, 2, 4, 6)  # Mon, Wed, Fri, Sun
    return False


def load_routine(config_path: Path, state_path: Path = DEFAULT_PATH) -> dict[str, Any]:
    data = json.loads(config_path.read_text(encoding="utf-8"))
    if state_path.exists():
        saved = json.loads(state_path.read_text(encoding="utf-8"))
        done_map = {item["id"]: bool(item.get("done_today", False)) for item in saved.get("items", [])}
        for item in data.get("items", []):
            if item["id"] in done_map:
                item["done_today"] = done_map[item["id"]]
    return data


def save_state(data: dict[str, Any], state_path: Path = DEFAULT_PATH) -> None:
    state_path.write_text(json.dumps(data, indent=2), encoding="utf-8")


def toggle_step(data: dict[str, Any], step_id: str) -> None:
    for item in data.get("items", []):
        if item["id"] == step_id:
            item["done_today"] = not bool(item.get("done_today", False))
            break


def reset_day(data: dict[str, Any]) -> None:
    for item in data.get("items", []):
        item["done_today"] = False


def print_today(data: dict[str, Any], today: dt.date | None = None) -> None:
    d = today or dt.date.today()
    for slot in ("AM", "MIDDAY", "PM"):
        steps = [
            s for s in data.get("items", [])
            if s["slot"] == slot and is_scheduled_today(s["schedule"], d)
        ]
        steps.sort(key=lambda s: s["order"])
        print(f"=== {slot} ===")
        for s in steps:
            mark = "x" if s.get("done_today") else " "
            print(f"[{mark}] {s['id']}: {s['product_name']}")
            print(f"    How to use: {s['how_to_use']}")


if __name__ == "__main__":
    routine = load_routine(Path("skincare_routine_v1_6.json"))
    print_today(routine)
