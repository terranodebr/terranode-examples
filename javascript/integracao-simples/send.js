// Uploads the list of poles and creates the inspection project for this round.

import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

const baseUrl = `${process.env.TN_API_URL}/api/v1`;

function api(path, { method = "GET", body } = {}) {
  return fetch(baseUrl + path, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.TN_TOKEN}`,
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
  });
}

async function json(response) {
  if (!response.ok) {
    const path = new URL(response.url).pathname;
    throw new Error(`Error ${response.status} on ${path}: ${await response.text()}`);
  }
  return response.json();
}

const CATALOG = { name: "Postes para inspeção", slug: "postes-para-inspecao", visibility: "private" };
const POLES_FILE = "poles.csv";

async function ensureCatalog() {
  const response = await api(`/catalogs/${CATALOG.slug}`);
  if (response.status === 404) {
    await json(await api("/catalogs", { method: "POST", body: CATALOG }));
  }
}

// Creates the upload, sends the file and waits for processing. Returns the data source id.
async function uploadFile(name) {
  const content = await readFile(POLES_FILE);
  const uploads = `/catalogs/${CATALOG.slug}/uploads`;
  let upload = await json(
    await api(uploads, {
      method: "POST",
      body: { filename: name, content_type: "text/csv", size_bytes: content.length },
    }),
  );

  // The upload URL lasts 15 minutes and only takes the Content-Type declared above.
  const put = await fetch(upload.upload_url, {
    method: "PUT",
    headers: { "Content-Type": "text/csv" },
    body: content,
  });
  if (!put.ok) {
    throw new Error(`Error ${put.status} while sending the file.`);
  }

  const deadline = Date.now() + 300_000;
  while (!["ready", "failed"].includes(upload.status)) {
    if (Date.now() > deadline) throw new Error("File processing took more than 5 minutes.");
    await sleep(2000);
    upload = await json(await api(`${uploads}/${upload.id}`));
  }
  if (upload.status === "failed") {
    throw new Error(`TerraNode could not read the file: ${upload.error_message}`);
  }
  return upload.data_source_ids[0];
}

// A rectangle around the poles, with about 200 meters to spare.
async function polesArea(margin = 0.002) {
  const [header, ...rows] = (await readFile(POLES_FILE, "utf8")).trim().split("\n");
  const columns = header.split(",");
  const column = (name) => rows.map((row) => Number(row.split(",")[columns.indexOf(name)]));
  const lons = column("longitude");
  const lats = column("latitude");
  const west = Math.min(...lons) - margin;
  const east = Math.max(...lons) + margin;
  const south = Math.min(...lats) - margin;
  const north = Math.max(...lats) + margin;
  const corners = [[west, south], [east, south], [east, north], [west, north], [west, south]];
  return { type: "Polygon", coordinates: [corners] };
}

// The user ids of the people listed in the variable, looked up by email among the members.
async function people(variable) {
  const ids = [];
  for (const email of (process.env[variable] ?? "").split(",").map((item) => item.trim())) {
    if (!email) continue;
    const query = new URLSearchParams({ email });
    const { results } = await json(await api(`/organizations/members?${query}`));
    if (results.length === 0) throw new Error(`${email} is not a member of the organization.`);
    ids.push(results[0].user_id);
  }
  return ids;
}

async function main() {
  const today = new Date().toISOString().slice(0, 10);
  const form = JSON.parse(await readFile("form.json", "utf8")).slug;

  const collectors = await people("TN_COLLECTORS");
  const managers = await people("TN_MANAGERS");

  await ensureCatalog();
  const dataSource = await uploadFile(`postes-${today}.csv`);
  console.log(`List uploaded to catalog ${CATALOG.slug}`);

  const project = await json(
    await api("/projects", {
      method: "POST",
      body: {
        name: `Inspeção de postes ${today}`,
        status: "running",
        geometry: await polesArea(),
        layers: [{ name: "Postes", catalog_ref: CATALOG.slug, data_source_ref: dataSource }],
        members: [
          ...collectors.map((person) => ({ user_id: person, role: "collector" })),
          ...managers.map((person) => ({ user_id: person, role: "manager" })),
        ],
        participating_surveys: [{ survey_ref: form, member_user_ids: collectors }],
      },
    }),
  );

  console.log(`Project created: ${project.name}`);
  console.log(`  slug: ${project.slug}`);
  console.log(`  status: ${project.status}`);
  console.log(`  collectors: ${collectors.length}`);
  console.log(`  managers: ${managers.length}`);
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
