/* Beauty AI Analyze — B2B Commerce Embed Widget (Cafe24 / Shopify Partner Script) */
(function (root) {
    "use strict";

    var STYLE_ID = "beauty-ai-widget-styles";
    var DEFAULT_CTA = "이 상품 나랑 어울릴까?";
    var DEFAULT_ANALYZE_URL = "https://beauty-ai-analyze.onrender.com/";

    var SEASON_PRESETS = {
        spring_warm: {
            key: "spring_warm",
            name: "봄 웜톤",
            english_name: "Spring Warm",
            undertone: "warm",
            accent: "#E8836B",
            tagline: "맑고 화사한 코랄·피치 웜톤에 생기를 더하는 컬러",
            best: [
                { hex: "#E8836B", name: "코랄" },
                { hex: "#F5C396", name: "피치" },
                { hex: "#F0D8B8", name: "크림 베이지" },
                { hex: "#E8B44C", name: "골든 옐로우" },
            ],
        },
        summer_cool: {
            key: "summer_cool",
            name: "여름 쿨톤",
            english_name: "Summer Cool",
            undertone: "cool",
            accent: "#9E82A8",
            tagline: "부드러운 라벤더·로즈 쿨톤의 투명함을 살리는 컬러",
            best: [
                { hex: "#D4A5B5", name: "로즈 핑크" },
                { hex: "#B8A9C9", name: "라벤더" },
                { hex: "#9EC1CF", name: "파스텔 블루" },
                { hex: "#E6DCE5", name: "소프트 모브" },
            ],
        },
        autumn_warm: {
            key: "autumn_warm",
            name: "가을 웜톤",
            english_name: "Autumn Warm",
            undertone: "warm",
            accent: "#B2743B",
            tagline: "깊고 고급스러운 테라코타·카멜 웜톤에 어울리는 컬러",
            best: [
                { hex: "#C66B49", name: "테라코타" },
                { hex: "#B89868", name: "카멜" },
                { hex: "#7A8450", name: "올리브" },
                { hex: "#8B4A3A", name: "브릭 브라운" },
            ],
        },
        winter_cool: {
            key: "winter_cool",
            name: "겨울 쿨톤",
            english_name: "Winter Cool",
            undertone: "cool",
            accent: "#8F243E",
            tagline: "선명하고 시크한 버건디·퓨어 화이트 쿨톤에 돋보이는 컬러",
            best: [
                { hex: "#8F243E", name: "버건디" },
                { hex: "#1E3A8A", name: "로열 블루" },
                { hex: "#F8FAFC", name: "퓨어 화이트" },
                { hex: "#18181B", name: "젯 블랙" },
            ],
        },
    };

    var SEASON_ORDER = ["spring_warm", "summer_cool", "autumn_warm", "winter_cool"];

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
        if (/^#[0-9a-fA-F]{6}$/.test(cleaned) || /^#[0-9a-fA-F]{3}$/.test(cleaned)) {
            return cleaned.toUpperCase();
        }
        return fallback || "#9D4E6C";
    }

    function sanitizeHttpUrl(url, fallback) {
        var cleaned = String(url || "").trim();
        if (/^https?:\/\/[^\s"'<>]+$/i.test(cleaned)) {
            return cleaned;
        }
        return fallback || DEFAULT_ANALYZE_URL;
    }

    function normalizeSeason(season) {
        var key = String(season || "").trim().toLowerCase();
        return SEASON_PRESETS[key] ? key : "spring_warm";
    }

    function evaluateMatch(productSeason, userSeason) {
        var pKey = normalizeSeason(productSeason);
        var uKey = normalizeSeason(userSeason);
        var pInfo = SEASON_PRESETS[pKey];
        var uInfo = SEASON_PRESETS[uKey];

        if (pKey === uKey) {
            return {
                score: 96,
                grade: "BEST",
                verdict: "찰떡 매칭",
                summary: uInfo.name + "에게 가장 자연스럽게 얼굴빛을 밝혀주는 추천 컬러예요.",
                accent: pInfo.accent,
            };
        }
        if (pInfo.undertone === uInfo.undertone) {
            return {
                score: 76,
                grade: "GOOD",
                verdict: "무난한 조화",
                summary:
                    "같은 " +
                    (uInfo.undertone === "warm" ? "웜톤" : "쿨톤") +
                    " 계열이라 데일리 포인트로 무난하게 활용 가능해요.",
                accent: "#B8965A",
            };
        }
        return {
            score: 42,
            grade: "CAUTION",
            verdict: "톤 대비 주의",
            summary:
                pInfo.name +
                " 추천 상품이에요. " +
                uInfo.name +
                "이라면 얼굴에서 조금 떨어진 포인트 아이템으로 매치해보세요.",
            accent: "#8A827A",
        };
    }

    function renderBadgeHtml(options) {
        var opts = options || {};
        var seasonKey = normalizeSeason(opts.season);
        var seasonInfo = SEASON_PRESETS[seasonKey];
        var cta = String(opts.cta || DEFAULT_CTA).trim() || DEFAULT_CTA;
        var productName = String(opts.product || "추천 상품").trim();
        var accentColor = opts.accent ? sanitizeHex(opts.accent, seasonInfo.accent) : sanitizeHex(seasonInfo.accent);
        var tagStyle = opts.accent ? ' style="color:' + escapeHtml(accentColor) + ';"' : "";

        return (
            '<div class="bai-widget-inline" data-bai-widget>' +
                '<button type="button" class="bai-widget-trigger" data-bai-open aria-haspopup="dialog">' +
                    '<span class="bai-widget-dot" style="background:' + escapeHtml(accentColor) + ';"></span>' +
                    '<span class="bai-widget-season-tag"' + tagStyle + ">" + escapeHtml(seasonInfo.name) + " 추천</span>" +
                    '<span class="bai-widget-cta">' + escapeHtml(cta) + "</span>" +
                    '<span class="bai-widget-arrow" aria-hidden="true">↗</span>' +
                "</button>" +
                '<span class="bai-widget-sr-product" hidden>' + escapeHtml(productName) + "</span>" +
            "</div>"
        );
    }

    function renderModalHtml(options, selectedUserSeason) {
        var opts = options || {};
        var productSeason = normalizeSeason(opts.season);
        var userSeason = normalizeSeason(selectedUserSeason || productSeason);
        var pInfo = SEASON_PRESETS[productSeason];
        var productName = String(opts.product || "선택한 상품").trim();
        var brandName = String(opts.brand || "").trim();
        var eyebrowText = brandName ? brandName.toUpperCase() + " × BEAUTY AI" : "BEAUTY AI · PERSONAL COLOR MATCH";
        var ctaAccent = opts.accent ? sanitizeHex(opts.accent, "#9D4E6C") : "#9D4E6C";
        var analyzeUrl = sanitizeHttpUrl(opts.analyzeUrl, DEFAULT_ANALYZE_URL);
        var match = evaluateMatch(productSeason, userSeason);

        var seasonBtns = SEASON_ORDER.map(function (key) {
            var s = SEASON_PRESETS[key];
            var active = key === userSeason;
            return (
                '<button type="button" class="bai-modal-season-btn' + (active ? " is-active" : "") + '"' +
                ' data-bai-user-season="' + escapeHtml(key) + '"' +
                ' aria-pressed="' + (active ? "true" : "false") + '">' +
                    '<span class="bai-widget-dot" style="background:' + escapeHtml(sanitizeHex(s.accent)) + ';"></span>' +
                    escapeHtml(s.name) +
                "</button>"
            );
        }).join("");

        var swatchesHtml = (pInfo.best || [])
            .slice(0, 4)
            .map(function (sw) {
                return (
                    '<div class="bai-modal-swatch">' +
                        '<span class="bai-modal-swatch-chip" style="background:' + escapeHtml(sanitizeHex(sw.hex)) + ';"></span>' +
                        '<span class="bai-modal-swatch-name">' + escapeHtml(sw.name) + "</span>" +
                    "</div>"
                );
            })
            .join("");

        return (
            '<div class="bai-modal-backdrop" data-bai-modal role="dialog" aria-modal="true" aria-label="퍼스널컬러 매칭 미리보기">' +
                '<div class="bai-modal-card">' +
                    '<div class="bai-modal-head">' +
                        '<div>' +
                            '<div class="bai-modal-eyebrow">' + escapeHtml(eyebrowText) + "</div>" +
                            '<h4 class="bai-modal-title">' + escapeHtml(productName) + "</h4>" +
                        "</div>" +
                        '<button type="button" class="bai-modal-close" data-bai-close aria-label="닫기">&times;</button>' +
                    "</div>" +
                    '<div class="bai-modal-product-meta">' +
                        '<span class="bai-widget-dot" style="background:' + escapeHtml(sanitizeHex(pInfo.accent)) + ';"></span>' +
                        '<span>이 상품은 <strong>' + escapeHtml(pInfo.name) + "</strong> 베스트 컬러 기반입니다.</span>" +
                    "</div>" +
                    '<div class="bai-modal-selector">' +
                        '<div class="bai-modal-label">내 퍼스널컬러를 선택해 매칭 점수를 확인해보세요</div>' +
                        '<div class="bai-modal-season-grid">' + seasonBtns + "</div>" +
                    "</div>" +
                    '<div class="bai-modal-result" data-bai-match-result>' +
                        '<div class="bai-modal-score-row">' +
                            '<span class="bai-modal-verdict" style="color:' + escapeHtml(sanitizeHex(match.accent)) + ';">' + escapeHtml(match.verdict) + "</span>" +
                            '<span class="bai-modal-score">' + escapeHtml(String(match.score)) + "%</span>" +
                        "</div>" +
                        '<p class="bai-modal-summary">' + escapeHtml(match.summary) + "</p>" +
                    "</div>" +
                    '<div class="bai-modal-swatches">' + swatchesHtml + "</div>" +
                    '<a class="bai-modal-cta-link" style="background:' + escapeHtml(ctaAccent) + ';" href="' + escapeHtml(analyzeUrl) + '" target="_blank" rel="noopener noreferrer">' +
                        "내 퍼스널컬러 무료 AI 진단받기 ↗" +
                    "</a>" +
                "</div>" +
            "</div>"
        );
    }

    function injectStyles(doc) {
        if (!doc || !doc.head || doc.getElementById(STYLE_ID)) return;
        var style = doc.createElement("style");
        style.id = STYLE_ID;
        style.textContent =
            ".bai-widget-inline{display:inline-flex;align-items:center;font-family:-apple-system,BlinkMacSystemFont,'Pretendard',sans-serif;}" +
            ".bai-widget-trigger{display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;border:1px solid #D4CBC0;background:#FAF8F5;color:#1C1917;font-size:13px;font-weight:600;cursor:pointer;transition:border-color .18s,background .18s;}" +
            ".bai-widget-trigger:hover{border-color:#9D4E6C;background:#FFF;}" +
            ".bai-widget-dot{width:10px;height:10px;border-radius:50%;display:inline-block;flex-shrink:0;border:1px solid rgba(28,25,23,.14);}" +
            ".bai-widget-season-tag{font-size:11px;font-weight:700;color:#9D4E6C;letter-spacing:.02em;}" +
            ".bai-widget-cta{color:#1C1917;}" +
            ".bai-widget-arrow{color:#6B6560;font-size:12px;}" +
            ".bai-modal-backdrop{position:fixed;inset:0;z-index:2147483000;background:rgba(28,25,23,.52);display:flex;align-items:center;justify-content:center;padding:16px;font-family:-apple-system,BlinkMacSystemFont,'Pretendard',sans-serif;}" +
            ".bai-modal-card{width:100%;max-width:420px;background:#FAF8F5;color:#1C1917;border:1px solid #E6E0D8;border-radius:14px;padding:22px;box-shadow:0 20px 44px rgba(28,25,23,.2);}" +
            ".bai-modal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:12px;}" +
            ".bai-modal-eyebrow{font-size:10px;font-weight:700;letter-spacing:.12em;color:#B8965A;margin-bottom:4px;}" +
            ".bai-modal-title{margin:0;font-size:18px;font-weight:600;color:#1C1917;}" +
            ".bai-modal-close{background:none;border:none;font-size:22px;line-height:1;color:#6B6560;cursor:pointer;padding:2px 6px;}" +
            ".bai-modal-product-meta{display:flex;align-items:center;gap:8px;font-size:13px;color:#6B6560;background:#FFF;border:1px solid #E6E0D8;border-radius:8px;padding:10px 12px;margin-bottom:14px;}" +
            ".bai-modal-label{font-size:12px;font-weight:600;color:#6B6560;margin-bottom:8px;}" +
            ".bai-modal-season-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:14px;}" +
            ".bai-modal-season-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 10px;border-radius:8px;border:1px solid #D4CBC0;background:#FFF;color:#1C1917;font-size:12px;font-weight:600;cursor:pointer;}" +
            ".bai-modal-season-btn.is-active{border-color:#1C1917;background:#1C1917;color:#FFF;}" +
            ".bai-modal-result{background:#FFF;border:1px solid #E6E0D8;border-radius:10px;padding:14px;margin-bottom:14px;}" +
            ".bai-modal-score-row{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;}" +
            ".bai-modal-verdict{font-size:15px;font-weight:700;}" +
            ".bai-modal-score{font-size:20px;font-weight:800;color:#1C1917;}" +
            ".bai-modal-summary{margin:0;font-size:13px;line-height:1.5;color:#6B6560;}" +
            ".bai-modal-swatches{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:16px;}" +
            ".bai-modal-swatch{text-align:center;}" +
            ".bai-modal-swatch-chip{display:block;height:28px;border-radius:6px;border:1px solid rgba(28,25,23,.12);margin-bottom:4px;}" +
            ".bai-modal-swatch-name{font-size:11px;color:#6B6560;}" +
            ".bai-modal-cta-link{display:block;text-align:center;padding:11px 14px;border-radius:8px;background:#9D4E6C;color:#FFF;text-decoration:none;font-size:13px;font-weight:600;}" +
            ".bai-modal-cta-link:hover{background:#7E3A54;}";
        doc.head.appendChild(style);
    }

    function mount(targetEl, options) {
        if (!targetEl || typeof document === "undefined") return null;
        injectStyles(document);
        var opts = options || {};
        targetEl.innerHTML = renderBadgeHtml(opts);

        var openBtn = targetEl.querySelector("[data-bai-open]");
        if (!openBtn) return targetEl;

        function openModal(initialSeason) {
            var modalHost = document.createElement("div");
            modalHost.innerHTML = renderModalHtml(opts, initialSeason || opts.season);
            var backdrop = modalHost.firstElementChild;
            if (!backdrop) return;

            function bindModalEvents(currentBackdrop) {
                var closeBtn = currentBackdrop.querySelector("[data-bai-close]");
                if (closeBtn) {
                    closeBtn.addEventListener("click", function () {
                        if (currentBackdrop.parentNode) currentBackdrop.parentNode.removeChild(currentBackdrop);
                    });
                }
                currentBackdrop.addEventListener("click", function (e) {
                    if (e.target === currentBackdrop && currentBackdrop.parentNode) {
                        currentBackdrop.parentNode.removeChild(currentBackdrop);
                    }
                });
                var sBtns = currentBackdrop.querySelectorAll("[data-bai-user-season]");
                for (var i = 0; i < sBtns.length; i += 1) {
                    sBtns[i].addEventListener("click", function (e) {
                        var nextSeason = e.currentTarget.getAttribute("data-bai-user-season");
                        var nextWrap = document.createElement("div");
                        nextWrap.innerHTML = renderModalHtml(opts, nextSeason);
                        var nextBackdrop = nextWrap.firstElementChild;
                        if (nextBackdrop && currentBackdrop.parentNode) {
                            currentBackdrop.parentNode.replaceChild(nextBackdrop, currentBackdrop);
                            bindModalEvents(nextBackdrop);
                        }
                    });
                }
            }

            bindModalEvents(backdrop);
            if (document.body) {
                document.body.appendChild(backdrop);
            }
        }

        openBtn.addEventListener("click", function () {
            openModal(opts.season);
        });
        return targetEl;
    }

    function autoMountFromCurrentScript() {
        if (typeof document === "undefined") return;
        var scriptEl = document.currentScript;
        if (!scriptEl || !scriptEl.getAttribute) return;

        var season = scriptEl.getAttribute("data-season") || "spring_warm";
        var product = scriptEl.getAttribute("data-product") || "추천 상품";
        var cta = scriptEl.getAttribute("data-cta") || DEFAULT_CTA;
        var brand = scriptEl.getAttribute("data-brand") || "";
        var accent = scriptEl.getAttribute("data-accent") || "";
        var apiBase = scriptEl.getAttribute("data-api-base") || "";
        var targetSelector = scriptEl.getAttribute("data-target") || "";

        var analyzeUrl = apiBase ? sanitizeHttpUrl(apiBase, DEFAULT_ANALYZE_URL) : DEFAULT_ANALYZE_URL;
        var mountEl = targetSelector ? document.querySelector(targetSelector) : null;
        if (!mountEl) {
            mountEl = document.createElement("span");
            if (scriptEl.parentNode) {
                scriptEl.parentNode.insertBefore(mountEl, scriptEl.nextSibling);
            }
        }

        mount(mountEl, {
            season: season,
            product: product,
            cta: cta,
            brand: brand,
            accent: accent,
            analyzeUrl: analyzeUrl,
        });
    }

    var api = {
        VERSION: "1.0",
        DEFAULT_CTA: DEFAULT_CTA,
        SEASON_PRESETS: SEASON_PRESETS,
        escapeHtml: escapeHtml,
        evaluateMatch: evaluateMatch,
        renderBadgeHtml: renderBadgeHtml,
        renderModalHtml: renderModalHtml,
        mount: mount,
    };

    if (root && typeof root === "object") {
        root.BeautyAIWidget = api;
    }
    if (typeof window !== "undefined" && window) {
        window.BeautyAIWidget = api;
    }

    autoMountFromCurrentScript();
})(typeof window !== "undefined" ? window : globalThis);
