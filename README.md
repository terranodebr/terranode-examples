# terranode-examples

Exemplos de integração com a API do [TerraNode](https://terranode.com.br). Cada pasta é um exemplo que roda sozinho, com o próprio Dockerfile.

| Exemplo | Python | JavaScript |
| --- | --- | --- |
| Integração simples | [python/integracao-simples](python/integracao-simples) | [javascript/integracao-simples](javascript/integracao-simples) |

## Integração simples

Uma integração de ida e volta para inspeção de postes. O seu sistema manda a lista de postes para o TerraNode, a equipe inspeciona em campo, e cada poste não conforme volta como uma nota de manutenção.

O exemplo acompanha uma série de três artigos no [blog do TerraNode](https://terranode.com.br/blog/), e cada artigo acrescenta um comando:

- `prepare` confere a chave de API e cria o formulário de inspeção, se ele ainda não existir.
- `send` manda a lista de postes de `poles.csv` para um catálogo e cria o projeto de inspeção, já em andamento, com a camada dos postes, o formulário e a equipe.
- `receive` recebe o webhook que o TerraNode envia quando as inspeções chegam do campo e grava uma nota de manutenção para cada poste não conforme.

O estado do código em cada artigo está nas tags `artigo-1`, `artigo-2` e `artigo-3`.

As versões em Python e em JavaScript fazem a mesma coisa.

## O que você precisa

- Docker.
- Uma organização no TerraNode cujo plano inclua chaves de API e webhooks. Veja os [planos](https://terranode.com.br/precos/).
- Uma chave de API com as permissões de Editor, criada por um Gestor em **Configurações**, na aba **API**.

A referência da API está em [docs.terranode.com.br](https://docs.terranode.com.br/desenvolvedores/api/).
