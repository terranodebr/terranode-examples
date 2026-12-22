"""Checks the API key and creates the inspection form if it does not exist yet."""

import json
import os
import sys
from pathlib import Path

import httpx

api = httpx.Client(
    base_url=os.environ["TN_API_URL"] + "/api/v1",
    headers={"Authorization": f"Bearer {os.environ['TN_TOKEN']}"},
)


def main():
    me = api.get("/auth/me").raise_for_status().json()
    membership = me["memberships"][0]
    print(f"Organization: {membership['org_slug']}")
    print(f"Key role: {membership['role']}")

    definition = json.loads(Path("form.json").read_text(encoding="utf-8"))
    response = api.get(f"/surveys/{definition['slug']}")
    created = response.status_code == 404
    if created:
        response = api.post("/surveys", json=definition)
    form = response.raise_for_status().json()

    state = "created" if created else "already exists"
    print(f"Form {state}: {form['name']}, revision {form['revision']}")
    fields = form["schema"]["properties"]
    for key in form["schema"]["x-terranode-order"]:
        print(f"  {key:<19} {fields[key].get('title') or ''}")


if __name__ == "__main__":
    try:
        main()
    except httpx.HTTPStatusError as error:
        request = error.request
        sys.exit(f"Error {error.response.status_code} on {request.method} {request.url.path}: {error.response.text}")
