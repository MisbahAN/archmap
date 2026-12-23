from fastapi import FastAPI

from app.routers import items
from .models import User
from . import db

app = FastAPI()
app.include_router(items.router, prefix="/v1")


@app.get("/health")
async def health():
    return {"ok": True}


def _private():
    pass
