import { json, params } from "../server/http.js";

const cache = new Map();

const JUNK_RE = /(#shorts|\btutorial\b|\blesson\b|\bpiano ?lesson\b|\bguitar ?lesson\b|\bhow to play\b|\bchord progression\b|\breaction\b|\breact\b|\bunboxing\b|\breview\b|\bprank\b|\bcover lesson\b|\bkaraoke instrumental test\b)/i;
const ALT_VERSION_RE = /\b(slowed|reverb|sped ?up|nightcore|8d|bass ?boosted|remix|mashup|karaoke|instrumental|parody|parodia|loop|1 ?hour|1 ?hora|ao vivo|live|acustic[oa]|acoustic|cover|medley|compilado|playlist)\b/i;
const MUSIC_BOOST_RE = /(\bofficial audio\b|\bofficial music video\b|\bofficial video\b|\blyric video\b|\blyrics\b|\báudio oficial\b|\baudio oficial\b|\bclipe oficial\b|\bletra\b|\b- topic\b)/i;

function decodeHtml(text) {
  return String(text || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, h) => String.fromCharCode(parseInt(h, 16)))
    .trim();
}

function parseIsoDuration(iso) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(String(iso || ""));
  if (!m) return 0;
  return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
}

function isJunk(title, channelTitle) {
  const combined = `${title} ${channelTitle}`;
  if (JUNK_RE.test(combined)) return true;
  const hashtags = (title.match(/#\w+/g) || []).length;
  return hashtags >= 3;
}

function scoreCandidate(item, query, targetDuration = 0) {
  let score = 0;
  const text = `${item.title} ${item.channelTitle}`;
  const lowerQ = query.toLowerCase();
  if (MUSIC_BOOST_RE.test(text)) score += 4;
  if (/\b-\s*topic$/i.test(item.channelTitle)) score += 4;
  // Penalize altered versions (slowed/reverb/remix/live/cover/etc.) unless user explicitly asked for them.
  const altMatch = ALT_VERSION_RE.exec(text);
  if (altMatch && !lowerQ.includes(altMatch[1].toLowerCase())) {
    score -= 6;
  }
  // Strongly reward videos matching the real track duration (when known from Deezer metadata).
  if (targetDuration >= 60 && item.duration >= 60) {
    const diff = Math.abs(item.duration - targetDuration);
    if (diff <= 10) score += 6;
    else if (diff <= 20) score += 4;
    else if (diff <= 35) score += 1;
    else if (diff > 60) score -= 5;
  } else {
    if (item.duration >= 90 && item.duration <= 420) score += 2;
    if (item.duration > 600) score -= 3;
  }
  return score;
}

export default async function youtubeSearch(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return json(res, 405, { error: "Método não permitido.", reason: "method_not_allowed" });
  }
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    return json(res, 503, { error: "YOUTUBE_API_KEY não configurada no servidor.", reason: "missing_api_key", items: [] });
  }
  const p = params(req);
  const q = (p.get("q") || "").replace(/\s+/g, " ").trim().slice(0, 160);
  const rawDuration = Number(p.get("duration") || 0);
  const targetDuration = Number.isFinite(rawDuration) && rawDuration >= 30 && rawDuration <= 1800 ? Math.round(rawDuration) : 0;
  if (q.length < 2) {
    return json(res, 400, { error: "Consulta inválida.", reason: "invalid_query", items: [] });
  }
  const cacheKey = `${q.toLowerCase()}:${targetDuration}`;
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
      url.searchParams.set("maxResults", "10");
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
        title: decodeHtml(item?.snippet?.title || ""),
        channelTitle: decodeHtml(item?.snippet?.channelTitle || ""),
        thumbnail: item?.snippet?.thumbnails?.medium?.url || item?.snippet?.thumbnails?.default?.url || "",
        duration: 0,
      }))
      .filter(item => /^[A-Za-z0-9_-]{11}$/.test(item.videoId) && !isJunk(item.title, item.channelTitle));

    let items = mapItems(data);
    if (!items.length) {
      const retry = await fetchVideos(false).catch(() => null);
      if (retry?.response?.ok) items = mapItems(retry.data);
    }

    // Fetch exact durations (1 quota unit for all IDs) to filter out Shorts (< 60s).
    if (items.length) {
      const ids = items.map(i => i.videoId).join(",");
      const detailsUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
      detailsUrl.searchParams.set("part", "contentDetails");
      detailsUrl.searchParams.set("id", ids);
      detailsUrl.searchParams.set("key", key);
      const detailsRes = await fetch(detailsUrl, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) }).catch(() => null);
      if (detailsRes?.ok) {
        const detailsData = await detailsRes.json().catch(() => null);
        const durations = new Map();
        for (const row of Array.isArray(detailsData?.items) ? detailsData.items : []) {
          durations.set(row.id, parseIsoDuration(row?.contentDetails?.duration));
        }
        items = items.map(i => ({ ...i, duration: durations.get(i.videoId) || 0 }));
        const nonShorts = items.filter(i => i.duration === 0 || i.duration >= 60);
        if (nonShorts.length) items = nonShorts;
      }
      items = items.sort((a, b) => scoreCandidate(b, q, targetDuration) - scoreCandidate(a, q, targetDuration)).slice(0, 5);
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
