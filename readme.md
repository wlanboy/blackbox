# Lokaler Monitoring Stack

Blackbox Exporter, Prometheus und Grafana für die Überwachung externer Dienste.

## Versionen (anpassen bei Bedarf)

```bash
PROMETHEUS_VERSION=3.5.0
BLACKBOX_VERSION=0.27.0
GRAFANA_VERSION=12.1.1
```

## Lokale Installation und Start (Debian)

### 1. Prometheus herunterladen und entpacken
```bash
wget https://github.com/prometheus/prometheus/releases/latest/download/prometheus-${PROMETHEUS_VERSION}.linux-amd64.tar.gz
tar -xzf prometheus-${PROMETHEUS_VERSION}.linux-amd64.tar.gz
cd prometheus-${PROMETHEUS_VERSION}.linux-amd64
cp ../prometheus.yml .
cp -r ../scrapeconfigs .
cd ..
```

### 2. Blackbox Exporter herunterladen und entpacken
```bash
wget https://github.com/prometheus/blackbox_exporter/releases/latest/download/blackbox_exporter-${BLACKBOX_VERSION}.linux-amd64.tar.gz
tar -xzf blackbox_exporter-${BLACKBOX_VERSION}.linux-amd64.tar.gz
cd blackbox_exporter-${BLACKBOX_VERSION}.linux-amd64
cp ../blackbox.yml .
cp ../web.yml .
cd ..
```

### 3. Grafana herunterladen und entpacken
```bash
wget https://dl.grafana.com/oss/release/grafana-${GRAFANA_VERSION}.linux-amd64.tar.gz
tar -xzf grafana-${GRAFANA_VERSION}.linux-amd64.tar.gz
cd grafana-${GRAFANA_VERSION}
cd ..
```

### 4. Konfigurationen übernehmen
Das Dashboard-JSON (`Blackbox Exporter Dashboard.json`) kann in Grafana importiert werden.

### 5. Dienste starten

**Prometheus:**
```bash
cd prometheus-${PROMETHEUS_VERSION}.linux-amd64
./prometheus --config.file=prometheus.yml --web.enable-lifecycle &
```

**Blackbox Exporter:**
```bash
cd blackbox_exporter-${BLACKBOX_VERSION}.linux-amd64
./blackbox_exporter --config.file=blackbox.yml --web.config.file=web.yml &
```

**Grafana:**
```bash
cd grafana-${GRAFANA_VERSION}
./bin/grafana-server web &
```

## Service urls
- Grafana: http://localhost:3000/
- Prometheus: http://localhost:9090/

---

## Start mit Docker Compose

Mit Docker Compose lassen sich alle Services einfach als Container starten. Die benötigte Konfiguration befindet sich in der Datei `docker-compose.yml` im Projektverzeichnis.

**Starten:**
```bash
docker compose up
```

Das Dashboard-JSON kann wie gewohnt in Grafana importiert werden.

---

## Web-UI zur Konfiguration

Eine kleine FastAPI-App mit Weboberfläche bearbeitet die Module in `blackbox.yml` sowie die
Prometheus-Jobs und Targets in `scrapeconfigs/`. Nach dem Speichern lädt sie Blackbox Exporter
und Prometheus per `POST /-/reload` neu.

```bash
UI_PASSWORD=geheim BLACKBOX_USER=test BLACKBOX_PASSWORD=<klartext> uv run main.py
```

Die Variablen können auch in einer `.env` im Arbeitsverzeichnis stehen, die App lädt sie beim Start.
Bereits gesetzte Umgebungsvariablen haben Vorrang vor der `.env`. Eine Vorlage mit allen Variablen
liegt in `.env.example`:

```bash
cp .env.example .env
```

Danach http://127.0.0.1:9116/ öffnen (Benutzer `admin`). Ohne `UI_PASSWORD` erzeugt die App beim
Start ein Zufallspasswort und schreibt es ins Log.

**Funktionen**

- Module für alle Prober (`http`, `tcp`, `icmp`, `dns`, `grpc`) per Formular, alternativ als YAML
- Vorlagen: HTTP 2xx, POST mit JSON, Body-Regex, HTTPS strikt, Basic Auth, Redirect, TCP, TCP+TLS,
  SSH-Banner, SMTP/IMAP STARTTLS, ICMP, DNS A/MX/TCP, gRPC Health mit und ohne TLS
- Jobs mit Modul, Intervall, Timeout, Labels und Targets. Pro Job schreibt die App
  `scrapeconfigs/targets/<job>.yml`.
- Probe-Test mit der Debug-Ausgabe des Exporters (`/probe?debug=true`)
- Status je Target aus Prometheus: `probe_success`, Dauer, Restlaufzeit des Zertifikats
- Rollback: Lehnt Blackbox oder Prometheus die neue Konfiguration beim Reload ab, stellt die App
  die alten Dateien wieder her.

**Umgebungsvariablen**

| Variable | Default | Zweck |
|---|---|---|
| `UI_HOST` / `UI_PORT` | `127.0.0.1` / `9116` | Adresse der Web-UI |
| `UI_USER` / `UI_PASSWORD` | `admin` / zufällig | Basic Auth der Web-UI |
| `CONFIG_DIR` | aktuelles Verzeichnis | Basisverzeichnis der Konfiguration |
| `BLACKBOX_CONFIG` | `blackbox.yml` | Modul-Datei (relativ zu `CONFIG_DIR`) |
| `SCRAPE_CONFIG` | `scrapeconfigs/blackbox.yml` | Scrape-Config der Probe-Jobs |
| `BLACKBOX_URL` | `http://localhost:9115` | Exporter für Reload, Probe-Test und Status |
| `BLACKBOX_USER` / `BLACKBOX_PASSWORD` | – | Klartext-Zugang, falls `web.yml` aktiv ist |
| `PROMETHEUS_URL` | `http://localhost:9090` | Prometheus für Reload und Status |

**Hinweise**

- Prometheus braucht `--web.enable-lifecycle`, sonst ist `/-/reload` gesperrt. Die App speichert dann
  trotzdem und weist auf den nötigen Neustart hin.
- Die App erzeugt `scrapeconfigs/blackbox.yml` komplett neu. Kommentare und Jobs ohne
  `metrics_path: /probe` gehen dabei verloren. Andere Jobs gehören in eigene Dateien unter `scrapeconfigs/`.
- Target-Dateien liegen in `scrapeconfigs/targets/`. Direkt in `scrapeconfigs/` würden sie über
  `scrape_config_files: ./scrapeconfigs/*.yml` als Scrape-Config gelesen, und Prometheus startet nicht.
- Unter Docker Compose muss die Blackbox-Adresse in der UI `blackbox:9115` lauten statt `localhost:9115`.
- Die App schreibt Dateien direkt in die bestehende Datei, ohne Umbenennen. So sehen Container mit
  Bind-Mounts einzelner Dateien die Änderung.

---

## Secret für web.yml generieren

Um ein sicheres bcrypt-Hash für einen User in der `web.yml` zu erzeugen, kann das Python-Skript `auth.py` genutzt werden:

```bash
python3 auth.py
```

Das Skript fragt nach einem Passwort und gibt den bcrypt-Hash aus. Diesen Hash kannst du dann in der `web.yml` als Passwort eintragen, z.B.:

```yaml
basic_auth_users:
	benutzername: <hier-den-bcrypt-hash-einfügen>
```

Beispiel:
```yaml
basic_auth_users:
	test: $2b$12$...deinHash...
```

---
Weitere Infos: Siehe offizielle Doku von [Prometheus](https://prometheus.io/docs/introduction/overview/), [Blackbox Exporter](https://github.com/prometheus/blackbox_exporter) und [Grafana](https://grafana.com/docs/).
