"""Database query service for India-wide states, districts, destinations, and attractions."""

from __future__ import annotations

import uuid
from typing import List, Optional

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from backend.app.models.entities import (
    Attraction,
    Destination,
    DestinationCategory,
    District,
    Review,
    State,
    UserProfile,
)
from backend.app.schemas.catalog import (
    AttractionDetailOut,
    AttractionImageOut,
    AttractionSummaryOut,
    CategoryOut,
    DataSourceOut,
    DestinationDetailOut,
    DestinationSummaryOut,
    DistrictOut,
    DistrictSpotlightOut,
    FamousPlaceHighlightOut,
    ReviewOut,
    StateDetailOut,
    StateOut,
)
from backend.app.services.geo_service import haversine_km


def _to_uuid(raw: str) -> Optional[uuid.UUID]:
    try:
        return uuid.UUID(raw)
    except (ValueError, TypeError):
        return None


def resolve_state(db: Session, state_ref: str) -> Optional[State]:
    """Find a State by UUID, 2-letter code, slug, or case-insensitive name."""
    uid = _to_uuid(state_ref)
    if uid:
        return db.scalar(select(State).where(State.id == uid))
    clean = state_ref.strip()
    return db.scalar(
        select(State).where(
            or_(
                func.lower(State.code) == clean.lower(),
                func.lower(State.slug) == clean.lower(),
                func.lower(State.name) == clean.lower(),
            )
        )
    )


def destination_to_summary(d: Destination) -> DestinationSummaryOut:
    return DestinationSummaryOut(
        id=d.id,
        state_id=d.state_id,
        state_name=d.state.name if d.state else None,
        state_slug=d.state.slug if d.state else None,
        state_code=d.state.code if d.state else None,
        district_id=d.district_id,
        district_name=d.district.name if d.district else None,
        city_name=d.city.name if d.city else None,
        category_slug=d.category.slug if d.category else None,
        category_name=d.category.name if d.category else None,
        name=d.name,
        slug=d.slug,
        local_name=d.local_name,
        summary=d.summary,
        latitude=d.latitude,
        longitude=d.longitude,
        estimated_visit_duration_minutes=d.estimated_visit_duration_minutes,
        recommended_duration_text=d.recommended_duration_text,
        best_visiting_season=d.best_visiting_season,
        budget_tier=d.budget_tier,
        hero_image_url=d.hero_image_url,
        is_featured=d.is_featured,
        is_trending=d.is_trending,
        popularity_score=d.popularity_score,
        verification_status=d.verification_status,
    )


def list_states(
    db: Session,
    territory_type: Optional[str] = None,
    region: Optional[str] = None,
    q: Optional[str] = None,
) -> List[StateOut]:
    stmt = select(State).where(State.verification_status != "archived").order_by(State.name.asc())
    if territory_type:
        stmt = stmt.where(State.territory_type == territory_type)
    if region:
        stmt = stmt.where(func.lower(State.region) == region.strip().lower())
    states = db.scalars(stmt).all()

    counts = dict(
        db.execute(
            select(Destination.state_id, func.count(Destination.id))
            .where(Destination.verification_status == "verified")
            .group_by(Destination.state_id)
        ).all()
    )

    if q:
        ql = q.strip().lower()
        states = [
            s for s in states
            if ql in s.name.lower()
            or ql in s.code.lower()
            or ql in (s.local_name or "").lower()
            or ql in s.capital.lower()
        ]

    out = []
    for s in states:
        item = StateOut.model_validate(s)
        item.destination_count = int(counts.get(s.id, 0))
        out.append(item)
    return out


def get_state_detail(db: Session, state_ref: str) -> Optional[StateDetailOut]:
    state = resolve_state(db, state_ref)
    if not state:
        return None
    districts = db.scalars(
        select(District).where(District.state_id == state.id, District.verification_status != "archived").order_by(District.name.asc())
    ).all()
    dests = db.scalars(
        select(Destination)
        .options(selectinload(Destination.state), selectinload(Destination.district), selectinload(Destination.city), selectinload(Destination.category))
        .where(Destination.state_id == state.id, Destination.verification_status == "verified")
        .order_by(Destination.popularity_score.desc(), Destination.name.asc())
    ).all()
    dest_ids = [d.id for d in dests]
    attractions: List[Attraction] = []
    if dest_ids:
        attractions = db.scalars(
            select(Attraction)
            .where(Attraction.destination_id.in_(dest_ids), Attraction.verification_status == "verified")
            .limit(20)
        ).all()

    base = StateOut.model_validate(state)
    base.destination_count = len(dests)
    return StateDetailOut(
        **base.model_dump(),
        districts=[DistrictOut.model_validate(d) for d in districts],
        destinations=[destination_to_summary(d) for d in dests],
        popular_attractions=[AttractionSummaryOut.model_validate(a) for a in attractions],
    )


def list_districts_for_state(db: Session, state_ref: str, q: Optional[str] = None) -> Optional[List[DistrictOut]]:
    state = resolve_state(db, state_ref)
    if not state:
        return None
    districts = db.scalars(
        select(District).where(District.state_id == state.id, District.verification_status != "archived").order_by(District.name.asc())
    ).all()
    if q:
        ql = q.strip().lower()
        districts = [
            d for d in districts
            if ql in d.name.lower()
            or ql in (d.local_name or "").lower()
            or ql in (d.tagline or "").lower()
            or any(ql in str(alias).lower() for alias in (d.aliases or []))
        ]
    return [DistrictOut.model_validate(d) for d in districts]


def list_categories(db: Session) -> List[CategoryOut]:
    cats = db.scalars(select(DestinationCategory).order_by(DestinationCategory.display_order.asc())).all()
    counts = dict(
        db.execute(
            select(Destination.category_id, func.count(Destination.id))
            .where(Destination.verification_status == "verified")
            .group_by(Destination.category_id)
        ).all()
    )
    res = []
    for c in cats:
        obj = CategoryOut.model_validate(c)
        obj.destination_count = int(counts.get(c.id, 0))
        res.append(obj)
    return res


def search_destinations(
    db: Session,
    state: Optional[str] = None,
    district: Optional[str] = None,
    city: Optional[str] = None,
    category: Optional[str] = None,
    budget_tier: Optional[str] = None,
    season: Optional[str] = None,
    q: Optional[str] = None,
    featured: Optional[bool] = None,
    trending: Optional[bool] = None,
    sort_by: str = "popularity",
    limit: int = 50,
    offset: int = 0,
) -> tuple[int, List[DestinationSummaryOut]]:
    stmt = (
        select(Destination)
        .options(
            selectinload(Destination.state),
            selectinload(Destination.district),
            selectinload(Destination.city),
            selectinload(Destination.category),
        )
        .where(Destination.verification_status == "verified")
    )
    if featured is not None:
        stmt = stmt.where(Destination.is_featured.is_(featured))
    if trending is not None:
        stmt = stmt.where(Destination.is_trending.is_(trending))
    if budget_tier:
        stmt = stmt.where(Destination.budget_tier == budget_tier.strip().lower())

    rows = db.scalars(stmt).all()

    if state:
        st_l = state.strip().lower()
        rows = [
            d for d in rows
            if (d.state and (str(d.state.id) == state or d.state.slug.lower() == st_l or d.state.code.lower() == st_l or d.state.name.lower() == st_l))
        ]
    if district:
        dl = district.strip().lower()
        rows = [
            d for d in rows
            if (d.district and (str(d.district.id) == district or dl in d.district.slug.lower() or dl in d.district.name.lower()))
        ]
    if city:
        cl = city.strip().lower()
        rows = [d for d in rows if d.city and cl in d.city.name.lower()]
    if category:
        cat_l = category.strip().lower()
        rows = [d for d in rows if d.category and (d.category.slug.lower() == cat_l or cat_l in d.category.name.lower())]
    if season:
        sl = season.strip().lower()
        rows = [d for d in rows if d.best_visiting_season and sl in d.best_visiting_season.lower()]
    if q:
        ql = q.strip().lower()
        rows = [
            d for d in rows
            if ql in d.name.lower()
            or ql in (d.local_name or "").lower()
            or ql in d.summary.lower()
            or ql in d.description.lower()
            or (d.state and ql in d.state.name.lower())
            or (d.district and (ql in d.district.name.lower() or any(ql in str(a).lower() for a in (d.district.aliases or []))))
            or (d.city and ql in d.city.name.lower())
            or any(ql in str(t).lower() for t in (d.tags or []))
        ]

    if sort_by == "name":
        rows.sort(key=lambda d: d.name.lower())
    elif sort_by == "duration":
        rows.sort(key=lambda d: d.estimated_visit_duration_minutes or 9999)
    else:
        rows.sort(key=lambda d: (-d.popularity_score, d.name.lower()))

    total = len(rows)
    sliced = rows[offset : offset + limit]
    return total, [destination_to_summary(d) for d in sliced]


def get_destination_detail(db: Session, dest_ref: str) -> Optional[DestinationDetailOut]:
    uid = _to_uuid(dest_ref)
    stmt = (
        select(Destination)
        .options(
            selectinload(Destination.state),
            selectinload(Destination.district),
            selectinload(Destination.city),
            selectinload(Destination.category),
            selectinload(Destination.source),
            selectinload(Destination.attractions),
            selectinload(Destination.images),
        )
    )
    if uid:
        dest = db.scalar(stmt.where(Destination.id == uid))
    else:
        dest = db.scalar(stmt.where(func.lower(Destination.slug) == dest_ref.strip().lower()))
    if not dest:
        return None

    # Compute genuine nearby destinations using verified coordinates
    nearby: List[DestinationSummaryOut] = []
    if dest.latitude is not None and dest.longitude is not None:
        candidates = db.scalars(
            select(Destination)
            .options(selectinload(Destination.state), selectinload(Destination.district), selectinload(Destination.city), selectinload(Destination.category))
            .where(Destination.id != dest.id, Destination.verification_status == "verified")
        ).all()
        scored = []
        for c in candidates:
            if c.latitude is not None and c.longitude is not None:
                dist_km = haversine_km(dest.latitude, dest.longitude, c.latitude, c.longitude)
                scored.append((dist_km, c))
        scored.sort(key=lambda x: x[0])
        nearby = [destination_to_summary(c) for _, c in scored[:4]]

    review_rows = db.execute(
        select(Review, UserProfile.full_name)
        .join(UserProfile, UserProfile.id == Review.user_id)
        .where(Review.destination_id == dest.id, Review.moderation_status == "approved")
        .order_by(Review.created_at.desc())
    ).all()
    reviews = [
        ReviewOut(
            id=r.id,
            destination_id=r.destination_id,
            user_id=r.user_id,
            author_name=author_name,
            rating=r.rating,
            title=r.title,
            comment=r.comment,
            visit_month=r.visit_month,
            moderation_status=r.moderation_status,
            created_at=r.created_at,
        )
        for r, author_name in review_rows
    ]

    summary = destination_to_summary(dest)
    return DestinationDetailOut(
        **summary.model_dump(),
        description=dest.description,
        address=dest.address,
        best_season_source=dest.best_season_source,
        activities=dest.activities or [],
        tags=dest.tags or [],
        visiting_info=dest.visiting_info or {},
        image_attribution=dest.image_attribution,
        last_verified_at=dest.last_verified_at,
        source=DataSourceOut.model_validate(dest.source) if dest.source else None,
        attractions=[AttractionSummaryOut.model_validate(a) for a in dest.attractions],
        images=[AttractionImageOut.model_validate(img) for img in dest.images],
        nearby_destinations=nearby,
        reviews=reviews,
    )


def get_attraction_detail(db: Session, attr_ref: str) -> Optional[AttractionDetailOut]:
    uid = _to_uuid(attr_ref)
    stmt = select(Attraction).options(
        selectinload(Attraction.destination).selectinload(Destination.state),
        selectinload(Attraction.source),
        selectinload(Attraction.images),
    )
    if uid:
        attr = db.scalar(stmt.where(Attraction.id == uid))
    else:
        attr = db.scalar(stmt.where(func.lower(Attraction.slug) == attr_ref.strip().lower()))
    if not attr:
        return None
    base = AttractionSummaryOut.model_validate(attr)
    return AttractionDetailOut(
        **base.model_dump(),
        destination_name=attr.destination.name if attr.destination else None,
        destination_slug=attr.destination.slug if attr.destination else None,
        state_name=attr.destination.state.name if (attr.destination and attr.destination.state) else None,
        source=DataSourceOut.model_validate(attr.source) if attr.source else None,
        images=[AttractionImageOut.model_validate(img) for img in attr.images],
        last_verified_at=attr.last_verified_at,
    )


def _highlight_from_destination(
    d: Destination,
    district_label: str,
    is_primary: bool = False,
) -> FamousPlaceHighlightOut:
    return FamousPlaceHighlightOut(
        id=str(d.id),
        name=d.name,
        kind="destination",
        subtitle=f"{district_label} · {d.state.name if d.state else 'India'}",
        description=d.summary,
        district_name=district_label,
        state_name=d.state.name if d.state else None,
        state_code=d.state.code if d.state else None,
        destination_slug=d.slug,
        latitude=d.latitude,
        longitude=d.longitude,
        popularity_score=d.popularity_score,
        is_primary_famous=is_primary,
    )


def _highlight_from_attraction(
    a: Attraction,
    d: Destination,
    district_label: str,
    is_primary: bool = False,
) -> FamousPlaceHighlightOut:
    return FamousPlaceHighlightOut(
        id=str(a.id),
        name=a.name,
        kind="attraction",
        subtitle=f"Famous attraction in {district_label}",
        description=a.description,
        district_name=district_label,
        state_name=d.state.name if d.state else None,
        state_code=d.state.code if d.state else None,
        destination_slug=d.slug,
        latitude=a.latitude,
        longitude=a.longitude,
        popularity_score=max(d.popularity_score - 1, 1),
        is_primary_famous=is_primary,
    )


def search_district_highlights(db: Session, q: str = "", limit: int = 6) -> List[DistrictSpotlightOut]:
    """Find districts matching a query and return their famous destinations & attractions."""
    ql = q.strip().lower()
    districts = db.scalars(
        select(District)
        .options(selectinload(District.state))
        .where(District.verification_status != "archived")
        .order_by(District.name.asc())
    ).all()
    dests = db.scalars(
        select(Destination)
        .options(
            selectinload(Destination.state),
            selectinload(Destination.district),
            selectinload(Destination.city),
            selectinload(Destination.attractions),
        )
        .where(Destination.verification_status == "verified")
        .order_by(Destination.popularity_score.desc(), Destination.name.asc())
    ).all()

    by_district_id: dict[uuid.UUID, List[Destination]] = {}
    for dest in dests:
        if dest.district_id:
            by_district_id.setdefault(dest.district_id, []).append(dest)

    scored_spotlights: List[tuple[int, int, DistrictSpotlightOut]] = []
    seen_keys: set[str] = set()

    def _collect_famous_for_dests(matched_dests: List[Destination], district_label: str) -> List[FamousPlaceHighlightOut]:
        highlights: List[FamousPlaceHighlightOut] = []
        seen_names: set[str] = set()
        for d_idx, dest in enumerate(matched_dests):
            if dest.latitude is not None and dest.longitude is not None and dest.name.lower() not in seen_names:
                highlights.append(_highlight_from_destination(dest, district_label, is_primary=(d_idx == 0)))
                seen_names.add(dest.name.lower())
            verified_attrs = [
                a for a in dest.attractions
                if a.verification_status == "verified" and a.latitude is not None and a.longitude is not None
            ]
            for attr in verified_attrs[:4]:
                if attr.name.lower() not in seen_names:
                    highlights.append(_highlight_from_attraction(attr, dest, district_label, is_primary=False))
                    seen_names.add(attr.name.lower())
        return highlights[:8]

    for dist in districts:
        aliases = [str(a).lower() for a in (dist.aliases or [])]
        name_l = dist.name.lower()
        local_l = (dist.local_name or "").lower()
        tag_l = (dist.tagline or "").lower()
        state_name = dist.state.name if dist.state else "India"
        state_code = dist.state.code if dist.state else None

        linked = list(by_district_id.get(dist.id, []))
        # Also catch destinations matching one of the district's iconic aliases (e.g., Chengalpattu <-> Mamallapuram)
        if not linked and aliases:
            for dest in dests:
                if dist.state_id == dest.state_id:
                    dest_text = f"{dest.name} {dest.slug} {dest.city.name if dest.city else ''}".lower()
                    if any(len(al) >= 4 and al != name_l and al in dest_text for al in aliases):
                        linked.append(dest)

        match_score = -1
        if not ql:
            match_score = 10 if linked else 0
        elif name_l == ql or dist.slug.lower() == ql or ql in aliases:
            match_score = 100
        elif name_l.startswith(ql) or local_l.startswith(ql):
            match_score = 85
        elif ql in name_l or ql in local_l or ql in tag_l or any(ql in a for a in aliases):
            match_score = 70
        elif any(ql in d.name.lower() or (d.city and ql in d.city.name.lower()) for d in linked):
            match_score = 60

        if match_score <= 0:
            continue

        famous = _collect_famous_for_dests(linked, dist.name)
        if not famous and dist.latitude is not None and dist.longitude is not None:
            famous.append(
                FamousPlaceHighlightOut(
                    id=f"district-{dist.slug}",
                    name=dist.tagline.split("&")[0].strip() if dist.tagline else f"{dist.name} Signature Spot",
                    kind="district_highlight",
                    subtitle=f"Famous highlight in {dist.name} District · {state_name}",
                    description=dist.tagline or f"Featured travel landmark in {dist.name} District, {state_name}.",
                    district_name=dist.name,
                    state_name=state_name,
                    state_code=state_code,
                    destination_slug=None,
                    latitude=dist.latitude,
                    longitude=dist.longitude,
                    popularity_score=75,
                    is_primary_famous=True,
                )
            )
            # Also surface up to 2 nearest verified destinations within 85km
            nearby_candidates = []
            for dest in dests:
                if dest.latitude is not None and dest.longitude is not None:
                    km = haversine_km(dist.latitude, dist.longitude, dest.latitude, dest.longitude)
                    if km <= 85.0:
                        nearby_candidates.append((km, dest))
            nearby_candidates.sort(key=lambda x: x[0])
            for km, nd in nearby_candidates[:2]:
                item = _highlight_from_destination(nd, nd.district.name if nd.district else dist.name, is_primary=False)
                item.subtitle = f"~{round(km)} km from {dist.name} · {nd.state.name if nd.state else state_name}"
                famous.append(item)

        if not famous:
            continue

        key = f"{state_code or state_name}:{dist.slug}".lower()
        seen_keys.add(key)
        top_pop = max((f.popularity_score for f in famous), default=0)
        scored_spotlights.append(
            (
                match_score,
                top_pop,
                DistrictSpotlightOut(
                    district_name=dist.name,
                    district_slug=dist.slug,
                    local_name=dist.local_name,
                    tagline=dist.tagline,
                    state_name=state_name,
                    state_code=state_code,
                    latitude=dist.latitude or famous[0].latitude,
                    longitude=dist.longitude or famous[0].longitude,
                    aliases=dist.aliases or [],
                    famous_places=famous,
                ),
            )
        )

    # Also match destinations whose district/city wasn't covered above (for states without separate District rows)
    for dest in dests:
        d_name = dest.district.name if dest.district else (dest.city.name if dest.city else dest.name)
        d_slug = dest.district.slug if dest.district else dest.slug
        st_name = dest.state.name if dest.state else "India"
        st_code = dest.state.code if dest.state else None
        key = f"{st_code or st_name}:{d_slug}".lower()
        if key in seen_keys:
            continue

        city_l = dest.city.name.lower() if dest.city else ""
        dest_l = dest.name.lower()
        dist_l = d_name.lower()
        if not ql:
            m_score = 50
        elif dist_l == ql or city_l == ql:
            m_score = 95
        elif dist_l.startswith(ql) or city_l.startswith(ql) or dest_l.startswith(ql):
            m_score = 80
        elif ql in dist_l or ql in city_l or ql in dest_l or ql in st_name.lower():
            m_score = 65
        else:
            continue

        famous = _collect_famous_for_dests([dest], d_name)
        if not famous:
            continue
        seen_keys.add(key)
        scored_spotlights.append(
            (
                m_score,
                dest.popularity_score,
                DistrictSpotlightOut(
                    district_name=d_name,
                    district_slug=d_slug,
                    local_name=dest.local_name,
                    tagline=dest.summary,
                    state_name=st_name,
                    state_code=st_code,
                    latitude=dest.latitude,
                    longitude=dest.longitude,
                    aliases=[],
                    famous_places=famous,
                ),
            )
        )

    scored_spotlights.sort(key=lambda item: (-item[0], -item[1], item[2].district_name.lower()))
    return [item[2] for item in scored_spotlights[:limit]]

