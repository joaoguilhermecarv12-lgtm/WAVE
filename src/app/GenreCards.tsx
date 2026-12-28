import { useEffect, useState } from "react";
import { MediaCard } from "./Media";
import { detailPath, go } from "./navigation";

export function GenreCard({ genre }: { genre: string }) {
  const [cover, setCover] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/catalog?type=search&category=album&q=${encodeURIComponent(genre)}`, { signal: controller.signal })
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data?.albums?.[0]?.cover) setCover(data.albums[0].cover); })
      .catch(() => {});
    return () => controller.abort();
  }, [genre]);
  const open = () => go(detailPath("genre", genre));
  if (cover) return <MediaCard cover={cover} title={genre} subtitle="Explorar gênero" onOpen={open} />;
  return <button className="media-card genre-fallback" onClick={open}>
    <span className="media-cover genre-type">{genre}</span><strong>{genre}</strong><small>Explorar gênero</small>
  </button>;
}
