"""Confere a chave de API e cria o formulário de inspeção, se ele ainda não existir."""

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
    eu = api.get("/auth/me").raise_for_status().json()
    organizacao = eu["memberships"][0]
    print(f"Organização: {organizacao['org_slug']}")
    print(f"Papel da chave: {organizacao['role']}")

    definicao = json.loads(Path("formulario.json").read_text(encoding="utf-8"))
    resposta = api.get(f"/surveys/{definicao['slug']}")
    criado = resposta.status_code == 404
    if criado:
        resposta = api.post("/surveys", json=definicao)
    formulario = resposta.raise_for_status().json()

    estado = "criado" if criado else "já existia"
    print(f"Formulário {estado}: {formulario['name']}, revisão {formulario['revision']}")
    campos = formulario["schema"]["properties"]
    for chave in formulario["schema"]["x-terranode-order"]:
        print(f"  {chave:<19} {campos[chave].get('title') or ''}")


if __name__ == "__main__":
    try:
        main()
    except httpx.HTTPStatusError as erro:
        pedido = erro.request
        sys.exit(f"Erro {erro.response.status_code} em {pedido.method} {pedido.url.path}: {erro.response.text}")
