"""Orquestrador multi-agente (Claude + Codex em Medium) com telemetria live para o Dashboard."""
import argparse
import concurrent.futures
import glob
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time

from log_event import record_event

ROOT = Path(__file__).resolve().parents[2]
CONFIG_FILE = ROOT / "tools" / "team" / "config.json"


def load_config() -> dict:
    return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))


def find_claude(cfg: dict) -> str:
    hint = cfg["agents"]["claude"].get("binary_hint", "")
    if hint and Path(hint).exists():
        return hint
    found = shutil.which("claude")
    if found:
        return found
    raise FileNotFoundError("claude.exe não encontrado no PATH nem em C:\\Users\\Rui\\.local\\bin\\claude.exe")


def find_codex(cfg: dict) -> str:
    found = shutil.which("codex")
    if found:
        return found
    pattern = os.path.expandvars(cfg["agents"]["codex"].get("binary_glob", ""))
    matches = sorted(glob.glob(pattern), reverse=True)
    if matches:
        return matches[0]
    raise FileNotFoundError(f"codex.exe não encontrado ({pattern})")


def build_prompt(agent: str, cfg: dict, task: str, mode: str) -> str:
    role = cfg["agents"][agent]["role"]
    write_rule = (
        "Modo de consulta apenas: não alteres ficheiros; devolve proposta técnica clara."
        if mode == "consult"
        else "Modo de desenvolvimento: aplica alterações apenas nos ficheiros da tua área em EQUIPA.md."
    )
    return (
        f"Projeto: Horde Breaker (Rust + Bevy, Opção 1: Isométrica 3D + Low-Poly Estilizado). "
        f"Raiz: {ROOT}. O teu papel: {role}. "
        f"Responde em português europeu (código em inglês). {write_rule} "
        f"Tarefa: {task}"
    )


def run_claude(cfg: dict, task: str, mode: str, timeout_s: int) -> str:
    binary = find_claude(cfg)
    effort = cfg["agents"]["claude"].get("effort", "medium")
    model_arg = cfg["agents"]["claude"].get("model_arg", "").strip()
    prompt = build_prompt("claude", cfg, task, mode)

    cmd = [
        binary,
        "-p",
        prompt,
        "--effort",
        effort,
        "--output-format",
        "stream-json",
        "--verbose",
    ]
    if model_arg:
        cmd.extend(["--model", model_arg])
    if mode == "consult":
        cmd.extend(["--permission-mode", "plan"])

    t0 = time.perf_counter()
    record_event("claude", "working", task, detail=f"Claude ({effort}) iniciado em modo {mode}.")

    proc = subprocess.Popen(
        cmd,
        cwd=str(ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )

    final_result = ""
    try:
        assert proc.stdout is not None
        for line in proc.stdout:
            line = line.strip()
            if not line:
                continue
            try:
                msg = json.loads(line)
            except json.JSONDecodeError:
                continue

            mtype = msg.get("type", "")
            # Detetar invocação de subagentes/ferramentas no stream do Claude
            if mtype == "assistant":
                for block in msg.get("message", {}).get("content", []):
                    if block.get("type") == "tool_use":
                        tool_name = block.get("name", "tool")
                        if tool_name in ("Task", "Agent", "Subagent"):
                            sub_desc = str(block.get("input", {}).get("description", "Subagente Claude"))
                            record_event(
                                "claude",
                                "working",
                                sub_desc,
                                subagent=sub_desc[:40],
                                subagent_id=block.get("id", ""),
                                role="Subagente Claude",
                            )
            elif mtype == "result":
                final_result = msg.get("result", "")

        _, stderr = proc.communicate(timeout=timeout_s)
    except subprocess.TimeoutExpired:
        proc.kill()
        record_event("claude", "error", task, detail=f"Timeout após {timeout_s}s.")
        raise RuntimeError(f"Claude excedeu timeout de {timeout_s}s")

    elapsed = int((time.perf_counter() - t0) * 1000)
    if proc.returncode != 0:
        err = (stderr or "erro desconhecido").strip()
        record_event("claude", "error", task, detail=err[:800], duration_ms=elapsed)
        raise RuntimeError(f"Claude saiu com código {proc.returncode}: {err[:300]}")

    record_event("claude", "done", task, detail=final_result[:1200], duration_ms=elapsed)
    return final_result


def run_codex(cfg: dict, task: str, mode: str, timeout_s: int) -> str:
    binary = find_codex(cfg)
    effort = cfg["agents"]["codex"].get("effort", "medium")
    model_arg = cfg["agents"]["codex"].get("model_arg", "").strip()
    prompt = build_prompt("codex", cfg, task, mode)

    cmd = [
        binary,
        "exec",
        "--json",
        "-c",
        f'model_reasoning_effort="{effort}"',
        "-C",
        str(ROOT),
    ]
    if model_arg:
        cmd.extend(["-m", model_arg])
    if mode == "consult":
        cmd.extend(["-s", "read-only"])
    cmd.append(prompt)

    t0 = time.perf_counter()
    record_event("codex", "working", task, detail=f"Codex ({effort}) iniciado em modo {mode}.")

    proc = subprocess.Popen(
        cmd,
        cwd=str(ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )

    chunks: list[str] = []
    try:
        assert proc.stdout is not None
        for line in proc.stdout:
            line = line.strip()
            if not line:
                continue
            try:
                msg = json.loads(line)
            except json.JSONDecodeError:
                chunks.append(line)
                continue

            item = msg.get("item", {})
            if item.get("type") == "agent_message" and item.get("text"):
                chunks.append(item["text"])
            elif msg.get("type") == "item.started" and item.get("type") == "collab_tool_call":
                sub_name = str(item.get("tool", "Subagente Codex"))
                record_event("codex", "working", sub_name, subagent=sub_name, role="Subagente Codex")

        _, stderr = proc.communicate(timeout=timeout_s)
    except subprocess.TimeoutExpired:
        proc.kill()
        record_event("codex", "error", task, detail=f"Timeout após {timeout_s}s.")
        raise RuntimeError(f"Codex excedeu timeout de {timeout_s}s")

    elapsed = int((time.perf_counter() - t0) * 1000)
    output = "\n".join(chunks).strip()
    if proc.returncode != 0:
        err = (stderr or output or "erro desconhecido").strip()
        record_event("codex", "error", task, detail=err[:800], duration_ms=elapsed)
        raise RuntimeError(f"Codex saiu com código {proc.returncode}: {err[:300]}")

    record_event("codex", "done", task, detail=output[:1200], duration_ms=elapsed)
    return output


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", choices=["claude", "codex", "ambos"])
    parser.add_argument("task", help="Descrição da tarefa a delegar")
    parser.add_argument("--mode", choices=["consult", "dev"], default="consult")
    parser.add_argument("--timeout", type=int, default=240)
    args = parser.parse_args()

    cfg = load_config()
    targets = ["claude", "codex"] if args.target == "ambos" else [args.target]
    failed = False

    with concurrent.futures.ThreadPoolExecutor(max_workers=len(targets)) as pool:
        futures = {}
        for agent in targets:
            fn = run_claude if agent == "claude" else run_codex
            futures[pool.submit(fn, cfg, args.task, args.mode, args.timeout)] = agent

        for fut in concurrent.futures.as_completed(futures):
            agent = futures[fut]
            print(f"\n================ {agent.upper()} ================")
            try:
                print(fut.result())
            except Exception as exc:
                print(f"[ERRO {agent}]: {exc}", file=sys.stderr)
                failed = True

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
