# Prompt para o Codex — Auditoria, Correções e Validação do Wave. (sem alteração visual)

Você vai trabalhar no repositório **Wave.** (base React + TypeScript + Vite + Tailwind + wrapper Electron em `desktop/`).

## Regras estritas
1. **ZERO alterações visuais ou de layout:** Não altere cores, fontes, espaçamentos, glassmorphism, animações, componentes de UI em `src/components/ui/` nem `src/pages/Login.tsx` visualmente.
2. **Não exponha lógica de teste, mocks ou segredos no front-end** (nada visível no DevTools/F12, bundle ou `VITE_*` com chaves sensíveis).
3. **Segurança e credenciais:**
   - Confirme que `.env` está ignorado no Git (`.gitignore` já cobre `.env*`, mas garanta que não há commit/tracking).
   - Mantenha apenas `SUPABASE_URL` / `VITE_SUPABASE_URL` e chave pública `anon` no client quando necessário; **nunca** coloque `service_role` no front-end.
   - Recomende/prepare rotação da `SUPABASE_ANON_KEY` antiga caso ela tenha sido exposta em chats/repositórios públicos.

## Tarefas que faltam (com base nos arquivos enviados)
1. **Arquivos ausentes / incompletos no bundle recebido:**
   - Faltam `src/`, `api/`, `public/` e `vite.config.ts` (o `vite.config.ts` veio ilegível/corrompido no upload). Reconstrua ou recupere `vite.config.ts` compatível com React + TypeScript + proxy `/api/deezer` e `/api/lyrics` (se aplicável).
   - Verifique se `desktop/package-lock.json` existe no repo real (no zip foi incluído `desktop/README.md`, `desktop/main.js` e `desktop/package.json`).
2. **Auditoria de código e tipos:**
   - Rode `npm run typecheck`, `npm test` e `npm run build`.
   - Valide rotas de API (`/api/deezer`, `/api/lyrics`), cache, tratamento de erros, timeouts e sanitização de inputs.
   - Valide o `vercel.json` (garanta que rotas `/api/*` e SPA fallback funcionem sem 404).
3. **Testes de back-end, ataques e concorrência (fora do bundle do front-end):**
   - Crie scripts de teste isolados (ex.: em `tests/` ou script Node/Vitest/k6/autocannon fora do build de produção) para:
     - Validar injection/XSS em parâmetros de busca e letras.
     - Testar rate limiting / abuso de requisições simultâneas.
     - Simular carga/concorrência contra os endpoints de API e rotas.
4. **Electron (`desktop/main.js`):**
   - Revise `BrowserWindow` (`contextIsolation`, `nodeIntegration`, `sandbox`, `webSecurity`, bloqueio de navegação externa não autorizada / `setWindowOpenHandler`) sem quebrar o carregamento de `https://wave-nu-bay.vercel.app/login` ou `--local`.
