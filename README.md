# AURA / Wave.

Aplicação web responsiva de música em React, TypeScript, Vite e Tailwind. A tela de login original permanece nos arquivos `src/pages/Login.tsx` e `src/components/ui/`, sem alterações.

## Executar

```bash
npm install
npm run dev
```

Para verificar tipos e gerar a versão de produção

```bash
npm run typecheck
npm run build
npm run preview
```

## Biblioteca e reprodução

Use **Importar músicas** para selecionar arquivos de áudio que você tem autorização para reproduzir. O navegador armazena os arquivos e os dados da biblioteca em IndexedDB. A música continua ao navegar entre as páginas da aplicação. A disponibilidade de formatos depende do navegador.

Em **Músicas**, abra o menu de ações de uma faixa para editar título, artista, álbum, ano, gênero e capa, adicioná-la à fila ou a uma playlist. Álbuns e artistas podem ser salvos ou seguidos nas respectivas páginas. As playlists permitem edição, reordenação e exclusão. O botão da capa do mini player abre o player expandido.

As imagens editoriais em `public/artwork` e `public/aura-editorial` vêm do export Stitch fornecido. Elas não representam arquivos de áudio disponíveis para reprodução. A biblioteca começa vazia.

## Catálogo Deezer e letras LRCLIB

A página inicial e a pesquisa consultam o catálogo público do Deezer por `/api/deezer`. O painel de letras consulta `/api/lyrics` em segundo plano para a faixa local atual. Letras sincronizadas acompanham a posição da reprodução quando disponíveis.

As rotas funcionam no servidor de desenvolvimento e no preview do Vite. Na Vercel, os arquivos de `api/` são executados como funções. As respostas bem-sucedidas usam cache de uma hora. Nenhuma chave é necessária.

O catálogo externo oferece detalhes e links para o Deezer. A reprodução de prévias externas não está integrada. Os arquivos importados continuam sendo reproduzidos localmente pelo player existente.

```bash
npm test
npm run build
```

## Estado atual do login e dos dados

O login fornecido contém navegação local de demonstração. Não há backend de autenticação, cadastro ou recuperação conectado no projeto recebido. Os dados da biblioteca são locais ao navegador e compartilhados nesse perfil de navegador. Não há sincronização entre dispositivos nem isolamento entre contas. Para disponibilizar contas reais, será necessário integrar um provedor de identidade e uma persistência por usuário em um serviço apropriado.

O arquivo `vercel.json` prioriza as funções e arquivos existentes antes da regra de navegação SPA.

## Persistência de dados no Supabase

`src/lib/wavePersistence.ts` fornece operações de leitura e gravação para `wave_profiles`, `wave_playlists` e `wave_favorites`. A fábrica recebe a URL base REST e uma função `fetch` configurada pelo aplicativo.

O serviço ainda não está conectado à sessão nem à interface. Sem um cliente de dados com sessão disponível, a sincronização de contas não ocorre. A biblioteca e os arquivos de áudio continuam no IndexedDB. Prévias externas do Deezer não são reproduzidas pelo player.