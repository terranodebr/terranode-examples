# Integração simples, em JavaScript

Prepara o formulário de inspeção de postes no TerraNode, cria um projeto com a lista de postes e recebe as inspeções por webhook.

## Como rodar

Copie o `.env.example` para `.env` e preencha as variáveis.

- `TN_API_URL` é o endereço da API.
- `TN_TOKEN` é o segredo da chave de API.
- `TN_COLLECTORS` são os e-mails de quem vai a campo, separados por vírgula.
- `TN_MANAGERS` são os e-mails de quem vai editar e concluir o projeto no painel.
- `TERRANODE_WEBHOOK_SECRET` é o segredo do webhook, que começa com `whsec_`.

As pessoas das duas listas precisam ser membros da organização.

```bash
cp .env.example .env
docker build -t integracao .
docker run --rm --env-file .env integracao prepare
docker run --rm --env-file .env integracao send
docker run --rm --env-file .env -p 8000:8000 -v "$PWD/data:/app/data" integracao receive
```

O `prepare` só cria o formulário se ele ainda não existir. Rodar de novo lista os campos do formulário que já está na organização.

O `send` cria um projeto novo a cada execução, com o nome "Inspeção de postes" e a data do dia.

O `receive` fica escutando na porta 8000 e grava as notas de manutenção em `data/notes.jsonl`. O TerraNode só entrega webhooks a um endereço HTTPS público. Para testar na sua máquina, use um túnel que publique a porta 8000 e cadastre o endereço do túnel no webhook.

## Arquivos

- `prepare.js`, `send.js` e `receive.js` são os comandos. Cada um se lê sozinho, sem módulo compartilhado.
- `form.json` é o formulário de inspeção, enviado como corpo do `POST /surveys`.
- `poles.csv` é a lista de postes. Os doze postes são fictícios.
- `.env.example` traz as variáveis que os comandos leem.

A única dependência é o `standardwebhooks`, que confere a assinatura dos webhooks. As chamadas à API usam o `fetch` do Node 22.
