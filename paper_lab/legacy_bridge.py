"""Optional entry point beside the existing backend. Standard use is run.py."""
from pathlib import Path
import sys
from neo.server import create_app

def mount(host):
    """Add the lab to a FastAPI host without using its accounts or trades."""
    host.mount("/neo", create_app(), name="neo_paper")
    return host

def combined():
    backend=Path(__file__).resolve().parent.parent / "backend"
    if not (backend / "app" / "main.py").is_file():
        raise RuntimeError("Place the lab next to the original backend or use python run.py.")
    sys.path.insert(0,str(backend))
    from app.main import app
    return app
