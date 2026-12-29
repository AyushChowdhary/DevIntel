"""Root entry point for hosts configured with uvicorn app.main:app."""

from pathlib import Path
import app as package

package.__path__.append(str(Path(__file__).resolve().parents[1] / "backend" / "app"))
from backend.app.main import app
