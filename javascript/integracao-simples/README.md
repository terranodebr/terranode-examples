# Integração simples, em JavaScript

Prepara o formulário de inspeção de postes no TerraNode e cria um projeto com a lista de postes.

## Como rodar

Copie o `.env.example` para `.env` e preencha as variáveis.

- `TN_API_URL` é o endereço da API.
- `TN_TOKEN` é o segredo da chave de API.
- `TN_COLLECTORS` são os e-mails de quem vai a campo, separados por vírgula.
- `TN_MANAGERS` são os e-mails de quem vai editar e concluir o projeto no painel.

As pessoas das duas listas precisam ser membros da organização.

```bash
cp .env.example .env
docker build -t integracao .
docker run --rm --env-file .env integracao prepare
docker run --rm --env-file .env integracao send
```

O `prepare` só cria o formulário se ele ainda não existir. Rodar de novo lista os campos do formulário que já está na organização.

O `send` cria um projeto novo a cada execução, com o nome "Inspeção de postes" e a data do dia.

## Arquivos

- `prepare.js` e `send.js` são os comandos. Cada um se lê sozinho, sem módulo compartilhado.
- `form.json` é o formulário de inspeção, enviado como corpo do `POST /surveys`.
- `poles.csv` é a lista de postes. Os doze postes são fictícios.
- `.env.example` traz as variáveis que os comandos leem.

Não há dependências. Os comandos usam o `fetch` do Node 22.
