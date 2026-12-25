# Wave. — Tela de Login (Fluid Particles + Liquid Glass)

Projeto pronto em React + TypeScript + Tailwind CSS + Vite, com:
- `src/components/ui/fluid-particles-background.tsx`: fundo animado de partículas fluidas (Simplex/Perlin noise) em modo escuro `#08080A`, com `pointer-events-none` e cleanup de `requestAnimationFrame`.
- `src/pages/Login.tsx`: card Liquid Glass escuro com botões Google, GitHub, e-mail, `Entrar sem login (temporário)`, `Criar conta` e `Esqueci minha senha`.
- `vercel.json`: rewrite SPA pronto para evitar erro 404 na Vercel.

## Como rodar
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
```
