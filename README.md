# 절차적 맵 생성 알고리즘의 수학적 분석 및 응용

Cellular Automata · Perlin Noise · BSP 세 가지 절차적 맵 생성 알고리즘을 비교하고,
연결성 · 개방률 · 프랙탈 차원 · 정보 엔트로피 네 가지 수학 지표로 생성된 맵의 위상적
특성을 정량적으로 분석하는 웹 기반 인터랙티브 툴입니다.

## 실행 방법

외부 의존성이 없는 순수 HTML/CSS/JS(ES 모듈)로 작성되어 있습니다. 정적 파일 서버로
루트 디렉터리를 서빙하면 됩니다.

```bash
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000 접속
```

ES 모듈을 `file://`로 직접 열면 CORS 정책상 로드되지 않으므로 반드시 로컬 서버를
경유해야 합니다.

## 구조

```
index.html         레이아웃 (컨트롤 패널 / 캔버스 / 지표 패널 / 실험 패널)
css/style.css       스타일
js/noise.js          시드 기반 PRNG(mulberry32) + 2D Perlin/fBm 노이즈
js/algorithms.js     세 알고리즘 구현 (Cellular Automata / Perlin Terrain / BSP)
js/metrics.js        4가지 수학 지표 계산 (연결성/개방률/프랙탈 차원/엔트로피)
js/render.js         캔버스 렌더링 + 실험 결과 막대그래프
js/experiment.js      파라미터별 반복 실험 배치 실행기
js/export.js          JSON(tilemap) / PNG / CSV 내보내기
js/play.js            로그라이크 탐험 데모 (플레이어 이동 + 안개)
js/main.js            UI 상태 관리 및 이벤트 바인딩
```

## 알고리즘

### Cellular Automata (동굴)
격자를 초기 벽 확률 `p`로 랜덤 초기화한 뒤, Moore 이웃(8방향) 벽 개수에 따라
비대칭 생존/생성 규칙(`birthLimit`/`deathLimit`)으로 여러 세대를 갱신합니다.
단일 임계값 다수결 규칙은 전부 벽/전부 바닥으로 수렴해버리므로, 비대칭 규칙을
사용해 실제 동굴 형태의 위상을 유지합니다. 초기 확률 `p`가 낮을수록 큰 연결
동굴이, 높을수록 파편화된 미로가 나타나며 이는 **퍼콜레이션 상전이**의 축소판입니다.

### Perlin Noise (자연 지형)
`f(x,y) = Σ amplitude_i · noise(freq_i·x, freq_i·y)` (fBm, 옥타브 중첩)로
고도맵을 생성하고, `waterLevel` 임계값으로 이동 가능/불가능 영역을 구분합니다.
옥타브 수가 많아질수록 고주파 성분이 추가되어 지형의 **프랙탈 차원**이 상승합니다
(푸리에 급수적 해석: 각 옥타브는 배음(harmonic)에 대응).

### BSP (던전)
직사각형 공간을 이진 트리로 재귀 분할한 뒤, 각 리프 노드에 방을 배치하고
트리를 상향식으로 순회하며 형제 서브트리의 방을 L자 복도로 연결합니다.
트리 구조상 항상 하나의 연결 컴포넌트로 귀결되는 것이 특징이며, `minRoomSize`가
분할 가능 깊이와 방 밀도(개방률)를 결정합니다.

## 수학 지표

| 지표 | 계산 방법 | 위치 |
|---|---|---|
| 개방률 | `floor 타일 수 / 전체 타일 수` | `computeOpenRatio` |
| 연결성 | 4방향 flood fill로 연결 컴포넌트 수와 최대 컴포넌트 비율 산출 | `computeConnectivity` |
| 프랙탈 차원 | Box-counting: 여러 박스 크기 `s`에 대해 바닥 타일을 포함하는 박스 수 `N(s)`를 세고, `log N(s)` vs `log(1/s)` 선형회귀 기울기로 차원 `D` 추정 | `computeFractalDimension` |
| 정보 엔트로피 | 전역 2상태 엔트로피 `H = -Σ p_i log₂(p_i)` (floor/wall 비율 기반) | `computeEntropy` |
| 구조적 엔트로피 | 2×2 블록 패턴의 분포 엔트로피를 `log₂(2⁴)`로 정규화 — 국소적 복잡도를 반영하는 보조 지표 | `computeBlockEntropy` |

## 실험 설계

`js/experiment.js`의 `runExperiment`는 선택한 파라미터를 여러 값으로 바꿔가며
지정한 반복 횟수(기본 100회 이상 권장)만큼 맵을 재생성하고, 매 회 위 5개 지표를
계산해 평균과 표준편차를 집계합니다. UI 하단 "실험 설계" 패널에서 값 목록·반복
횟수를 직접 조정해 실시간으로 표와 막대그래프를 확인할 수 있고, CSV로 내보낼 수
있습니다.

## 응용

- **난이도 자동 추정**: 연결성이 낮고 개방률이 낮으면 미로형 고난이도, 프랙탈
  차원이 높으면 복잡 지형, 엔트로피가 높으면 예측 불가능한 고숙련자용 맵으로
  분류합니다 (`estimateDifficulty` in `js/main.js`).
- **플레이 모드**: 생성된 맵 위에서 방향키/WASD로 캐릭터를 이동시키며 안개가
  걷히는 간단한 로그라이크 탐험 데모를 발표 현장에서 바로 시연할 수 있습니다.
- **게임 엔진 연동용 내보내기**: "JSON 내보내기" 버튼은 아래 스키마의 타일맵
  JSON을 생성합니다. `layers[0].data`는 `width × height` 크기의 행 우선(row-major)
  정수 배열이므로 Unity의 `Tilemap.SetTile` 반복문이나 Godot의
  `TileMap.set_cell` 반복문에 그대로 매핑할 수 있습니다.

```json
{
  "width": 70,
  "height": 50,
  "tileSize": 1,
  "legend": { "0": "floor", "1": "wall" },
  "layers": [{ "name": "ground", "data": [0, 1, 1, "..."] }],
  "algorithm": "cellular",
  "params": { "fillProb": 0.42, "steps": 5, "birthLimit": 4, "deathLimit": 3, "seed": 123456 },
  "metrics": { "openRatio": 0.42, "connectivity": { "...": "..." }, "...": "..." },
  "generatedAt": "2026-07-02T00:00:00.000Z"
}
```
