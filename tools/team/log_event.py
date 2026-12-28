"""Registo de eventos em tempo real para o Dashboard Web (agentes e subagentes)."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
import uuid

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "tools" / "dashboard" / "data"
EVENTS_FILE = DATA_DIR / "events.jsonl"
STATE_FILE = DATA_DIR / "state.json"
CONFIG_FILE = ROOT / "tools" / "team" / "config.json"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _load_config() -> dict:
    if CONFIG_FILE.exists():
        return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
    return {"agents": {}}


def _default_state() -> dict:
    cfg = _load_config()
    agents = {}
    for key, info in cfg.get("agents", {}).items():
        agents[key] = {
            "id": key,
            "name": info.get("display_name", key),
            "model": info.get("model_label", "Último · Medium"),
            "effort": info.get("effort", "medium"),
            "role": info.get("role", ""),
            "status": "idle",
            "current_task": "A aguardar tarefa",
            "updated_at": _now_iso(),
            "tasks_completed": 0,
            "last_output": "",
        }
    return {
        "project": cfg.get("project", "Horde Breaker (Rust + Bevy)"),
        "updated_at": _now_iso(),
        "agents": agents,
        "subagents": {},
    }


def load_state() -> dict:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if STATE_FILE.exists():
        try:
            return json.loads(STATE_FILE.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            pass
    state = _default_state()
    save_state(state)
    return state


def save_state(state: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    state["updated_at"] = _now_iso()
    tmp = STATE_FILE.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(STATE_FILE)


def record_event(
    agent: str,
    status: str,
    task: str,
    detail: str = "",
    subagent: str = "",
    subagent_id: str = "",
    role: str = "",
    duration_ms: int | None = None,
) -> dict:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    ts = _now_iso()
    ev = {
        "id": uuid.uuid4().hex[:10],
        "timestamp": ts,
        "agent": agent,
        "subagent": subagent or None,
        "subagent_id": subagent_id or None,
        "role": role or None,
        "status": status,
        "task": task,
        "detail": detail,
        "duration_ms": duration_ms,
    }
    with EVENTS_FILE.open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(ev, ensure_ascii=False) + "\n")

    state = load_state()
    if subagent:
        sid = subagent_id or f"{agent}:{subagent.lower().replace(' ', '_')}"
        prev = state.setdefault("subagents", {}).get(sid, {})
        state["subagents"][sid] = {
            "id": sid,
            "parent": agent,
            "name": subagent,
            "role": role or prev.get("role", "Subagente"),
            "status": status,
            "task": task,
            "detail": detail or prev.get("detail", ""),
            "started_at": prev.get("started_at", ts),
            "updated_at": ts,
            "duration_ms": duration_ms,
        }
    else:
        entry = state.setdefault("agents", {}).setdefault(
            agent,
            {
                "id": agent,
                "name": agent.capitalize(),
                "model": "Último · Medium",
                "effort": "medium",
                "role": role,
                "status": "idle",
                "current_task": "",
                "updated_at": ts,
                "tasks_completed": 0,
                "last_output": "",
            },
        )
        entry["status"] = status
        entry["current_task"] = task
        entry["updated_at"] = ts
        if detail:
            entry["last_output"] = detail[:1200]
        if status == "done":
            entry["tasks_completed"] = int(entry.get("tasks_completed", 0)) + 1

    save_state(state)
    return ev


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--agent", required=True, choices=["gemini", "claude", "codex"])
    parser.add_argument("--status", required=True, choices=["idle", "working", "done", "error"])
    parser.add_argument("--task", required=True)
    parser.add_argument("--detail", default="")
    parser.add_argument("--subagent", default="")
    parser.add_argument("--subagent-id", default="")
    parser.add_argument("--role", default="")
    parser.add_argument("--duration-ms", type=int, default=None)
    args = parser.parse_args()
    ev = record_event(
        agent=args.agent,
        status=args.status,
        task=args.task,
        detail=args.detail,
        subagent=args.subagent,
        subagent_id=args.subagent_id,
        role=args.role,
        duration_ms=args.duration_ms,
    )
    print(json.dumps(ev, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
