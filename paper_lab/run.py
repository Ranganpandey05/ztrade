"""Start the local paper console with python run.py --open."""
import argparse
from threading import Timer
import webbrowser
import uvicorn
from neo.server import create_app

if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--port", type=int, default=8624)
    args.add_argument("--open", action="store_true")
    cfg = args.parse_args()
    if cfg.open:
        Timer(1.5, webbrowser.open, args=(f"http://127.0.0.1:{cfg.port}/",)).start()
    uvicorn.run(create_app(), host="127.0.0.1", port=cfg.port, proxy_headers=False)
