Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd c:\Foundit\backend; .\.venv\Scripts\uvicorn main:app --reload --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd c:\Foundit\frontend; npm run dev"
Write-Host "Started FoundIt Backend (http://localhost:8000) and Frontend (http://localhost:5173)"
