# Beauty AI Analyze

![CI](https://github.com/yamon/beauty-ai-analyze/actions/workflows/ci.yml/badge.svg)

AI 기반 퍼스널컬러 분석 & 맞춤 뷰티/패션 추천 웹 서비스 (`$0/월` 프로덕션 스택: Render Free + Supabase + UptimeRobot)

- **Live Service:** https://beauty-ai-analyze.onrender.com
- **Health Check:** https://beauty-ai-analyze.onrender.com/health
- **Admin Dashboard:** https://beauty-ai-analyze.onrender.com/admin (`X-Admin-Key` 인증 필요)

---

## 서비스 소개

사진 한 장으로 전문 컨설턴트급 퍼스널컬러 진단을 받을 수 있는 AI 웹 서비스입니다.
얼굴 인상 분석, 컬러 드레이핑 시뮬레이션, 맞춤 뷰티/패션 제품 추천, 옷 궁합 매칭, 9:16 1-카드 요약 리포트와 SNS 공유까지 무료로 제공합니다.

### 주요 기능 & 핵심 업그레이드

- **통합 Gemini Vision 파이프라인 (`analyzer/gemini_client.py`)**
  - **4모델 폴백 체인**(`gemini-2.5-flash` → `gemini-2.5-flash-lite` → `gemini-2.0-flash` → `gemini-3-flash-preview`) + **2프로젝트 API 키 로테이션**(`GOOGLE_API_KEY` / `GOOGLE_API_KEY_BACKUP`)
  - **Pydantic v2 스키마 검증**(`analyzer/schemas.py`) + **3단계 JSON 복구**(마크다운 펜스 제거 → 최외곽 `{...}` 추출 → `//` 주석 및 trailing comma 복구), 스키마 위반 시 다음 모델 자동 폴백
  - **`BEAUTY_PROMPT_VERSION` (`v2.1`) A/B 프롬프트 버전 태깅**: `CallMetrics`, `GET /health`, `ai_call_logs.prompt_version` 자동 기록 (구 DB 스키마 환경 자동 폴백 포함)
- **업로드 품질 가이드 & 모바일 전환 UX**
  - **실시간 클라이언트 3-칩 업로드 품질 체크리스트** + 서버 측 EXIF 방향 보정 및 Pillow 기반 해상도·밝기·조명 색편향 사전 진단(비차단 가이드)
  - **9:16 1-카드 요약 리포트** 저장 및 **모바일 하단 고정 3버튼 CTA 바**(`9:16 카드 저장` · `옷 매칭` · `결과 공유`)
  - 얼굴 인상 5축 레이더 차트, 컬러 드레이핑 시뮬레이션(BEST 4 / WORST 4), 옷 궁합 매칭(S/A/B/C 등급), 동적 OG 메타태그 SNS 공유
- **Supabase 관측성 & 전환 퍼널 + Admin 대시보드 (`/admin`)**
  - `ai_call_logs`, `share_events` 테이블과 `v_ai_daily_health`, `v_ai_model_stats`, `v_conversion_funnel` SQL 뷰로 AI 성공률·폴백률·P50/P95 지연 및 `분석 → 제품 클릭 → SNS 공유` 퍼널 추적
  - **`/admin` 운영자 대시보드 & `GET /api/admin/metrics`**: `X-Admin-Key` 헤더 상수 시간(`hmac.compare_digest`) 인증, `7/14/30일` 빠른 기간 토글(최대 90일), UTF-8 BOM 및 수식 인젝션 방어(`=`, `+`, `-`, `@` 이스케이프) CSV 내보내기
- **제휴/UTM 링크 어트리뷰션 & Admin CTR 패널 (`utils/affiliate.py`)**
  - `http`/`https` URL 검증 후 UTM 파라미터 자동 부여, `COUPANG_PARTNER_ID` 설정 시 **쿠팡 도메인(`coupang.com` 및 서브도메인) 한정** 파트너스 리다이렉트 래핑 (`GET /api/affiliate/link`, `/api/products/{season_type}` 자동 적용)
  - Admin 대시보드 **추천 클릭 · CTR 패널**에서 기간별 전체 CTR, 총 클릭, Top 5 인기 제품/브랜드/카테고리/시즌 집계 조회
- **보안·성능 하드닝 & CI 품질 게이트**
  - XSS 차단(`html.escape(..., quote=True)` + URL 스킴 검증), UUID 형식 검증, 키별 독립 Sliding Window `RateLimiter` + `Retry-After` + `TRUSTED_PROXY_COUNT` XFF IP 추출, `asyncio.to_thread` 비동기 오프로드
  - 프로덕션 `Dockerfile`, **`pytest` 88 passed** (100% 오프라인 모킹, 커버리지 75%+ 게이트), **`ruff` 0 errors**, GitHub Actions CI 자동 검증

---

## 아키텍처

```text
[Browser SPA (Vanilla JS + Admin Dashboard)]
        │  POST /api/analyze, /api/fashion-match, /api/track-click, /api/track-share
        │  GET  /health, /api/products/{season}, /api/affiliate/link, /admin, /api/admin/metrics
        ▼
[FastAPI Backend (backend/main.py)]
   ├── Security & Throttling : UUID/XSS 검증, X-Admin-Key(hmac.compare_digest), RateLimiter(XFF + Retry-After)
   ├── Async Offload         : asyncio.to_thread()로 Pillow 이미지 처리 · Gemini 호출 · Supabase I/O 논블로킹 실행
   ├── Image Pipeline        : utils/image_utils.py (EXIF Transpose + 512px Resize + 품질 진단)
   ├── Unified Gemini Client : analyzer/gemini_client.py
   │      ├── 4-Model Fallback Chain : 2.5-flash → 2.5-flash-lite → 2.0-flash → 3-flash-preview
   │      ├── 2-Project Key Rotation : GOOGLE_API_KEY ↔ GOOGLE_API_KEY_BACKUP (429/Quota 시 전환)
   │      ├── 3-Stage JSON Repair    : Fence 제거 → {...} 추출 → 주석/Trailing Comma 복구
   │      ├── Pydantic v2 Validation : analyzer/schemas.py — 위반 시 다음 모델 폴백
   │      └── Prompt Version Tagging : BEAUTY_PROMPT_VERSION (기본 v2.1) A/B 태깅
   ├── Affiliate/UTM Engine  : utils/affiliate.py (UTM 태깅 + 쿠팡 도메인 한정 파트너스 래핑 + CTR 집계)
   └── BackgroundTasks       : Structured JSON Logs (utils/logger.py) + Supabase DB/Storage
          └── Supabase       : analyses, product_clicks, ai_call_logs, share_events
                               + Views (v_ai_daily_health, v_ai_model_stats, v_conversion_funnel)
```

---

## 기술 스택

| 영역 | 기술 |
|------|------|
| **Frontend** | HTML5, CSS3, Vanilla JavaScript (메인 SPA + `/admin` 관측성 대시보드) |
| **Backend** | Python 3.11, FastAPI, Uvicorn, Pydantic v2, httpx |
| **AI 분석** | Google Gemini Vision API (`google-genai` · 4모델 폴백 · 2프로젝트 키 로테이션) |
| **DB/Storage** | Supabase (PostgreSQL + Storage) — 분석/공유/AI 관측성/전환 퍼널/CTR |
| **품질/CI** | pytest (**88 passed**, 100% 오프라인 모킹), pytest-cov (75%+ 게이트), Ruff (0 errors), GitHub Actions, Docker |
| **배포/모니터링** | Render Free, Supabase Free, UptimeRobot (`GET /health`, `HEAD /`), cron-job.org |

---

## 프로젝트 구조

```text
beauty-ai-analyze/
├── analyzer/
│   ├── gemini_client.py          # 통합 Gemini 클라이언트 (4모델 폴백, 2키 로테이션, 3단계 JSON 복구, prompt_version)
│   ├── schemas.py                # Pydantic v2 스키마 (PersonalColorResult, FashionMatchResult, ImageQualityReport)
│   ├── color_analyzer.py         # 퍼스널컬러 분석 파이프라인
│   ├── fashion_matcher.py        # 패션 매칭 분석 파이프라인
│   └── prompts.py                # 전문가 분석 프롬프트
├── backend/
│   └── main.py                   # FastAPI 서버 (/health, /admin, /api/*, 보안 검증, asyncio.to_thread, BackgroundTasks)
├── utils/
│   ├── affiliate.py              # UTM 링크 어트리뷰션, 쿠팡 도메인 한정 제휴 래핑, CTR 요약 집계
│   ├── logger.py                 # JSON 구조화 로거
│   ├── rate_limiter.py           # 키별 독립 Sliding Window RateLimiter + XFF IP 추출 + 일일 한도 훅
│   ├── image_utils.py            # EXIF 보정, 512px 리사이즈, Pillow 품질 사전 진단
│   └── supabase_client.py        # Supabase 연동 (분석/공유/AI 로그/관측성 뷰/클릭 페이지네이션/리포트 스토리지)
├── frontend/
│   ├── index.html                # 메인 SPA (3-칩 업로드 품질 체크리스트, 9:16 1-카드, 모바일 하단 3버튼 CTA 바)
│   ├── admin.html                # 운영자 관측성 대시보드 (7/14/30일 토글, CTR 패널, 수식 안전 CSV 내보내기)
│   ├── css/style.css
│   └── js/app.js
├── data/                         # 제품 카탈로그 JSON (6종) + 컬러 팔레트 + 퀴즈
├── tests/                        # 100% 오프라인 모킹 단위/API/어필리에이트/Admin 테스트 (88 passed)
├── .github/workflows/ci.yml      # GitHub Actions (ruff check . + pytest --cov-fail-under=75)
├── Dockerfile                    # python:3.11-slim 프로덕션 이미지 (/health HEALTHCHECK 포함)
├── pyproject.toml                # Ruff / pytest / coverage 설정
├── supabase_schema.sql           # 테이블·인덱스·관측성/퍼널 SQL 뷰·RLS 정책
└── render.yaml                   # Render 배포 설정
```

---

## 환경변수 설정

`.env.example`을 복사해 `.env`를 생성합니다.

| 변수명 | 필수 여부 | 설명 |
|--------|-----------|------|
| `GOOGLE_API_KEY` | 필수 | 메인 Gemini API 키 |
| `GOOGLE_API_KEY_BACKUP` | 선택 | 2프로젝트 키 로테이션용 백업 Gemini API 키 (429/Quota 시 자동 전환) |
| `SUPABASE_URL`, `SUPABASE_KEY` | 선택 | Supabase 프로젝트 URL 및 anon 키 (미설정 시 DB/스토리지 기능 안전 비활성화) |
| `ADMIN_SECRET` | 선택 | `/api/admin/metrics` `X-Admin-Key` 인증 시크릿 (미설정 시 `CLEANUP_SECRET` 폴백) |
| `CLEANUP_SECRET` | 선택 | `/api/cleanup-reports` 정리 크론 인증 키 |
| `BEAUTY_PROMPT_VERSION` | 선택 | A/B 프롬프트 버전 태그 (기본값: `v2.1`) |
| `COUPANG_PARTNER_ID` | 선택 | 쿠팡 파트너스 `lptag` (설정 시 쿠팡 도메인 제품 URL만 제휴 링크로 래핑) |
| `CONTACT_SHEET_URL`, `CONTACT_SLACK_URL` | 선택 | 문의 접수 Apps Script / Slack 웹훅 프록시 |
| `TRUSTED_PROXY_COUNT` | 선택 | 신뢰 프록시 홉 수 (기본 `1`, XFF 클라이언트 IP 안전 추출용) |
| `DAILY_ANALYSIS_LIMIT` | 선택 | 일일 무료 분석 한도 (`0`이면 무제한) |
| `LOG_LEVEL` | 선택 | 구조화 로그 레벨 (기본 `INFO`) |

---

## 로컬 실행 & 테스트

```bash
# 1. 환경변수 설정
cp .env.example .env

# 2. 의존성 설치 (개발/테스트 포함)
pip install -r requirements-dev.txt

# 3. 린트 & 테스트 (100% 오프라인 모킹, 외부 API 키 불필요 — 88 passed / ruff 0 errors)
ruff check .
pytest --cov=analyzer --cov=backend --cov=utils --cov-report=term-missing --cov-fail-under=75

# 4. 로컬 서버 실행 (http://localhost:8000, 대시보드: http://localhost:8000/admin)
python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

### Docker 실행

```bash
docker build -t beauty-ai-analyze .
docker run --rm -p 8000:8000 --env-file .env beauty-ai-analyze
```

---

## 관측성, 전환 퍼널 & Admin 대시보드

`supabase_schema.sql`을 Supabase SQL Editor에 적용하면 아래 엔드포인트와 SQL 뷰로 운영 지표를 즉시 확인할 수 있습니다.

- **`GET /health`**: Gemini API 키 구성 수, Supabase 연결 여부, 활성 4모델 폴백 체인, 현재 `prompt_version` 반환
- **`GET /admin` & `GET /api/admin/metrics`**: `X-Admin-Key` 헤더 기반 운영자 대시보드 (`7/14/30일` 빠른 토글 및 최대 90일 조회, 수식 인젝션 방어 CSV 내보내기, 추천 클릭·CTR Top 5 패널)
- **`v_ai_daily_health`**: 일별 AI 호출 성공률, 폴백 발생률(`model_index > 0`), P50/P95 지연 시간(ms)
- **`v_ai_model_stats`**: 모델별 성공/에러 건수 및 평균·P95 지연 시간
- **`v_conversion_funnel`**: 일별 `분석 완료 → 제품 클릭 CTR → SNS 공유율` 전환 퍼널

---

## 개인정보 보호 & 보안

- 업로드된 얼굴·의상 사진은 서버 디스크에 저장되지 않으며, 분석 완료 후 메모리에서 즉시 해제됩니다.
- 리포트 이미지는 공유 시에만 PNG 매직바이트·5MB·UUID 검증 후 Supabase Storage에 업로드되며, 30일 후 자동 정리됩니다.
- 공유 페이지 동적 OG 메타태그는 UUID 검증 + `html.escape(..., quote=True)` + `http/https` 스킴 검증으로 XSS를 차단합니다.
- Admin API는 `hmac.compare_digest` 상수 시간 인증을 사용하며, 관리자 키는 브라우저 메모리에서만 유지(localStorage 미저장)됩니다.
- 모든 주요 엔드포인트에 `TRUSTED_PROXY_COUNT` 기반 XFF IP 추출과 `Retry-After` 헤더를 포함한 독립 Sliding Window Rate Limiting을 적용합니다.

---

## 운영 비용

| 항목 | 비용 |
|------|------|
| Gemini API (무료 티어 × 2프로젝트 키 로테이션) | $0 |
| Render Free 호스팅 / Supabase Free (DB + Storage) / UptimeRobot / cron-job.org | $0 |
| **총 운영 비용** | **$0/월** |
