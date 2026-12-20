# 🚌 진안 버스 노선도 — Azure Static Web Apps 배포 패키지

진안군 농어촌버스 **136개 노선 · 649개 정류장**(공공데이터포털 국토교통부 TAGO, cityCode `35320`)을
누구나 링크로 열어 쓸 수 있는 웹앱입니다. 지도는 **Leaflet + OpenStreetMap**이라 별도 지도 API 키가 필요 없습니다.

## 폴더 구성

```
azure-web/
├─ index.html                  웹앱 본체 (모바일 우선 반응형, 라이트/다크 자동)
├─ data.js                     노선·정류장 데이터 (window.JINAN_DATA, 오프라인 동작용 인라인 데이터 · TAGO 136개 노선 649개 정류장 원본 그대로)
├─ official.js                 진안군 공식 시간표 보강 데이터 (window.JINAN_OFFICIAL — HWP 군내버스 다회차·공식 완행 노선 37개·시외(직통) 12개 계통·합성 정류장)
├─ manifest.webmanifest        PWA 매니페스트 (이름·standalone·아이콘)
├─ sw.js                       최소 서비스 워커 (PWA 설치 요건용 · 캐시 없이 네트워크 그대로 사용)
├─ icons/                      앱 아이콘 — 3D 클레이 버스·마이산 (icon-192.png, icon-512.png, icon-maskable-512.png, icon-180.png · 레거시 icon.svg는 미연결)
├─ staticwebapp.config.json    SWA 설정 (Node 18 API 런타임, 보안 헤더)
├─ api/
│  └─ arrivals/
│     ├─ index.js              GET /api/arrivals?nodeId=… → TAGO 버스도착정보 프록시
│     └─ function.json         HTTP 트리거 바인딩
└─ README.md
```

## 주요 기능

- **진안군 공식 시간표 통합 (2026-12-20)** — 진안군청 공식 군내버스 HWP(정류장별 시간표 26개 표)와 시외버스 엑셀 2종(2026.8.1. 기준)을 반영했습니다. ① TAGO 136개 노선에 공식 다회차 출발 시각(`departures`)을 매칭해 보강(예: 진안44 11:30·13:40·17:05·19:00, 진안50 10:30에 주천면사무소 연장) ② TAGO에 없던 진안 출발 회차 37개는 **진안완행**(농어촌(완행)) 공식 노선으로 추가 ③ 시외버스는 **시외(직통)** 노선 12개 계통(전주 31회, 장수·금산·무주·구천동·대구·서울·안천 등 32회)으로 추가했습니다. 원본 `jinan_bus_data.json`·TAGO nodeId는 그대로 보존합니다.
- **농어촌(완행) · 시외(직통) 배지와 용어 정리** — 모든 노선 카드에 `농어촌(완행)`(무진장여객) / `시외(직통)`(전북고속 등) 배지를 붙이고, 기존 `직통 노선 N개`는 **`한 번에 가는 노선 N개`**로 바꿨습니다. 정류장 상세의 `남은 버스` 탭은 지금 이후 탈 수 있는 회차를 시간순으로, `전체 시간표` 탭은 그 구간의 모든 회차(공식 시간표·시외 포함)를 빠짐없이 보여줍니다. 하단 출처에 `국토부 TAGO + 진안군 공식 시간표(군내버스 · 시외버스 26.8.1. 기준)`를 표기합니다.

- **내 주변 정류장 찾기** — 버튼을 누를 때만 브라우저 위치 권한을 요청해, 하버사인 거리순 가까운 정류장 TOP 5를 보여줍니다.
- **권역 빠른 선택** — 진안읍·터미널, 마이산, 부귀면, 마령면, 백운면, 성수면, 정천면, 주천면, 용담면, 상전면, 안천면, 동향면, 전주·관촌, 장수 (14개 권역).
- **정류장·노선 검색** — 이름/정류소번호/노선번호(진안10 등) 부분 검색.
- **TAGO 정류장 오타 교정 · 근접 중복 묶기 (비파괴)** — 원본 `jinan_bus_data.json`의 정류장 649개와 TAGO `nodeId`(`TSB…`)는 삭제·변경하지 않고 100% 보존한 채, 화면 표시용 사본에서만 ① 오타·표기 불일치 5건 교정(`사인안`→`사인암`, `운일암.반인암`→`운일암.반일암`, `대성`→`대성마을`, `안천`→`안천버스정류소`, `양지`→`양지마을`) ② 교정된 이름이 같고 200m 이내인 정류장(도로 양쪽 상·하행; 사인암 양쪽 172~186m 포함, 다른 동네 동명이인 `신기`·`용암`·`장등`·`지사` 등은 별도 유지)을 하나의 묶인 정류장으로 표시합니다(649개 → 365개 묶음). 목록·검색·권역·인기 정류장·내 주변 정류장은 **1줄**로 보이고, 묶인 정류장 상세에서는 묶음 안 모든 원본 TAGO ID의 노선을 합산(중복 제거)하며, 실시간 도착정보(`/api/arrivals`)도 묶음 안 모든 `nodeId`를 각각 조회해 합쳐서 보여줍니다. 출발→도착 길찾기·환승도 묶음 안 모든 `nodeId`의 노선을 포함합니다. 정비 요청용 자료는 `jinan-bus/진안군_TAGO_정류장_오타_중복_정리자료.md`.
- **출발지 → 도착지 찾기** — 홈의 `출발`/`도착`(‘어디로 가시나요?’) 바에서 정류장 또는 권역(동네)을 고르고 `⇄`로 바꿔 찾습니다. 노선 정류장 순서에서 출발이 도착보다 앞선(정방향) 직통 노선만 골라 `노선 · 기점→종점 · 다음 버스/운행 종료 · N정거장 이동`으로 보여주고, 노선 상세·지도에서 출발→도착 구간과 출발·도착 정류장을 강조합니다. 각 행에는 기점 출발 시각과 함께 출발지·도착지의 `약 HH:MM 통과 예상`을 표시합니다.
- **직통이 없을 때 1회 환승 안내** — 진안터미널(`TSB313000583`)·우화정류소(`TSB313000587`)를 거치는 1회 환승(1구간 출발→환승지, 2구간 환승지→도착, 2구간 기점 출발 시각이 1구간보다 늦은 조합)을 자동으로 찾아줍니다.
- **정류장별 예상 통과 시각** — 기점 출발을 0분으로 보고, 노선 정류장 순서대로 좌표 간 Haversine 직선거리를 누적해 **도로 굴곡 계수 1.38 · 평균 시속 33km/h · 정류장당 정차 25초** 모델로 각 정류장의 통과 시각을 계산합니다. 정류장 시간표·출발→도착 결과·노선 상세의 각 행에 `기점 HH:MM 출발`과 함께 `약 HH:MM 통과 예상`으로 표시하며(실시간 BIS와 구분되도록 ‘예상’을 명시), `다음 버스 / N분 후`·`운행 종료` 판정도 해당 정류장의 예상 통과 시각 기준이라 기점을 이미 출발했지만 내 정류장을 아직 지나지 않은 버스도 놓치지 않습니다. 계산 기준은 화면 하단 안내문에도 적혀 있습니다.
- **첫차 · 막차 요약 배너** — 정류장 시간표와 출발→도착 검색 결과 상단에 `첫차 HH:MM · 막차 HH:MM · 오늘 남은 버스 N대`(남은 버스가 없으면 `오늘 운행 종료`)를 한눈에 보여줍니다. 도착지 필터를 적용하면 필터된 노선 기준으로 다시 계산합니다.
- **⭐ 즐겨찾기** — 정류장 화면과 `출발 → 도착` 검색 결과 화면의 `⭐ 즐겨찾기` 토글로 자주 쓰는 정류장·구간을 `localStorage`에 저장하고, 홈 화면 맨 위에 1탭 바로가기(삭제 버튼 포함)로 보여줍니다.
- **어르신용 큰 글씨 토글** — 상단 헤더의 `큰 글씨` 버튼(`localStorage` 저장)을 켜면 본문·시간표·버튼·배지의 글씨와 줄간격이 커지고 버튼 터치 영역이 44px 이상으로 넓어집니다. 가로 스크롤이 생기지 않도록 반응형을 유지합니다.
- **정류장 상세 도착지 필터** — 정류장을 지나는 노선 목록 안의 `어디로 가세요?` 입력/칩으로 도착지 가는 노선만 좁혀 `N정거장 이동`과 도착 `약 HH:MM 통과 예상`을 표시합니다.
- **다음 탈 버스** — 정류장을 고르면 지나는 노선을 현재 시각 기준으로 정렬하고, 내 정류장의 예상 통과 시각을 기준으로 첫 차에 **다음 버스**, 지난 차에는 **운행 종료** 태그를 붙입니다.
- **하이브리드 실시간 배지** — 정류장을 열면 `/api/arrivals?nodeId=…`를 호출합니다.
  - TAGO에 도착 예정 차량이 있으면 → `🟢 실시간 · N분 후 도착 (N정거장 전)`
  - 0대이거나 API 미연결이면 → `시간표 기준`으로 자연스럽게 전환
- **노선 상세** — 노선 화면 맨 위(정류장 목록 위)에 **인라인 Leaflet 지도**를 크게 띄우고, 노선 폴리라인·**진행 방향 화살표(▸)**·**기점/종점·출발/도착·현재 정류장 강조 핀**을 그리고 `fitBounds`로 자동 맞춤합니다. 이어서 전체 정류장 순서(현재 정류장 강조, 각 정류장 `약 HH:MM 통과 예상`), 카카오맵 링크.
- **지도 크게 보기 & 마커 연결** — 노선 상세 인라인 지도(`#routeMap`)와 본지도(`#map`)에 `크게 보기 / 원래대로` 높이 확대 토글이 있고, 두 지도 모두 `+/-` 컨트롤·휠·핀치·드래그 확대/축소를 지원합니다. 지도 위 정류장 마커를 누르면 팝업이 열리고, 팝업의 `이 정류장 시간표 보기` 버튼으로 해당 정류장 페이지로 이동합니다.
- **앱처럼 쓰기 (PWA)** — `manifest.webmanifest`·전용 마이산·버스 아이콘·`sw.js`로 홈 화면에 추가해 standalone 앱처럼 열 수 있습니다. 상단 안내 영역의 `앱처럼 쓰기` 버튼은 안드로이드 Chrome·Edge·Samsung Internet에서는 `beforeinstallprompt`로 OS 설치 팝업을 바로 띄우고, iOS Safari 등에서는 `📤 공유 → 홈 화면에 추가` 2단계 안내 시트를 보여줍니다. 이미 홈 화면 앱(standalone)으로 실행 중이면 버튼을 숨깁니다. (QR코드 기능은 넣지 않았습니다.)
- **후보 노선 지도 비교** — 출발→도착 검색 결과나 정류장 화면 도착지 필터 결과에 후보 노선이 2개 이상이면 `🗺️ 지도에서 노선 비교` 토글로 후보 노선들을 한 지도 위에 **색깔별 궤적**으로 겹쳐 보고 범례에서 노선번호·행선지·정거장 수를 확인합니다.
- **감성 디테일** — 라이트 모드는 한지 톤 미색 바탕(`#F7F5F0`)·맑은 카드(`#FFFFFF`)·깊은 숲 초록 키 컬러(`#1E5631`), 다크 모드는 따뜻한 다크 톤(`#141614`)과 밝은 숲 초록 포인트로 맞췄습니다. 상단 로고(`.brand-bus` = `icons/icon-192.png`)와 PWA 아이콘은 **3D 클레이 버스·마이산 이미지**(`downloads/jinan-bus-icon-v3.png`, `jinan-bus/make_icons.py`로 리사이징)로 통일했고, 정류장·노선 상세 카드는 상단에 **짙은 숲 초록 표지판 헤더**를 둘러 이름을 크게 보여줍니다. 상단 부제(`.top .meta`)는 현재 시각에 따라 바뀌는 한 줄 인사(05~08시 아침 / 09~17시 낮 / 18~21시 저녁 / 22~04시 밤)이고, 진안장이 서는 날(일자 4·9·14·19·24·29일)에는 홈 상단과 진안읍 관련 정류장·노선 화면에 ‘오늘은 진안 5일장날이에요’ 힌트를 표시합니다.
- **지도** — 전체 정류장 개요, 권역별 핀, 주변 정류장, 노선 폴리라인.
- **하단 제작 표기** — 푸터에 `지역청년문화 사회적협동조합 해볼락`(https://www.haebollag.com) 제작 표기와 문의 메일(`haebollag@gmail.com`)을 표시합니다. 전화번호는 넣지 않았습니다.

## 배포 방법 (Azure Static Web Apps)

### 1) 준비물
- Azure 계정
- GitHub 계정 (권장 배포 방식: GitHub Actions 자동 배포)
- 공공데이터포털 서비스키: 이미 `jinan-bus/jinan_bus_data.json`을 만든 TAGO 키를 그대로 씁니다.

### 2) GitHub 방식 (가장 간단)
1. 이 폴더가 포함된 저장소를 GitHub에 푸시합니다.
2. Azure Portal → **Create a resource** → **Static Web App**.
3. **Source**: GitHub → 저장소·브랜치 선택.
4. **Build details**
   - Build presets: `Custom`
   - App location: `jinan-bus/azure-web` (저장소 루트 기준 경로; 폴더를 저장소 루트로 올렸다면 `/`)
   - Api location: `jinan-bus/azure-web/api` (같은 이유로 루트면 `api`)
   - Output location: 비워 둠 (빌드 단계 없는 정적 파일)
5. **Create** → 몇 분 뒤 `https://<random>.azurestaticapps.net` 주소가 생성됩니다.
6. Azure Portal → 해당 Static Web App → **Configuration → Application settings** → **Add**:
   - 이름: `TAGO_API_KEY`
   - 값: 공공데이터포털 서비스키 (Encoding/Decoding 어느 형태든 동작)
   → 저장하면 Functions가 재시작되며 `/api/arrivals`가 활성화됩니다.

### 3) Azure CLI / SWA CLI 방식 (로컬에서 바로 배포)
```bash
# 1. Static Web App 생성 (Free 플랜)
az staticwebapp create \
  --name jinan-bus \
  --resource-group <리소스그룹> \
  --location eastasia \
  --sku Free

# 2. 배포 토큰 가져와 로컬 폴더 업로드
TOKEN=$(az staticwebapp secrets list --name jinan-bus --query "properties.apiKey" -o tsv)
npx @azure/static-web-apps-cli deploy ./jinan-bus/azure-web \
  --api-location ./jinan-bus/azure-web/api \
  --deployment-token "$TOKEN" --env production

# 3. 서비스키 설정
az staticwebapp appsettings set --name jinan-bus \
  --setting-names TAGO_API_KEY=<서비스키>
```

### 4) 로컬 미리보기
```bash
TAGO_API_KEY=<서비스키> npx @azure/static-web-apps-cli start \
  ./jinan-bus/azure-web --api-location ./jinan-bus/azure-web/api
# → http://localhost:4280
```
`index.html`을 그냥 파일로 열어도 시간표·지도는 동작하고, 실시간 배지만 `시간표 기준`으로 표시됩니다.

## API 명세

`GET /api/arrivals?nodeId=TSB313000583`

```json
{
  "ok": true,
  "nodeId": "TSB313000583",
  "updatedAt": "2026-12-19T00:10:00.000Z",
  "totalCount": 1,
  "source": "TAGO",
  "arrivals": [
    { "routeId": "TSB313000010", "routeNo": "진안10", "arrivalSeconds": 420,
      "arrivalMinutes": 7, "prevStations": 3, "vehicleType": "일반차량", "routeType": "농어촌(일반)버스" }
  ]
}
```
- `nodeId`는 `data.js`의 정류장 `id` 값(예: `TSB313000583`)입니다.
- TAGO가 0대를 응답하면 `totalCount: 0, arrivals: []` → 프런트가 `시간표 기준`으로 표시합니다.
- TAGO 오류/타임아웃 시 `502 { ok:false, error }` → 프런트가 `시간표 기준`으로 표시합니다.
- 키는 서버(환경 변수)에만 있고 브라우저로 내려가지 않습니다.

## 참고 / 주의
- **원본 데이터 보존**: `jinan_bus_data.json`·`data.js`의 정류장 649개와 TAGO `nodeId`는 그대로 두고, 오타 교정·근접 묶기는 `index.html`의 화면 표시 단계에서만 처리합니다. 데이터를 재수집해도 앱은 별도 수정 없이 동작하며, 정비가 끝난 항목은 `index.html`의 `STOP_NAME_FIX` 매핑만 갱신하면 됩니다.
- **예상 통과 시각은 추정치입니다**: 기점 출발 시각 표와 정류장 좌표 간 직선거리(Haversine × 도로 굴곡 계수 1.38 ÷ 평균 시속 33km/h + 정류장당 정차 25초)로 계산하므로 실제 운행·정체와 다를 수 있습니다. 실시간 도착정보(BIS) 배지와는 별개이며, 화면에는 항상 ‘예상’으로 표기합니다.
- **PWA 아이콘 재생성**: `python3 jinan-bus/make_icons.py` → `azure-web/icons/*.png` (3번 원본 `downloads/jinan-bus-icon-v3.png`에서 리사이징 · 레거시 `icons/icon.svg`는 더 이상 연결하지 않음).
- **검증**: `NODE_PATH=/workspace/.testenv/t/node_modules node jinan-bus/smoke-test.js` — 미니앱 테스트 + 웹앱의 예상 통과 시각·첫차/막차 배너·즐겨찾기·큰 글씨·지도 확대/마커 이동·PWA·푸터까지 검증합니다.
- **실시간 도착정보 활용신청**: TAGO 키가 `BusRouteInfoInqireService`(노선·정류장)만 신청된 상태라면 `ArvlInfoInqireService`(버스도착정보조회서비스)도 공공데이터포털에서 활용신청해야 실시간 값이 채워집니다. 신청 전에는 `totalCount: 0` → 자동으로 시간표 기준 표시.
- TAGO는 동시 세션 30개 제한이 있어 간헐적으로 `resultCode 99(가용한 세션이 존재하지 않습니다)`가 올 수 있습니다. 이 경우에도 502 → 시간표 기준으로 안전하게 표시됩니다.
- 데이터 갱신: 저장소 루트에서 `python3 jinan-bus/fetch_data.py && python3 jinan-bus/build_data.py` 실행 → `jinan_bus_data.json`과 `azure-web/data.js`가 새로 만들어집니다.
- 출처: 공공데이터포털 국토교통부 TAGO 버스정보 / 지도 © OpenStreetMap contributors.
