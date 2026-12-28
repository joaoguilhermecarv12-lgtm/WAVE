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

## Variáveis de ambiente

| Variável | Onde é usada |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Front-end: login e sincronização |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Servidor: `/api/tracks` e `/api/upload` |
| `EXTERNAL_AUDIO_API_URL` | Servidor, opcional: fonte de áudio autorizada |

Nunca use `service_role` no front-end. Na Vercel, cadastre as variáveis e gere um novo deploy.

## Autenticação e dados

Login, cadastro, recuperação de senha e Google usam o Supabase Auth. No painel do Supabase, libere `<origem>/app` e `<origem>/login` nas Redirect URLs e ative o provedor Google, se for usar.

Playlists e favoritos da conta são gravados em `wave_playlists` e `wave_favorites`, com cópia local por usuário. Os arquivos de áudio ficam somente no IndexedDB do aparelho. O modo visitante é local e não publica faixas. Os dados do visitante não são copiados para a conta. O botão **Sair** aparece somente com uma conta conectada.

`POST /api/tracks` e `POST /api/upload` exigem `Authorization: Bearer <token>`. Rode `supabase/wave-write-policies.sql` no SQL Editor para bloquear também a escrita direta com a chave anon.

## Áudio externo

Faixas do Deezer tocam a prévia (`preview`) no player. A letra de prévias aparece sem sincronização.

Para usar outra fonte, com direito de distribuição, defina `EXTERNAL_AUDIO_API_URL`. O servidor chama `GET <base>/tracks/<id-do-deezer>` e espera `{ "audioUrl": "https://..." }`. Sem resposta válida, toca a prévia.

Não aponte essa variável para serviços que extraem áudio do YouTube ou de outras plataformas sem autorização.
