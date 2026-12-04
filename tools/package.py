"""Build the unpacked installation directory from explicitly reviewed files."""
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory
import sys

SOURCE = Path(__file__).resolve().parents[1] / "extension"
FILES = (
    "manifest.json", "LICENSE",
    "icons/icon16.png", "icons/icon32.png", "icons/icon48.png", "icons/icon128.png",
    "icons/icon1024-transparent.png",
    "popup/popup.html", "popup/popup.css",
    "preview/index.html", "preview/guided.css", "preview/filters.js", "preview/evidence.js",
    "preview/simulation.js", "preview/guided.js", "preview/preview.js",
)


def build(destination):
    entries = list(SOURCE.rglob("*"))
    if any(entry.is_symlink() for entry in entries):
        raise ValueError("Package source contains a symbolic link.")
    if {entry.relative_to(SOURCE).as_posix() for entry in entries if entry.is_file()} != set(FILES):
        raise ValueError("Package source differs from the reviewed file list.")
    if destination.resolve().is_relative_to(SOURCE):
        raise ValueError("Choose a directory outside the package source.")
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists() or destination.is_symlink():
        raise FileExistsError(destination)
    with TemporaryDirectory(dir=destination.parent) as staging:
        ready = Path(staging) / "package"
        for name in FILES:
            path = ready / name
            path.parent.mkdir(parents=True, exist_ok=True)
            copyfile(SOURCE / name, path)
        ready.rename(destination)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python tools/package.py NEW_DIRECTORY")
    build(Path(sys.argv[1]))
