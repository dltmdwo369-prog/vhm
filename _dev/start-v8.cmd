@echo off
cd /d "%~dp0.."
py -3 _dev\serve_phis_simulator.py --development --port 8787
if errorlevel 1 pause
