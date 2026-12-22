// Confere a chave de API e cria o formulário de inspeção, se ele ainda não existir.

import { readFile } from "node:fs/promises";

const base = `${process.env.TN_API_URL}/api/v1`;

function api(caminho, { method = "GET", body } = {}) {
  return fetch(base + caminho, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.TN_TOKEN}`,
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
  });
}

async function json(resposta) {
  if (!resposta.ok) {
    const caminho = new URL(resposta.url).pathname;
    throw new Error(`Erro ${resposta.status} em ${caminho}: ${await resposta.text()}`);
  }
  return resposta.json();
}

async function main() {
  const eu = await json(await api("/auth/me"));
  const organizacao = eu.memberships[0];
  console.log(`Organização: ${organizacao.org_slug}`);
  console.log(`Papel da chave: ${organizacao.role}`);

  const definicao = JSON.parse(await readFile("formulario.json", "utf8"));
  let resposta = await api(`/surveys/${definicao.slug}`);
  const criado = resposta.status === 404;
  if (criado) {
    resposta = await api("/surveys", { method: "POST", body: definicao });
  }
  const formulario = await json(resposta);

  const estado = criado ? "criado" : "já existia";
  console.log(`Formulário ${estado}: ${formulario.name}, revisão ${formulario.revision}`);
  const campos = formulario.schema.properties;
  for (const chave of formulario.schema["x-terranode-order"]) {
    console.log(`  ${chave.padEnd(19)} ${campos[chave].title ?? ""}`);
  }
}

try {
  await main();
} catch (erro) {
  console.error(erro.message);
  process.exit(1);
}
