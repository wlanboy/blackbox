"""FastAPI-App: Web-UI zum Konfigurieren des Blackbox Exporters."""

from __future__ import annotations

import base64
import logging
import re
import secrets
from pathlib import Path
from typing import Annotated, Any

import httpx2
from fastapi import Body, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from . import config as cfg

log = logging.getLogger("blackbox-ui")
STATIC_DIR = Path(__file__).parent / "static"


def create_app(settings: cfg.Settings, ui_password: str) -> FastAPI:
    app = FastAPI(title="Blackbox Exporter UI", docs_url=None, redoc_url=None)
    expected = f"{settings.ui_user}:{ui_password}".encode()

    @app.middleware("http")
    async def basic_auth(request: Request, call_next):
        header = request.headers.get("authorization", "")
        ok = False
        if header.lower().startswith("basic "):
            try:
                ok = secrets.compare_digest(base64.b64decode(header[6:]), expected)
            except ValueError:
                ok = False
        if not ok:
            return Response(
                status_code=401,
                headers={"WWW-Authenticate": 'Basic realm="blackbox-ui"'},
            )
        return await call_next(request)

    @app.exception_handler(cfg.ConfigError)
    async def config_error(_: Request, exc: cfg.ConfigError):
        return JSONResponse(status_code=400, content={"detail": str(exc)})

    bb_auth = (
        (settings.blackbox_user, settings.blackbox_password or "")
        if settings.blackbox_user
        else None
    )

    async def reload(url: str, auth: tuple[str, str] | None) -> dict[str, Any]:
        """POST /-/reload. 'reachable' False heißt: Dienst läuft nicht, Datei bleibt trotzdem geschrieben."""
        try:
            async with httpx2.AsyncClient(timeout=10, auth=auth) as client:
                resp = await client.post(f"{url}/-/reload")
        except httpx2.HTTPError as exc:
            return {
                "reachable": False,
                "ok": False,
                "message": f"{url} nicht erreichbar: {exc}",
            }
        if resp.status_code == 200:
            return {"reachable": True, "ok": True, "message": "Reload erfolgreich"}
        return {
            "reachable": True,
            "ok": False,
            "message": f"HTTP {resp.status_code}: {resp.text.strip()}",
        }

    # ------------------------------------------------------------- Konfiguration

    @app.get("/api/config")
    def get_config() -> dict[str, Any]:
        return {"modules": cfg.load_modules(settings), **cfg.load_jobs(settings)}

    def snapshot_jobs() -> dict[Path, str | None]:
        snap: dict[Path, str | None] = {
            settings.scrape_config: cfg.read_file(settings.scrape_config)
        }
        tdir = settings.scrape_config.parent / cfg.TARGETS_DIR
        if tdir.is_dir():
            for path in tdir.glob("*.yml"):
                snap[path] = cfg.read_file(path)
        return snap

    def restore_jobs(snap: dict[Path, str | None]) -> None:
        tdir = settings.scrape_config.parent / cfg.TARGETS_DIR
        if tdir.is_dir():
            for path in tdir.glob("*.yml"):
                if path not in snap:
                    path.unlink()
        for path, content in snap.items():
            if content is None:
                path.unlink(missing_ok=True)
            else:
                cfg.write_in_place(path, content)

    @app.put("/api/config")
    async def put_config(payload: Annotated[dict[str, Any], Body()]) -> dict[str, Any]:
        """Speichert Module und Jobs gemeinsam, lädt neu und rollt bei Ablehnung zurück."""
        modules = payload.get("modules") or {}
        jobs_payload = {
            "settings": payload.get("settings") or {},
            "jobs": payload.get("jobs") or [],
        }
        cfg.validate_modules(modules)
        cfg.validate_jobs(jobs_payload, modules)

        result: dict[str, Any] = {"blackbox": None, "prometheus": None}

        prev_modules = cfg.read_file(settings.blackbox_config)
        new_modules = cfg.render_modules(modules)
        if new_modules != prev_modules:
            cfg.write_in_place(settings.blackbox_config, new_modules)
            bb = await reload(settings.blackbox_url, bb_auth)
            result["blackbox"] = bb
            if bb["reachable"] and not bb["ok"]:
                if prev_modules is not None:
                    cfg.write_in_place(settings.blackbox_config, prev_modules)
                    await reload(settings.blackbox_url, bb_auth)
                raise HTTPException(
                    400,
                    f"Blackbox hat die Module abgelehnt, nichts gespeichert. {bb['message']}",
                )

        scrape_text, target_files = cfg.render_jobs(jobs_payload)
        snap = snapshot_jobs()
        changed = (
            snap.get(settings.scrape_config) != scrape_text
            or any(
                snap.get(settings.scrape_config.parent / rel) != content
                for rel, content in target_files.items()
            )
            or len(snap) - 1 != len(target_files)
        )
        if changed:
            cfg.write_jobs(settings, scrape_text, target_files)
            prom = await reload(settings.prometheus_url, None)
            result["prometheus"] = prom
            if prom["reachable"] and not prom["ok"]:
                if "Lifecycle API is not enabled" in prom["message"]:
                    prom["message"] = (
                        "Gespeichert, aber Prometheus läuft ohne --web.enable-lifecycle (Neustart nötig)."
                    )
                else:
                    restore_jobs(snap)
                    await reload(settings.prometheus_url, None)
                    if new_modules != prev_modules and prev_modules is not None:
                        cfg.write_in_place(settings.blackbox_config, prev_modules)
                        await reload(settings.blackbox_url, bb_auth)
                    raise HTTPException(
                        400,
                        f"Prometheus hat die Jobs abgelehnt, nichts gespeichert. {prom['message']}",
                    )
        return {"saved": True, **result}

    # ------------------------------------------------------------- Hilfsrouten

    @app.post("/api/yaml/dump")
    def yaml_dump(payload: Annotated[Any, Body()]) -> dict[str, str]:
        return {"yaml": cfg.dump_yaml(payload)}

    @app.post("/api/yaml/parse")
    def yaml_parse(payload: Annotated[dict[str, str], Body()]) -> dict[str, Any]:
        return {"data": cfg.load_yaml(payload.get("yaml", ""))}

    @app.get("/api/files")
    def files() -> dict[str, Any]:
        """Aktueller Dateiinhalt für die Vorschau."""
        return {
            "blackbox": {
                "path": str(settings.blackbox_config),
                "content": cfg.read_file(settings.blackbox_config) or "",
            },
            "scrape": {
                "path": str(settings.scrape_config),
                "content": cfg.read_file(settings.scrape_config) or "",
            },
        }

    @app.get("/api/probe")
    async def probe(module: str, target: str) -> dict[str, Any]:
        params = {"module": module, "target": target, "debug": "true"}
        try:
            async with httpx2.AsyncClient(timeout=70, auth=bb_auth) as client:
                resp = await client.get(f"{settings.blackbox_url}/probe", params=params)
        except httpx2.HTTPError as exc:
            raise HTTPException(
                502,
                f"Blackbox Exporter nicht erreichbar ({settings.blackbox_url}): {exc}",
            ) from exc
        if resp.status_code != 200:
            raise HTTPException(
                502,
                f"Blackbox antwortet mit HTTP {resp.status_code}: {resp.text.strip()}",
            )
        text = resp.text
        success = re.search(r"^probe_success\s+(\S+)", text, re.MULTILINE)
        duration = re.search(r"^probe_duration_seconds\s+(\S+)", text, re.MULTILINE)
        return {
            "success": success is not None and float(success.group(1)) == 1.0,
            "duration": float(duration.group(1)) if duration else None,
            "output": text,
        }

    @app.get("/api/status")
    async def status() -> dict[str, Any]:
        out: dict[str, Any] = {
            "blackbox": {"url": settings.blackbox_url, "up": False},
            "prometheus": {"url": settings.prometheus_url, "up": False},
            "probes": [],
        }
        async with httpx2.AsyncClient(timeout=5) as client:
            try:
                r = await client.get(f"{settings.blackbox_url}/-/healthy", auth=bb_auth)
                out["blackbox"]["up"] = r.status_code == 200
            except httpx2.HTTPError:
                pass
            try:
                r = await client.get(f"{settings.prometheus_url}/-/healthy")
                out["prometheus"]["up"] = r.status_code == 200
                if out["prometheus"]["up"]:
                    out["probes"] = await _probe_results(client)
            except httpx2.HTTPError:
                pass
        return out

    async def _probe_results(client: httpx2.AsyncClient) -> list[dict[str, Any]]:
        results: dict[tuple[str, str], dict[str, Any]] = {}
        for metric in (
            "probe_success",
            "probe_duration_seconds",
            "probe_ssl_earliest_cert_expiry",
        ):
            r = await client.get(
                f"{settings.prometheus_url}/api/v1/query", params={"query": metric}
            )
            if r.status_code != 200:
                continue
            for item in r.json().get("data", {}).get("result", []):
                labels = item.get("metric", {})
                key = (labels.get("job", ""), labels.get("instance", ""))
                entry = results.setdefault(key, {"job": key[0], "instance": key[1]})
                entry[metric] = float(item["value"][1])
        return list(results.values())

    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
    return app


def run() -> None:
    import uvicorn

    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
    settings = cfg.Settings.from_env()
    password = settings.ui_password
    if not password:
        password = secrets.token_urlsafe(12)
        log.warning(
            "UI_PASSWORD nicht gesetzt. Zugang: %s / %s", settings.ui_user, password
        )
    log.info("Konfiguration: %s, %s", settings.blackbox_config, settings.scrape_config)
    log.info("Web-UI: http://%s:%s/", settings.ui_host, settings.ui_port)
    uvicorn.run(
        create_app(settings, password),
        host=settings.ui_host,
        port=settings.ui_port,
        log_level="warning",
    )
