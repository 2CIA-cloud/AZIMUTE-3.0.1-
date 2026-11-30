#!/usr/bin/env python3
"""
Entrypoint ASGI para Windows local, VPS e Hugging Face Spaces.
Expoe `app` de server.py na porta 7860 por padrao.
"""
import os
import uvicorn
from server import app  # noqa: F401

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", "7860")))
