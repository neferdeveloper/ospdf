"""Archive tracked source plus generated notices, not the local build workspace."""

import hashlib
import json
from pathlib import Path
import subprocess
import zipfile

from prepare_licenses import is_notice


EXCLUDED_DIRS = {
    "node_modules", "dist", "build", "storage", "runtime", "__pycache__",
    "test-artifacts", "tessdata", "release",
}
EXCLUDED_EXTENSIONS = {".log", ".db", ".db-journal", ".pyc", ".tsbuildinfo", ".sqlite", ".sqlite3"}


def archive_inputs(root: Path) -> list[Path]:
    try:
        result = subprocess.run(
            ["git", "ls-files", "-z", "--cached"], cwd=root, check=True,
            capture_output=True,
        )
    except (OSError, subprocess.CalledProcessError) as error:
        raise SystemExit("Kaynak arşivi için Git çalışma kopyası gerekir.") from error

    tracked = {
        root / Path(name)
        for name in result.stdout.decode("utf-8").split("\0")
        if name
    }
    generated_dir = root / "desktop/licenses"
    if generated_dir.is_dir() and not generated_dir.is_symlink():
        tracked.update(path for path in generated_dir.rglob("*") if is_notice(path.name))

    inputs = []
    for source in tracked:
        relative = source.relative_to(root)
        parts = tuple(part.casefold() for part in relative.parts)
        if set(parts) & EXCLUDED_DIRS or source.suffix.casefold() in EXCLUDED_EXTENSIONS:
            continue
        if any(part.startswith(".env") for part in parts) and relative.as_posix() != ".env.example":
            continue
        if source.is_symlink() or not source.resolve().is_relative_to(root) or not source.is_file():
            continue
        inputs.append(source)
    return sorted(inputs)


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    manifest = json.loads((root / "package.json").read_text(encoding="utf-8"))
    release = root / "release"
    inputs = archive_inputs(root)
    release.mkdir(exist_ok=True)
    dest = release / f"OSPDF-Source-{manifest['version']}.zip"
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as archive:
        for source in inputs:
            archive.write(source, source.relative_to(root).as_posix())
    print(dest)

    lines = []
    for source in sorted(release.iterdir()):
        if source.is_file() and not source.is_symlink() and source.suffix in (".exe", ".zip", ".gz"):
            with source.open("rb") as content:
                digest = hashlib.file_digest(content, "sha256").hexdigest()
            lines.append(f"{digest}  {source.name}")
    (release / "SHA256SUMS.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
