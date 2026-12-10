"""Deterministic monetary calculations for travel budgets and group expense splits."""

from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, Iterable, List

from backend.app.schemas.trips import BudgetCalculateIn


TWO_PLACES = Decimal("0.01")

# Deterministic baseline INR rates by budget tier
STAY_NIGHTLY_INR = {
    "budget": Decimal("1200.00"),
    "moderate": Decimal("2800.00"),
    "luxury": Decimal("7500.00"),
}

ACCOMMODATION_MULTIPLIER = {
    "hostel": Decimal("0.65"),
    "homestay": Decimal("0.85"),
    "budget_homestay": Decimal("0.75"),
    "midrange_hotel": Decimal("1.00"),
    "heritage_stay": Decimal("1.25"),
    "luxury_resort": Decimal("1.60"),
}

FOOD_DAILY_ADULT_INR = {
    "budget": Decimal("500.00"),
    "moderate": Decimal("950.00"),
    "luxury": Decimal("2200.00"),
}

ENTRY_PER_DAY_ADULT_INR = {
    "budget": Decimal("150.00"),
    "moderate": Decimal("350.00"),
    "luxury": Decimal("750.00"),
}

SHOPPING_PER_TRIP_PERSON_INR = {
    "budget": Decimal("300.00"),
    "moderate": Decimal("800.00"),
    "luxury": Decimal("2500.00"),
}

MISC_PER_DAY_INR = {
    "budget": Decimal("200.00"),
    "moderate": Decimal("400.00"),
    "luxury": Decimal("900.00"),
}


def q2(value: Decimal) -> Decimal:
    """Round Decimal cleanly to 2 decimal places using banker-safe HALF_UP."""
    return value.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def calculate_deterministic_budget(payload: BudgetCalculateIn) -> Dict[str, Any]:
    """Compute itemized INR budget breakdown across all 7 categories deterministically."""
    days = Decimal(payload.duration_days)
    nights = Decimal(max(1, payload.duration_days - 1)) if payload.duration_days > 1 else Decimal("0")
    adults = Decimal(payload.adults)
    children = Decimal(payload.children)
    effective_travelers = adults + (children * Decimal("0.6"))
    headcount = payload.adults + payload.children

    tier = payload.budget_tier
    dist_km = Decimal(str(payload.estimated_distance_km))

    # Fuel vs Transportation cost split deterministically by transport mode
    if payload.transport_mode == "bike":
        # ~40 km/L, INR 105/L petrol
        fuel = q2((dist_km / Decimal("40")) * Decimal("105"))
        transportation = q2(Decimal("450.00") * days)  # rental/parking/local tolls
    elif payload.transport_mode == "car":
        # ~14 km/L, INR 105/L fuel + cab/driver/toll allowance
        fuel = q2((dist_km / Decimal("14")) * Decimal("105"))
        base_daily = Decimal("1400.00") if tier == "budget" else (Decimal("2200.00") if tier == "moderate" else Decimal("4200.00"))
        transportation = q2(base_daily * days)
    elif payload.transport_mode == "bus":
        fuel = Decimal("0.00")
        transportation = q2(Decimal("320.00") * effective_travelers * days)
    elif payload.transport_mode == "train":
        fuel = Decimal("0.00")
        base_rail = Decimal("550.00") if tier == "budget" else (Decimal("1100.00") if tier == "moderate" else Decimal("2400.00"))
        transportation = q2(base_rail * effective_travelers + (Decimal("250.00") * days))
    elif payload.transport_mode == "flight":
        fuel = Decimal("0.00")
        base_air = Decimal("4800.00") if tier != "luxury" else Decimal("9500.00")
        transportation = q2((base_air * effective_travelers) + (Decimal("900.00") * days))
    else:  # public_transport
        fuel = Decimal("0.00")
        transportation = q2(Decimal("260.00") * effective_travelers * days)

    rooms_needed = Decimal(max(1, (payload.adults + 1) // 2))
    accom_mult = ACCOMMODATION_MULTIPLIER.get(payload.accommodation_preference, Decimal("1.00"))
    accommodation = q2(STAY_NIGHTLY_INR[tier] * accom_mult * nights * rooms_needed)

    food = q2(FOOD_DAILY_ADULT_INR[tier] * effective_travelers * days)
    entry_tickets = q2(ENTRY_PER_DAY_ADULT_INR[tier] * effective_travelers * days)
    shopping = q2(SHOPPING_PER_TRIP_PERSON_INR[tier] * effective_travelers)
    miscellaneous = q2(MISC_PER_DAY_INR[tier] * days)

    categories = {
        "fuel": fuel,
        "transportation": transportation,
        "accommodation": accommodation,
        "food": food,
        "entry_tickets": entry_tickets,
        "shopping": shopping,
        "miscellaneous": miscellaneous,
    }
    for key, override in payload.custom_overrides.items():
        if key in categories:
            categories[key] = q2(Decimal(override))

    total = q2(sum(categories.values(), Decimal("0.00")))
    per_person = q2(total / Decimal(max(1, headcount)))

    return {
        "currency": "INR",
        "calculation_method": "deterministic_decimal_v1",
        "travelers": {"adults": payload.adults, "children": payload.children, "total_headcount": headcount},
        "duration_days": payload.duration_days,
        "nights": int(nights),
        "categories": {k: float(v) for k, v in categories.items()},
        "total_inr": float(total),
        "per_person_inr": float(per_person),
        "disclaimer": "Deterministic planning estimate in INR. Verify current monument tariffs, fuel prices, and seasonal accommodation rates before booking.",
    }


def compute_budget_vs_actual(
    estimated_categories: Dict[str, Any],
    expenses: Iterable[Any],
    members: Iterable[Any],
    headcount: int = 1,
) -> Dict[str, Any]:
    """Compare estimated budget vs recorded actual expenses and compute group split settlements."""
    all_cats = [
        "fuel", "transportation", "accommodation", "food",
        "entry_tickets", "shopping", "miscellaneous",
    ]
    estimated_map = {c: q2(Decimal(str(estimated_categories.get(c, 0) or 0))) for c in all_cats}
    actual_map = {c: Decimal("0.00") for c in all_cats}

    member_list = list(members)
    paid_by_member: Dict[str, Decimal] = {str(m.id): Decimal("0.00") for m in member_list}
    member_names: Dict[str, str] = {str(m.id): m.name for m in member_list}
    member_weights: Dict[str, Decimal] = {str(m.id): Decimal(str(m.share_weight or 1)) for m in member_list}

    total_estimated_overrides = {c: Decimal("0.00") for c in all_cats}
    has_estimated_rows = False

    for exp in expenses:
        amt = q2(Decimal(str(exp.amount_inr)))
        cat = exp.category if exp.category in actual_map else "miscellaneous"
        if exp.expense_type == "estimated":
            has_estimated_rows = True
            total_estimated_overrides[cat] += amt
        else:
            actual_map[cat] += amt
            if exp.paid_by_member_id and str(exp.paid_by_member_id) in paid_by_member:
                paid_by_member[str(exp.paid_by_member_id)] += amt

    if has_estimated_rows:
        for c in all_cats:
            if total_estimated_overrides[c] > Decimal("0.00"):
                estimated_map[c] = q2(total_estimated_overrides[c])

    comparison = []
    for c in all_cats:
        est = q2(estimated_map[c])
        act = q2(actual_map[c])
        comparison.append({
            "category": c,
            "estimated_inr": float(est),
            "actual_inr": float(act),
            "variance_inr": float(q2(est - act)),
        })

    total_est = q2(sum(estimated_map.values(), Decimal("0.00")))
    total_act = q2(sum(actual_map.values(), Decimal("0.00")))
    effective_people = max(1, len(member_list) or headcount)
    per_person_actual = q2(total_act / Decimal(effective_people))

    # Deterministic weighted split
    settlements: List[Dict[str, Any]] = []
    if member_list:
        total_weight = sum(member_weights.values(), Decimal("0.00"))
        if total_weight <= 0:
            total_weight = Decimal(len(member_list))
        for m_id, m_name in member_names.items():
            share = q2(total_act * (member_weights[m_id] / total_weight))
            paid = q2(paid_by_member[m_id])
            net = q2(paid - share)
            settlements.append({
                "member_id": m_id,
                "name": m_name,
                "paid_inr": float(paid),
                "fair_share_inr": float(share),
                "net_balance_inr": float(net),
                "status": "owed_refund" if net > 0 else ("owes_group" if net < 0 else "settled"),
            })

    return {
        "currency": "INR",
        "total_estimated_inr": float(total_est),
        "total_actual_inr": float(total_act),
        "remaining_budget_inr": float(q2(total_est - total_act)),
        "per_person_actual_inr": float(per_person_actual),
        "categories": comparison,
        "member_settlements": settlements,
    }

