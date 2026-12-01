import flx.loading.hearts

import os
import sys
import json
import shutil
import hashlib
import subprocess

from pathlib import Path
from pydantic import BaseModel

from flx import panel, js
from flx.console import Console
from flx.ui import Div, Animate
from flx.lib.utils import clean
from flx.lib.process import PTYProcess



class Config(BaseModel):
  main: str
  name: str | None = None
  author: str | None = None
  description: str | None = None
  
  args: list[dict] | None = None
  events: bool = True
  libs: bool = False
  venv: bool = False
  requirements: str = "requirements.txt"


class SafeDict(dict):
  def __missing__(self, key: str) -> str:
    return "{" + key + "}"


class UIConsole(Console):
  def __init__(self, config):
    super().__init__()

    self.panel = Div().add_class("flex-1 flex flex-col overflow-y-auto")
    self.actions = Div(self.render_buttons(config.venv)).add_class("p-2 border-t border-blue-400/20 rounded bg-blue-400/20")

  def get_button(self, label, color, cmd, info="", class_list="") -> str:
    return f'<button onclick="sendInput(\'{cmd}\')" class="rounded-tl-none rounded-br-none flex flex-col items-center justify-center gap-1 bg-{color}-400/60 p-2 rounded active:bg-{color}-400/80 h-20 {class_list}"><h1>{label}</h1><p class="text-{color}-400">{info}</p></button>'

  def render_buttons(self, has_venv: bool) -> str:
    return f"""
      <div class="pt-2 grid grid-cols-2 gap-2">
        {self.get_button('Remove', 'blue', '__remove__', info='Remove venv') if has_venv else ''}
        {self.get_button('Exit', 'red', '__exit__', info='Exit script', class_list='col-span-2' if not has_venv else '')}
        {self.get_button('Start', 'green', '__start__', info='Start neko app', class_list="col-span-2")}
      <div/>
    """


class PgApp:
  def __init__(self, path: Path) -> None:
    self.path = path

    with open(self.path / "neko.json", "r") as file:
      self.config = Config(**json.load(file))

    self.console = UIConsole(self.config)
    self.venv_path = self.path / ".venv"

  @property
  def name(self) -> str:
    return self.config.name or self.path.name

  def setup_venv(self) -> Path:
    if not self.config.venv:
      return Path(sys.executable)

    if not self.venv_path.exists():
      with self.console.wg.loader("Creating virtual environment"):
        subprocess.run([sys.executable, "-m", "venv", str(self.venv_path)], check=True)

    return self.venv_path / "bin/python"

  def install_requirements(self, python: Path) -> None:
    requirements = self.path / self.config.requirements
  
    if not requirements.is_file():
      return

    custom = ["bleach", "packaging"]
    content = requirements.read_text().rstrip() + "\n" + "\n".join(custom) + "\n"
    digest = hashlib.sha256(content.encode()).hexdigest()
    stamp = self.venv_path / ".requirements_hash"

    if stamp.is_file() and stamp.read_text().strip() == digest:
      return

    temp = self.venv_path / ".requirements.txt"
    temp.write_text(content)

    with self.console.wg.loader("Installing requirements"):
      PTYProcess(
        [str(python), "-m", "pip", "install", "-r", str(temp)],
        cwd=self.path,
        callback=print,
        check=True,
      ).run()

    stamp.write_text(digest)
    temp.unlink(missing_ok=True)

  def remove_venv(self):
    if self.venv_path.exists() and self.venv_path.is_dir():
      with self.console.wg.loader("Removing venv"):
        shutil.rmtree(self.venv_path)
  
  def get_args(self) -> list[str]:
    if not self.config.args:
      return []
  
    from flx.console.page import FormPage

    page = FormPage(f"Neko {self.name} args")

    for arg in self.config.args:
      name = arg["name"]
      label = arg.get("label", name)
      info = arg.get("help")
      default = arg.get("default")
      required = arg.get("required", False)
  
      match arg.get("type", "text"):
        case "text" | "str":
          page.add_text(name, label, info=info, value=default, required=required)
        case "password":
          page.add_password(name, label, info=info, value=default, required=required)
        case "email":
          page.add_email(name, label, info=info, value=default, required=required)
        case "number" | "int" | "float":
          page.add_number(name, label, info=info, value=str(default) if default is not None else None, required=required)
        case "bool" | "boolean":
          page.add_checkbox(name, label, checked=bool(default))
        case "select":
          page.add_select(name, label, arg.get("options", {}), info=info, value=default, required=required)
        case "textarea":
          page.add_textarea(name, label, info=info, value=default, required=required)
        case "file" | "files" | "directory":
          page.add_path(name, label, type=arg["type"], info=info, value=default, required=required, title=arg.get("title"), accept=arg.get("accept", "*"))
        case _:
          page.add_text(name, label, info=info, value=default, required=required)
  
    values = page.display(self.console)

    if values is None:
      return []
  
    args = []
  
    for arg in self.config.args:
      name = arg["name"]
      value = values.get(name)
      flag = arg.get("flag", f"--{name.replace('_', '-')}")

      if isinstance(value, bool):
        if value:
          args.append(flag)
      elif value is not None and value != "" and value != []:
        if isinstance(value, list):
          for item in value:
            args.extend([flag, str(item)])
        else:
          args.extend([flag, str(value)])

    return args

  def run(self) -> None:
    python = self.setup_venv()
  
    if self.config.venv:
      self.install_requirements(python)

    env = os.environ.copy()

    if self.config.libs:
      env["PYTHONPATH"] = str(Path(sys.argv[0]).parent)

    # Setting config
    if not self.config.events:
      js.set_config("ignore-flx-events", True)

    cmd = [str(python), str(self.path / self.config.main), *self.get_args()]

    panel.clear(True)

    subprocess.run(cmd, cwd=self.path, env=env, check=True)


class App:
  def __init__(self, path: Path):
    self.pg = PgApp(path)

  @property
  def console(self) -> Console:
    return self.pg.console

  # ----------------------
  def render_info(self):
    config = self.pg.config
    requirements = self.pg.path / config.requirements
    packages = (
      requirements.read_text().splitlines()
      if config.venv and requirements.is_file()
      else []
    )
    packages = [clean(line.strip()) for line in packages if line.strip() and not line.lstrip().startswith("#")]
    
    package_list = "".join(
      f'<div class="rounded bg-blue-400/10 px-3 py-2 font-mono text-sm">{package}</div>'
      for package in packages
    ) or '<p class="text-sm opacity-60">No requirements found.</p>'

    self.console.panel.append(f"""
      <div class="p-4 space-y-3">
        <div>
          <h1 class="text-xl font-bold">{clean(self.pg.name)}</h1>
          <p class="text-sm opacity-70">{clean(config.description or "No description provided.")}</p>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div class="rounded bg-blue-400/10 p-3">
            <p class="text-xs opacity-60">Author</p>
            <p class="font-medium">{clean(config.author) or "Unknown"}</p>
          </div>

          <div class="rounded bg-blue-400/10 p-3">
            <p class="text-xs opacity-60">Virtual Environment</p>
            <p class="font-medium">{'Enabled' if config.venv else 'Disabled'}</p>
          </div>

          <div class="rounded bg-blue-400/10 p-3">
            <p class="text-xs opacity-60">Events</p>
            <p class="font-medium">{'Enabled' if config.events else 'Disabled'}</p>
          </div>

          <div class="rounded bg-blue-400/10 p-3">
            <p class="text-xs opacity-60">Include Libs</p>
            <p class="font-medium">{'Enabled' if config.libs else 'Disabled'}</p>
          </div>
        </div>

        <div class="rounded bg-blue-400/10 p-3 space-y-3">
          <div>
            <p class="text-xs opacity-60">Main Script</p>
            <p class="font-mono text-sm">{clean(config.main)}</p>
          </div>

          {f'''
            <div>
              <p class="text-xs opacity-60">{clean(config.requirements)} · {len(packages)} packages</p>
              <div class="mt-2 space-y-1">
                {package_list}</div>
            </div>
          ''' if config.venv else ''}
        </div>
      </div>
    """)

  def run(self):
    # Set name
    js.func("setSubTaskName", self.pg.name)

    self.console.append(Animate(Div(
      self.console.panel, self.console.actions
    ).add_class("flex-1 flex flex-col overflow-hidden")))

    self.render_info()

    cmd = input().strip()
    
    self.console.clear()

    if cmd == "__start__":
      self.pg.run()
    elif cmd == "__remove__":
      self.pg.remove_venv()
    elif cmd == "__exit__":
      return


def start(path, args) -> None:
  App(path.parent).run()
