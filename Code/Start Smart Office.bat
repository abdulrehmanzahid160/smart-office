@echo off
cd /d "%~dp0"
python -m pip install -q --disable-pip-version-check -r requirements.txt
python main.py
if errorlevel 1 pause
