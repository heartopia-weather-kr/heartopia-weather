"""Generate the static, date-indexed forecast distributed with the site."""
import argparse
import json
import re
from datetime import date
from pathlib import Path
from tempfile import NamedTemporaryFile

import weather

OUTPUT = weather.ROOT / "annual-weather.json"


def forecast_days():
    tables = {
        int(path.stem.removeprefix("weather-")): weather.load_year(int(path.stem[-4:]))
        for path in sorted((weather.ROOT / "data").glob("weather-*.json"))
        if re.fullmatch(r"weather-[0-9]{4}", path.stem)
    }
    provisional = {
        f"{year:04d}-{row['month']:02d}-{row['day']:02d}"
        for year in tables
        for row in json.loads((weather.ROOT / "data" / f"weather-{year}.json").read_text(encoding="utf-8"))
        if row.get("provisional") is True
    }
    days = {}
    for table in tables.values():
        for key in sorted(table):
            forecast = weather.build_day(date.fromisoformat(key), tables, include_ids=True)
            del forecast["periods"]
            if key in provisional:
                forecast["provisional"] = True
            days[key] = forecast
    return days


def annual_data(basis_date, days, checked_date):
    unknown = weather.build_day(date(2026, 1, 1), {}, include_ids=True)
    return {
        "version": 1,
        "basisDate": basis_date,
        "checkedDate": checked_date,
        "days": days,
        "unknownWeather": unknown["weather"],
        "unknownStatus": unknown["status"],
    }


def encode(payload):
    def inline(value):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

    days = ",\n".join(f"    {inline(day)}: {inline(forecast)}" for day, forecast in payload["days"].items())
    fields = [f"  {inline(key)}: {inline(value)}" for key, value in payload.items() if key != "days"]
    fields.append(f'  "days": {{\n{days}\n  }}')
    return "{\n" + ",\n".join(fields) + "\n}\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--basis-date", type=date.fromisoformat)
    mode.add_argument("--check", action="store_true")
    parser.add_argument("--checked-date", type=date.fromisoformat,
                        help="KST date when the source was actually verified")
    args = parser.parse_args()
    existing = OUTPUT.read_text(encoding="utf-8") if OUTPUT.exists() else None
    previous = json.loads(existing) if existing else None
    days = forecast_days()
    if not days:
        parser.error("No annual sources found.")
    if args.check:
        if args.checked_date or not previous:
            parser.error("Check requires an existing file and no date overrides.")
        checked = previous.get("checkedDate")
        if not checked or date.fromisoformat(checked) < date.fromisoformat(previous["basisDate"]):
            parser.error("Invalid confirmation date.")
        if annual_data(previous["basisDate"], days, checked) != previous:
            parser.error("Annual display data is out of date.")
        return

    def hourly_ids(records):
        return {key: [item["id"] for item in day["weather"]] for key, day in records.items()}

    basis = args.basis_date.isoformat()
    if previous and hourly_ids(days) == hourly_ids(previous["days"]):
        basis = previous["basisDate"]
    elif previous and basis < previous["basisDate"]:
        parser.error("The basis date cannot precede the previous release.")
    checked = (args.checked_date or args.basis_date).isoformat()
    if checked < basis or (previous and checked < previous.get("checkedDate", basis)):
        parser.error("The confirmation date cannot precede the source or last check.")
    content = encode(annual_data(basis, days, checked))
    if content != existing:
        with NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=OUTPUT.parent, delete=False) as stream:
            temp = Path(stream.name)
            stream.write(content)
        temp.replace(OUTPUT)
    print(f"{len(days)} calendar dates, basis date {basis}")


if __name__ == "__main__":
    main()
