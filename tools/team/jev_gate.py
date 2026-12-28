"""Validador local do Obsidian Brain + integração com o JEV Typesafe (jev_verify)."""
import argparse
from datetime import date
import json
from pathlib import Path
import re
import subprocess
import sys

from log_event import record_event

ROOT = Path(__file__).resolve().parents[2]
VAULT = ROOT / "vault"
JEV_DIR = VAULT / "99 Ferramentas" / "JEV"
CONFIG_FILE = ROOT / "tools" / "team" / "config.json"


def without_code(text: str) -> str:
    text = re.sub(r"(?ms)^(`{3,}|~{3,}).*?^\1[^\n]*$", "", text)
    return re.sub(r"`[^`\n]+`", "", text)


def validate_vault_local() -> dict:
    paths = {p.relative_to(VAULT).as_posix(): p for p in VAULT.rglob("*") if p.is_file()}
    stems = {}
    for rel in paths:
        if rel.endswith(".md"):
            stems[rel.removesuffix(".md").casefold()] = rel
            stems[Path(rel).stem.casefold()] = rel

    errors = []
    links = 0
    md_count = 0
    for rel, path in paths.items():
        if path.suffix != ".md":
            continue
        md_count += 1
        body = without_code(path.read_text(encoding="utf-8-sig"))
        for spec in re.findall(r"\[\[([^\]\n]+)\]\]", body):
            target = spec.replace(r"\|", "|").split("|", 1)[0].split("#", 1)[0].strip()
            if not target:
                continue
            links += 1
            key = target.removesuffix(".md").casefold()
            if key not in stems:
                errors.append(f"{rel}: wikilink quebrado -> [[{target}]]")

    return {
        "passed": len(errors) == 0,
        "date": date.today().isoformat(),
        "markdown_notes": md_count,
        "wiki_links_checked": links,
        "errors": errors,
    }


def build_sanitized_bundle(scope: str, claims: list[str], evidence: list[dict]) -> dict:
    return {
        "date": date.today().isoformat(),
        "provider": "typesafe",
        "tool": "jev_verify",
        "scope": scope,
        "request": {
            "claims": claims,
            "evidence": evidence,
        },
        "result": None,
    }


def next_jev_filename(slug: str) -> Path:
    JEV_DIR.mkdir(parents=True, exist_ok=True)
    existing = sorted(JEV_DIR.glob("[0-9][0-9]_*.json"))
    num = len(existing) + 1
    safe_slug = re.sub(r"[^a-z0-9_]+", "_", slug.lower()).strip("_") or "verificacao"
    return JEV_DIR / f"{num:02d}_{safe_slug}.json"


def run_via_claude_mcp(bundle_path: Path, timeout_s: int = 180) -> dict:
    cfg = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
    claude_bin = cfg["agents"]["claude"].get("binary_hint", "claude")
    effort = cfg["agents"]["claude"].get("effort", "medium")
    bundle = json.loads(bundle_path.read_text(encoding="utf-8"))

    prompt = (
        "Usa a ferramenta MCP `jev_verify` (JEV Typesafe) com exatamente os `claims` e `evidence` "
        "abaixo, sem enviar ficheiros privados ou código adicional. Devolve APENAS o JSON integral "
        "devolvido pelo `jev_verify`.\n\n"
        + json.dumps(bundle["request"], ensure_ascii=False, indent=2)
    )

    record_event(
        "claude",
        "working",
        f"JEV Typesafe Gate: {bundle['scope']}",
        subagent="JEV Typesafe",
        role="Verificador de Evidência (jev_verify)",
    )
    proc = subprocess.run(
        [claude_bin, "-p", prompt, "--effort", effort, "--output-format", "json"],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout_s,
    )
    if proc.returncode != 0:
        err = (proc.stderr or proc.stdout or "erro desconhecido").strip()
        record_event(
            "claude",
            "error",
            f"JEV Typesafe Gate falhou: {bundle['scope']}",
            detail=err[:600],
            subagent="JEV Typesafe",
            role="Verificador de Evidência (jev_verify)",
        )
        raise RuntimeError(err[:300])

    raw = json.loads(proc.stdout)
    bundle["result"] = raw.get("result", raw)
    bundle_path.write_text(json.dumps(bundle, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    record_event(
        "claude",
        "done",
        f"JEV Typesafe concluído: {bundle['scope']}",
        detail=f"Relatório guardado em {bundle_path.relative_to(ROOT).as_posix()}",
        subagent="JEV Typesafe",
        role="Verificador de Evidência (jev_verify)",
    )
    return bundle


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--slug", default="auditoria_vault", help="Nome curto do relatório JEV")
    parser.add_argument("--run-mcp", action="store_true", help="Invoca jev_verify via Claude MCP")
    args = parser.parse_args()

    local_report = validate_vault_local()
    JEV_DIR.mkdir(parents=True, exist_ok=True)
    (VAULT / "99 Ferramentas" / "validation_report.json").write_text(
        json.dumps(local_report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    claims = [
        "The Obsidian Brain vault passed local wikilink validation with zero unresolved links.",
        "The multi-agent setup configures Gemini, Claude, and Codex at Medium effort with live dashboard telemetry.",
        "Local validation checks vault links only and does not claim Rust compilation or runtime gameplay verification.",
    ]
    evidence = [
        {
            "id": "local-vault-audit",
            "text": (
                f"Local validator ran on {local_report['date']}: {local_report['markdown_notes']} Markdown notes, "
                f"{local_report['wiki_links_checked']} wikilinks checked, {len(local_report['errors'])} errors. "
                "Rust compiler not yet installed; cargo build/test not executed."
            ),
        },
        {
            "id": "team-config",
            "text": (
                "tools/team/config.json sets effort=medium for gemini, claude, and codex. "
                "tools/dashboard/server.js serves live SSE telemetry from tools/dashboard/data/events.jsonl."
            ),
        },
    ]

    out_file = next_jev_filename(args.slug)
    bundle = build_sanitized_bundle(
        scope="Sanitized vault & team-setup claim verification (no private source or credentials).",
        claims=claims,
        evidence=evidence,
    )
    out_file.write_text(json.dumps(bundle, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if args.run_mcp:
        run_via_claude_mcp(out_file)
    else:
        record_event(
            "gemini",
            "done",
            f"Bundle JEV Typesafe preparado ({out_file.name})",
            detail=f"Vault: {local_report['markdown_notes']} notas, {local_report['wiki_links_checked']} wikilinks, {len(local_report['errors'])} erros.",
            subagent="JEV Typesafe",
            role="Verificador de Evidência (jev_verify)",
        )

    print(json.dumps({"local_validation": local_report, "jev_bundle": str(out_file)}, ensure_ascii=False, indent=2))
    return 0 if local_report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
