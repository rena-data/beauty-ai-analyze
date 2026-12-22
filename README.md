# Beauty AI Analyze

![CI](https://github.com/yamon/beauty-ai-analyze/actions/workflows/ci.yml/badge.svg)

AI 기반 퍼스널컬러 분석 & 맞춤 뷰티/패션 추천 웹 서비스 (`$0/월` 서버리스·무료 티어 아키텍처로 실서비스 운영)

**Live:** https://beauty-ai-analyze.onrender.com

---

## 서비스 소개

사진 한 장으로 전문 컨설턴트급 퍼스널컬러 진단을 받을 수 있는 AI 웹 서비스입니다.
얼굴 인상 분석, 컬러 드레이핑 시뮬레이션, 맞춤 뷰티/패션 제품 추천, 옷 궁합 매칭까지 무료로 제공합니다.

### 주요 기능

- **AI 퍼스널컬러 분석**: Gemini Vision API 기반 4계절 시즌 타입 진단 + 4계절 매칭률 차트 + S/A/B/C 등급 + Pydantic v2 스키마 검증
- **이미지 사전 품질 진단**: EXIF 방향 자동 보정 + Pillow 기반 해상도·밝기·조명 색편향 점검(비차단 가이드 배지)
- **얼굴 인상 분석**: 피부/눈동자/머리카락 분석, 레이더 차트(5축), 강점 및 보완 포인트
- **컬러 드레이핑 시뮬레이션**: 얼굴+컬러 배경 비교 (BEST 4 / WORST 4)
- **맞춤 제품 추천**: 성별별(남성/여성/유니섹스) 뷰티(올리브영) + 패션(무신사) 실제 제품
- **패션 매칭**: 옷 사진 업로드 → 내 퍼스널컬러와 궁합 분석 (S/A/B/C 등급)
- **원페이지 리포트 & SNS 공유**: 카카오톡(실제 리포트 이미지 포함), Threads, X, Facebook, URL 복사 + 동적 OG 메타태그
- **$0 관측성 & 전환 퍼널**: AI 호출 로그(`ai_call_logs` · 모델별 폴백률/지연) + 전환 퍼널(`analyses → product_clicks → share_events`)

---

## 아키텍처

```text
[Browser SPA (Vanilla JS)]
        │  POST /api/analyze, /api/fashion-match, /api/track-click, /api/track-share
        ▼
[FastAPI Backend (backend/main.py)]
   ├── RateLimiter (utils/rate_limiter.py) : 키별 독립 Sliding Window + TRUSTED_PROXY_COUNT XFF + Retry-After
   ├── Image Pipeline (utils/image_utils.py): EXIF Transpose + 512px Resize + Pillow 품질 진단
   ├── Unified Gemini Client (analyzer/gemini_client.py)
   │      ├── 4-Model Fallback Chain: 2.5-flash → 2.5-flash-lite → 2.0-flash → 3-flash-preview
   │      ├── KeyRotator (Primary / Backup API Key 이중화)
   │      ├── 3-Stage JSON Recovery (Fence → Substring → Comment/Trailing-Comma Repair)
   │      └── Pydantic v2 Schema Validation (analyzer/schemas.py) — 위반 시 다음 모델 폴백
   └── Async BackgroundTasks (응답 지연 0ms)
          ├── Structured JSON Logs (utils/logger.py → Render stdout)
          └── Supabase (PostgreSQL + Storage): analyses, ai_call_logs, product_clicks, share_events
```

---

## 기술 스택

| 영역 | 기술 |
|------|------|
| **Frontend** | HTML5, CSS3, Vanilla JavaScript |
| **Backend** | Python 3.11, FastAPI, Uvicorn, Pydantic v2 |
| **AI 분석** | Google Gemini Vision API (4모델 폴백 체인 · 2키 로테이션) |
| **DB/Storage** | Supabase (PostgreSQL + Storage) — 분석/공유/관측성/전환 퍼널 |
| **품질/CI** | pytest, pytest-cov (75%+ 게이트), Ruff, GitHub Actions, Docker |
| **배포/모니터링** | Render, UptimeRobot (`GET /health`, `HEAD /`), cron-job.org |

---

## 프로젝트 구조

```text
beauty-ai-analyze/
├── analyzer/
│   ├── gemini_client.py          # 통합 Gemini 클라이언트 (4모델 폴백, 키 로테이션, 3단계 JSON 복구, CallMetrics)
│   ├── schemas.py                # Pydantic v2 스키마 (PersonalColorResult, FashionMatchResult, ImageQualityReport)
│   ├── color_analyzer.py         # 퍼스널컬러 분석 파이프라인
│   ├── fashion_matcher.py        # 패션 매칭 분석 파이프라인
│   └── prompts.py                # 전문가 분석 프롬프트
├── backend/
│   └── main.py                   # FastAPI 서버 (/health, API, 보안 검증, BackgroundTasks, 정적 서빙)
├── utils/
│   ├── logger.py                 # JSON 구조화 로거
│   ├── rate_limiter.py           # 키별 독립 window RateLimiter + XFF 안전 IP 추출 + 일일 한도 훅
│   ├── image_utils.py            # EXIF 보정, 512px 리사이즈, Pillow 품질 사전 진단
│   └── supabase_client.py        # Supabase 연동 (분석/공유/AI 로그/퍼널/리포트 스토리지)
├── frontend/                     # SPA (index.html, css/style.css, js/app.js)
├── data/                         # 제품 카탈로그 JSON (6종) + 컬러 팔레트 + 퀴즈
├── tests/                        # 오프라인 완전 모킹 단위/API 테스트 (pytest)
├── .github/workflows/ci.yml      # GitHub Actions (ruff + pytest --cov)
├── Dockerfile                    # 프로덕션 컨테이너 이미지
├── pyproject.toml                # Ruff / pytest / coverage 설정
├── supabase_schema.sql           # 테이블·인덱스·관측성/퍼널 SQL 뷰·RLS
└── render.yaml                   # Render 배포 설정
```

---

## 로컬 실행 & 테스트

```bash
# 1. 환경변수 설정
cp .env.example .env

# 2. 의존성 설치 (개발/테스트 포함)
pip install -r requirements-dev.txt

# 3. 린트 & 테스트 (오프라인 100% 실행, 외부 API 키 불필요)
ruff check .
pytest --cov=analyzer --cov=backend --cov=utils --cov-report=term-missing

# 4. 서버 실행
python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

### Docker 실행

```bash
docker build -t beauty-ai-analyze .
docker run --rm -p 8000:8000 --env-file .env beauty-ai-analyze
```

---

## 관측성 & 전환 퍼널 (`$0` 무료 티어)

`supabase_schema.sql` 적용 시 아래 뷰로 서비스 건강도와 전환 퍼널을 즉시 조회할 수 있습니다.

- **`GET /health`**: API 키 구성 수, Supabase 연결 설정 여부, 활성 모델 폴백 체인 반환
- **`v_ai_daily_health`**: 일별 AI 호출 성공률, 폴백 발생률(`model_index > 0`), P50/P95 지연 시간(ms)
- **`v_ai_model_stats`**: 모델별 성공/에러 건수 및 평균·P95 지연
- **`v_conversion_funnel`**: 일별 `분석 완료 → 제품 클릭 CTR → SNS 공유율` 전환 퍼널

---

## 개인정보 보호 & 보안

- 업로드된 사진은 서버에 저장되지 않으며, 분석 완료 후 메모리에서 즉시 해제됩니다.
- 리포트 이미지는 공유 시에만 PNG 매직바이트·5MB·UUID 검증 후 업로드되며, 30일 후 자동 삭제됩니다.
- 공유 페이지 OG 메타태그는 UUID 검증 + `html.escape(..., quote=True)`로 XSS를 차단합니다.
- `TRUSTED_PROXY_COUNT` 기반 XFF IP 추출과 `Retry-After` 헤더를 포함한 Rate Limiting을 적용합니다.

---

## 운영 비용

| 항목 | 비용 |
|------|------|
| Gemini API (무료 티어 × 2키, 일 ~3,000회) | $0 |
| Render 호스팅 / Supabase / UptimeRobot / cron-job.org / GA4 | $0 |
| **총 운영 비용** | **$0/월** |
