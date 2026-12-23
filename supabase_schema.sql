-- Beauty AI Analyze - Supabase 테이블 스키마 (Phase 2 관측성 & 전환 퍼널 포함)
-- Supabase Dashboard > SQL Editor 에서 실행

-- 1. 분석 결과 저장 (통계 + URL 공유용)
CREATE TABLE IF NOT EXISTS analyses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  season_type TEXT NOT NULL,
  season_detail TEXT,
  confidence REAL,
  undertone TEXT,
  season_rates JSONB,
  face_analysis JSONB,
  draping_simulation JSONB,
  best_colors JSONB,
  worst_colors JSONB,
  styling JSONB,
  one_line_conclusion TEXT,
  gender TEXT,
  report_image_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 기존 배포 환경 마이그레이션용 (이미 존재하면 무시)
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS report_image_url TEXT;

-- 2. 제품 클릭 추적 (전환 퍼널 연결용 analysis_id FK 포함)
CREATE TABLE IF NOT EXISTS product_clicks (
  id BIGSERIAL PRIMARY KEY,
  analysis_id UUID REFERENCES analyses(id) ON DELETE SET NULL,
  season_type TEXT NOT NULL,
  gender TEXT,
  product_brand TEXT NOT NULL,
  product_name TEXT NOT NULL,
  product_category TEXT,
  clicked_at TIMESTAMPTZ DEFAULT NOW()
);

-- 기존 배포 환경 마이그레이션용 (이미 존재하면 무시)
ALTER TABLE product_clicks ADD COLUMN IF NOT EXISTS analysis_id UUID REFERENCES analyses(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_product_clicks_analysis_id ON product_clicks (analysis_id);
CREATE INDEX IF NOT EXISTS idx_product_clicks_clicked_at ON product_clicks (clicked_at DESC);

-- 3. AI 호출 관측성 로그 ($0 무료 티어 내 폴백률·지연·에러율 추적)
CREATE TABLE IF NOT EXISTS ai_call_logs (
  id BIGSERIAL PRIMARY KEY,
  endpoint TEXT NOT NULL,
  model_used TEXT,
  model_index INT DEFAULT -1,
  key_slot INT DEFAULT 0,
  attempts INT DEFAULT 0,
  latency_ms INT DEFAULT 0,
  status TEXT NOT NULL,
  error_type TEXT,
  prompt_version TEXT DEFAULT 'v2.1',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 기존 배포 환경 마이그레이션용 (이미 존재하면 무시)
ALTER TABLE ai_call_logs ADD COLUMN IF NOT EXISTS prompt_version TEXT DEFAULT 'v2.1';

CREATE INDEX IF NOT EXISTS idx_ai_call_logs_created_at ON ai_call_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_call_logs_model_used ON ai_call_logs (model_used);

-- 4. SNS 공유 이벤트 추적 (전환 퍼널 완성)
CREATE TABLE IF NOT EXISTS share_events (
  id BIGSERIAL PRIMARY KEY,
  analysis_id UUID REFERENCES analyses(id) ON DELETE SET NULL,
  channel TEXT NOT NULL,
  season_type TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_share_events_analysis_id ON share_events (analysis_id);
CREATE INDEX IF NOT EXISTS idx_share_events_created_at ON share_events (created_at DESC);

-- 5. 일별 분석 통계 뷰
CREATE OR REPLACE VIEW daily_stats AS
SELECT
  DATE(created_at) AS date,
  COUNT(*) AS total_analyses,
  COUNT(*) FILTER (WHERE season_type = 'spring_warm') AS spring_warm,
  COUNT(*) FILTER (WHERE season_type = 'summer_cool') AS summer_cool,
  COUNT(*) FILTER (WHERE season_type = 'autumn_warm') AS autumn_warm,
  COUNT(*) FILTER (WHERE season_type = 'winter_cool') AS winter_cool
FROM analyses
GROUP BY DATE(created_at)
ORDER BY date DESC;

-- 6. 인기 제품 뷰
CREATE OR REPLACE VIEW popular_products AS
SELECT
  product_brand,
  product_name,
  product_category,
  COUNT(*) AS click_count
FROM product_clicks
GROUP BY product_brand, product_name, product_category
ORDER BY click_count DESC
LIMIT 50;

-- 7. 일별 AI 헬스 & 폴백률 뷰
CREATE OR REPLACE VIEW v_ai_daily_health AS
SELECT
  DATE(created_at) AS date,
  COUNT(*) AS total_calls,
  COUNT(*) FILTER (WHERE status = 'success') AS success_calls,
  ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'success') / NULLIF(COUNT(*), 0), 2) AS success_rate_pct,
  ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'success' AND model_index > 0) / NULLIF(COUNT(*) FILTER (WHERE status = 'success'), 0), 2) AS fallback_rate_pct,
  ROUND(PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY latency_ms)::numeric, 1) AS p50_latency_ms,
  ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms)::numeric, 1) AS p95_latency_ms
FROM ai_call_logs
GROUP BY DATE(created_at)
ORDER BY date DESC;

-- 8. 모델별 AI 성능/에러 통계 뷰
CREATE OR REPLACE VIEW v_ai_model_stats AS
SELECT
  COALESCE(model_used, 'none') AS model_used,
  COUNT(*) AS total_calls,
  COUNT(*) FILTER (WHERE status = 'success') AS success_calls,
  COUNT(*) FILTER (WHERE status = 'error') AS error_calls,
  ROUND(AVG(latency_ms)::numeric, 1) AS avg_latency_ms,
  ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms)::numeric, 1) AS p95_latency_ms
FROM ai_call_logs
GROUP BY COALESCE(model_used, 'none')
ORDER BY total_calls DESC;

-- 9. 일별 전환 퍼널 뷰 (분석 → 제품 클릭 CTR → SNS 공유율)
CREATE OR REPLACE VIEW v_conversion_funnel AS
WITH daily_analyses AS (
  SELECT DATE(created_at) AS date, COUNT(*) AS analyses_count
  FROM analyses
  GROUP BY DATE(created_at)
),
daily_clicks AS (
  SELECT
    DATE(clicked_at) AS date,
    COUNT(*) AS product_clicks_count,
    COUNT(DISTINCT analysis_id) AS clicked_analyses_count
  FROM product_clicks
  GROUP BY DATE(clicked_at)
),
daily_shares AS (
  SELECT
    DATE(created_at) AS date,
    COUNT(*) AS share_events_count,
    COUNT(DISTINCT analysis_id) AS shared_analyses_count
  FROM share_events
  GROUP BY DATE(created_at)
)
SELECT
  a.date,
  a.analyses_count,
  COALESCE(c.product_clicks_count, 0) AS product_clicks_count,
  COALESCE(c.clicked_analyses_count, 0) AS clicked_analyses_count,
  ROUND(100.0 * COALESCE(c.clicked_analyses_count, 0) / NULLIF(a.analyses_count, 0), 2) AS ctr_pct,
  COALESCE(s.share_events_count, 0) AS share_events_count,
  COALESCE(s.shared_analyses_count, 0) AS shared_analyses_count,
  ROUND(100.0 * COALESCE(s.shared_analyses_count, 0) / NULLIF(a.analyses_count, 0), 2) AS share_rate_pct
FROM daily_analyses a
LEFT JOIN daily_clicks c ON a.date = c.date
LEFT JOIN daily_shares s ON a.date = s.date
ORDER BY a.date DESC;

-- RLS 정책 (anon 키로 INSERT/SELECT 허용)
ALTER TABLE analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_call_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE share_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can insert analyses" ON analyses FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can read analyses by id" ON analyses FOR SELECT USING (true);

CREATE POLICY "Anyone can insert clicks" ON product_clicks FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can read click stats" ON product_clicks FOR SELECT USING (true);

CREATE POLICY "Anyone can insert ai call logs" ON ai_call_logs FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can read ai call logs" ON ai_call_logs FOR SELECT USING (true);

CREATE POLICY "Anyone can insert share events" ON share_events FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can read share events" ON share_events FOR SELECT USING (true);
