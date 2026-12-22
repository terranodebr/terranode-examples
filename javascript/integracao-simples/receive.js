// Receives TerraNode webhooks and writes a maintenance note for each non-conforming pole.

import { appendFile, mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { Webhook } from "standardwebhooks";

const baseUrl = `${process.env.TN_API_URL}/api/v1`;
const webhook = new Webhook(process.env.TERRANODE_WEBHOOK_SECRET);

const NOTES = "data/notes.jsonl";
const RECEIVED = "data/received.txt";

async function api(path) {
  const response = await fetch(baseUrl + path, {
    headers: { Authorization: `Bearer ${process.env.TN_TOKEN}` },
  });
  if (!response.ok) {
    throw new Error(`Error ${response.status} on ${path}: ${await response.text()}`);
  }
  return response.json();
}

async function alreadyReceived(messageId) {
  const received = await readFile(RECEIVED, "utf8").catch(() => "");
  return received.split("\n").includes(messageId);
}

// The responses a batch brought in, one page at a time.
async function* batchResponses(project, batch) {
  let read = 0;
  while (true) {
    const page = await api(`/projects/${project}/responses?batch=${batch}&offset=${read}`);
    yield* page.results;
    read += page.results.length;
    if (page.results.length === 0 || read >= page.count) return;
  }
}

async function writeNotes(messageId, message) {
  const project = message.data.project.id;
  const batch = message.data.subject.id;
  const notes = [];
  for await (const item of batchResponses(project, batch)) {
    if (item.removed) continue;
    const response = await api(`/projects/${project}/responses/${item.id}`);
    const answers = response.result;
    if (answers.situacao !== "Não conforme") continue;
    notes.push({
      pole: answers.numero_do_poste ?? null,
      component: answers.componente ?? null,
      severity: answers.severidade ?? null,
      damage_description: answers.descricao_do_dano ?? null,
      remarks: answers.observacao ?? null,
      photos: response.media.length,
      response: response.label,
      inspected_by: response.collector.name,
      inspected_at: response.collection_end_date,
      location: response.geometry,
    });
  }

  // The notes and the message id are written together, after everything worked.
  // If something fails earlier, nothing is left half done and the delivery can be resent.
  if (await alreadyReceived(messageId)) return;
  await mkdir("data", { recursive: true });
  await appendFile(NOTES, notes.map((note) => JSON.stringify(note) + "\n").join(""));
  await appendFile(RECEIVED, messageId + "\n");
  console.log(`Batch ${batch}: ${notes.length} maintenance notes`);
}

const server = createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = Buffer.concat(chunks).toString("utf8");

  let message;
  try {
    // The signature is checked against the body as it arrived, before parsing the JSON.
    message = webhook.verify(body, request.headers);
  } catch {
    response.writeHead(401).end();
    return;
  }

  // Answer first and work later: TerraNode waits 10 seconds for the response.
  response.writeHead(200).end();

  const messageId = request.headers["webhook-id"];
  console.log(`Received ${message.type} (${messageId})`);
  if (message.type === "batch.completed" && !(await alreadyReceived(messageId))) {
    writeNotes(messageId, message).catch((error) => console.error(error.message));
  }
});

server.listen(8000, "0.0.0.0", () => console.log("Waiting for webhooks on port 8000"));
