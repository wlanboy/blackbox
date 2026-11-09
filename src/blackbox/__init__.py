from pathlib import Path

from dotenv import load_dotenv

from .app import run


def main() -> None:
    # .env im Arbeitsverzeichnis laden; bereits gesetzte Umgebungsvariablen haben Vorrang.
    load_dotenv(Path.cwd() / ".env", override=False)
    run()
