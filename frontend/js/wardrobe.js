/* Beauty AI Analyze — My Wardrobe & Vanity Retention Module (window.BeautyWardrobe) */
(function (root) {
    "use strict";

    var STORAGE_KEY = "beauty_ai_wardrobe_v1";
    var SCHEMA_VERSION = 1;
    var MAX_HISTORY = 12;
    var MAX_ITEMS = 120;

    var CATEGORIES = [
        { key: "lip", label: "립", group: "beauty", shopCategory: "lip" },
        { key: "cheek", label: "치크", group: "beauty", shopCategory: "cheek" },
        { key: "eye", label: "아이", group: "beauty", shopCategory: "eye" },
        { key: "base", label: "베이스", group: "beauty", shopCategory: "base" },
        { key: "top", label: "상의", group: "fashion", shopCategory: "top" },
        { key: "bottom", label: "하의", group: "fashion", shopCategory: "bottom" },
        { key: "outer", label: "아우터", group: "fashion", shopCategory: "outer" },
    ];

    var CATEGORY_MAP = {};
    for (var i = 0; i < CATEGORIES.length; i += 1) {
        CATEGORY_MAP[CATEGORIES[i].key] = CATEGORIES[i];
    }

    var SEASON_LABELS = {
        spring_warm: { ko: "봄 웜톤", accent: "#D9828B" },
        summer_cool: { ko: "여름 쿨톤", accent: "#9E82A8" },
        autumn_warm: { ko: "가을 웜톤", accent: "#B2743B" },
        winter_cool: { ko: "겨울 쿨톤", accent: "#8F243E" },
    };

    var SEASON_GAP_TIPS = {
        spring_warm: {
            lip: "맑은 코랄·피치 글로우 틴트로 얼굴 생기를 채워보세요.",
            cheek: "살구·라이트 피치 블러셔가 화사한 혈색을 더해줘요.",
            eye: "바닐라·골드 샴페인 쉬머 팔레트가 찰떡이에요.",
            base: "아이보리·웜 라이트 톤업 베이스로 투명감을 살려요.",
            top: "크림 아이보리·버터 옐로우 니트나 블라우스를 추천해요.",
            bottom: "라이트 베이지·웜 데님 팬츠로 경쾌한 밸런스를 맞춰요.",
            outer: "카멜·라이트 트렌치 코트로 부드러운 인상을 완성해요.",
        },
        summer_cool: {
            lip: "모브 핑크·로즈 베리 틴트로 청초한 무드를 살려보세요.",
            cheek: "라벤더·페일 핑크 치크가 피부 투명도를 높여줘요.",
            eye: "애쉬 로즈·소프트 모브 음영 팔레트를 추천해요.",
            base: "핑크 로지 베이스로 맑고 균일한 피부톤을 연출해요.",
            top: "스카이 블루·소프트 라벤더 셔츠가 얼굴빛을 밝혀요.",
            bottom: "라이트 그레이·쿨 화이트 슬랙스로 깔끔하게 정리해요.",
            outer: "더스티 블루·실버 그레이 재킷이 세련된 인상을 줘요.",
        },
        autumn_warm: {
            lip: "브릭 로즈·테라코타 MLBB 립으로 깊이감을 더해보세요.",
            cheek: "누드 베이지·살몬 브라운 치크가 고급스럽게 어우러져요.",
            eye: "브론즈·매트 음영 브라운 팔레트가 눈매를 깊게 살려요.",
            base: "내추럴 베이지·세미매트 베이스로 차분한 결을 완성해요.",
            top: "오트밀·올리브 카키 니트로 따뜻한 분위기를 연출해요.",
            bottom: "딥 브라운·생지 데님으로 안정적인 실루엣을 잡아요.",
            outer: "카멜·헤링본 울 코트가 가장 고급스럽게 어울려요.",
        },
        winter_cool: {
            lip: "체리 레드·플럼 버건디 립으로 선명한 포인트를 주세요.",
            cheek: "쿨 핑크·푸시아 쉬어 치크로 맑은 대비감을 살려요.",
            eye: "쿨 토프·실버 글리터 팔레트로 또렷한 눈매를 완성해요.",
            base: "퓨어 아이보리·쿨 포슬린 베이스로 깨끗한 광을 살려요.",
            top: "퓨어 화이트·로열 블루 셔츠가 시크한 인상을 극대화해요.",
            bottom: "블랙·차콜 테일러드 팬츠로 모던한 핏을 완성해요.",
            outer: "블랙·다크 네이비 롱코트로 선명한 대비감을 연출해요.",
        },
    };

    function escapeHtml(value) {
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function sanitizeHex(hex, fallback) {
        var cleaned = String(hex || "").trim();
        if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
            return cleaned.toUpperCase();
        }
        if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
            return cleaned.toUpperCase();
        }
        return fallback || "#9D4E6C";
    }

    function sanitizeText(value, maxLen) {
        var cleaned = String(value == null ? "" : value).trim();
        if (maxLen && cleaned.length > maxLen) {
            return cleaned.slice(0, maxLen);
        }
        return cleaned;
    }

    function generateId(prefix) {
        return (prefix || "w") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
    }

    function getStorage() {
        try {
            if (typeof localStorage !== "undefined" && localStorage) {
                return localStorage;
            }
        } catch (_err) {
            return null;
        }
        return null;
    }

    function createEmptyState() {
        return {
            version: SCHEMA_VERSION,
            history: [],
            items: [],
        };
    }

    function normalizeState(raw) {
        if (!raw || typeof raw !== "object") {
            return createEmptyState();
        }
        var items = [];
        if (Array.isArray(raw.items)) {
            for (var i = 0; i < raw.items.length && items.length < MAX_ITEMS; i += 1) {
                var it = raw.items[i];
                if (!it || typeof it !== "object") continue;
                var cat = String(it.category || "").trim().toLowerCase();
                if (!CATEGORY_MAP[cat]) continue;
                var name = sanitizeText(it.name, 80);
                if (!name) continue;
                items.push({
                    id: sanitizeText(it.id, 60) || generateId("item"),
                    category: cat,
                    brand: sanitizeText(it.brand, 50),
                    name: name,
                    color_hex: sanitizeHex(it.color_hex, "#B8965A"),
                    note: sanitizeText(it.note, 140),
                    season_type: SEASON_LABELS[it.season_type] ? it.season_type : "",
                    added_at: sanitizeText(it.added_at, 40) || new Date().toISOString(),
                });
            }
        }

        var history = [];
        if (Array.isArray(raw.history)) {
            for (var j = 0; j < raw.history.length && history.length < MAX_HISTORY; j += 1) {
                var h = raw.history[j];
                if (!h || typeof h !== "object") continue;
                var st = String(h.season_type || "").trim();
                if (!SEASON_LABELS[st]) continue;
                var rawColors = Array.isArray(h.best_colors) ? h.best_colors : [];
                var safeColors = [];
                for (var k = 0; k < rawColors.length && safeColors.length < 4; k += 1) {
                    var c = rawColors[k];
                    if (c && typeof c === "object") {
                        safeColors.push({
                            color: sanitizeText(c.color || c.name, 30),
                            hex: sanitizeHex(c.hex, SEASON_LABELS[st].accent),
                        });
                    }
                }
                var confNum = Number(h.confidence);
                history.push({
                    id: sanitizeText(h.id, 60) || generateId("diag"),
                    season_type: st,
                    season_detail: sanitizeText(h.season_detail, 60) || SEASON_LABELS[st].ko,
                    confidence: isFinite(confNum) ? Math.max(0, Math.min(1, confNum)) : 0,
                    one_line_conclusion: sanitizeText(h.one_line_conclusion, 180),
                    best_colors: safeColors,
                    saved_at: sanitizeText(h.saved_at, 40) || new Date().toISOString(),
                });
            }
        }

        return {
            version: SCHEMA_VERSION,
            history: history,
            items: items,
        };
    }

    function loadState() {
        var store = getStorage();
        if (!store) return createEmptyState();
        try {
            var raw = store.getItem(STORAGE_KEY);
            if (!raw) return createEmptyState();
            return normalizeState(JSON.parse(raw));
        } catch (_err) {
            return createEmptyState();
        }
    }

    function saveState(state) {
        var normalized = normalizeState(state);
        var store = getStorage();
        if (!store) {
            return {
                ok: false,
                state: normalized,
                error: "브라우저 저장소(localStorage)를 사용할 수 없어 변경 사항을 저장하지 못했습니다.",
            };
        }
        try {
            store.setItem(STORAGE_KEY, JSON.stringify(normalized));
            return { ok: true, state: normalized };
        } catch (_err) {
            return {
                ok: false,
                state: normalized,
                error: "브라우저 저장 공간이 부족하거나 개인정보 보호 모드로 인해 저장에 실패했습니다.",
            };
        }
    }

    function saveDiagnosis(result) {
        if (!result || typeof result !== "object") {
            return { ok: false, error: "저장할 진단 결과가 없습니다." };
        }
        var st = String(result.season_type || "").trim();
        if (!SEASON_LABELS[st]) {
            return { ok: false, error: "유효한 퍼스널컬러 시즌 정보가 아닙니다." };
        }

        var state = loadState();
        var bestColors = Array.isArray(result.best_colors)
            ? result.best_colors.slice(0, 4).map(function (c) {
                  return {
                      color: sanitizeText(c && (c.color || c.name), 30),
                      hex: sanitizeHex(c && c.hex, SEASON_LABELS[st].accent),
                  };
              })
            : [];

        var entry = {
            id: sanitizeText(result.share_id, 60) || generateId("diag"),
            season_type: st,
            season_detail: sanitizeText(result.season_detail, 60) || SEASON_LABELS[st].ko,
            confidence: Number(result.confidence) || 0,
            one_line_conclusion: sanitizeText(result.one_line_conclusion, 180),
            best_colors: bestColors,
            saved_at: new Date().toISOString(),
        };

        var filtered = state.history.filter(function (h) {
            if (result.share_id && h.id === entry.id) return false;
            return true;
        });
        filtered.unshift(entry);
        state.history = filtered.slice(0, MAX_HISTORY);
        var saveRes = saveState(state);
        if (!saveRes.ok) {
            return { ok: false, error: saveRes.error };
        }
        return { ok: true, entry: entry };
    }

    function getHistory() {
        return loadState().history;
    }

    function addItem(input) {
        if (!input || typeof input !== "object") {
            return { ok: false, error: "올바른 아이템 정보를 입력해주세요." };
        }
        var category = String(input.category || "").trim().toLowerCase();
        if (!CATEGORY_MAP[category]) {
            return { ok: false, error: "지원하지 않는 카테고리입니다." };
        }
        var name = sanitizeText(input.name, 80);
        if (!name) {
            return { ok: false, error: "아이템 이름을 입력해주세요." };
        }

        var state = loadState();
        var item = {
            id: generateId("item"),
            category: category,
            brand: sanitizeText(input.brand, 50),
            name: name,
            color_hex: sanitizeHex(input.color_hex, "#B8965A"),
            note: sanitizeText(input.note, 140),
            season_type: SEASON_LABELS[input.season_type] ? input.season_type : "",
            added_at: new Date().toISOString(),
        };

        state.items.unshift(item);
        if (state.items.length > MAX_ITEMS) {
            state.items = state.items.slice(0, MAX_ITEMS);
        }
        var saveRes = saveState(state);
        if (!saveRes.ok) {
            return { ok: false, error: saveRes.error };
        }
        return { ok: true, item: item };
    }

    function removeItem(itemId) {
        var targetId = String(itemId || "").trim();
        if (!targetId) return { ok: false, error: "삭제할 아이템 ID가 없습니다." };
        var state = loadState();
        var before = state.items.length;
        state.items = state.items.filter(function (it) {
            return it.id !== targetId;
        });
        if (state.items.length !== before) {
            var saveRes = saveState(state);
            if (!saveRes.ok) {
                return { ok: false, error: saveRes.error };
            }
            return { ok: true, removed: true };
        }
        return { ok: false, error: "해당 아이템을 찾을 수 없습니다." };
    }

    function getItems(filterCategory) {
        var items = loadState().items;
        if (!filterCategory || filterCategory === "all") return items;
        var key = String(filterCategory).trim().toLowerCase();
        return items.filter(function (it) {
            return it.category === key;
        });
    }

    function clearAll() {
        return saveState(createEmptyState());
    }

    function analyzeGaps(seasonType) {
        var st = SEASON_LABELS[seasonType] ? seasonType : "spring_warm";
        var state = loadState();
        var counts = {};
        for (var i = 0; i < CATEGORIES.length; i += 1) {
            counts[CATEGORIES[i].key] = 0;
        }
        for (var j = 0; j < state.items.length; j += 1) {
            var cat = state.items[j].category;
            if (Object.prototype.hasOwnProperty.call(counts, cat)) {
                counts[cat] += 1;
            }
        }

        var tips = SEASON_GAP_TIPS[st] || SEASON_GAP_TIPS.spring_warm;
        var covered = [];
        var missing = [];
        for (var k = 0; k < CATEGORIES.length; k += 1) {
            var def = CATEGORIES[k];
            if (counts[def.key] > 0) {
                covered.push({
                    category: def.key,
                    label: def.label,
                    group: def.group,
                    count: counts[def.key],
                });
            } else {
                missing.push({
                    category: def.key,
                    label: def.label,
                    group: def.group,
                    shop_category: def.shopCategory,
                    tip: tips[def.key] || "",
                });
            }
        }

        return {
            season_type: st,
            total_categories: CATEGORIES.length,
            covered_count: covered.length,
            coverage_pct: Math.round((covered.length / CATEGORIES.length) * 100),
            covered_categories: covered,
            missing_categories: missing,
            total_items: state.items.length,
        };
    }

    function exportJson() {
        var state = loadState();
        return JSON.stringify(
            {
                version: SCHEMA_VERSION,
                exported_at: new Date().toISOString(),
                history: state.history,
                items: state.items,
            },
            null,
            2
        );
    }

    function importJson(jsonText) {
        if (typeof jsonText !== "string" || !jsonText.trim()) {
            return { ok: false, error: "JSON 백업 데이터가 비어 있습니다." };
        }
        var parsed;
        try {
            parsed = JSON.parse(jsonText);
        } catch (_err) {
            return { ok: false, error: "유효한 JSON 형식이 아닙니다." };
        }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            return { ok: false, error: "백업 파일 구조가 올바르지 않습니다." };
        }
        if (!Array.isArray(parsed.items) && !Array.isArray(parsed.history)) {
            return { ok: false, error: "items 또는 history 배열이 필요합니다." };
        }

        var saveRes = saveState(parsed);
        if (!saveRes.ok) {
            return { ok: false, error: saveRes.error };
        }
        return {
            ok: true,
            items_count: saveRes.state.items.length,
            history_count: saveRes.state.history.length,
        };
    }

    function formatShortDate(iso) {
        if (!iso) return "";
        var str = String(iso);
        return str.length >= 10 ? str.slice(0, 10) : str;
    }

    function renderWardrobePanel(result, seasonMeta) {
        var r = result || {};
        var st = SEASON_LABELS[r.season_type] ? r.season_type : "spring_warm";
        var sMeta = seasonMeta || SEASON_LABELS[st];
        var state = loadState();
        var gaps = analyzeGaps(st);
        var defaultColor = sanitizeHex((r.best_colors && r.best_colors[0] && r.best_colors[0].hex) || sMeta.accent, "#9D4E6C");

        var categoryOptions = CATEGORIES.map(function (c) {
            return '<option value="' + escapeHtml(c.key) + '">' + escapeHtml(c.label) + " (" + (c.group === "beauty" ? "뷰티" : "패션") + ")</option>";
        }).join("");

        var historyHtml = state.history.length
            ? state.history
                  .slice(0, 4)
                  .map(function (h) {
                      var hMeta = SEASON_LABELS[h.season_type] || SEASON_LABELS.spring_warm;
                      var dots = (h.best_colors || [])
                          .slice(0, 3)
                          .map(function (c) {
                              return '<span class="wardrobe-hist-dot" style="background:' + escapeHtml(sanitizeHex(c.hex, hMeta.accent)) + ';" title="' + escapeHtml(c.color || "") + '"></span>';
                          })
                          .join("");
                      return (
                          '<div class="wardrobe-history-pill">' +
                              '<span class="wardrobe-history-season" style="color:' + escapeHtml(hMeta.accent) + ';">' + escapeHtml(h.season_detail || hMeta.ko) + "</span>" +
                              '<span class="wardrobe-history-dots">' + dots + "</span>" +
                              '<span class="wardrobe-history-date">' + escapeHtml(formatShortDate(h.saved_at)) + "</span>" +
                          "</div>"
                      );
                  })
                  .join("")
            : '<p class="wardrobe-empty-hint">현재 진단 결과를 저장해 두면 시즌별 기록을 언제든 다시 볼 수 있어요.</p>';

        var missingHtml = gaps.missing_categories.length
            ? gaps.missing_categories
                  .map(function (m) {
                      return (
                          '<div class="wardrobe-gap-card">' +
                              '<div class="wardrobe-gap-top">' +
                                  '<span class="wardrobe-gap-badge">' + escapeHtml(m.label) + " 미보유</span>" +
                                  '<span class="wardrobe-gap-group">' + (m.group === "beauty" ? "OLIVE YOUNG" : "MUSINSA") + "</span>" +
                              "</div>" +
                              '<p class="wardrobe-gap-tip">' + escapeHtml(m.tip) + "</p>" +
                              '<button type="button" class="wardrobe-jump-btn" data-wardrobe-jump-shop="' + escapeHtml(m.shop_category) + '">' +
                                  escapeHtml(m.label) + " 룩북 바로가기 ↗" +
                              "</button>" +
                          "</div>"
                      );
                  })
                  .join("")
            : '<div class="wardrobe-complete-banner">✨ 7개 핵심 뷰티·패션 카테고리를 모두 채우셨어요! 나만의 시그니처 옷장이 완성되었습니다.</div>';

        var itemsHtml = state.items.length
            ? state.items
                  .map(function (it) {
                      var catDef = CATEGORY_MAP[it.category] || { label: it.category };
                      return (
                          '<div class="wardrobe-item-row" data-wardrobe-item-id="' + escapeHtml(it.id) + '">' +
                              '<span class="wardrobe-item-swatch" style="background:' + escapeHtml(sanitizeHex(it.color_hex, "#B8965A")) + ';"></span>' +
                              '<div class="wardrobe-item-info">' +
                                  '<div class="wardrobe-item-meta">' +
                                      '<span class="wardrobe-item-cat">' + escapeHtml(catDef.label) + "</span>" +
                                      (it.brand ? '<span class="wardrobe-item-brand">' + escapeHtml(it.brand) + "</span>" : "") +
                                  "</div>" +
                                  '<div class="wardrobe-item-name">' + escapeHtml(it.name) + "</div>" +
                              "</div>" +
                              '<button type="button" class="wardrobe-remove-btn" data-wardrobe-remove="' + escapeHtml(it.id) + '" aria-label="아이템 삭제">&times;</button>' +
                          "</div>"
                      );
                  })
                  .join("")
            : '<p class="wardrobe-empty-hint">아직 등록된 아이템이 없어요. 평소 즐겨 쓰는 립·상의부터 하나씩 기록해보세요.</p>';

        return (
            '<section class="wardrobe-panel card" data-wardrobe-root>' +
                '<div class="wardrobe-header">' +
                    '<div>' +
                        '<span class="editorial-eyebrow">MY WARDROBE &amp; VANITY · PERSONAL ARCHIVE</span>' +
                        '<h3 class="section-title">내 옷장 · 화장대</h3>' +
                        '<p class="section-sub">진단 기록과 보유 아이템을 저장하고, 내 시즌에 부족한 뷰티·패션 카테고리를 한눈에 채워보세요.</p>' +
                    "</div>" +
                    '<button type="button" class="wardrobe-save-diag-btn" data-wardrobe-save-diag>현재 진단 기록 저장</button>' +
                "</div>" +

                '<div class="wardrobe-history-bar">' +
                    '<div class="wardrobe-sub-label">저장된 진단 히스토리 (' + escapeHtml(String(state.history.length)) + ")</div>" +
                    '<div class="wardrobe-history-list">' + historyHtml + "</div>" +
                "</div>" +

                '<div class="wardrobe-coverage">' +
                    '<div class="wardrobe-coverage-head">' +
                        '<span>시즌 옷장·화장대 완성도</span>' +
                        '<strong>' + escapeHtml(String(gaps.covered_count)) + " / " + escapeHtml(String(gaps.total_categories)) + " 카테고리 (" + escapeHtml(String(gaps.coverage_pct)) + "%)</strong>" +
                    "</div>" +
                    '<div class="wardrobe-progress-track">' +
                        '<div class="wardrobe-progress-fill" style="width:' + escapeHtml(String(gaps.coverage_pct)) + '%;"></div>' +
                    "</div>" +
                "</div>" +

                '<div class="wardrobe-gaps-section">' +
                    '<div class="wardrobe-sub-label">내 시즌에 비어 있는 추천 카테고리 (' + escapeHtml(String(gaps.missing_categories.length)) + ")</div>" +
                    '<div class="wardrobe-gaps-grid">' + missingHtml + "</div>" +
                "</div>" +

                '<form class="wardrobe-add-form" data-wardrobe-form>' +
                    '<div class="wardrobe-sub-label">보유 아이템 추가</div>' +
                    '<div class="wardrobe-form-grid">' +
                        '<select name="category" class="wardrobe-input" aria-label="카테고리">' + categoryOptions + "</select>" +
                        '<input type="text" name="brand" class="wardrobe-input" placeholder="브랜드 (예: 롬앤, 무신사 스탠다드)" maxlength="50">' +
                        '<input type="text" name="name" class="wardrobe-input" placeholder="아이템명 (예: 피치피치미 틴트)" maxlength="80" required>' +
                        '<label class="wardrobe-color-wrap" title="아이템 대표 컬러">' +
                            '<input type="color" name="color_hex" value="' + escapeHtml(defaultColor) + '" class="wardrobe-color-input">' +
                            '<span>컬러</span>' +
                        "</label>" +
                        '<button type="submit" class="wardrobe-add-btn">+ 추가</button>' +
                    "</div>" +
                "</form>" +

                '<div class="wardrobe-items-section">' +
                    '<div class="wardrobe-sub-label">내 보유 아이템 (' + escapeHtml(String(state.items.length)) + ")</div>" +
                    '<div class="wardrobe-items-list">' + itemsHtml + "</div>" +
                "</div>" +

                '<div class="wardrobe-backup-bar">' +
                    '<div class="wardrobe-backup-actions">' +
                        '<button type="button" class="wardrobe-backup-btn" data-wardrobe-export>JSON 백업 내보내기</button>' +
                        '<label class="wardrobe-backup-btn wardrobe-import-label">' +
                            'JSON 백업 불러오기' +
                            '<input type="file" accept="application/json,.json" data-wardrobe-import hidden>' +
                        "</label>" +
                    "</div>" +
                    '<span class="wardrobe-status-msg" data-wardrobe-status aria-live="polite"></span>' +
                "</div>" +
            "</section>"
        );
    }

    function initWardrobePanel(container, result, callbacks) {
        if (!container) return;
        var host = container.querySelector("[data-wardrobe-root]") || container;
        var cbs = callbacks || {};

        function rerender(statusMessage) {
            var parent = host.parentElement;
            if (!parent) return;
            var wrapper = document.createElement("div");
            wrapper.innerHTML = renderWardrobePanel(result, cbs.seasonMeta);
            var nextRoot = wrapper.firstElementChild;
            if (nextRoot) {
                parent.replaceChild(nextRoot, host);
                if (statusMessage) {
                    var statusEl = nextRoot.querySelector("[data-wardrobe-status]");
                    if (statusEl) statusEl.textContent = statusMessage;
                }
                initWardrobePanel(parent, result, callbacks);
            }
        }

        function setStatus(msg) {
            var statusEl = host.querySelector("[data-wardrobe-status]");
            if (statusEl) statusEl.textContent = msg;
        }

        var saveDiagBtn = host.querySelector("[data-wardrobe-save-diag]");
        if (saveDiagBtn) {
            saveDiagBtn.addEventListener("click", function () {
                var saved = saveDiagnosis(result);
                if (saved && saved.ok) {
                    rerender("진단 결과가 내 옷장 히스토리에 저장되었습니다.");
                } else {
                    setStatus((saved && saved.error) || "저장할 진단 결과가 없습니다.");
                }
            });
        }

        var form = host.querySelector("[data-wardrobe-form]");
        if (form) {
            form.addEventListener("submit", function (e) {
                e.preventDefault();
                var catEl = form.querySelector('[name="category"]');
                var brandEl = form.querySelector('[name="brand"]');
                var nameEl = form.querySelector('[name="name"]');
                var colorEl = form.querySelector('[name="color_hex"]');
                var res = addItem({
                    category: catEl ? catEl.value : "",
                    brand: brandEl ? brandEl.value : "",
                    name: nameEl ? nameEl.value : "",
                    color_hex: colorEl ? colorEl.value : "#B8965A",
                    season_type: result && result.season_type ? result.season_type : "",
                });
                if (res.ok) {
                    rerender("아이템이 내 옷장에 추가되었습니다.");
                } else {
                    setStatus(res.error || "아이템 추가에 실패했습니다.");
                }
            });
        }

        var removeBtns = host.querySelectorAll("[data-wardrobe-remove]");
        for (var i = 0; i < removeBtns.length; i += 1) {
            removeBtns[i].addEventListener("click", function (e) {
                var id = e.currentTarget.getAttribute("data-wardrobe-remove");
                var res = removeItem(id);
                if (res && res.ok) {
                    rerender("아이템이 삭제되었습니다.");
                } else if (res && res.error) {
                    setStatus(res.error);
                }
            });
        }

        var jumpBtns = host.querySelectorAll("[data-wardrobe-jump-shop]");
        for (var j = 0; j < jumpBtns.length; j += 1) {
            jumpBtns[j].addEventListener("click", function (e) {
                var cat = e.currentTarget.getAttribute("data-wardrobe-jump-shop") || "all";
                if (typeof cbs.onJumpToShop === "function") {
                    cbs.onJumpToShop(cat);
                }
            });
        }

        var exportBtn = host.querySelector("[data-wardrobe-export]");
        if (exportBtn) {
            exportBtn.addEventListener("click", function () {
                var json = exportJson();
                try {
                    var blob = new Blob([json], { type: "application/json;charset=utf-8" });
                    var url = URL.createObjectURL(blob);
                    var a = document.createElement("a");
                    a.href = url;
                    a.download = "beauty-ai-wardrobe-backup.json";
                    a.click();
                    setTimeout(function () {
                        URL.revokeObjectURL(url);
                    }, 1000);
                    setStatus("JSON 백업 파일이 다운로드되었습니다.");
                } catch (_err) {
                    setStatus("백업 파일 다운로드에 실패했습니다.");
                }
            });
        }

        var importInput = host.querySelector("[data-wardrobe-import]");
        if (importInput) {
            importInput.addEventListener("change", function (e) {
                var file = e.target.files && e.target.files[0];
                if (!file) return;
                var reader = new FileReader();
                reader.onload = function () {
                    var res = importJson(String(reader.result || ""));
                    if (res.ok) {
                        rerender("백업 복원 완료: 아이템 " + res.items_count + "개, 히스토리 " + res.history_count + "건");
                    } else {
                        setStatus(res.error || "백업 불러오기에 실패했습니다.");
                    }
                };
                reader.readAsText(file);
            });
        }
    }

    var api = {
        STORAGE_KEY: STORAGE_KEY,
        CATEGORIES: CATEGORIES,
        escapeHtml: escapeHtml,
        loadState: loadState,
        saveState: saveState,
        saveDiagnosis: saveDiagnosis,
        getHistory: getHistory,
        addItem: addItem,
        removeItem: removeItem,
        getItems: getItems,
        clearAll: clearAll,
        analyzeGaps: analyzeGaps,
        exportJson: exportJson,
        importJson: importJson,
        renderWardrobePanel: renderWardrobePanel,
        initWardrobePanel: initWardrobePanel,
    };

    if (root && typeof root === "object") {
        root.BeautyWardrobe = api;
    }
    if (typeof window !== "undefined" && window) {
        window.BeautyWardrobe = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
