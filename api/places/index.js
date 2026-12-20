'use strict';

/**
 * GET /api/places?q=<장소·가게 이름>
 *
 * 카카오 로컬 키워드 검색 API를 진안군 중심(127.4248, 35.7917) 반경 20km로 대신 호출해
 * 장소 최대 5건을 JSON으로 정리해 돌려주는 Azure Functions HTTP 트리거.
 *
 * 환경 변수
 *   KAKAO_REST_API_KEY : 카카오 디벨로퍼스 REST API 키 (미설정이어도 아래 fallback 응답)
 *
 * 응답
 *   200 { ok: true, source: 'kakao', places: [
 *           { name, address, lat, lng, category }
 *        ] }
 *   200 { ok: true, source: 'fallback', places: [] }
 *       → 키 미설정 · 검색어 2글자 미만 · 카카오 호출 실패/타임아웃 모두 이 형태.
 *         검색창이 절대 500 에러로 깨지지 않는다. 프런트는 오프라인 주요 시설 사전으로 계속 동작한다.
 */

const ENDPOINT = 'https://dapi.kakao.com/v2/local/search/keyword.json';
const CENTER_X = '127.4248'; // 진안군 중심 경도
const CENTER_Y = '35.7917';  // 진안군 중심 위도
const RADIUS = '20000';      // 반경 20km (진안군 전역)
const PAGE_SIZE = 5;
const TIMEOUT_MS = 5000;

function jsonResponse(status, body) {
  return {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff'
    },
    body
  };
}

function fallbackResponse() {
  return jsonResponse(200, { ok: true, source: 'fallback', places: [] });
}

module.exports = async function places(context, req) {
  if (req.method === 'OPTIONS') {
    context.res = {
      status: 204,
      headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' },
      body: ''
    };
    return;
  }

  const q = req.query && req.query.q ? String(req.query.q).trim() : '';
  if (q.length < 2) {
    context.res = fallbackResponse();
    return;
  }

  const restKey = process.env.KAKAO_REST_API_KEY;
  if (!restKey) {
    context.res = fallbackResponse();
    return;
  }

  const url = `${ENDPOINT}?query=${encodeURIComponent(q)}&x=${CENTER_X}&y=${CENTER_Y}` +
    `&radius=${RADIUS}&size=${PAGE_SIZE}&sort=accuracy`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Authorization: 'KakaoAK ' + restKey,
        Accept: 'application/json',
        'User-Agent': 'jinan-bus-web/1.0'
      }
    });
    if (!res || !res.ok) {
      context.res = fallbackResponse();
      return;
    }
    const data = await res.json();
    const docs = Array.isArray(data && data.documents) ? data.documents : [];
    const places = docs.slice(0, PAGE_SIZE).map((d) => {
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

    context.res = jsonResponse(200, { ok: true, source: 'kakao', places });
  } catch (err) {
    // 키 오류·네트워크 오류·타임아웃 모두 검색창을 깨지 않고 fallback으로 응답한다.
    context.res = fallbackResponse();
  } finally {
    clearTimeout(timer);
  }
};
