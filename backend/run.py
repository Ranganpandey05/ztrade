import uvicorn
import os

if __name__ == '__main__':
    # Start the FastAPI server using uvicorn on port 8000
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
