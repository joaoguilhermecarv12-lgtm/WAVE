import { useState, type FormEvent } from "react";
import { Dialog } from "./Dialogs";
import { useAuth } from "@/auth/AuthProvider";

export function CommunityDialog({ close }: { close: () => void }) {
  const [tab, setTab] = useState<"youtube" | "upload">("youtube");
  const [title, setTitle] = useState(""), [artist, setArtist] = useState(""), [name, setName] = useState("");
  const [link, setLink] = useState(""), [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const { user, session } = useAuth();
  async function submit(e: FormEvent) {
    e.preventDefault(); setError("");
    if (!user || !session) { setError("Entre em uma conta para publicar."); return; }
    setBusy(true);
    const authorization = `Bearer ${session.access_token}`;
    try {
      let audio = "";
      if (tab === "upload") {
        if (!file || file.size > 4 * 1024 * 1024) throw new Error("Selecione um MP3 de até 4 MB.");
        const upload = await fetch("/api/upload", { method: "POST", headers: { "Content-Type": "audio/mpeg", Authorization: authorization }, body: file });
        if (!upload.ok) throw new Error("Não foi possível enviar o MP3.");
        audio = (await upload.json()).audio_url;
      }
      const response = await fetch("/api/tracks", { method: "POST", headers: { "Content-Type": "application/json", Authorization: authorization },
        body: JSON.stringify({ title, artist, posted_by: name, source_type: tab, youtube_url: link, audio_url: audio }) });
      if (!response.ok) throw new Error("Não foi possível publicar a faixa.");
      window.dispatchEvent(new Event("wave-community-updated")); close();
    } catch (err) { setError(err instanceof Error ? err.message : "Falha ao publicar."); }
    finally { setBusy(false); }
  }
  return <Dialog title="Adicionar música" onClose={close}>
    <form className="community-form" onSubmit={submit}>
      <div className="tabs"><button type="button" className={tab === "youtube" ? "active" : ""} onClick={() => setTab("youtube")}>Link do YouTube</button>
        <button type="button" className={tab === "upload" ? "active" : ""} onClick={() => setTab("upload")}>Enviar MP3</button></div>
      <label>Título<input required maxLength={160} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label>Artista<input required maxLength={160} value={artist} onChange={e => setArtist(e.target.value)} /></label>
      {tab === "youtube" ? <label key="youtube-link">Link<input type="url" required value={link} onChange={e => setLink(e.target.value)} /></label> :
        <label key="upload-file">MP3 · até 4 MB<input type="file" accept="audio/mpeg,.mp3" required onChange={e => setFile(e.target.files?.[0] || null)} /></label>}
      <label>Seu nome<input maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder="Anônimo" /></label>
      {error && <p role="alert">{error}</p>}
      <button className="wave-primary" disabled={busy}>{busy ? "Publicando…" : "Publicar música"}</button>
    </form>
  </Dialog>;
}
