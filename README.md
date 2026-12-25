# AURA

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

## Integração de catálogo

`src/app/storage.ts` define `CatalogSource`, com `listTracks()` e `getAudio(id)`. Implemente essa interface para uma fonte autorizada e passe uma instância estável à propriedade `catalog` de `WaveApp`. O adaptador deve devolver metadados e um Blob de áudio. Os arquivos importados localmente continuam funcionando. Nenhum serviço externo de streaming está configurado.

## Estado atual do login e dos dados

O login fornecido contém navegação local de demonstração. Não há backend de autenticação, cadastro ou recuperação conectado no projeto recebido. Os dados da biblioteca são locais ao navegador e compartilhados nesse perfil de navegador. Não há sincronização entre dispositivos nem isolamento entre contas. Para disponibilizar contas reais, será necessário integrar um provedor de identidade e uma persistência por usuário em um serviço apropriado.

O arquivo `vercel.json` mantém a regra de navegação SPA para as rotas da aplicação.
