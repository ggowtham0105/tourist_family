"""AI Travel Assistant chat endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from backend.app.agents.assistant_service import handle_assistant_chat
from backend.app.core.database import get_db
from backend.app.middleware.rate_limit import limiter
from backend.app.schemas.trips import AssistantChatIn


router = APIRouter(prefix="/api/assistant", tags=["AI Travel Assistant"])


@router.post("/chat")
@limiter.limit("30/minute")
async def chat_with_assistant(
    request: Request,
    payload: AssistantChatIn,
    db: Session = Depends(get_db),
):
    """Conversational travel assistant supporting English and Tamil."""
    return await handle_assistant_chat(db, payload)

