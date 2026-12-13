# Teste E2E: CMS (admin) → cliente (site público)

Valida, numa execução real contra um ambiente já implantado (preview ou
produção), o fluxo completo: criar uma notícia pelo painel administrativo e
confirmar que ela aparece corretamente no site público (lista, busca e
página de detalhe) — depois limpa todos os dados de teste.

## Pré-requisitos

1. Node 18+ e as dependências do monorepo instaladas (`npm install` na raiz).
2. Acesso autenticado via `gcloud` à service account do Firebase Admin do
   projeto (`firebase-adminsdk-fbsvc@<project-id>.iam.gserviceaccount.com`),
   com permissão de leitura/escrita no Firebase Authentication e no
   Firestore. Localmente:

   ```bash
   gcloud config set account firebase-adminsdk-fbsvc@<project-id>.iam.gserviceaccount.com
   gcloud auth print-access-token   # confirma que funciona
   ```

   Em CI, isso equivale a uma credencial de workload identity federation ou
   a uma chave de service account injetada via secret — **não está
   configurado em CI por padrão** (ver "Escopo" abaixo).

3. Variáveis de ambiente:
   - `E2E_BASE_URL` — URL do ambiente a testar (ex.: a URL de preview do
     Firebase App Hosting ou a URL de produção).
   - `E2E_API_URL` — URL da API (mesmo valor de `NEXT_PUBLIC_API_URL`).
   - `E2E_FIREBASE_API_KEY` — a mesma chave pública usada em
     `apphosting.yaml` (`NEXT_PUBLIC_FIREBASE_API_KEY`).
   - `E2E_FIREBASE_PROJECT_ID` — ex.: `paroquia-sbj-vila-guarani`.
   - `E2E_FIREBASE_SA_ACCOUNT` — e-mail da service account usada no passo 2.

## Rodando

```bash
cd apps/web
E2E_BASE_URL="https://<preview-ou-producao>" \
E2E_API_URL="https://<api-url>" \
E2E_FIREBASE_API_KEY="<chave-publica-do-apphosting.yaml>" \
E2E_FIREBASE_PROJECT_ID="paroquia-sbj-vila-guarani" \
E2E_FIREBASE_SA_ACCOUNT="firebase-adminsdk-fbsvc@paroquia-sbj-vila-guarani.iam.gserviceaccount.com" \
npx playwright test e2e/admin-to-client.spec.ts
```

O teste:

1. Cria um usuário de teste no Firebase Authentication (e-mail/senha
   aleatórios) e um documento em `superadmins/{email}` com `role: "admin"`.
2. Faz login no `/admin/login` com esse usuário.
3. Cria uma notícia com título único (`E2E Teste <timestamp>`).
4. Confirma no site público: a notícia aparece na busca de
   "Acontece na Paróquia" (URL/título refletindo a busca) e a página de
   detalhe carrega com o conteúdo correto.
5. **Sempre**, mesmo em caso de falha (hook `afterAll`), remove a notícia de
   teste e o usuário/permissão de teste criados no passo 1.

## Escopo e decisões

- **Não está integrado ao pipeline de CI** (`.github/workflows/deploy.yml`)
  porque isso exigiria guardar uma credencial de service account (ou
  configurar workload identity federation) como secret do GitHub só para
  este teste manual-on-demand, o que é um custo/risco de infraestrutura
  adicional não solicitado. Pode ser adicionado depois caso o time queira
  rodá-lo automaticamente a cada deploy — hoje ele é feito para ser rodado
  manualmente (localmente ou via `workflow_dispatch`) quando alguém quiser
  validar uma leva de mudanças antes/depois do merge, como foi feito ao
  validar os PRs #94–#100.
