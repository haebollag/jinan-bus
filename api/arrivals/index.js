'use strict';

/**
 * GET /api/arrivals?nodeId=<정류장 nodeId>
 *
 * 국토교통부 TAGO 버스도착정보 서비스(진안군 cityCode=35320)를 대신 호출해
 * JSON으로 정리해 돌려주는 Azure Functions HTTP 트리거.
 *
 * 환경 변수
 *   TAGO_API_KEY : 공공데이터포털에서 발급받은 서비스키(Encoding/Decoding 모두 허용)
 *
 * 응답
 *   200 { ok: true, nodeId, updatedAt, totalCount, source: 'TAGO', arrivals: [
 *           { routeId, routeNo, arrivalMinutes, arrivalSeconds, prevStations, vehicleType, routeType }
 *        ] }
 *   400 { ok: false, error }
 *   500 { ok: false, error }   (키 미설정)
 *   502 { ok: false, error }   (TAGO 오류/타임아웃)
 *
 * 실시간 차량이 없으면 totalCount: 0, arrivals: [] 를 돌려주고,
 * 프런트엔드(index.html)는 이를 "시간표 기준"으로 자연스럽게 전환한다.
 */

const CITY_CODE = '35320';
const ENDPOINT = 'https://apis.data.go.kr/1613000/ArvlInfoInqireService/getSttnAcctoArvlPrearngeInfoList';
const TIMEOUT_MS = 8000;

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

function asArray(v) {
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

module.exports = async function arrivals(context, req) {
  if (req.method === 'OPTIONS') {
    context.res = { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' }, body: '' };
    return;
  }

  const nodeId = req.query && req.query.nodeId ? String(req.query.nodeId).trim() : '';
  if (!/^[A-Za-z0-9_-]{4,32}$/.test(nodeId)) {
    context.res = jsonResponse(400, { ok: false, error: 'nodeId 값이 필요합니다. 예: /api/arrivals?nodeId=TSB313000583' });
    return;
  }

  const rawKey = process.env.TAGO_API_KEY;
  if (!rawKey) {
    context.res = jsonResponse(500, { ok: false, error: 'TAGO_API_KEY 환경 변수가 설정되지 않았습니다.' });
    return;
  }
  // 공공데이터포털 키는 Encoding/Decoding 두 가지 형태로 발급된다. 어느 쪽이든 동작하도록 처리.
  const serviceKey = rawKey.includes('%') ? rawKey : encodeURIComponent(rawKey);

  const url = `${ENDPOINT}?serviceKey=${serviceKey}&_type=json&cityCode=${CITY_CODE}` +
    `&nodeId=${encodeURIComponent(nodeId)}&numOfRows=30&pageNo=1`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'jinan-bus-web/1.0', 'Accept': 'application/json' }
    });
    if (!res.ok) {
      context.res = jsonResponse(502, { ok: false, error: `TAGO HTTP ${res.status}` });
      return;
    }
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      // XML 오류 응답(키 오류 등)이 오면 여기로 온다.
      const m = /<returnAuthMsg>(.*?)<\/returnAuthMsg>/.exec(text) || /<resultMsg>(.*?)<\/resultMsg>/.exec(text);
      context.res = jsonResponse(502, { ok: false, error: m ? m[1] : 'TAGO 응답을 해석하지 못했습니다.' });
      return;
    }

    const header = (data && data.response && data.response.header) || {};
    if (String(header.resultCode) !== '00') {
      context.res = jsonResponse(502, { ok: false, error: header.resultMsg || 'TAGO 오류', code: header.resultCode });
      return;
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

    context.res = jsonResponse(200, {
      ok: true,
      nodeId,
      updatedAt: new Date().toISOString(),
      totalCount: Number(body.totalCount || arrivals.length),
      source: 'TAGO',
      arrivals
    });
  } catch (err) {
    const aborted = err && (err.name === 'AbortError' || err.name === 'TimeoutError');
    context.res = jsonResponse(502, { ok: false, error: aborted ? 'TAGO 응답 시간 초과' : 'TAGO 호출 실패' });
  } finally {
    clearTimeout(timer);
  }
};
