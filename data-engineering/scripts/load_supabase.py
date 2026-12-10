"""Stage 6 & 7: Incremental idempotent database loader & ETL telemetry logger."""

from __future__ import annotations

import importlib.util
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from sqlalchemy import select

_ROOT = Path(__file__).resolve().parents[1]
_COMMON_SPEC = importlib.util.spec_from_file_location("etl_common", _ROOT / "pipelines" / "etl_common.py")
etl_common = importlib.util.module_from_spec(_COMMON_SPEC)
assert _COMMON_SPEC and _COMMON_SPEC.loader
_COMMON_SPEC.loader.exec_module(etl_common)

_CLEANER_SPEC = importlib.util.spec_from_file_location("cleaner", _ROOT / "transformations" / "cleaner.py")
cleaner = importlib.util.module_from_spec(_CLEANER_SPEC)
assert _CLEANER_SPEC and _CLEANER_SPEC.loader
_CLEANER_SPEC.loader.exec_module(cleaner)

from backend.app.core.database import SessionLocal, init_db
from backend.app.models.entities import (
    Attraction,
    AttractionImage,
    City,
    DataIngestionLog,
    DataSource,
    Destination,
    DestinationCategory,
    District,
    State,
)


def load_curated_data(
    database_url: Optional[str] = None,
    curated_destinations: Optional[List[Dict[str, Any]]] = None,
    stats: Optional[Dict[str, int]] = None,
) -> Dict[str, int]:
    """Load States/UTs, Districts, Cities, Destinations, and Attractions idempotently in batches."""
    logger = etl_common.get_etl_logger("etl.load_supabase")

    if database_url:
        from sqlalchemy.orm import sessionmaker
        from backend.app.core.database import build_engine
        eng = build_engine(database_url)
        init_db(eng)
        session_factory = sessionmaker(bind=eng, autoflush=False, autocommit=False, expire_on_commit=False)
    else:
        init_db()
        session_factory = SessionLocal

    raw_states = etl_common.read_json(etl_common.RAW_DIR / "states_raw.json")
    curated = (
        curated_destinations
        if curated_destinations is not None
        else etl_common.read_json(etl_common.CURATED_DIR / "destinations_curated.json")
    )

    counts = {
        "sources": 0,
        "categories": 0,
        "states": 0,
        "districts": 0,
        "cities": 0,
        "destinations": 0,
        "attractions": 0,
    }

    now = datetime.now(timezone.utc)
    with session_factory() as db:
        # 1. Pre-load existing entities in bulk (avoids hundreds of WAN round-trips)
        source_by_name = {s.name: s for s in db.scalars(select(DataSource)).all()}
        cat_by_slug = {c.slug: c for c in db.scalars(select(DestinationCategory)).all()}
        state_by_code = {s.code: s for s in db.scalars(select(State)).all()}
        district_by_slug = {d.slug: d for d in db.scalars(select(District)).all()}
        city_by_slug = {c.slug: c for c in db.scalars(select(City)).all()}
        dest_by_slug = {d.slug: d for d in db.scalars(select(Destination)).all()}
        attr_by_slug = {a.slug: a for a in db.scalars(select(Attraction)).all()}
        primary_img_by_dest_id = {
            img.destination_id: img
            for img in db.scalars(
                select(AttractionImage).where(
                    AttractionImage.attraction_id.is_(None),
                    AttractionImage.is_primary.is_(True),
                )
            ).all()
        }

        # Tier 1: Data sources & categories
        for item in raw_states["sources"]:
            obj = source_by_name.get(item["name"])
            if obj is None:
                obj = DataSource(name=item["name"], source_type=item["source_type"])
                db.add(obj)
                source_by_name[obj.name] = obj
            obj.base_url = item.get("base_url")
            obj.license_info = item.get("license_info")
            obj.attribution_text = item.get("attribution_text")
            obj.is_active = True
            obj.last_checked_at = now
            counts["sources"] += 1

        default_source = source_by_name.get("State & UT Tourism Portals Registry") or next(iter(source_by_name.values()))

        for item in raw_states["categories"]:
            obj = cat_by_slug.get(item["slug"])
            if obj is None:
                obj = DestinationCategory(slug=item["slug"], name=item["name"])
                db.add(obj)
                cat_by_slug[obj.slug] = obj
            obj.name = item["name"]
            obj.description = item.get("description")
            obj.icon_name = item.get("icon_name")
            obj.display_order = item.get("display_order", 0)
            counts["categories"] += 1

        db.flush()

        # Tier 2: All 36 Indian States & UTs
        for st in raw_states["states"]:
            obj = state_by_code.get(st["code"])
            if obj is None:
                obj = State(
                    code=st["code"],
                    name=st["name"],
                    slug=st["slug"],
                    territory_type=st["territory_type"],
                    region=st["region"],
                    capital=st["capital"],
                    introduction=st["introduction"],
                )
                db.add(obj)
                state_by_code[obj.code] = obj
            obj.name = st["name"]
            obj.slug = st["slug"]
            obj.local_name = st.get("local_name")
            obj.territory_type = st["territory_type"]
            obj.region = st["region"]
            obj.capital = st["capital"]
            obj.tagline = st.get("tagline")
            obj.introduction = st["introduction"]
            obj.popular_cities = st.get("popular_cities", [])
            obj.cultural_highlights = st.get("cultural_highlights", [])
            obj.local_food = st.get("local_food", [])
            obj.recommended_duration_days = st.get("recommended_duration_days")
            obj.best_visiting_season = st.get("best_visiting_season")
            obj.best_season_source = st.get("best_season_source")
            obj.best_season_qualification = st.get("best_season_qualification")
            obj.latitude = st.get("latitude")
            obj.longitude = st.get("longitude")
            obj.hero_image_url = st.get("hero_image_url")
            obj.image_attribution = st.get("image_attribution")
            obj.verification_status = "verified"
            obj.source_id = default_source.id
            counts["states"] += 1

        db.flush()

        # Tier 3: Districts (38 preserved TN districts + pan-India districts)
        tn_state = state_by_code["TN"]
        tn_legacy_source = source_by_name.get("Namma TN Guide Legacy Curated Dataset", default_source)

        for td in raw_states["tn_districts"]:
            slug = td["slug"]
            obj = district_by_slug.get(slug)
            if obj is None:
                obj = District(state_id=tn_state.id, name=td["name_en"], slug=slug)
                db.add(obj)
                district_by_slug[slug] = obj
            obj.state_id = tn_state.id
            obj.name = td["name_en"]
            obj.local_name = td.get("name_ta")
            obj.tagline = td.get("tagline_en")
            obj.aliases = [a if a != "சிவகflow" else "சிவகாசி" for a in td.get("aliases", [])]
            coords = td.get("coords") or []
            obj.latitude = float(coords[0]) if len(coords) == 2 else None
            obj.longitude = float(coords[1]) if len(coords) == 2 else None
            obj.hero_image_url = td.get("hero_image")
            obj.image_attribution = f"{td.get('photographer', '')} ({td.get('source', 'Wikimedia Commons')})"
            obj.verification_status = "verified"
            obj.source_id = tn_legacy_source.id
            counts["districts"] += 1

        for dest_item in curated:
            state_obj = state_by_code[dest_item["state_code"]]
            d_slug = dest_item["district_slug"]
            if d_slug not in district_by_slug:
                dist_obj = District(
                    state_id=state_obj.id,
                    name=dest_item["district_name"],
                    slug=d_slug,
                    latitude=dest_item.get("latitude"),
                    longitude=dest_item.get("longitude"),
                    verification_status="verified",
                    source_id=default_source.id,
                )
                db.add(dist_obj)
                district_by_slug[d_slug] = dist_obj
                counts["districts"] += 1

        db.flush()

        # Tier 4: Cities
        for dest_item in curated:
            if not dest_item.get("city_name"):
                continue
            state_obj = state_by_code[dest_item["state_code"]]
            dist_obj = district_by_slug[dest_item["district_slug"]]
            city_slug = cleaner.slugify(f"{state_obj.code}-{dest_item['city_name']}")
            if city_slug not in city_by_slug:
                city_obj = City(
                    state_id=state_obj.id,
                    district_id=dist_obj.id,
                    name=dest_item["city_name"],
                    slug=city_slug,
                    is_major_hub=True,
                    latitude=dest_item.get("latitude"),
                    longitude=dest_item.get("longitude"),
                    verification_status="verified",
                    source_id=default_source.id,
                )
                db.add(city_obj)
                city_by_slug[city_slug] = city_obj
                counts["cities"] += 1

        db.flush()

        # Tier 5: Destinations
        for dest_item in curated:
            state_obj = state_by_code[dest_item["state_code"]]
            dist_obj = district_by_slug[dest_item["district_slug"]]
            city_obj = (
                city_by_slug.get(cleaner.slugify(f"{state_obj.code}-{dest_item['city_name']}"))
                if dest_item.get("city_name")
                else None
            )
            src_obj = source_by_name.get(dest_item.get("source_name", ""), default_source)
            cat_obj = cat_by_slug.get(dest_item.get("category_slug", "cultural-heritage"))

            dest_obj = dest_by_slug.get(dest_item["slug"])
            if dest_obj is None:
                dest_obj = Destination(
                    state_id=state_obj.id,
                    name=dest_item["name"],
                    slug=dest_item["slug"],
                    summary=dest_item["summary"],
                    description=dest_item["description"],
                )
                db.add(dest_obj)
                dest_by_slug[dest_obj.slug] = dest_obj

            dest_obj.state_id = state_obj.id
            dest_obj.district_id = dist_obj.id
            dest_obj.city_id = city_obj.id if city_obj else None
            dest_obj.category_id = cat_obj.id if cat_obj else None
            dest_obj.name = dest_item["name"]
            dest_obj.local_name = dest_item.get("local_name")
            dest_obj.summary = dest_item["summary"]
            dest_obj.description = dest_item["description"]
            dest_obj.address = dest_item.get("address")
            dest_obj.latitude = dest_item.get("latitude")
            dest_obj.longitude = dest_item.get("longitude")
            dest_obj.estimated_visit_duration_minutes = dest_item.get("estimated_visit_duration_minutes")
            dest_obj.recommended_duration_text = dest_item.get("recommended_duration_text")
            dest_obj.best_visiting_season = dest_item.get("best_visiting_season")
            dest_obj.best_season_source = dest_item.get("best_season_source")
            dest_obj.budget_tier = dest_item.get("budget_tier", "moderate")
            dest_obj.activities = dest_item.get("activities", [])
            dest_obj.tags = dest_item.get("tags", [])
            dest_obj.hero_image_url = dest_item.get("hero_image_url")
            dest_obj.image_attribution = dest_item.get("image_attribution")
            dest_obj.is_featured = bool(dest_item.get("is_featured", False))
            dest_obj.is_trending = bool(dest_item.get("is_trending", False))
            dest_obj.popularity_score = int(dest_item.get("popularity_score", 0))
            dest_obj.verification_status = "verified"
            dest_obj.source_id = src_obj.id
            dest_obj.last_verified_at = now
            counts["destinations"] += 1

        db.flush()

        # Tier 6: Primary images, verified attractions & ETL telemetry log
        for dest_item in curated:
            dest_obj = dest_by_slug[dest_item["slug"]]
            src_obj = source_by_name.get(dest_item.get("source_name", ""), default_source)
            cat_obj = cat_by_slug.get(dest_item.get("category_slug", "cultural-heritage"))

            if dest_obj.hero_image_url:
                existing_primary = primary_img_by_dest_id.get(dest_obj.id)
                if existing_primary is None:
                    img = AttractionImage(
                        destination_id=dest_obj.id,
                        image_url=dest_obj.hero_image_url,
                        thumbnail_url=dest_obj.hero_image_url,
                        caption=dest_obj.name,
                        photographer=dest_obj.image_attribution,
                        license_name="Wikimedia Commons / Open Attribution",
                        source_name=src_obj.name,
                        is_primary=True,
                        verification_status="verified",
                    )
                    db.add(img)
                    primary_img_by_dest_id[dest_obj.id] = img
                else:
                    existing_primary.image_url = dest_obj.hero_image_url
                    existing_primary.thumbnail_url = dest_obj.hero_image_url
                    existing_primary.caption = dest_obj.name
                    existing_primary.photographer = dest_obj.image_attribution
                    existing_primary.license_name = "Wikimedia Commons / Open Attribution"
                    existing_primary.source_name = src_obj.name
                    existing_primary.verification_status = "verified"

            for attr in dest_item.get("attractions", []):
                attr_cat = cat_by_slug.get(attr.get("category_slug", ""), cat_obj)
                attr_obj = attr_by_slug.get(attr["slug"])
                if attr_obj is None:
                    attr_obj = Attraction(
                        destination_id=dest_obj.id,
                        name=attr["name"],
                        slug=attr["slug"],
                        description=attr["description"],
                    )
                    db.add(attr_obj)
                    attr_by_slug[attr_obj.slug] = attr_obj
                attr_obj.destination_id = dest_obj.id
                attr_obj.category_id = attr_cat.id if attr_cat else None
                attr_obj.name = attr["name"]
                attr_obj.local_name = attr.get("local_name")
                attr_obj.description = attr["description"]
                attr_obj.address = attr.get("address")
                attr_obj.latitude = attr.get("latitude")
                attr_obj.longitude = attr.get("longitude")
                attr_obj.estimated_visit_minutes = attr.get("estimated_visit_minutes")
                attr_obj.visiting_hours = attr.get("visiting_hours")
                attr_obj.entry_fee_info = attr.get("entry_fee_info")
                attr_obj.tips = attr.get("tips")
                attr_obj.verification_status = "verified"
                attr_obj.source_id = src_obj.id
                attr_obj.last_verified_at = now
                counts["attractions"] += 1

        telemetry = stats or {}
        db.add(DataIngestionLog(
            source_id=default_source.id,
            pipeline_name="yatraverse_india_tourism_etl",
            stage="load_curated",
            status="completed",
            records_extracted=telemetry.get("extracted", len(curated)),
            records_validated=telemetry.get("validated", len(curated)),
            records_duplicates=telemetry.get("duplicates", 0),
            records_loaded=counts["destinations"] + counts["states"] + counts["attractions"],
            records_rejected=telemetry.get("rejected", 0),
            metadata_json=counts,
            started_at=now,
            finished_at=datetime.now(timezone.utc),
        ))
        db.commit()

    logger.info(f"Loaded curated dataset into database: {counts}")
    return counts


if __name__ == "__main__":
    load_curated_data()
