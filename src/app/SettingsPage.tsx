import { useEffect, useState } from "react";
import { RefreshCw, Sliders, Sparkles, Volume2 } from "lucide-react";
import { loadSettings, saveSettings, type WaveSettings } from "./settings";
import type { WaveUpdateStatus } from "@/auth/desktopOAuth";

export function SettingsPage() {
  const [settings, setSettings] = useState<WaveSettings>(loadSettings);
  const desktop = typeof window !== "undefined" ? window.waveDesktop : undefined;
  const [appVersion, setAppVersion] = useState("");
  const [updateStatus, setUpdateStatus] = useState<WaveUpdateStatus | null>(null);

  useEffect(() => {
    const sync = () => setSettings(loadSettings());
    window.addEventListener("wave-settings-updated", sync);
    return () => window.removeEventListener("wave-settings-updated", sync);
  }, []);

  useEffect(() => {
    if (!desktop?.getVersion) return;
    void desktop.getVersion().then(setAppVersion).catch(() => {});
    return desktop.onUpdateStatus?.(setUpdateStatus);
  }, [desktop]);

  const checkUpdates = () => {
    if (!desktop?.checkForUpdates) return;
    setUpdateStatus({ status: "checking" });
    void desktop.checkForUpdates().then(res => {
      if (res && res.status !== "checking") setUpdateStatus(res);
    }).catch(() => setUpdateStatus({ status: "error", message: "Não foi possível verificar atualizações." }));
  };

  const update = (patch: Partial<WaveSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(next);
  };

  return (
    <div className="page-content settings-page">
      <div className="page-intro">
        <span className="eyebrow">Preferências</span>
        <h1>Configurações</h1>
        <p>Ajuste áudio, transições e efeitos visuais do Wave.</p>
      </div>

      <section className="settings-card liquid-glass">
        <div className="settings-group">
          <div className="settings-row">
            <span className="settings-icon"><Volume2 size={18} /></span>
            <div className="settings-copy">
              <strong>Crossfade / Transição suave</strong>
              <small>Aplica fade-out no final da faixa atual e fade-in na próxima (Web, Electron e YT.Player).</small>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.crossfadeEnabled}
              aria-label="Ativar crossfade"
              className={`wave-switch ${settings.crossfadeEnabled ? "is-on" : ""}`}
              onClick={() => update({ crossfadeEnabled: !settings.crossfadeEnabled })}
            >
              <span />
            </button>
          </div>
          {settings.crossfadeEnabled && (
            <label className="settings-slider">
              <span>Duração da transição: <strong>{settings.crossfadeSeconds}s</strong></span>
              <input
                type="range"
                min={2}
                max={8}
                step={1}
                value={settings.crossfadeSeconds}
                onChange={e => update({ crossfadeSeconds: Number(e.target.value) })}
              />
            </label>
          )}
        </div>

        <div className="nav-divider" />

        <div className="settings-group">
          <div className="settings-row">
            <span className="settings-icon"><Sparkles size={18} /></span>
            <div className="settings-copy">
              <strong>Modo gráficos leves</strong>
              <small>Reduz animações do equalizador e efeitos de movimento para economizar bateria ou em PCs fracos.</small>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.lowGraphics}
              aria-label="Ativar modo gráficos leves"
              className={`wave-switch ${settings.lowGraphics ? "is-on" : ""}`}
              onClick={() => update({ lowGraphics: !settings.lowGraphics })}
            >
              <span />
            </button>
          </div>
        </div>

        <div className="nav-divider" />

        <div className="settings-row">
          <span className="settings-icon"><Sliders size={18} /></span>
          <div className="settings-copy">
            <strong>Armazenamento local</strong>
            <small>Favoritos, histórico e fila são mantidos localmente e sincronizados quando você entra em uma conta.</small>
          </div>
        </div>

        {desktop?.checkForUpdates && (
          <>
            <div className="nav-divider" />
            <div className="settings-row">
              <span className="settings-icon"><RefreshCw size={18} /></span>
              <div className="settings-copy">
                <strong>Atualizações do aplicativo {appVersion ? `· v${appVersion}` : ""}</strong>
                <small>
                  {updateStatus?.status === "checking" && "Verificando atualizações…"}
                  {updateStatus?.status === "available" && `Nova versão ${updateStatus.version || ""} encontrada. Baixando…`}
                  {updateStatus?.status === "downloading" && `Baixando atualização… ${updateStatus.percent ?? 0}%`}
                  {updateStatus?.status === "downloaded" && `Versão ${updateStatus.version || ""} pronta para instalar.`}
                  {updateStatus?.status === "up-to-date" && "Você já está na versão mais recente."}
                  {updateStatus?.status === "dev" && (updateStatus.message || "Auto-update ativo apenas no instalador .exe.")}
                  {updateStatus?.status === "error" && (updateStatus.message || "Erro ao verificar atualizações.")}
                  {!updateStatus && "Verifique se há uma nova versão disponível no GitHub Releases."}
                </small>
              </div>
              {updateStatus?.status === "downloaded" ? (
                <button type="button" className="wave-primary" onClick={() => void desktop.quitAndInstall?.()}>
                  Reiniciar e atualizar
                </button>
              ) : (
                <button type="button" className="wave-secondary" disabled={updateStatus?.status === "checking" || updateStatus?.status === "downloading"} onClick={checkUpdates}>
                  Verificar atualizações
                </button>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
