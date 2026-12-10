"""Pydantic schemas for authentication, user profiles, and saved destinations."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from backend.app.schemas.catalog import DestinationSummaryOut


class UserRegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=160)
    preferred_language: str = Field(default="en", max_length=10)
    home_city: Optional[str] = Field(default=None, max_length=120)


class UserLoginIn(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class UserProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str
    role: str
    preferred_language: str
    home_city: Optional[str] = None
    avatar_url: Optional[str] = None
    is_active: bool
    created_at: datetime


class UserProfileUpdateIn(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    preferred_language: Optional[str] = Field(default=None, max_length=10)
    home_city: Optional[str] = Field(default=None, max_length=120)


class AuthTokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfileOut


class SavedDestinationIn(BaseModel):
    destination_id: uuid.UUID
    notes: Optional[str] = Field(default=None, max_length=500)
    is_favorite: bool = True


class SavedDestinationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    destination_id: uuid.UUID
    notes: Optional[str] = None
    is_favorite: bool
    created_at: datetime
    destination: Optional[DestinationSummaryOut] = None

