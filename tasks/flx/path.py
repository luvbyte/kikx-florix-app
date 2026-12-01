from os import environ
from pathlib import Path



STORAGE_PATH = Path(environ["KIKX_STORAGE_PATH"])
HOME_PATH = Path(environ["KIKX_HOME_PATH"])

APP_PATH = Path(environ["KIKX_APP_PATH"])
APP_DATA_PATH = Path(environ["KIKX_APP_DATA_PATH"])
APP_CACHE_PATH = Path(environ["KIKX_APP_CACHE_PATH"])


# Resolve kikx path
def resolve_kikx_path(path: str) -> Path:
  # Split protocol://path.
  if "://" in path:
    protocol, full_path = path.split("://", 1)
  else:
    protocol, full_path = "data", path

  path_maps = {
    "os": Path.home(),
    "osr": Path.cwd().anchor,

    "root": STORAGE_PATH,
    "home": HOME_PATH,

    "app": APP_PATH,
    "cache": APP_CACHE_PATH,
    "data": APP_DATA_PATH
  }

  base = path_maps[protocol]

  if base is None:
    raise Exception("Path is None")

  return joinpath(base, full_path)

# Resolve abs to kikxpath
def resolve_abs_path(path: str | Path) -> str:
  path = Path(path).resolve()
  path_maps = {
    "root": STORAGE_PATH,
    "home": HOME_PATH,
    "app": APP_PATH,
    "cache": APP_CACHE_PATH,
    "data": APP_DATA_PATH,
  }

  bases = sorted(
    ((protocol, Path(base).resolve()) for protocol, base in path_maps.items() if base),
    key=lambda item: len(item[1].parts),
    reverse=True,
  )

  for protocol, base in bases:
    try:
      relative = path.relative_to(base)
      return f"{protocol}://{relative.as_posix()}"
    except ValueError:
      continue

  raise ValueError(f"Path is outside all KIKX directories: {path}")

# Join path safely
def joinpath(base: str | Path, *parts) -> Path:
  base = Path(base).resolve()
  target = base.joinpath(*parts).resolve()

  if not target.is_relative_to(base):
    raise Exception("Path traversal detected")

  return target

# Ensure directory
def ensure_dir(path: str | Path) -> Path:
  path = Path(path)
  path.mkdir(parents=True, exist_ok=True)
  return path
