#!/usr/bin/env python3
"""
Entrypoint WSGI para Hugging Face Spaces / Gunicorn / Execucao Local.
Expõe `app` de server.py na porta 7860 por padrao.
"""
import os
from server import app

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "7860")))
