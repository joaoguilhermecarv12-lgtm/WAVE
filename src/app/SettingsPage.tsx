import { useEffect, useState } from "react";
import { HardDrive, LogOut, Monitor, RefreshCw, Sparkles, Trash2, UserRound, Volume2 } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { useLibrary } from "./LibraryProvider";
import { loadSettings, saveSettings, syncableSettings, type WaveSettings } from "./settings";
import { clearAllDownloads, estimateStorageUsage, listDownloads } from "@/lib/downloads";
import { supabase } from "@/lib/supabase";
import { saveProfile } from "@/services/waveCloud";
import { Dialog } from "./Dialogs";
import type { WaveUpdateStatus } from "@/auth/desktopOAuth";

export function SettingsPage() {
  const { user, signOut } = useAuth();
  const { notify } = useLibrary();
  const [settings, setSettings] = useState<WaveSettings>(() => loadSettings(user?.id));
  const desktop = typeof window !== "undefined" ? window.waveDesktop : undefined;
  const [appVersion, setAppVersion] = useState("");
  const [updateStatus, setUpdateStatus] = useState<WaveUpdateStatus | null>(null);
  const [storageInfo, setStorageInfo] = useState<{ usedMB: number; quotaMB: number }>({ usedMB: 0, quotaMB: 0 });
  const [downloadCount, setDownloadCount] = useState(() => listDownloads(user?.id).length);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setSettings(loadSettings(user?.id));
    setDownloadCount(listDownloads(user?.id).length);
    void estimateStorageUsage().then(setStorageInfo);
    const sync = () => setSettings(loadSettings(user?.id));
    const syncDl = () => {
      setDownloadCount(listDownloads(user?.id).length);
      void estimateStorageUsage().then(setStorageInfo);
    };
    window.addEventListener("wave-settings-updated", sync);
    window.addEventListener("wave-downloads-updated", syncDl);
    return () => {
      window.removeEventListener("wave-settings-updated", sync);
      window.removeEventListener("wave-downloads-updated", syncDl);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!desktop?.getVersion) return;
    void desktop.getVersion().then(setAppVersion).catch(() => {});
    return desktop.onUpdateStatus?.(setUpdateStatus);
  }, [desktop]);

  const update = (patch: Partial<WaveSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(next, user?.id);
    if (user && supabase) {
      void saveProfile(supabase, user.id, { settings: syncableSettings(next) }).catch(() => {});
    }
  };

  const handleClearCache = async () => {
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      void estimateStorageUsage().then(setStorageInfo);
      notify("Cache limpo com sucesso.");
    } catch {
      notify("Não foi possível limpar o cache agora.");
    }
  };

  const handleClearDownloads = async () => {
    await clearAllDownloads(user?.id);
    setDownloadCount(0);
    void estimateStorageUsage().then(setStorageInfo);
    notify("Downloads offline removidos.");
  };

  const checkUpdates = () => {
    if (!desktop?.checkForUpdates) return;
    setUpdateStatus({ status: "checking" });
    void desktop.checkForUpdates().then(res => {
      if (res && res.status !== "checking") setUpdateStatus(res);
    }).catch(() => setUpdateStatus({ status: "error", message: "Não foi possível verificar atualizações." }));
  };

  const provider = user?.app_metadata?.provider === "google" ? "Google" : "E-mail e senha";

  return (
    <div className="page-content settings-page">
      <div className="page-intro">
        <span className="eyebrow">Preferências</span>
        <h1>Configurações</h1>
        <p>Salvamento automático na nuvem e neste dispositivo.</p>
      </div>

      {/* Conta */}
      <section className="settings-card liquid-glass">
        <div className="settings-row">
          <span className="settings-icon"><UserRound size={18} /></span>
          <div className="settings-copy">
            <strong>Conta</strong>
            <small>{user ? `${user.email} · Login via ${provider}` : "Não conectado"}</small>
          </div>
          {user && (
            <button type="button" className="wave-secondary" onClick={() => setConfirmLogout(true)}>
              <LogOut size={15} /> Sair
            </button>
          )}
        </div>
      </section>

      {/* Aparência / Exibição */}
      <section className="settings-card liquid-glass">
        <span className="eyebrow">Aparência e Exibição</span>
        <div className="settings-row">
          <span className="settings-icon"><Sparkles size={18} /></span>
          <div className="settings-copy">
            <strong>Densidade da interface</strong>
            <small>Ajuste o espaçamento entre itens da biblioteca.</small>
          </div>
          <select
            className="aura-pill"
            aria-label="Densidade da interface"
            value={settings.uiDensity}
            onChange={e => update({ uiDensity: e.target.value === "compact" ? "compact" : "comfortable" })}
          >
            <option value="comfortable">Confortável</option>
            <option value="compact">Compacta</option>
          </select>
        </div>
        <div className="nav-divider" />
        <div className="settings-row">
          <div className="settings-copy">
            <strong>Abrir "Tocando agora" ao dar play</strong>
            <small>Expande o player imersivo automaticamente ao clicar em uma música.</small>
          </div>
          <button type="button" role="switch" aria-checked={settings.openNowPlayingOnPlay} className={`wave-switch ${settings.openNowPlayingOnPlay ? "is-on" : ""}`} onClick={() => update({ openNowPlayingOnPlay: !settings.openNowPlayingOnPlay })}><span /></button>
        </div>
        <div className="nav-divider" />
        <div className="settings-row">
          <div className="settings-copy">
            <strong>Modo gráficos leves</strong>
            <small>Reduz animações do equalizador e efeitos para economizar bateria ou em PCs fracos.</small>
          </div>
          <button type="button" role="switch" aria-checked={settings.lowGraphics} className={`wave-switch ${settings.lowGraphics ? "is-on" : ""}`} onClick={() => update({ lowGraphics: !settings.lowGraphics })}><span /></button>
        </div>
      </section>

      {/* Reprodução e Áudio */}
      <section className="settings-card liquid-glass">
        <span className="eyebrow">Reprodução e Áudio</span>
        <div className="settings-row">
          <span className="settings-icon"><Volume2 size={18} /></span>
          <div className="settings-copy">
            <strong>Autoplay inteligente</strong>
            <small>Toca músicas parecidas automaticamente quando a fila termina.</small>
          </div>
          <button type="button" role="switch" aria-checked={settings.autoplayEnabled} className={`wave-switch ${settings.autoplayEnabled ? "is-on" : ""}`} onClick={() => update({ autoplayEnabled: !settings.autoplayEnabled })}><span /></button>
        </div>
        <div className="nav-divider" />
        <div className="settings-group">
          <div className="settings-row">
            <div className="settings-copy">
              <strong>Crossfade / Transição suave</strong>
              <small>Fade-out no final da faixa atual e fade-in na próxima.</small>
            </div>
            <button type="button" role="switch" aria-checked={settings.crossfadeEnabled} className={`wave-switch ${settings.crossfadeEnabled ? "is-on" : ""}`} onClick={() => update({ crossfadeEnabled: !settings.crossfadeEnabled })}><span /></button>
          </div>
          {settings.crossfadeEnabled && (
            <label className="settings-slider">
              <span>Duração: <strong>{settings.crossfadeSeconds}s</strong></span>
              <input type="range" min={2} max={8} step={1} value={settings.crossfadeSeconds} onChange={e => update({ crossfadeSeconds: Number(e.target.value) })} />
            </label>
          )}
        </div>
        <div className="nav-divider" />
        <div className="settings-row">
          <div className="settings-copy">
            <strong>Normalizar volume</strong>
            <small>Equilibra o nível de saída entre músicas diferentes.</small>
          </div>
          <button type="button" role="switch" aria-checked={settings.normalizeVolume} className={`wave-switch ${settings.normalizeVolume ? "is-on" : ""}`} onClick={() => update({ normalizeVolume: !settings.normalizeVolume })}><span /></button>
        </div>
        <div className="nav-divider" />
        <div className="settings-row">
          <div className="settings-copy">
            <strong>Qualidade de áudio</strong>
            <small>Preferência para streaming e cache.</small>
          </div>
          <select
            className="aura-pill"
            aria-label="Qualidade de áudio"
            value={settings.audioQuality}
            onChange={e => update({ audioQuality: e.target.value === "standard" || e.target.value === "saver" ? e.target.value : "high" })}
          >
            <option value="high">Alta</option>
            <option value="standard">Padrão</option>
            <option value="saver">Economia</option>
          </select>
        </div>
      </section>

      {/* Armazenamento e Downloads */}
      <section className="settings-card liquid-glass">
        <span className="eyebrow">Armazenamento e Downloads</span>
        <div className="settings-row">
          <span className="settings-icon"><HardDrive size={18} /></span>
          <div className="settings-copy">
            <strong>Espaço usado neste aparelho</strong>
            <small>{storageInfo.usedMB} MB usados · {downloadCount} {downloadCount === 1 ? "música baixada" : "músicas baixadas"}</small>
          </div>
        </div>
        <div className="hero-buttons">
          <button type="button" className="wave-secondary" onClick={() => void handleClearCache()}>Limpar cache</button>
          <button type="button" className="wave-secondary" disabled={!downloadCount} onClick={() => void handleClearDownloads()}><Trash2 size={14} /> Remover downloads</button>
        </div>
      </section>

      {/* Janela e Atualizações (Electron apenas) */}
      {desktop && (
        <section className="settings-card liquid-glass">
          <span className="eyebrow">Aplicativo Desktop</span>
          <div className="settings-row">
            <span className="settings-icon"><Monitor size={18} /></span>
            <div className="settings-copy">
              <strong>Minimizar para a bandeja ao fechar</strong>
              <small>Mantém o Wave. rodando em segundo plano ao clicar no X.</small>
            </div>
            <button type="button" role="switch" aria-checked={settings.minimizeToTray} className={`wave-switch ${settings.minimizeToTray ? "is-on" : ""}`} onClick={() => update({ minimizeToTray: !settings.minimizeToTray })}><span /></button>
          </div>
          {desktop.checkForUpdates && (
            <>
              <div className="nav-divider" />
              <div className="settings-row">
                <span className="settings-icon"><RefreshCw size={18} /></span>
                <div className="settings-copy">
                  <strong>Atualizações {appVersion ? `· v${appVersion}` : ""}</strong>
                  <small>
                    {updateStatus?.status === "checking" && "Verificando atualizações…"}
                    {updateStatus?.status === "available" && `Nova versão ${updateStatus.version || ""} encontrada. Baixando…`}
                    {updateStatus?.status === "downloading" && `Baixando… ${updateStatus.percent ?? 0}%`}
                    {updateStatus?.status === "downloaded" && `Versão ${updateStatus.version || ""} pronta para instalar.`}
                    {updateStatus?.status === "up-to-date" && "Você já está na versão mais recente."}
                    {updateStatus?.status === "dev" && (updateStatus.message || "Auto-update ativo apenas no instalador .exe.")}
                    {updateStatus?.status === "error" && (updateStatus.message || "Erro ao verificar atualizações.")}
                    {!updateStatus && "Verifique se há nova versão no GitHub Releases."}
                  </small>
                </div>
                {updateStatus?.status === "downloaded" ? (
                  <button type="button" className="wave-primary" onClick={() => void desktop.quitAndInstall?.()}>Reiniciar e atualizar</button>
                ) : (
                  <button type="button" className="wave-secondary" disabled={updateStatus?.status === "checking" || updateStatus?.status === "downloading"} onClick={checkUpdates}>Verificar atualizações</button>
                )}
              </div>
            </>
          )}
        </section>
      )}
      {confirmLogout && (
        <Dialog title="Encerrar sessão" onClose={() => { if (!signingOut) setConfirmLogout(false); }}>
          <p className="muted">Deseja mesmo sair da sua conta Wave. neste dispositivo?</p>
          <div className="hero-buttons" style={{ justifyContent: "flex-end", marginTop: 18 }}>
            <button type="button" className="wave-secondary" disabled={signingOut} onClick={() => setConfirmLogout(false)}>Cancelar</button>
            <button type="button" className="wave-primary" disabled={signingOut} onClick={() => {
              if (signingOut) return;
              setSigningOut(true);
              void signOut().then(() => window.location.assign("/login")).finally(() => setSigningOut(false));
            }}>{signingOut ? "Saindo…" : "Sair da conta"}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
