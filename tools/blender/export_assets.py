"""Executa geradores Blender 5.2 em batch e regista o progresso no Dashboard Live."""
import os
from pathlib import Path
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "team"))
from log_event import record_event

BLENDER_EXE = Path(r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe")
PROFILE_DIR = ROOT / "tools" / "blender" / "profile"
TEMP_DIR = ROOT / "tools" / "blender" / "temp"
SCRIPT = ROOT / "tools" / "blender" / "build_slice0_models.py"


def main() -> int:
    if not BLENDER_EXE.exists():
        print(f"Blender 5.2 não encontrado em {BLENDER_EXE}", file=sys.stderr)
        return 1

    PROFILE_DIR.mkdir(parents=True, exist_ok=True)
    TEMP_DIR.mkdir(parents=True, exist_ok=True)

    env = os.environ.copy()
    env.update(
        BLENDER_USER_RESOURCES=str(PROFILE_DIR),
        TEMP=str(TEMP_DIR),
        TMP=str(TEMP_DIR),
        PYTHONDONTWRITEBYTECODE="1",
    )

    t0 = time.perf_counter()
    record_event(
        "codex",
        "working",
        "Exportação Blender 5.2 -> GLB (Slice 0)",
        subagent="Blender 5.2 Pipeline",
        role="Modelação & Exportação GLB",
    )

    proc = subprocess.run(
        [str(BLENDER_EXE), "-b", "--factory-startup", "--python-exit-code", "1", "--python", str(SCRIPT)],
        cwd=str(ROOT),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=180,
    )
    elapsed = int((time.perf_counter() - t0) * 1000)

    expected = [
        ROOT / "assets" / "models" / "heroes" / "veteran.glb",
        ROOT / "assets" / "models" / "weapons" / "heavy_mg.glb",
        ROOT / "assets" / "models" / "enemies" / "zombie_basic.glb",
    ]
    missing = [str(p.relative_to(ROOT)) for p in expected if not p.exists()]

    if proc.returncode != 0 or missing:
        detail = f"code={proc.returncode} missing={missing}\n{proc.stderr[-500:]}"
        record_event(
            "codex",
            "error",
            "Falha na exportação Blender 5.2 -> GLB",
            detail=detail,
            subagent="Blender 5.2 Pipeline",
            role="Modelação & Exportação GLB",
            duration_ms=elapsed,
        )
        print(detail, file=sys.stderr)
        return 1

    sizes = ", ".join(f"{p.name} ({p.stat().st_size // 1024} KB)" for p in expected)
    record_event(
        "codex",
        "done",
        "Modelos Slice 0 exportados em GLB para o Bevy",
        detail=sizes,
        subagent="Blender 5.2 Pipeline",
        role="Modelação & Exportação GLB",
        duration_ms=elapsed,
    )
    print(f"EXPORT_PASS: {sizes}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
