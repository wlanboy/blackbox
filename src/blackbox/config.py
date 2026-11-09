"""Lesen und Schreiben der Blackbox- und Prometheus-Konfiguration."""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

NAME_RE = re.compile(r"^[A-Za-z0-9_-]+$")
DURATION_RE = re.compile(r"^(\d+(ms|s|m|h|d|w|y))+$")
PROBERS = {"http", "tcp", "icmp", "dns", "grpc"}
TARGETS_DIR = "targets"


@dataclass(frozen=True)
class Settings:
    config_dir: Path
    blackbox_config: Path
    scrape_config: Path
    blackbox_url: str
    blackbox_user: str | None
    blackbox_password: str | None
    prometheus_url: str
    ui_host: str
    ui_port: int
    ui_user: str
    ui_password: str | None

    @classmethod
    def from_env(cls) -> Settings:
        config_dir = Path(os.environ.get("CONFIG_DIR", Path.cwd())).resolve()
        return cls(
            config_dir=config_dir,
            blackbox_config=config_dir
            / os.environ.get("BLACKBOX_CONFIG", "blackbox.yml"),
            scrape_config=config_dir
            / os.environ.get("SCRAPE_CONFIG", "scrapeconfigs/blackbox.yml"),
            blackbox_url=os.environ.get("BLACKBOX_URL", "http://localhost:9115").rstrip(
                "/"
            ),
            blackbox_user=os.environ.get("BLACKBOX_USER") or None,
            blackbox_password=os.environ.get("BLACKBOX_PASSWORD") or None,
            prometheus_url=os.environ.get(
                "PROMETHEUS_URL", "http://localhost:9090"
            ).rstrip("/"),
            ui_host=os.environ.get("UI_HOST", "127.0.0.1"),
            ui_port=int(os.environ.get("UI_PORT", "9116")),
            ui_user=os.environ.get("UI_USER", "admin"),
            ui_password=os.environ.get("UI_PASSWORD") or None,
        )


class ConfigError(ValueError):
    pass


# --------------------------------------------------------------------------- YAML


class _Dumper(yaml.SafeDumper):
    pass


def _str_representer(dumper: yaml.SafeDumper, data: str) -> yaml.ScalarNode:
    style = "|" if "\n" in data else None
    return dumper.represent_scalar("tag:yaml.org,2002:str", data, style=style)


_Dumper.add_representer(str, _str_representer)


def dump_yaml(data: Any) -> str:
    return yaml.dump(
        data,
        Dumper=_Dumper,
        sort_keys=False,
        default_flow_style=False,
        allow_unicode=True,
        width=1000,
    )


def load_yaml(text: str) -> Any:
    try:
        return yaml.safe_load(text)
    except yaml.YAMLError as exc:
        raise ConfigError(f"Ungültiges YAML: {exc}") from exc


def read_file(path: Path) -> str | None:
    try:
        return path.read_text(encoding="utf-8")
    except FileNotFoundError:
        return None


def write_in_place(path: Path, text: str) -> None:
    """Schreibt ohne rename: Docker-Bind-Mounts einzelner Dateien hängen am Inode."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        fh.write(text)


# ------------------------------------------------------------------------ Module


def load_modules(settings: Settings) -> dict[str, Any]:
    text = read_file(settings.blackbox_config)
    if not text:
        return {}
    data = load_yaml(text) or {}
    modules = data.get("modules") or {}
    if not isinstance(modules, dict):
        raise ConfigError("blackbox.yml: 'modules' ist kein Mapping")
    return modules


def validate_modules(modules: dict[str, Any]) -> None:
    for name, mod in modules.items():
        if not NAME_RE.match(name):
            raise ConfigError(f"Modulname '{name}' ungültig (erlaubt: A-Z a-z 0-9 _ -)")
        if not isinstance(mod, dict):
            raise ConfigError(f"Modul '{name}' ist kein Mapping")
        prober = mod.get("prober")
        if prober not in PROBERS:
            raise ConfigError(
                f"Modul '{name}': prober muss einer von {sorted(PROBERS)} sein"
            )
        timeout = mod.get("timeout")
        if timeout is not None and not DURATION_RE.match(str(timeout)):
            raise ConfigError(
                f"Modul '{name}': timeout '{timeout}' ist keine gültige Dauer (z. B. 5s)"
            )


def render_modules(modules: dict[str, Any]) -> str:
    return dump_yaml({"modules": modules})


# -------------------------------------------------------------------- Scrape-Jobs


def _probe_jobs(data: Any) -> list[dict[str, Any]]:
    if not isinstance(data, dict):
        return []
    return [
        j
        for j in data.get("scrape_configs") or []
        if isinstance(j, dict) and j.get("metrics_path") == "/probe"
    ]


def _read_file_sd(base: Path, job: dict[str, Any]) -> list[dict[str, Any]]:
    groups: list[dict[str, Any]] = list(job.get("static_configs") or [])
    for sd in job.get("file_sd_configs") or []:
        for pattern in sd.get("files") or []:
            for path in sorted(base.glob(pattern)):
                loaded = load_yaml(path.read_text(encoding="utf-8")) or []
                if isinstance(loaded, list):
                    groups.extend(g for g in loaded if isinstance(g, dict))
    return groups


def load_jobs(settings: Settings) -> dict[str, Any]:
    """Liest die Probe-Jobs und leitet die globalen Einstellungen daraus ab."""
    text = read_file(settings.scrape_config)
    data = load_yaml(text) if text else {}
    base = settings.scrape_config.parent
    jobs: list[dict[str, Any]] = []
    blackbox_address = "localhost:9115"
    basic_auth: dict[str, str] = {}

    for raw in _probe_jobs(data):
        module = ((raw.get("params") or {}).get("module") or [""])[0]
        const_labels: dict[str, str] = {}
        for rc in raw.get("relabel_configs") or []:
            target = rc.get("target_label")
            if target == "__address__" and "replacement" in rc:
                blackbox_address = str(rc["replacement"])
            elif (
                target
                and not target.startswith("__")
                and target != "instance"
                and "replacement" in rc
            ):
                const_labels[target] = str(rc["replacement"])
        if isinstance(raw.get("basic_auth"), dict):
            basic_auth = {
                k: str(v)
                for k, v in raw["basic_auth"].items()
                if k in ("username", "password")
            }

        targets = []
        for group in _read_file_sd(base, raw):
            labels = {k: str(v) for k, v in (group.get("labels") or {}).items()}
            for t in group.get("targets") or []:
                targets.append({"target": str(t), "labels": labels})

        jobs.append(
            {
                "name": raw.get("job_name", ""),
                "module": module,
                "scrape_interval": raw.get("scrape_interval", ""),
                "scrape_timeout": raw.get("scrape_timeout", ""),
                "labels": const_labels,
                "targets": targets,
            }
        )

    return {
        "settings": {"blackbox_address": blackbox_address, **basic_auth},
        "jobs": jobs,
    }


def validate_jobs(payload: dict[str, Any], modules: dict[str, Any]) -> None:
    seen: set[str] = set()
    for job in payload.get("jobs", []):
        name = job.get("name", "")
        if not NAME_RE.match(name):
            raise ConfigError(f"Jobname '{name}' ungültig (erlaubt: A-Z a-z 0-9 _ -)")
        if name in seen:
            raise ConfigError(f"Jobname '{name}' doppelt")
        seen.add(name)
        if job.get("module") not in modules:
            raise ConfigError(
                f"Job '{name}': Modul '{job.get('module')}' existiert nicht in blackbox.yml"
            )
        for key in ("scrape_interval", "scrape_timeout"):
            val = job.get(key)
            if val and not DURATION_RE.match(str(val)):
                raise ConfigError(
                    f"Job '{name}': {key} '{val}' ist keine gültige Dauer"
                )
        for t in job.get("targets", []):
            if not str(t.get("target", "")).strip():
                raise ConfigError(f"Job '{name}': leeres Target")
    if not str(payload.get("settings", {}).get("blackbox_address", "")).strip():
        raise ConfigError("Blackbox-Adresse fehlt")


def render_jobs(payload: dict[str, Any]) -> tuple[str, dict[str, str]]:
    """Liefert den Scrape-Config-Text und die Target-Dateien (relativer Pfad -> Inhalt)."""
    settings = payload.get("settings", {})
    configs = []
    target_files: dict[str, str] = {}

    for job in payload.get("jobs", []):
        name = job["name"]
        rel = f"{TARGETS_DIR}/{name}.yml"
        cfg: dict[str, Any] = {"job_name": name}
        if job.get("scrape_interval"):
            cfg["scrape_interval"] = job["scrape_interval"]
        if job.get("scrape_timeout"):
            cfg["scrape_timeout"] = job["scrape_timeout"]
        cfg["metrics_path"] = "/probe"
        cfg["params"] = {"module": [job["module"]]}
        if settings.get("username"):
            cfg["basic_auth"] = {
                "username": settings["username"],
                "password": settings.get("password", ""),
            }
        cfg["file_sd_configs"] = [{"files": [rel]}]
        relabel = [
            {"source_labels": ["__address__"], "target_label": "__param_target"},
            {"source_labels": ["__param_target"], "target_label": "instance"},
        ]
        for key, value in (job.get("labels") or {}).items():
            relabel.append({"target_label": key, "replacement": value})
        relabel.append(
            {"target_label": "__address__", "replacement": settings["blackbox_address"]}
        )
        cfg["relabel_configs"] = relabel
        configs.append(cfg)

        groups = []
        for t in job.get("targets", []):
            group: dict[str, Any] = {"targets": [t["target"].strip()]}
            if t.get("labels"):
                group["labels"] = t["labels"]
            groups.append(group)
        target_files[rel] = dump_yaml(groups) if groups else "[]\n"

    header = "# Generiert von blackbox-ui. Manuelle Änderungen werden beim nächsten Speichern überschrieben.\n"
    return header + dump_yaml({"scrape_configs": configs}), target_files


def write_jobs(
    settings: Settings, scrape_text: str, target_files: dict[str, str]
) -> None:
    base = settings.scrape_config.parent
    write_in_place(settings.scrape_config, scrape_text)
    for rel, content in target_files.items():
        write_in_place(base / rel, content)
    targets_dir = base / TARGETS_DIR
    if targets_dir.is_dir():
        keep = {(base / rel).resolve() for rel in target_files}
        for path in targets_dir.glob("*.yml"):
            if path.resolve() not in keep:
                path.unlink()
