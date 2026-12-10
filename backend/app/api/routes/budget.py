"""Travel Budget Calculator & Expense Splitting endpoints."""

from __future__ import annotations

import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.core.security import get_current_user, get_optional_user
from backend.app.models.entities import Expense, TravelPlan, TripMember, UserProfile
from backend.app.schemas.trips import (
    BudgetCalculateIn,
    ExpenseIn,
    ExpenseOut,
    TripMemberIn,
    TripMemberOut,
)
from backend.app.services.budget_service import calculate_deterministic_budget, compute_budget_vs_actual


router = APIRouter(prefix="/api", tags=["Budget & Expenses"])


def _get_accessible_trip(db: Session, trip_id: uuid.UUID, user: Optional[UserProfile], write: bool = False) -> TravelPlan:
    plan = db.scalar(select(TravelPlan).where(TravelPlan.id == trip_id))
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found.")
    if write:
        if plan.user_id is not None and (user is None or (user.id != plan.user_id and user.role != "admin")):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to modify this trip's budget.")
    else:
        if not plan.is_public and plan.user_id is not None and (user is None or (user.id != plan.user_id and user.role != "admin")):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view this trip's budget.")
    return plan


@router.post("/budget/calculate")
def calculate_budget(payload: BudgetCalculateIn):
    """Deterministic INR travel budget calculator across all 7 spending categories."""
    return calculate_deterministic_budget(payload)


@router.get("/trips/{trip_id}/expenses", response_model=List[ExpenseOut])
def list_expenses(
    trip_id: uuid.UUID,
    user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    plan = _get_accessible_trip(db, trip_id, user, write=False)
    return db.scalars(
        select(Expense).where(Expense.travel_plan_id == plan.id).order_by(Expense.created_at.desc())
    ).all()


@router.post("/trips/{trip_id}/expenses", response_model=ExpenseOut, status_code=status.HTTP_201_CREATED)
def add_expense(
    trip_id: uuid.UUID,
    payload: ExpenseIn,
    user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    plan = _get_accessible_trip(db, trip_id, user, write=True)
    expense = Expense(
        travel_plan_id=plan.id,
        user_id=user.id if user else plan.user_id,
        paid_by_member_id=payload.paid_by_member_id,
        category=payload.category,
        description=payload.description.strip(),
        amount_inr=payload.amount_inr,
        expense_type=payload.expense_type,
        expense_date=payload.expense_date,
        split_equally=payload.split_equally,
        notes=payload.notes,
    )
    db.add(expense)
    db.commit()
    db.refresh(expense)
    return expense


@router.delete("/trips/{trip_id}/expenses/{expense_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_expense(
    trip_id: uuid.UUID,
    expense_id: uuid.UUID,
    user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    plan = _get_accessible_trip(db, trip_id, user, write=True)
    exp = db.scalar(select(Expense).where(Expense.id == expense_id, Expense.travel_plan_id == plan.id))
    if not exp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Expense record not found.")
    db.delete(exp)
    db.commit()


@router.get("/trips/{trip_id}/members", response_model=List[TripMemberOut])
def list_trip_members(
    trip_id: uuid.UUID,
    user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    plan = _get_accessible_trip(db, trip_id, user, write=False)
    return db.scalars(select(TripMember).where(TripMember.travel_plan_id == plan.id)).all()


@router.post("/trips/{trip_id}/members", response_model=TripMemberOut, status_code=status.HTTP_201_CREATED)
def add_trip_member(
    trip_id: uuid.UUID,
    payload: TripMemberIn,
    user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    plan = _get_accessible_trip(db, trip_id, user, write=True)
    member = TripMember(
        travel_plan_id=plan.id,
        name=payload.name.strip(),
        email=payload.email,
        share_weight=payload.share_weight,
        role="member",
    )
    db.add(member)
    db.commit()
    db.refresh(member)
    return member


@router.get("/trips/{trip_id}/budget-summary")
def get_trip_budget_summary(
    trip_id: uuid.UUID,
    user: Optional[UserProfile] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Compare estimated vs actual expenses and compute group split settlements."""
    plan = _get_accessible_trip(db, trip_id, user, write=False)
    expenses = db.scalars(select(Expense).where(Expense.travel_plan_id == plan.id)).all()
    members = db.scalars(select(TripMember).where(TripMember.travel_plan_id == plan.id)).all()
    est_cats = (plan.estimated_budget_json or {}).get("categories") or {}
    return compute_budget_vs_actual(
        estimated_categories=est_cats,
        expenses=expenses,
        members=members,
        headcount=plan.adults + plan.children,
    )

