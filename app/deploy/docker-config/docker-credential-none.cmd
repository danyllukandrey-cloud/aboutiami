@echo off
rem Docker credential helper that stores nothing: public images are pulled anonymously.
rem Used because the default helper needs an interactive desktop login.
if "%1"=="get" (
  more >nul
  echo {"ServerURL":"","Username":"","Secret":""}
  exit /b 0
)
if "%1"=="list" (
  echo {}
  exit /b 0
)
exit /b 0
