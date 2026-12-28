"""CLI leve para o Orquestrador/agentes gerirem o Quadro Kanban Live do Dashboard."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
import uuid

ROOT = Path(__file__).resolve().parents[2]
KANBAN_FILE = ROOT / "tools" / "dashboard" / "data" / "kanban.json"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def load_kanban() -> dict:
    KANBAN_FILE.parent.mkdir(parents=True, exist_ok=True)
    if KANBAN_FILE.exists():
        return json.loads(KANBAN_FILE.read_text(encoding="utf-8"))
    return {"updated_at": now_iso(), "tasks": []}


def save_kanban(data: dict) -> None:
    data["updated_at"] = now_iso()
    tmp = KANBAN_FILE.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(KANBAN_FILE)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_add = sub.add_parser("add")
    p_add.add_argument("--title", required=True)
    p_add.add_argument("--owner", default="gemini", choices=["gemini", "claude", "codex"])
    p_add.add_argument("--col", default="todo", choices=["todo", "in_progress", "review", "done"])
    p_add.add_argument("--tag", default="Slice 0")

    p_move = sub.add_parser("move")
    p_move.add_argument("--id", required=True)
    p_move.add_argument("--col", required=True, choices=["todo", "in_progress", "review", "done"])

    args = parser.parse_args()
    data = load_kanban()

    if args.cmd == "add":
        item = {
            "id": uuid.uuid4().hex[:6],
            "title": args.title,
            "owner": args.owner,
            "column": args.col,
            "tag": args.tag,
            "updated_at": now_iso(),
        }
        data["tasks"].append(item)
        save_kanban(data)
        print(json.dumps(item, ensure_ascii=False))
    elif args.cmd == "move":
        for t in data["tasks"]:
            if t["id"] == args.id:
                t["column"] = args.col
                t["updated_at"] = now_iso()
                save_kanban(data)
                print(json.dumps(t, ensure_ascii=False))
                return 0
        print(f"Tarefa {args.id} não encontrada", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
