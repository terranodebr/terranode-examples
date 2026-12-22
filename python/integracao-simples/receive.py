"""Receives TerraNode webhooks and writes a maintenance note for each non-conforming pole."""

import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import httpx
from standardwebhooks.webhooks import Webhook, WebhookVerificationError

api = httpx.Client(
    base_url=os.environ["TN_API_URL"] + "/api/v1",
    headers={"Authorization": f"Bearer {os.environ['TN_TOKEN']}"},
)
webhook = Webhook(os.environ["TERRANODE_WEBHOOK_SECRET"])

DATA = Path("data")
NOTES = DATA / "notes.jsonl"
RECEIVED = DATA / "received.txt"
lock = threading.Lock()


def already_received(message_id):
    return RECEIVED.exists() and message_id in RECEIVED.read_text().split()


def batch_responses(project, batch):
    """The responses a batch brought in, one page at a time."""
    read = 0
    while True:
        page = api.get(
            f"/projects/{project}/responses", params={"batch": batch, "offset": read}
        ).raise_for_status().json()
        yield from page["results"]
        read += len(page["results"])
        if not page["results"] or read >= page["count"]:
            return


def write_notes(message_id, message):
    project = message["data"]["project"]["id"]
    batch = message["data"]["subject"]["id"]
    notes = []
    for item in batch_responses(project, batch):
        if item.get("removed"):
            continue
        response = api.get(f"/projects/{project}/responses/{item['id']}").raise_for_status().json()
        answers = response["result"]
        if answers.get("situacao") != "Não conforme":
            continue
        notes.append(
            {
                "pole": answers.get("numero_do_poste"),
                "component": answers.get("componente"),
                "severity": answers.get("severidade"),
                "damage_description": answers.get("descricao_do_dano"),
                "remarks": answers.get("observacao"),
                "photos": len(response["media"]),
                "response": response["label"],
                "inspected_by": response["collector"]["name"],
                "inspected_at": response["collection_end_date"],
                "location": response["geometry"],
            }
        )

    # The notes and the message id are written together, after everything worked.
    # If something fails earlier, nothing is left half done and the delivery can be resent.
    with lock:
        if already_received(message_id):
            return
        DATA.mkdir(exist_ok=True)
        with NOTES.open("a", encoding="utf-8") as file:
            for note in notes:
                file.write(json.dumps(note, ensure_ascii=False) + "\n")
        with RECEIVED.open("a", encoding="utf-8") as file:
            file.write(message_id + "\n")
    print(f"Batch {batch}: {len(notes)} maintenance notes", flush=True)


class Receiver(BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        headers = {name.lower(): value for name, value in self.headers.items()}
        try:
            # The signature is checked against the body as it arrived, before parsing the JSON.
            message = webhook.verify(body, headers)
        except WebhookVerificationError:
            self.send_response(401)
            self.end_headers()
            return

        # Answer first and work later: TerraNode waits 10 seconds for the response.
        self.send_response(200)
        self.end_headers()

        message_id = headers["webhook-id"]
        print(f"Received {message['type']} ({message_id})", flush=True)
        if message["type"] == "batch.completed" and not already_received(message_id):
            threading.Thread(target=write_notes, args=(message_id, message)).start()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print("Waiting for webhooks on port 8000", flush=True)
    ThreadingHTTPServer(("0.0.0.0", 8000), Receiver).serve_forever()
