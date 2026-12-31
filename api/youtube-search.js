import { json, params } from "../server/http.js";

const cache = new Map();

export default async function youtubeSearch(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, 405, { error: "Método não permitido.", reason: "method_not_allowed" });
  }
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    return json(res, 503, { error: "YOUTUBE_API_KEY não configurada no servidor.", reason: "missing_api_key", items: [] });
  }
  const q = (params(req).get("q") || "").trim().slice(0, 160);
  if (q.length < 2) {
    return json(res, 400, { error: "Consulta inválida.", reason: "invalid_query", items: [] });
  }
  const cacheKey = q.toLowerCase();
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now()) {
    return json(res, 200, hit.value, true);
  }
  try {
    const fetchVideos = async (musicOnly) => {
      const url = new URL("https://www.googleapis.com/youtube/v3/search");
      url.searchParams.set("part", "snippet");
      url.searchParams.set("type", "video");
      if (musicOnly) url.searchParams.set("videoCategoryId", "10");
      url.searchParams.set("videoEmbeddable", "true");
      url.searchParams.set("maxResults", "5");
      url.searchParams.set("q", q);
      url.searchParams.set("key", key);
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      const data = await response.json().catch(() => null);
      return { response, data };
    };

    let { response, data } = await fetchVideos(true);
    if (!response.ok) {
      const apiReason = data?.error?.errors?.[0]?.reason || "";
      const apiMessage = data?.error?.message || "Erro na YouTube Data API.";
      if (apiReason === "quotaExceeded" || apiReason === "dailyLimitExceeded") {
        return json(res, 429, { error: "Cota diária da YouTube API excedida.", reason: "quota_exceeded", detail: apiMessage, items: [] });
      }
      if (response.status === 400 || response.status === 403 || response.status === 404) {
        return json(res, 502, { error: "Falha de autenticação na YouTube API.", reason: "upstream_error", detail: apiMessage, items: [] });
      }
      return json(res, 502, { error: "YouTube API indisponível.", reason: "upstream_error", detail: apiMessage, items: [] });
    }

    const mapItems = (raw) => (Array.isArray(raw?.items) ? raw.items : [])
      .map(item => ({
        videoId: item?.id?.videoId || "",
        title: item?.snippet?.title || "",
        channelTitle: item?.snippet?.channelTitle || "",
        thumbnail: item?.snippet?.thumbnails?.medium?.url || item?.snippet?.thumbnails?.default?.url || "",
      }))
      .filter(item => /^[A-Za-z0-9_-]{11}$/.test(item.videoId));

    let items = mapItems(data);
    // Se videoCategoryId=10 zerar os resultados, busca sem restrição de categoria (comum em faixas independentes).
    if (!items.length) {
      const retry = await fetchVideos(false).catch(() => null);
      if (retry?.response?.ok) items = mapItems(retry.data);
    }

    if (!items.length) {
      const payload = { videoId: null, title: "", channelTitle: "", items: [], reason: "no_results" };
      if (cache.size >= 200) cache.delete(cache.keys().next().value);
      cache.set(cacheKey, { value: payload, expires: Date.now() + 600000 });
      return json(res, 200, payload, true);
    }

    const payload = {
      videoId: items[0].videoId,
      title: items[0].title,
      channelTitle: items[0].channelTitle,
      items,
    };
    if (cache.size >= 200) cache.delete(cache.keys().next().value);
    cache.set(cacheKey, { value: payload, expires: Date.now() + 3600000 });
    return json(res, 200, payload, true);
  } catch {
    return json(res, 502, { error: "Não foi possível consultar o YouTube.", reason: "upstream_error", items: [] });
  }
}
