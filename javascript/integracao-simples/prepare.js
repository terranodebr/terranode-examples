// Checks the API key and creates the inspection form if it does not exist yet.

import { readFile } from "node:fs/promises";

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

async function main() {
  const me = await json(await api("/auth/me"));
  const membership = me.memberships[0];
  console.log(`Organization: ${membership.org_slug}`);
  console.log(`Key role: ${membership.role}`);

  const definition = JSON.parse(await readFile("form.json", "utf8"));
  let response = await api(`/surveys/${definition.slug}`);
  const created = response.status === 404;
  if (created) {
    response = await api("/surveys", { method: "POST", body: definition });
  }
  const form = await json(response);

  const state = created ? "created" : "already exists";
  console.log(`Form ${state}: ${form.name}, revision ${form.revision}`);
  const fields = form.schema.properties;
  for (const key of form.schema["x-terranode-order"]) {
    console.log(`  ${key.padEnd(19)} ${fields[key].title ?? ""}`);
  }
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
