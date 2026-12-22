"""Uploads the list of poles and creates the inspection project for this round."""

import csv
import json
import os
import sys
import time
from datetime import date
from pathlib import Path

import httpx

api = httpx.Client(
    base_url=os.environ["TN_API_URL"] + "/api/v1",
    headers={"Authorization": f"Bearer {os.environ['TN_TOKEN']}"},
)

CATALOG = {"name": "Postes para inspeção", "slug": "postes-para-inspecao", "visibility": "private"}
POLES_FILE = Path("poles.csv")


def ensure_catalog():
    if api.get(f"/catalogs/{CATALOG['slug']}").status_code == 404:
        api.post("/catalogs", json=CATALOG).raise_for_status()


def upload_file(name):
    """Creates the upload, sends the file and waits for processing. Returns the data source id."""
    content = POLES_FILE.read_bytes()
    uploads = f"/catalogs/{CATALOG['slug']}/uploads"
    upload = api.post(
        uploads,
        json={"filename": name, "content_type": "text/csv", "size_bytes": len(content)},
    ).raise_for_status().json()

    # The upload URL lasts 15 minutes and only takes the Content-Type declared above.
    httpx.put(
        upload["upload_url"], content=content, headers={"Content-Type": "text/csv"}
    ).raise_for_status()

    deadline = time.monotonic() + 300
    while upload["status"] not in ("ready", "failed"):
        if time.monotonic() > deadline:
            sys.exit("File processing took more than 5 minutes.")
        time.sleep(2)
        upload = api.get(f"{uploads}/{upload['id']}").raise_for_status().json()
    if upload["status"] == "failed":
        sys.exit(f"TerraNode could not read the file: {upload['error_message']}")
    return upload["data_source_ids"][0]


def poles_area(margin=0.002):
    """A rectangle around the poles, with about 200 meters to spare."""
    with POLES_FILE.open(encoding="utf-8", newline="") as file:
        poles = list(csv.DictReader(file))
    lons = [float(pole["longitude"]) for pole in poles]
    lats = [float(pole["latitude"]) for pole in poles]
    west, east = min(lons) - margin, max(lons) + margin
    south, north = min(lats) - margin, max(lats) + margin
    corners = [[west, south], [east, south], [east, north], [west, north], [west, south]]
    return {"type": "Polygon", "coordinates": [corners]}


def people(variable):
    """The user ids of the people listed in the variable, looked up by email among the members."""
    ids = []
    for email in os.environ.get(variable, "").split(","):
        email = email.strip()
        if not email:
            continue
        response = api.get("/organizations/members", params={"email": email})
        members = response.raise_for_status().json()["results"]
        if not members:
            sys.exit(f"{email} is not a member of the organization.")
        ids.append(members[0]["user_id"])
    return ids


def main():
    today = date.today().isoformat()
    form = json.loads(Path("form.json").read_text(encoding="utf-8"))["slug"]

    collectors = people("TN_COLLECTORS")
    managers = people("TN_MANAGERS")

    ensure_catalog()
    data_source = upload_file(f"postes-{today}.csv")
    print(f"List uploaded to catalog {CATALOG['slug']}")

    project = api.post(
        "/projects",
        json={
            "name": f"Inspeção de postes {today}",
            "status": "running",
            "geometry": poles_area(),
            "layers": [
                {"name": "Postes", "catalog_ref": CATALOG["slug"], "data_source_ref": data_source}
            ],
            "members": [
                *({"user_id": person, "role": "collector"} for person in collectors),
                *({"user_id": person, "role": "manager"} for person in managers),
            ],
            "participating_surveys": [{"survey_ref": form, "member_user_ids": collectors}],
        },
    ).raise_for_status().json()

    print(f"Project created: {project['name']}")
    print(f"  slug: {project['slug']}")
    print(f"  status: {project['status']}")
    print(f"  collectors: {len(collectors)}")
    print(f"  managers: {len(managers)}")


if __name__ == "__main__":
    try:
        main()
    except httpx.HTTPStatusError as error:
        request = error.request
        sys.exit(f"Error {error.response.status_code} on {request.method} {request.url.path}: {error.response.text}")
