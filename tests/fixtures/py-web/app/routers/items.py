from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.auth import current_user
from app.models import Item

router = APIRouter(prefix="/items")


class ItemIn(BaseModel):
    title: str


@router.get("/")
def list_items():
    return []


@router.post("/{item_id}", dependencies=[Depends(current_user)])
def create_item(item_id: int, body: ItemIn):
    return body


@router.delete("/{item_id}")
def remove_item(item_id: int, user=Depends(current_user)):
    return None
