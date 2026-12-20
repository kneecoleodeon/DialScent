@echo off
cd /d "%~dp0"
echo Starting DialScent by Auly local server...
echo Client App:   http://localhost:8080/
echo Owner Portal: http://localhost:8080/owner/
echo Press Ctrl+C to stop.
python -m http.server 8080 --directory "%~dp0"
