// Cloudflare Pages Advanced Mode worker for 진안 버스.
// Replaces the two Azure Functions HTTP triggers that were deployed with the
// Azure Static Web App (jinan-bus/azure-web/api/{arrivals,places}/index.js).
// Only invoked for /api/* (see _routes.json); static files bypass the worker.
//
// Pages environment variables (set as encrypted secrets on the project):
//   TAGO_API_KEY        - 공공데이터포털 TAGO 버스도착정보 서비스키
//   KAKAO_REST_API_KEY  - 카카오 디벨로퍼스 REST API 키

const CITY_CODE = '35320';
const TAGO_ENDPOINT = 'https://apis.data.go.kr/1613000/ArvlInfoInqireService/getSttnAcctoArvlPrearngeInfoList';
// TAGO 호출 상한(ms). 8초로 두면 Cloudflare 엣지가 먼저 끊어 순수 `error code: 502`가 나가므로
// 4.5초 안에 끊고 JSON(ok:false)을 정상 반환해 프런트가 시간표 기준으로 바로 넘어가게 한다.
const TAGO_TIMEOUT_MS = 4500;
const KAKAO_ENDPOINT = 'https://dapi.kakao.com/v2/local/search/keyword.json';
const KAKAO_CENTER_X = '127.4248';
const KAKAO_CENTER_Y = '35.7917';
const KAKAO_RADIUS = '20000';
const KAKAO_PAGE_SIZE = 5;

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

function optionsResponse() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS'
    }
  });
}

// TAGO 업스트림 실패(타임아웃·오류·해석 실패) 응답.
// Cloudflare 커스텀 도메인(bus.jin-an.kr)은 워커가 돌려준 5xx 본문을 지 않고 자체 `error code: 502`
// 평문으로 바꿔 버린다(pages.dev 에서는 그대로 통과). 프런트 fetchArrivals()는 HTTP 200 이어도
// json.ok === false 면 `offline`(시간표 기준)으로 내려가므로, 200 + ok:false JSON 으로 돌려준다.
function tagoFail(code, error, extra) {
  return jsonResponse(200, Object.assign({
    ok: false,
    source: 'TAGO',
    code,
    error,
    fallback: 'scheduled'
  }, extra || {}));
}

function asArray(v) {
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

async function fetchWithTimeout(url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, Object.assign({}, options, { signal: controller.signal }));
  } finally {
    clearTimeout(timer);
  }
}

async function handleArrivals(request, env) {
  if (request.method === 'OPTIONS') return optionsResponse();
  if (request.method !== 'GET') return jsonResponse(405, { ok: false, error: 'GET만 지원합니다.' });

  const url = new URL(request.url);
  const nodeId = url.searchParams.get('nodeId') ? String(url.searchParams.get('nodeId')).trim() : '';
  if (!/^[A-Za-z0-9_-]{4,32}$/.test(nodeId)) {
    return jsonResponse(400, { ok: false, error: 'nodeId 값이 필요합니다. 예: /api/arrivals?nodeId=TSB313000583' });
  }

  const rawKey = env.TAGO_API_KEY;
  if (!rawKey) {
    return jsonResponse(500, { ok: false, error: 'TAGO_API_KEY 환경 변수가 설정되지 않았습니다.' });
  }
  // 공공데이터포털 키는 Encoding/Decoding 두 가지 형태로 발급된다. 어느 쪽이든 동작하도록 처리.
  const serviceKey = rawKey.includes('%') ? rawKey : encodeURIComponent(rawKey);

  const upstream = `${TAGO_ENDPOINT}?serviceKey=${serviceKey}&_type=json&cityCode=${CITY_CODE}` +
    `&nodeId=${encodeURIComponent(nodeId)}&numOfRows=30&pageNo=1`;

  // 타임아웃은 응답 헤더뿐 아니라 본문(text) 읽기까지 포함해 전체 TAGO 호출에 건다.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TAGO_TIMEOUT_MS);
  try {
    const res = await fetch(upstream, {
      headers: { 'User-Agent': 'jinan-bus-web/1.0', 'Accept': 'application/json' },
      signal: controller.signal
    });
    if (!res.ok) return tagoFail('TAGO_HTTP', `TAGO HTTP ${res.status}`, { upstreamStatus: res.status });

    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      // XML 오류 응답(키 오류 등)이 오면 여기로 온다.
      const m = /<returnAuthMsg>(.*?)<\/returnAuthMsg>/.exec(text) || /<resultMsg>(.*?)<\/resultMsg>/.exec(text);
      return tagoFail('TAGO_PARSE', m ? m[1] : 'TAGO 응답을 해석하지 못했습니다.');
    }

    const header = (data && data.response && data.response.header) || {};
    if (String(header.resultCode) !== '00') {
      return tagoFail('TAGO_RESULT', header.resultMsg || 'TAGO 오류', { tagoCode: String(header.resultCode || '') });
    }
    const body = (data.response && data.response.body) || {};
    const items = asArray(body.items && body.items.item);
    const arrivals = items.map((it) => {
      const seconds = Number(it.arrtime || 0);
      return {
        routeId: String(it.routeid || ''),
        routeNo: String(it.routeno || it.routenm || ''),
        arrivalSeconds: seconds,
        arrivalMinutes: Math.max(0, Math.round(seconds / 60)),
        prevStations: Number(it.arrprevstationcnt || 0),
        vehicleType: String(it.vehicletp || ''),
        routeType: String(it.routetp || '')
      };
    }).sort((a, b) => a.arrivalSeconds - b.arrivalSeconds);

    return jsonResponse(200, {
      ok: true,
      nodeId,
      updatedAt: new Date().toISOString(),
      totalCount: Number(body.totalCount || arrivals.length),
      source: 'TAGO',
      arrivals
    });
  } catch (err) {
    const aborted = err && (err.name === 'AbortError' || err.name === 'TimeoutError');
    if (aborted) return tagoFail('TAGO_TIMEOUT', 'TAGO 응답 시간 초과', { timeoutMs: TAGO_TIMEOUT_MS });
    return tagoFail('TAGO_ERROR', 'TAGO 호출 실패');
  } finally {
    clearTimeout(timer);
  }
}

async function handlePlaces(request, env) {
  if (request.method === 'OPTIONS') return optionsResponse();
  if (request.method !== 'GET') return jsonResponse(405, { ok: false, error: 'GET만 지원합니다.' });

  const fallback = () => jsonResponse(200, { ok: true, source: 'fallback', places: [] });
  const url = new URL(request.url);
  const q = url.searchParams.get('q') ? String(url.searchParams.get('q')).trim() : '';
  if (q.length < 2) return fallback();

  const restKey = env.KAKAO_REST_API_KEY;
  if (!restKey) return fallback();

  const upstream = `${KAKAO_ENDPOINT}?query=${encodeURIComponent(q)}&x=${KAKAO_CENTER_X}&y=${KAKAO_CENTER_Y}` +
    `&radius=${KAKAO_RADIUS}&size=${KAKAO_PAGE_SIZE}&sort=accuracy`;

  try {
    const res = await fetchWithTimeout(upstream, {
      headers: {
        'Authorization': 'KakaoAK ' + restKey,
        'Accept': 'application/json',
        'User-Agent': 'jinan-bus-web/1.0'
      }
    }, 5000);
    if (!res || !res.ok) return fallback();
    const data = await res.json();
    const docs = Array.isArray(data && data.documents) ? data.documents : [];
    const places = docs.slice(0, KAKAO_PAGE_SIZE).map((d) => {
      const lat = Number(d && d.y);
      const lng = Number(d && d.x);
      const category = String((d && d.category_name) || '').split(' > ').filter(Boolean).pop() || '';
      return {
        name: String((d && d.place_name) || '').trim(),
        address: String((d && (d.road_address_name || d.address_name)) || '').trim(),
        lat,
        lng,
        category
      };
    }).filter((p) => p.name && isFinite(p.lat) && isFinite(p.lng) && p.lat && p.lng);

    return jsonResponse(200, { ok: true, source: 'kakao', places });
  } catch (err) {
    // 키 오류·네트워크 오류·타임아웃 모두 검색창을 깨지 않고 fallback으로 응답한다.
    return fallback();
  }
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/api/arrivals' || path === '/api/arrivals/') return handleArrivals(request, env);
    if (path === '/api/places' || path === '/api/places/') return handlePlaces(request, env);
    // Azure Static Web Apps returned 404 for unknown /api/* (navigationFallback excluded /api/*).
    return jsonResponse(404, { ok: false, error: 'Not found' });
  }
};
