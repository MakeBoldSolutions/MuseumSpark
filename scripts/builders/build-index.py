#!/usr/bin/env python3
"""
Build consolidated museum index from state JSON files.

This script:
1. Reads all state JSON files from data/states/
2. Combines them into a single array
3. Validates MRD-aligned fields (time_needed enum, art-only scoring)
4. Calculates nearby_museum_count for each museum (always recomputed)
5. Sets is_scored; priority scores are copied from the state files, where
   scripts/phases/phase3_priority.py (MRD v3.1.T) is the only place that calculates them
6. Writes the result to data/index/all-museums.json

Usage:
    python build-index.py
"""

import json
import sys
from pathlib import Path
from datetime import datetime, timezone
from collections import defaultdict
from typing import Optional

from pydantic import BaseModel, ConfigDict, ValidationError, field_validator, model_validator

def configure_console_output():
    """Use UTF-8 console streams on Windows when running as a script."""
    if sys.platform != 'win32':
        return

    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

# MRD Tier 1 cities (Major hubs)
TIER_1_CITIES = [
    "New York", "Los Angeles", "Chicago", "Houston", "Phoenix", "Philadelphia",
    "San Antonio", "San Diego", "Dallas", "San Jose", "Austin", "Jacksonville",
    "Fort Worth", "Columbus", "Charlotte", "San Francisco", "Indianapolis",
    "Seattle", "Denver", "Washington", "Boston", "Detroit", "Nashville",
    "Portland", "Las Vegas", "Memphis", "Louisville", "Baltimore", "Milwaukee",
    "Albuquerque", "Tucson", "Fresno", "Sacramento", "Kansas City", "Atlanta",
    "Miami", "Minneapolis", "Cleveland", "New Orleans", "Oakland", "Tampa",
    "Honolulu", "Omaha", "Wichita", "Arlington"
]

# MRD Tier 2 cities (Medium cities - special cultural significance)
TIER_2_SPECIAL = [
    "Santa Fe", "Williamsburg", "Annapolis", "Cambridge", "Berkeley",
    "Ann Arbor", "Asheville", "Savannah", "Charleston"
]

PRIMARY_DOMAIN_ALLOWED = {"Art", "History", "Science", "Culture", "Specialty", "Mixed"}
TIME_NEEDED_ALLOWED = {"Quick stop", "Half day", "Most of the Day", "All Day"}
TIME_NEEDED_SYNONYMS = {
    "quick stop (<1 hr)": "Quick stop",
    "quick stop (1-2 hours)": "Quick stop",
    "1-2 hours": "Quick stop",
    "<1 hr": "Quick stop",
    "half day (2-4 hours)": "Half day",
    "2-4 hours": "Half day",
    "half-day": "Half day",
    "most of day": "Most of the Day",
    "most of the day": "Most of the Day",
    "full day": "All Day",
    "full day (4+ hours)": "All Day",
    "4+ hours": "Most of the Day",
    "all day": "All Day",
}

def derive_primary_art(museum):
    """
    Derive primary_art from strength scores per MRD Section 4.9.
    Returns "Impressionist", "Modern/Contemporary", or None.
    """
    imp = museum.get('impressionist_strength')
    mod = museum.get('modern_contemporary_strength')
    
    if imp is None and mod is None:
        return None
    
    if imp is None:
        return "Modern/Contemporary"
    if mod is None:
        return "Impressionist"
    
    if imp > mod:
        return "Impressionist"
    elif mod > imp:
        return "Modern/Contemporary"
    else:
        # Tie: default to Modern/Contemporary
        return "Modern/Contemporary"


class MuseumRecord(BaseModel):
    model_config = ConfigDict(extra="allow")

    primary_domain: Optional[str] = None
    time_needed: Optional[str] = None
    impressionist_strength: Optional[int] = None
    modern_contemporary_strength: Optional[int] = None
    historical_context_score: Optional[int] = None

    @field_validator("primary_domain")
    @classmethod
    def validate_primary_domain(cls, v):
        if v is None:
            return v
        if v not in PRIMARY_DOMAIN_ALLOWED:
            raise ValueError(f"primary_domain must be one of {sorted(PRIMARY_DOMAIN_ALLOWED)}")
        return v

    @field_validator("time_needed")
    @classmethod
    def validate_time_needed(cls, v):
        if v is None:
            return v
        normalized = normalize_time_needed(v)
        if normalized is None:
            raise ValueError("time_needed must be one of the MRD enums: Quick stop, Half day, Most of the Day, All Day")
        return normalized

    @model_validator(mode="after")
    def check_art_scoring(self):
        # Relaxed validation: allow art scores if is_scoreable=True OR primary_domain="Art"
        # The new pipeline uses is_scoreable as the gatekeeper, not primary_domain
        extras = getattr(self, "__pydantic_extra__", {}) or {}
        is_scoreable = extras.get("is_scoreable", False)

        if self.primary_domain != "Art" and not is_scoreable:
            for field in (
                "impressionist_strength",
                "modern_contemporary_strength",
                "historical_context_score",
            ):
                if getattr(self, field) is not None:
                    raise ValueError(
                        "Art scoring fields (impressionist_strength/modern_contemporary_strength/"
                        "historical_context_score) must be empty when primary_domain is not 'Art' "
                        "and is_scoreable is not True"
                    )
        return self


def validate_and_normalize_museums(museums):
    """Validate museums against MRD guardrails and normalize time_needed.

    Raises on the first validation error to prevent writing non-compliant data.
    """
    validated = []
    for museum in museums:
        try:
            model = MuseumRecord.model_validate(museum)
        except ValidationError as exc:
            museum_id = museum.get("museum_id") or museum.get("museum_name") or "<unknown>"
            print(f"[ERROR] Validation failed for {museum_id}:")
            for err in exc.errors():
                loc = "->".join(str(p) for p in err.get("loc", []))
                print(f"  - {loc}: {err.get('msg')}")
            sys.exit(1)

        # Preserve extras while keeping normalized/validated fields
        extras = getattr(model, "__pydantic_extra__", {}) or {}
        merged = {**extras, **model.model_dump(exclude_none=False)}
        validated.append(merged)

    return validated


def compute_city_tier(city, state):
    """
    Compute city_tier per MRD Section 3.6.
    Returns 1 (Major hub), 2 (Medium city), or 3 (Small town).
    """
    if not city or city.strip().upper() in ['UNKNOWN', 'TBD', '']:
        return None
    
    city_normalized = city.strip()
    
    # Tier 1: Major hubs
    if city_normalized in TIER_1_CITIES:
        return 1
    
    # Tier 2: Special cultural significance
    if city_normalized in TIER_2_SPECIAL:
        return 2
    
    # Population-backed city tiering is implemented in dedicated enrichment phases;
    # this index builder intentionally uses a conservative default for unknown cities.
    return 3


def normalize_time_needed(value: Optional[str]) -> Optional[str]:
    """Normalize time_needed to MRD enum values or return None.

    Accepts common variants (e.g., "1-2 hours", "half day (2-4 hours)") and
    returns one of: "Quick stop (<1 hr)", "Half day", "Full day".
    """
    if not value:
        return None

    v = value.strip().lower()
    for allowed in TIME_NEEDED_ALLOWED:
        if v == allowed.lower():
            return allowed

    if v in TIME_NEEDED_SYNONYMS:
        return TIME_NEEDED_SYNONYMS[v]

    return None

def calculate_nearby_counts(museums):
    """
    Calculate nearby_museum_count for each museum by grouping by city.
    Returns a dictionary mapping (city, state_province) -> count
    """
    city_counts = defaultdict(int)

    # Count museums per city
    for museum in museums:
        city = museum.get('city', '')
        state = museum.get('state_province', '')
        key = (city, state)
        city_counts[key] += 1

    # Subtract 1 from each count (exclude the museum itself)
    return {key: max(0, count - 1) for key, count in city_counts.items()}

def mark_scored(museums):
    """Set is_scored from each museum's priority score. Returns the number of scored museums."""
    for museum in museums:
        museum['is_scored'] = museum.get('priority_score') is not None
    return sum(museum['is_scored'] for museum in museums)

def load_state_files(states_dir):
    """Load all state JSON files and extract museums."""
    all_museums = []
    state_count = 0

    state_files = sorted(states_dir.glob('*.json'))

    if not state_files:
        print(f"[ERROR] Error: No JSON files found in {states_dir}")
        sys.exit(1)

    for file_path in state_files:
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                data = json.load(f)

            museums = data.get('museums', [])
            all_museums.extend(museums)
            state_count += 1

            print(f"[OK] Loaded {len(museums)} museums from {file_path.name}")

        except json.JSONDecodeError as e:
            print(f"[ERROR] Error: Invalid JSON in {file_path}: {e}")
            sys.exit(1)
        except Exception as e:
            print(f"[ERROR] Error loading {file_path}: {e}")
            sys.exit(1)

    print(f"\n[OK] Loaded {len(all_museums)} museums from {state_count} state files")
    return all_museums

def main():
    # Determine script location and project root
    script_dir = Path(__file__).parent
    project_root = script_dir.parent.parent

    states_dir = project_root / 'data' / 'states'
    index_dir = project_root / 'data' / 'index'
    output_file = index_dir / 'all-museums.json'

    # Ensure index directory exists
    index_dir.mkdir(parents=True, exist_ok=True)

    print("=" * 60)
    print("MuseumSpark Index Builder")
    print("=" * 60)
    print()

    # Load all state files
    museums = load_state_files(states_dir)

    # Validate and normalize MRD-sensitive fields
    museums = validate_and_normalize_museums(museums)

    # Always recompute nearby museum counts (ignore any pre-filled values)
    print("\nCalculating nearby museum counts...")
    nearby_counts = calculate_nearby_counts(museums)

    for museum in museums:
        city = museum.get('city', '')
        state = museum.get('state_province', '')
        key = (city, state)
        museum['nearby_museum_count'] = nearby_counts.get(key, 0)

    print(f"[OK] Updated nearby_museum_count for {len(museums)} museums")

    # Compute MRD fields for all museums
    print("\nComputing MRD fields...")
    
    # Compute city_tier and primary_art for all museums
    for museum in museums:
        city = museum.get('city', '')
        state = museum.get('state_province', '')
        
        # Compute city_tier
        if museum.get('city_tier') is None:
            museum['city_tier'] = compute_city_tier(city, state)
        
        # Derive primary_art from strength scores (art museums only)
        if museum.get('primary_domain') == 'Art':
            if museum.get('primary_art') is None:
                museum['primary_art'] = derive_primary_art(museum)
        else:
            museum['primary_art'] = None
    
    print(f"[OK] Computed city_tier and primary_art for all museums")

    print(f"[OK] {mark_scored(museums)} museums have a priority score")

    # Build index file
    index_data = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "total_museums": len(museums),
        "museums": museums
    }

    # Write output file
    print(f"\nWriting index to {output_file}...")
    with open(output_file, 'w', encoding='utf-8') as f:
        json.dump(index_data, f, indent=2, ensure_ascii=False)

    print(f"[OK] Index file created: {output_file}")
    print(f"\n{'=' * 60}")
    print("Summary:")
    print(f"  Total museums: {len(museums)}")
    print(f"  Output file: {output_file}")
    print("=" * 60)
    print("\n Index build complete!")

if __name__ == '__main__':
    configure_console_output()
    main()
