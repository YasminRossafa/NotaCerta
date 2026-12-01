# NotaCerta

## O que é

NotaCerta é um protótipo de correção automática de redação do ENEM que segue um método de correção específico, usado por uma professora em sala de aula. O aluno cola o texto da redação ou envia uma foto dela, e recebe de volta: nota estimada por competência, apontamentos parágrafo por parágrafo (sempre com o motivo, nunca só "certo/errado"), uma reescrita-modelo e sugestões de repertório para o tema.

**Este é um protótipo/demonstração.** A correção é um guia de estudo, não uma nota oficial do ENEM — o NotaCerta não tem vínculo com o INEP ou com o MEC.

A especificação completa do produto está em [`NOTACERTA_SPEC.md`](./NOTACERTA_SPEC.md) (fonte de verdade do projeto, com todas as regras de negócio em detalhe).

## Principais funcionalidades

- **Correção por texto ou por foto** da redação manuscrita, com uma etapa de revisão da transcrição antes de corrigir.
- **Detecção automática do tema** quando o aluno não informa qual é.
- **Página de estrutura** (`/estrutura`) explicando introdução, desenvolvimento 1, desenvolvimento 2 e conclusão, com redações-modelo e cada parte destacada por cor.
- **Catálogo de repertórios** (`/repertorios`), navegável por tema, com exemplo de uso de cada item.
- **Plano Fundador (demonstração):** desbloqueio por e-mail, histórico e evolução entre correções, correções ilimitadas e todas as reescritas liberadas.
- **Modo claro/escuro.**
- **Exportação da correção em PDF.**

## Como funciona o método

A correção segue a estrutura clássica dissertativo-argumentativa do ENEM:

- **Introdução:** contextualização do tema e tese (os argumentos que serão defendidos).
- **Desenvolvimento 1 (D1):** primeiro argumento, com repertório sociocultural e conclusão parcial.
- **Desenvolvimento 2 (D2):** segundo argumento, com repertório sociocultural e conclusão parcial.
- **Conclusão:** retomada da tese e proposta de intervenção detalhada (agente, ação, meio/modo, efeito, detalhamento).

Cada parágrafo é avaliado por esses elementos — nunca só por "está certo" ou "está errado", mas sempre explicando o motivo.

Método baseado na apostila de redação do CEC (Cursinho Educação e Cidadania), escrita pelas professoras e utilizada há anos no cursinho. Método criado por Yasmin. A apostila de referência está linkada no rodapé do site.

## Stack técnica

- **Next.js** (App Router) + **TypeScript**
- **Tailwind CSS v4** (tokens de design em `src/app/globals.css`)
- **Zod** (validação de entrada/saída da API)
- Provedor de IA plugável (`src/lib/ai/`) — **Gemini** (`@google/genai`, padrão para a demo gratuita) ou **Anthropic** (`@anthropic-ai/sdk`), chamado **só no servidor**
- **@react-pdf/renderer** para exportar a correção em PDF
- Deploy pensado para a **Vercel**

### Arquitetura, em resumo

As rotas de servidor `/api/corrigir` (correção) e `/api/transcrever` (transcrição da foto) são as únicas que seguram as chaves de API — nenhuma chave chega ao navegador. A rota de correção nunca fala diretamente com um SDK de IA, só com `AiProvider` (`src/lib/ai/provider.ts`), que devolve o JSON bruto do modelo; a validação, normalização e o reparo de 1 tentativa ficam em `src/lib/server/corretor.ts` e são os mesmos para qualquer provedor.

```
data/                      acervo curado (repertorios.json) e redações-modelo (exemplos-estrutura.json)
src/app/                   rotas: / · /corrigir · /resultado · /estrutura · /repertorios · /evolucao · /precos · /privacidade
src/app/api/               /api/corrigir · /api/transcrever · /api/repertorios · /api/fundador
src/components/            ui/ layout/ corrigir/ resultado/ repertorios/ estrutura/ evolucao/ freemium/
src/lib/                   schema.ts (contrato Zod) · repertorios.ts · estrutura.ts · freemium.ts · gating.ts · historico.ts
src/lib/ai/                provider.ts (escolhe o provedor por AI_PROVIDER) · gemini-provider.ts · anthropic-provider.ts
src/lib/server/            metodo-prompt.ts (o método) · corretor.ts (chama o provedor, normaliza, valida) · rate-limit.ts · fundador.ts
```

Para editar o acervo de repertórios ou as redações-modelo da página de estrutura, edite diretamente `data/repertorios.json` e `data/exemplos-estrutura.json`. Depois de editar, rode `npm run check:exemplos` para validar que os ids e campos referenciados ainda existem.

## Como rodar localmente

### Requisitos

- Node.js 20 ou superior (confira `package.json`/`devDependencies` para as versões de TypeScript e tipos usadas).

### Instalação

```bash
npm install
```

### Configurar o `.env.local`

Copie `.env.example` para `.env.local` na raiz do projeto e preencha as variáveis:

| Variável | Obrigatória? | O que faz | Exemplo |
| --- | --- | --- | --- |
| `AI_PROVIDER` | não | `gemini` (padrão, camada gratuita) ou `anthropic`. | `gemini` |
| `GEMINI_API_KEY` | se `AI_PROVIDER=gemini` | Chave do Google AI Studio. Só no servidor, nunca `NEXT_PUBLIC_`. | `cole_sua_chave_aqui` |
| `GEMINI_MODEL` | se `AI_PROVIDER=gemini` | Modelo Gemini (família Flash/Flash-Lite — os ids mudam com o tempo, veja a seção abaixo). | `gemini-flash-latest` |
| `ANTHROPIC_API_KEY` | se `AI_PROVIDER=anthropic` | Chave secreta da Anthropic. Só no servidor, nunca `NEXT_PUBLIC_`. | `cole_sua_chave_aqui` |
| `ANTHROPIC_MODEL` | não | Modelo quando `AI_PROVIDER=anthropic`. Padrão: `claude-sonnet-5`. | `claude-sonnet-5` |
| `NOTACERTA_FREE_LIMIT_MENSAL` | não | Correções grátis por mês por dispositivo (reseta no mês civil). Padrão: `2`. | `2` |
| `NEXT_PUBLIC_SITE_URL` | não | URL pública do site (canonical/OpenGraph). | `https://notacerta.vercel.app` |
| `FOUNDER_EMAILS` | não (só para testar o Plano Fundador) | Lista de e-mails liberados como Plano Fundador, separados por vírgula — é uma demonstração, não é autenticação real. | `voce@exemplo.com` |
| `FOUNDER_COOKIE_SECRET` | se `FOUNDER_EMAILS` estiver preenchido | Segredo usado para assinar (HMAC) o cookie de desbloqueio do Plano Fundador. | `uma-string-aleatoria-longa` |
| `DEBUG_AI` | não | Quando `1`, liga logs de diagnóstico da chamada à IA. Nunca deixe ligado em produção. | `1` |

#### Como obter uma chave gratuita do Gemini

1. Acesse [aistudio.google.com](https://aistudio.google.com) e entre com uma conta Google.
2. Crie um projeto novo **sem ativar faturamento/billing** — a camada gratuita não exige cartão.
3. Clique em **"Get API key"**, gere a chave e copie para `GEMINI_API_KEY` no `.env.local`. Para `GEMINI_MODEL`, use o id que o próprio Google AI Studio mostrar como disponível na camada gratuita (famílias **Flash** ou **Flash-Lite**).

> ⚠️ **Privacidade:** na camada gratuita, o provedor pode usar o conteúdo enviado para melhorar seus produtos. Use apenas redações de exemplo ou suas próprias — nunca redações reais de alunos sem consentimento.

### Scripts

```bash
npm run dev            # servidor de desenvolvimento
npm run build          # build de produção
npm run start           # serve o build
npm run lint             # eslint
npm run typecheck        # tsc --noEmit
npm run check:exemplos   # valida data/repertorios.json e data/exemplos-estrutura.json
npm run format           # prettier
```

### Testar o Plano Fundador localmente

1. Preencha `FOUNDER_EMAILS` com um e-mail seu (ex.: `voce@exemplo.com`) e `FOUNDER_COOKIE_SECRET` com qualquer string aleatória no `.env.local`.
2. Reinicie `npm run dev`.
3. Na página `/precos`, use o fluxo de desbloqueio com esse mesmo e-mail — o cookie assinado libera a UI do Plano Fundador neste navegador.

## Deploy na Vercel

1. Suba o repositório no GitHub e importe o projeto na Vercel (framework detectado: Next.js).
2. Em **Settings → Environment Variables**, cadastre `AI_PROVIDER`, as chaves do provedor escolhido (`GEMINI_API_KEY`/`GEMINI_MODEL` ou `ANTHROPIC_API_KEY`/`ANTHROPIC_MODEL`), e, se quiser habilitar o Plano Fundador de demonstração, `FOUNDER_EMAILS` e `FOUNDER_COOKIE_SECRET`.
3. A rota `/api/corrigir` declara um tempo máximo de execução maior que o padrão; no plano Hobby, confirme que o Fluid Compute está ativo para esse limite valer.

## Privacidade e limites

- Na camada gratuita de IA, o provedor pode usar o conteúdo enviado para melhorar seus produtos — use redações de exemplo ou suas próprias em demonstrações, nunca redações reais de alunos sem consentimento.
- O limite do plano grátis é verificado **no cliente** (é uma demonstração, não um controle de uso real/à prova de burla).
- O histórico de correções é guardado **só no navegador** (`localStorage`) — não há banco de dados.
- Não há cobrança real: o Plano Fundador é uma demonstração (captura e-mail de interesse, mas não processa pagamento).

## Limitações conhecidas / próximos passos

- Login e persistência real (hoje o histórico vive no `localStorage` do navegador, sem banco de dados).
- Cobrança real do Plano Fundador (hoje é só captura de e-mail/intenção).
- Limite de uso do plano grátis aplicado no servidor (hoje é client-side); em produção, o contador de rate limit também precisaria de um store externo compartilhado entre instâncias (ex.: Redis/KV), já que hoje ele vive em memória.
- Envio das intenções de e-mail capturadas para um backend/CRM (hoje ficam só no `localStorage`).
- Revisão por uma professora dos exemplos de uso de repertório antes de publicar em produção.
- Revisão jurídica do aviso de privacidade (razão social/CNPJ) antes de publicar em produção.
- Lista de temas do ENEM: confirmar e manter atualizada a cada ano.
