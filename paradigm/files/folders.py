"""Reading a synced OneDrive folder on this computer, and opening a file in it with the
program the computer uses for it. The folder on disk is the source of truth: Paradigm only
keeps the paths. Nothing here talks to the network.

Only paths inside a linked folder are ever listed or opened (inside() checks every one), only
folders inside a OneDrive root are linked or browsed (clean_folder), and programs and scripts
are never opened (openable)."""
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, Dict, Iterator, List, Optional

__all__ = ["BadFolder", "onedrive_roots", "clean_folder", "clean_file", "list_files", "list_folders", "list_entries",
           "parent_of", "inside", "within_roots", "openable", "open_file", "PROGRAM_SUFFIXES"]

# More than any project folder holds; past this a folder is read only this far.
MAX_FILES = 5000
MAX_FOLDERS = 3000
MAX_DEPTH = 8
MAX_PATH_LENGTH = 1000
# Office's lock files ("~$Report.docx") and the like are never real files.
_SKIP_PREFIXES = ("~$", ".")
_SKIP_NAMES = {"desktop.ini", "thumbs.db", ".ds_store"}
# Where Windows says OneDrive syncs to (the work one first).
_ROOT_VARIABLES = ("OneDriveCommercial", "OneDrive", "OneDriveConsumer")
# Where macOS's OneDrive app syncs to: ~/Library/CloudStorage/OneDrive-<account>.
_MAC_CLOUD_STORAGE = ("Library", "CloudStorage")
# Opening one of these runs it, rather than showing it (SEC-003). A file Paradigm lists may
# have come from anyone who shares the folder, so a click must never start a program.
PROGRAM_SUFFIXES = frozenset((
    ".exe", ".com", ".bat", ".cmd", ".ps1", ".vbs", ".vbe", ".js", ".jse", ".wsf", ".wsh", ".hta",
    ".msi", ".msp", ".scr", ".pif", ".cpl", ".lnk", ".url", ".reg", ".jar", ".app", ".command", ".sh"))
OUTSIDE_ONEDRIVE = "only folders inside OneDrive can be linked"


class BadFolder(ValueError):
    pass


NETWORK_PATH_MESSAGE = "network and device paths aren't allowed"


def _refuse_network_or_device(text: str) -> None:
    """UNC (\\\\host\\share, //host/share) and device paths (\\\\?\\, \\\\.\\, \\??\\) are refused by
    their spelling alone, before anything touches the disk: on Windows merely asking whether
    \\\\host\\share is a folder connects to that host and offers it this user's credentials."""
    slashed = text.replace("\\", "/")
    if slashed.startswith("//") or slashed.startswith("/??/"):
        raise BadFolder(NETWORK_PATH_MESSAGE)


def onedrive_roots(environ: Optional[Dict[str, str]] = None, home: Optional[Path] = None) -> List[Path]:
    """The OneDrive folders this computer syncs: the ones Windows names in the environment,
    else macOS's ~/Library/CloudStorage/OneDrive-*, else the home folder."""
    environ = os.environ if environ is None else environ
    found: List[Path] = []
    for name in _ROOT_VARIABLES:
        value = environ.get(name)
        if value and Path(value).is_dir() and Path(value) not in found:
            found.append(Path(value))
    return found or _mac_roots(Path.home() if home is None else home) or [Path.home() if home is None else home]


def _mac_roots(home: Path) -> List[Path]:
    storage = home.joinpath(*_MAC_CLOUD_STORAGE)
    try:
        return sorted((path for path in storage.glob("OneDrive-*") if path.is_dir()), key=lambda path: path.name.lower())
    except OSError:
        return []


def within_roots(path: Path, roots: List[Path]) -> bool:
    """Whether path (resolved) is one of the roots or inside one. Both sides are resolved, so
    a link inside OneDrive that points out of it is outside."""
    target = _resolved(path)
    for root in roots:
        base = _resolved(Path(root))
        if target == base or base in target.parents:
            return True
    return False


def clean_folder(raw: object, roots: Optional[List[Path]] = None) -> Path:
    """An existing folder inside one of the OneDrive roots (onedrive_roots() when not given),
    as an absolute path (SEC-004)."""
    if not isinstance(raw, str) or not raw.strip() or len(raw) > MAX_PATH_LENGTH:
        raise BadFolder("Give the folder's full path, like C:\\Users\\you\\OneDrive\\Projects\\Pilot")
    text = raw.strip().strip('"')
    _refuse_network_or_device(text)
    path = Path(os.path.expanduser(text))
    if not path.is_absolute():
        raise BadFolder("Give the folder's full path (it starts with a drive, like C:\\, or with /)")
    if not path.is_dir():
        raise BadFolder('"{}" is not a folder on this computer'.format(text))
    resolved = path.resolve()
    if not within_roots(resolved, onedrive_roots() if roots is None else roots):
        raise BadFolder(OUTSIDE_ONEDRIVE)
    return resolved


def clean_file(raw: object) -> Path:
    """An existing file on this computer, as an absolute path. A path with ".." in it is
    refused outright, so it cannot climb out of a folder and back into another."""
    if not isinstance(raw, str) or not raw.strip() or len(raw) > MAX_PATH_LENGTH:
        raise BadFolder("Give the file's full path")
    text = raw.strip().strip('"')
    _refuse_network_or_device(text)
    if ".." in text.replace("\\", "/").split("/"):
        raise BadFolder('A file\'s path may not hold ".."')
    path = Path(text)
    if not path.is_absolute():
        raise BadFolder("Give the file's full path (it starts with a drive, like C:\\, or with /)")
    if not path.is_file():
        raise BadFolder('"{}" is not a file on this computer'.format(text))
    return path.resolve()


def list_entries(folder: Path) -> Dict[str, List]:
    """One level of a folder, for the folder browser: {folders: [absolute paths], files:
    [{name, size, modified}]}, each sorted by name, up to MAX_FOLDERS and MAX_FILES."""
    folders: List[str] = []
    files: List[Dict] = []
    try:
        entries = sorted(os.scandir(folder), key=lambda entry: entry.name.lower())
    except OSError:
        entries = []
    for entry in entries:
        if not _wanted(entry.name):
            continue
        try:
            if entry.is_dir(follow_symlinks=False):
                if len(folders) < MAX_FOLDERS:
                    folders.append(str(Path(entry.path)))
            elif entry.is_file(follow_symlinks=False) and len(files) < MAX_FILES:
                files.append(_file_entry(Path(entry.path), entry.stat()))
        except OSError:
            continue
    return {"folders": folders, "files": files}


def parent_of(folder: Path, roots: List[Path]) -> Optional[Path]:
    """The folder above, or None at one of the roots (or at the top of a drive)."""
    if any(folder == _resolved(root) for root in roots) or folder.parent == folder:
        return None
    return folder.parent


def _resolved(path: Path) -> Path:
    try:
        return path.resolve()
    except OSError:
        return path


def _file_entry(path: Path, stat: os.stat_result) -> Dict:
    return {"name": path.name, "size": stat.st_size,
            "modified": datetime.fromtimestamp(stat.st_mtime, timezone.utc).isoformat(timespec="seconds")}


def _wanted(name: str) -> bool:
    return not name.startswith(_SKIP_PREFIXES) and name.lower() not in _SKIP_NAMES


def list_files(folder: Path) -> List[Dict]:
    """[{rel_path, name, size, modified}] of the files under folder, up to MAX_FILES."""
    found: List[Dict] = []
    for path in _walk(folder, files=True):
        try:
            stat = path.stat()
        except OSError:
            continue
        found.append({"rel_path": path.relative_to(folder).as_posix(), "name": path.name, "size": stat.st_size,
                      "modified": datetime.fromtimestamp(stat.st_mtime, timezone.utc).isoformat(timespec="seconds")})
        if len(found) >= MAX_FILES:
            break
    found.sort(key=lambda entry: entry["rel_path"].lower())
    return found


def list_folders(root: Path) -> List[str]:
    """The folders under root (root first), as absolute paths, up to MAX_FOLDERS."""
    found = [str(root)]
    for path in _walk(root, files=False):
        found.append(str(path))
        if len(found) >= MAX_FOLDERS:
            break
    return found


def _walk(folder: Path, files: bool, depth: int = 0) -> Iterator[Path]:
    if depth > MAX_DEPTH:
        return
    try:
        entries = sorted(os.scandir(folder), key=lambda entry: entry.name.lower())
    except OSError:
        return
    for entry in entries:
        if not _wanted(entry.name):
            continue
        try:
            is_dir = entry.is_dir(follow_symlinks=False)
        except OSError:
            continue
        if is_dir:
            if not files:
                yield Path(entry.path)
            yield from _walk(Path(entry.path), files, depth + 1)
        elif files:
            yield Path(entry.path)


def inside(folder: Path, rel_path: str) -> Path:
    """The file at rel_path in folder; BadFolder when the path would leave the folder."""
    target = (folder / rel_path).resolve()
    base = folder.resolve()
    if target != base and base not in target.parents:
        raise BadFolder("That file is outside its folder")
    return target


def openable(path: Path) -> Path:
    """path, or BadFolder when it is a program or script: by its own name, and by what it
    links to. Windows ignores trailing dots and spaces, so "setup.exe. " is a .exe."""
    for name in (path.name, _resolved(path).name):
        if _suffix(name) in PROGRAM_SUFFIXES:
            raise BadFolder('"{}" is a program or script: Paradigm won\'t open it'.format(path.name))
    return path


def _suffix(name: str) -> str:
    return os.path.splitext(name.rstrip(". "))[1].lower()


def open_file(path: Path, platform: str = sys.platform,
              runner: Callable[[List[str]], object] = lambda args: subprocess.Popen(args)) -> None:  # noqa: S603
    """Opens a file with the program this computer uses for it (Excel for .xlsx...); never
    a program or script itself."""
    if not path.is_file():
        raise BadFolder('"{}" is not in its folder any more'.format(path.name))
    openable(path)
    if platform == "win32":
        os.startfile(str(path))  # type: ignore[attr-defined]  # Windows only
    elif platform == "darwin":
        runner(["open", str(path)])
    else:
        runner(["xdg-open", str(path)])
