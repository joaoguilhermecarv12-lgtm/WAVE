# Wave. Desktop

O wrapper abre a tela de login do site em uma janela Electron. Atualizações do site aparecem ao recarregar a página, sem gerar outro executável.

## Windows

No terminal, a partir da raiz do repositório:

```powershell
cd desktop
npm.cmd ci
npm.cmd start
```

Para gerar o executável portátil:

```powershell
npm.cmd run build:win
```

O arquivo é gerado em `desktop/dist/`.

## Login com Google

O Google abre no navegador do sistema e volta ao app por `wave://auth/callback`. Adicione esse endereço em **Supabase → Authentication → URL Configuration → Redirect URLs**. O protocolo é registrado quando o app é aberto. Se mover o executável portátil, abra-o uma vez antes de entrar.

## Desenvolvimento local

Inicie o servidor web na raiz com `npm.cmd run dev`. Em outro terminal, dentro de `desktop/`, execute

```powershell
npm.cmd run start:local
```

O endereço padrão local é `http://localhost:5173/login`. Para usar outra porta, defina a variável antes de iniciar:

```powershell
$env:WAVE_DEV_URL = 'http://localhost:5174/login'
npm.cmd run start:local
Remove-Item Env:WAVE_DEV_URL
```

`WAVE_DEV_URL` também substitui a URL publicada no comando `start`. O executável gerado ignora essa variável.
