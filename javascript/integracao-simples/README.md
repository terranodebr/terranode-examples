# Integração simples, em JavaScript

Confere a chave de API e cria o formulário de inspeção de postes no TerraNode.

## Como rodar

Copie o `.env.example` para `.env` e cole o segredo da chave em `TN_TOKEN`.

```bash
cp .env.example .env
docker build -t integracao .
docker run --rm --env-file .env integracao preparar
```

O `preparar` só cria o formulário se ele ainda não existir. Rodar de novo lista os campos do formulário que já está na organização.

## Arquivos

- `preparar.js` é o comando.
- `formulario.json` é o formulário de inspeção, enviado como corpo do `POST /surveys`.
- `.env.example` traz as duas variáveis que o comando lê: `TN_API_URL` e `TN_TOKEN`.

Não há dependências. O comando usa o `fetch` do Node 22.
