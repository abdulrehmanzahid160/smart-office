"""Smart Office. Run:  python main.py

Starts the Python agents and opens the menu in its own window.
"""
import os
import subprocess
import threading
import webbrowser

print("Starting Smart Office, please wait...")
from server import make_server, train_early     # noqa: E402  (loads the AI libraries)

BROWSERS = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
]


def open_window(address):
    """Open Edge or Chrome like a normal program, without the address bar."""
    for path in BROWSERS:
        if os.path.exists(path):
            subprocess.Popen([path, f"--app={address}", "--start-maximized"])
            return
    webbrowser.open(address)


if __name__ == "__main__":
    server = make_server()
    address = f"http://127.0.0.1:{server.server_port}/"
    print("Smart Office is running at", address)
    print("Close this black window when you are finished.")
    threading.Thread(target=train_early, daemon=True).start()
    threading.Timer(0.3, open_window, [address]).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Bye!")
