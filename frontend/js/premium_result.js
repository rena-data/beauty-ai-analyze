/* Beauty AI Analyze - Premium Editorial Result Module
 * Pure vanilla JS, zero external dependencies, 100% XSS-safe.
 * Exposes window.BeautyPremium namespace.
 */
(function (global) {
    "use strict";

    // ─── Constants & Season Metadata ───
    const WISHLIST_STORAGE_KEY = "beauty_ai_wishlist_v1";

    const SEASON_META = {
        spring_warm: {
            key: "spring_warm",
            emoji: "🌸",
            ko: "봄 웜톤",
            en: "Spring Warm",
            cls: "spring",
            accent: "#D9828B",
            softBg: "#FDF5F3",
            vibe: "화사한 생기와 따뜻한 햇살 같은 에너지",
            defaultBest: [
                { color: "코랄 피치", hex: "#FF8A7A", effect: "얼굴에 맑은 혈색과 생기를 더해줍니다" },
                { color: "웜 아이보리", hex: "#F7EFE1", effect: "피부톤을 부드럽고 화사하게 밝혀줍니다" },
                { color: "살몬 핑크", hex: "#F4978E", effect: "사랑스럽고 투명한 인상을 연출합니다" },
                { color: "애프리콧 골드", hex: "#F2B880", effect: "따뜻한 윤기와 건강한 광채를 살려줍니다" },
                { color: "민트 아쿠아", hex: "#76C7B7", effect: "맑고 경쾌한 대비로 이목구비를 또렷하게 합니다" },
            ],
            defaultWorst: [
                { color: "블루 블랙", hex: "#1B2230", effect: "얼굴에 그림자가 지고 무거워 보일 수 있어요" },
                { color: "쿨 버건디", hex: "#5C1E33", effect: "피부가 칙칙하고 피곤해 보일 수 있어요" },
                { color: "애쉬 그레이", hex: "#8B8E94", effect: "생기가 빠져 보이고 창백해 보일 수 있어요" },
                { color: "푸시아 마젠타", hex: "#C2185B", effect: "색감이 둥둥 떠 보이고 부자연스러울 수 있어요" },
            ],
            outfitSets: [
                {
                    id: "daily",
                    title: "데일리 룩",
                    en: "DAILY LOOK",
                    mood: "화사하고 가벼운 데일리 톤온톤",
                    items: [
                        { role: "상의", name: "크림 아이보리", hex: "#F7EFE1", pantone: "11-0604 TCX" },
                        { role: "하의", name: "라이트 카멜", hex: "#D6A87C", pantone: "15-1225 TCX" },
                        { role: "립", name: "코랄 피치", hex: "#FF7F6B", pantone: "16-1546 TCX" },
                        { role: "악세사리", name: "샴페인 골드", hex: "#E5C687", pantone: "14-0935 TCX" },
                    ],
                },
                {
                    id: "office",
                    title: "오피스/포멀",
                    en: "OFFICE / FORMAL",
                    mood: "단정하면서 부드러운 신뢰감 무드",
                    items: [
                        { role: "상의", name: "피치 블러쉬", hex: "#F6D5C8", pantone: "13-1409 TCX" },
                        { role: "하의", name: "웜 토프 베이지", hex: "#B69B84", pantone: "16-1318 TCX" },
                        { role: "립", name: "로지 살몬", hex: "#DF786C", pantone: "16-1532 TCX" },
                        { role: "악세사리", name: "라이트 골드", hex: "#D4AF6A", pantone: "15-0942 TCX" },
                    ],
                },
                {
                    id: "date",
                    title: "데이트/포인트",
                    en: "DATE / POINT",
                    mood: "생기 있는 시선 집중 포인트 코디",
                    items: [
                        { role: "상의", name: "코랄 플라밍고", hex: "#FF8FAB", pantone: "15-1920 TCX" },
                        { role: "하의", name: "버터 크림", hex: "#F5E9CE", pantone: "12-0714 TCX" },
                        { role: "립", name: "탠저린 코랄", hex: "#F26449", pantone: "16-1459 TCX" },
                        { role: "악세사리", name: "진주 화이트", hex: "#F3EFEA", pantone: "11-4302 TCX" },
                    ],
                },
            ],
        },
        summer_cool: {
            key: "summer_cool",
            emoji: "🌊",
            ko: "여름 쿨톤",
            en: "Summer Cool",
            cls: "summer",
            accent: "#9E82A8",
            softBg: "#F7F4FA",
            vibe: "부드러운 우아함과 청량하고 차분한 세련미",
            defaultBest: [
                { color: "소프트 라벤더", hex: "#C8B2D6", effect: "피부의 붉은기를 정돈하고 투명감을 높여줍니다" },
                { color: "파우더 블루", hex: "#A3C1DA", effect: "맑고 청순한 인상을 자연스럽게 끌어올립니다" },
                { color: "더스티 로즈", hex: "#C98EA0", effect: "우아하고 차분한 혈색을 더해줍니다" },
                { color: "쿨 그레이지", hex: "#C9C5C8", effect: "도시적이고 미니멀한 고급스러움을 살려줍니다" },
                { color: "라즈베리 핑크", hex: "#C85A82", effect: "시원한 생기로 얼굴 윤곽을 정돈해줍니다" },
            ],
            defaultWorst: [
                { color: "머스타드 옐로우", hex: "#C8962E", effect: "얼굴이 노랗고 탁해 보일 수 있어요" },
                { color: "오렌지 브릭", hex: "#C95B34", effect: "피부톤과 따로 놀며 붉은기가 부각될 수 있어요" },
                { color: "카키 올리브", hex: "#6B6E3A", effect: "안색이 어둡고 피곤해 보일 수 있어요" },
                { color: "딥 카멜", hex: "#9E6A3A", effect: "맑은 투명감이 가려져 답답해 보일 수 있어요" },
            ],
            outfitSets: [
                {
                    id: "daily",
                    title: "데일리 룩",
                    en: "DAILY LOOK",
                    mood: "청량하고 깨끗한 파스텔 쿨 톤온톤",
                    items: [
                        { role: "상의", name: "스카이 미스트", hex: "#B9D1E4", pantone: "13-4110 TCX" },
                        { role: "하의", name: "쿨 라이트 그레이", hex: "#D2D4D9", pantone: "14-4106 TCX" },
                        { role: "립", name: "모브 로즈", hex: "#C77D95", pantone: "16-1715 TCX" },
                        { role: "악세사리", name: "화이트 실버", hex: "#D6DAE0", pantone: "14-4102 TCX" },
                    ],
                },
                {
                    id: "office",
                    title: "오피스/포멀",
                    en: "OFFICE / FORMAL",
                    mood: "지적이고 정제된 차분한 시티룩",
                    items: [
                        { role: "상의", name: "소프트 화이트", hex: "#F4F5F8", pantone: "11-4001 TCX" },
                        { role: "하의", name: "슬레이트 네이비", hex: "#4A5975", pantone: "18-4026 TCX" },
                        { role: "립", name: "더스티 핑크", hex: "#B86B84", pantone: "17-1718 TCX" },
                        { role: "악세사리", name: "플래티넘 실버", hex: "#C0C6CE", pantone: "14-4203 TCX" },
                    ],
                },
                {
                    id: "date",
                    title: "데이트/포인트",
                    en: "DATE / POINT",
                    mood: "로맨틱하고 신비로운 라벤더 포인트",
                    items: [
                        { role: "상의", name: "라일락 라벤더", hex: "#C8A8D8", pantone: "15-3515 TCX" },
                        { role: "하의", name: "차콜 그레이", hex: "#5A5D66", pantone: "18-4005 TCX" },
                        { role: "립", name: "베리 핑크", hex: "#C24E78", pantone: "17-2230 TCX" },
                        { role: "악세사리", name: "실버 펄", hex: "#E4E6EC", pantone: "12-4302 TCX" },
                    ],
                },
            ],
        },
        autumn_warm: {
            key: "autumn_warm",
            emoji: "🍂",
            ko: "가을 웜톤",
            en: "Autumn Warm",
            cls: "autumn",
            accent: "#B2743B",
            softBg: "#FAF4ED",
            vibe: "깊이 있는 고급스러움과 그윽하고 풍요로운 무드",
            defaultBest: [
                { color: "테라코타 브릭", hex: "#B85D43", effect: "그윽한 음영과 고급스러운 혈색을 살려줍니다" },
                { color: "카멜 베이지", hex: "#C49A6C", effect: "피부결을 매끄럽고 분위기 있게 정돈해줍니다" },
                { color: "올리브 카키", hex: "#6F7347", effect: "차분하면서도 세련된 깊이를 더해줍니다" },
                { color: "머스타드 골드", hex: "#C9963B", effect: "따뜻한 윤기와 입체감을 강조해줍니다" },
                { color: "에스프레소 브라운", hex: "#5C3D2E", effect: "안정감 있고 우아한 인상을 완성합니다" },
            ],
            defaultWorst: [
                { color: "네온 핑크", hex: "#FF4FA3", effect: "피부톤과 충돌하여 인위적으로 보일 수 있어요" },
                { color: "아이스 블루", hex: "#B8E2F8", effect: "얼굴이 창백하고 붕 떠 보일 수 있어요" },
                { color: "퓨어 화이트", hex: "#FFFFFF", effect: "차갑고 강해 피부의 따뜻함과 어긋날 수 있어요" },
                { color: "실버 그레이", hex: "#A8B0BC", effect: "생기가 덜어지고 칙칙해 보일 수 있어요" },
            ],
            outfitSets: [
                {
                    id: "daily",
                    title: "데일리 룩",
                    en: "DAILY LOOK",
                    mood: "포근하고 세련된 얼씨 뉴트럴 톤",
                    items: [
                        { role: "상의", name: "오트밀 크림", hex: "#E8DCC8", pantone: "13-1009 TCX" },
                        { role: "하의", name: "딥 올리브", hex: "#6B6E43", pantone: "18-0521 TCX" },
                        { role: "립", name: "칠리 테라코타", hex: "#B24C36", pantone: "18-1443 TCX" },
                        { role: "악세사리", name: "앤틱 골드", hex: "#B8965A", pantone: "16-0940 TCX" },
                    ],
                },
                {
                    id: "office",
                    title: "오피스/포멀",
                    en: "OFFICE / FORMAL",
                    mood: "클래식하고 묵직한 럭셔리 테일러링",
                    items: [
                        { role: "상의", name: "웜 카멜", hex: "#C29263", pantone: "16-1235 TCX" },
                        { role: "하의", name: "초콜릿 브라운", hex: "#4E342A", pantone: "19-1220 TCX" },
                        { role: "립", name: "누드 브릭", hex: "#A85947", pantone: "17-1430 TCX" },
                        { role: "악세사리", name: "브러시드 골드", hex: "#C49A45", pantone: "16-0948 TCX" },
                    ],
                },
                {
                    id: "date",
                    title: "데이트/포인트",
                    en: "DATE / POINT",
                    mood: "분위기 있는 딥 브릭 포인트 무드",
                    items: [
                        { role: "상의", name: "번트 시에나", hex: "#A94F38", pantone: "18-1444 TCX" },
                        { role: "하의", name: "샌드 베이지", hex: "#D6C2A5", pantone: "14-1116 TCX" },
                        { role: "립", name: "메이플 레드", hex: "#9E3428", pantone: "18-1540 TCX" },
                        { role: "악세사리", name: "앰버 골드", hex: "#C88A3B", pantone: "16-1143 TCX" },
                    ],
                },
            ],
        },
        winter_cool: {
            key: "winter_cool",
            emoji: "❄️",
            ko: "겨울 쿨톤",
            en: "Winter Cool",
            cls: "winter",
            accent: "#8F243E",
            softBg: "#F9F3F5",
            vibe: "강렬한 카리스마와 또렷하고 시크한 존재감",
            defaultBest: [
                { color: "트루 레드", hex: "#B81D38", effect: "이목구비를 드라마틱하고 선명하게 살려줍니다" },
                { color: "제트 블랙", hex: "#18181B", effect: "피부 투명도와 시크한 대비감을 극대화합니다" },
                { color: "퓨어 화이트", hex: "#F9FAFB", effect: "얼굴에 깔끔한 반사판 효과를 줍니다" },
                { color: "로열 네이비", hex: "#1B2E59", effect: "도시적이고 압도적인 세련미를 연출합니다" },
                { color: "에메랄드 딥", hex: "#0E6B58", effect: "선명하고 고급스러운 존재감을 강조합니다" },
            ],
            defaultWorst: [
                { color: "베이지 카멜", hex: "#C8A67D", effect: "얼굴 윤곽이 흐려지고 칙칙해 보일 수 있어요" },
                { color: "머스타드 옐로우", hex: "#C79A30", effect: "안색이 누렇게 뜨고 무거워 보일 수 있어요" },
                { color: "살몬 오렌지", hex: "#F08C6C", effect: "피부와 어우러지지 않고 촌스러워 보일 수 있어요" },
                { color: "더스티 올리브", hex: "#7A7B52", effect: "또렷한 매력과 생기가 반감될 수 있어요" },
            ],
            outfitSets: [
                {
                    id: "daily",
                    title: "데일리 룩",
                    en: "DAILY LOOK",
                    mood: "군더더기 없는 모노톤 하이 콘트라스트",
                    items: [
                        { role: "상의", name: "크리스프 화이트", hex: "#F7F8FA", pantone: "11-0601 TCX" },
                        { role: "하의", name: "제트 블랙", hex: "#1A1A1F", pantone: "19-4008 TCX" },
                        { role: "립", name: "체리 플럼", hex: "#9E1B42", pantone: "19-1934 TCX" },
                        { role: "악세사리", name: "미러 실버", hex: "#D1D5DB", pantone: "14-4103 TCX" },
                    ],
                },
                {
                    id: "office",
                    title: "오피스/포멀",
                    en: "OFFICE / FORMAL",
                    mood: "날렵하고 프로페셔널한 시크 모던",
                    items: [
                        { role: "상의", name: "아이스 실버", hex: "#E2E8F0", pantone: "12-4306 TCX" },
                        { role: "하의", name: "미드나잇 네이비", hex: "#1C2B4B", pantone: "19-4027 TCX" },
                        { role: "립", name: "딥 버건디", hex: "#7A1631", pantone: "19-1629 TCX" },
                        { role: "악세사리", name: "화이트 골드", hex: "#C7CCD4", pantone: "14-4104 TCX" },
                    ],
                },
                {
                    id: "date",
                    title: "데이트/포인트",
                    en: "DATE / POINT",
                    mood: "시선을 사로잡는 주얼 톤 포인트",
                    items: [
                        { role: "상의", name: "크림슨 와인", hex: "#8F243E", pantone: "19-1725 TCX" },
                        { role: "하의", name: "옵시디언 블랙", hex: "#16161A", pantone: "19-0303 TCX" },
                        { role: "립", name: "푸시아 베리", hex: "#B51D5C", pantone: "18-2330 TCX" },
                        { role: "악세사리", name: "크리스탈 실버", hex: "#E5E7EB", pantone: "11-4800 TCX" },
                    ],
                },
            ],
        },
    };

    const CHAPTERS = [
        {
            id: "diagnosis",
            number: "01",
            title: "진단 & 드레이핑",
            label: "01. 진단 & 드레이핑",
            subtitle: "실시간 드레이핑 · 얼굴 인상 분석",
        },
        {
            id: "palette",
            number: "02",
            title: "팔레트 & 스타일링",
            label: "02. 팔레트 & 스타일링",
            subtitle: "팬톤 코디 세트 · 메이크업 & 헤어",
        },
        {
            id: "shop",
            number: "03",
            title: "올리브영·무신사 룩북",
            label: "03. 올리브영·무신사 룩북",
            subtitle: "카테고리 · 가격 필터 · 찜하기",
        },
        {
            id: "match_share",
            number: "04",
            title: "옷 매칭 & 스토리 공유",
            label: "04. 옷 매칭 & 스토리 공유",
            subtitle: "3D 마네킹 피팅 · AI 옷 매칭 · 9:16 스토리",
        },
    ];

    const STORY_TEMPLATES = [
        {
            id: "editorial",
            name: "매거진 화보형",
            en: "Editorial Cover",
            description: "아치 프레임 화보와 세리프 매거진 커버 감성",
        },
        {
            id: "pantone",
            name: "팬톤 컬러칩형",
            en: "Pantone Swatch",
            description: "대형 시그니처 컬러칩과 HEX 팔레트 조합",
        },
        {
            id: "receipt",
            name: "미니멀 영수증형",
            en: "Minimal Receipt",
            description: "트렌디한 진단 영수증 & 바코드 영수증 감성",
        },
    ];

    const LOOKBOOK_CATEGORIES = [
        { key: "all", label: "전체" },
        { key: "lip", label: "립" },
        { key: "eye", label: "아이" },
        { key: "cheek", label: "치크" },
        { key: "base", label: "베이스" },
        { key: "top", label: "상의" },
        { key: "bottom", label: "하의" },
        { key: "outer", label: "아우터" },
    ];

    const LOOKBOOK_PRICE_RANGES = [
        { key: "all", label: "전체" },
        { key: "under20k", label: "~2만원" },
        { key: "20k_50k", label: "2~5만원" },
        { key: "over50k", label: "5만원+" },
    ];

    // ─── Core Security & Format Helpers ───
    function escapeHtml(str) {
        return String(str == null ? "" : str).replace(/[&<>"']/g, function (m) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;",
            }[m];
        });
    }

    function sanitizeHex(hex, fallback) {
        const fb = fallback || "#B8965A";
        const raw = String(hex || "").trim();
        if (/^#[0-9A-Fa-f]{6}$/.test(raw)) return raw.toUpperCase();
        if (/^#[0-9A-Fa-f]{3}$/.test(raw)) {
            return (
                "#" +
                raw[1] + raw[1] +
                raw[2] + raw[2] +
                raw[3] + raw[3]
            ).toUpperCase();
        }
        return fb;
    }

    function isSafeHttpUrl(url) {
        const raw = String(url || "").trim();
        if (!raw) return false;
        try {
            const u = new URL(raw);
            return u.protocol === "https:" || u.protocol === "http:";
        } catch (_) {
            return false;
        }
    }

    function isSafeImageSrc(src) {
        const raw = String(src || "").trim();
        if (!raw) return false;
        if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(raw)) {
            return true;
        }
        return isSafeHttpUrl(raw);
    }

    function formatKrw(num) {
        const n = Number(num) || 0;
        return n.toLocaleString("ko-KR") + "원";
    }

    function getConfidenceGrade(conf) {
        if (conf >= 80) return { grade: "S", label: "매우 높음", color: "#3D6B4F" };
        if (conf >= 65) return { grade: "A", label: "높음", color: "#2D5A7B" };
        if (conf >= 50) return { grade: "B", label: "보통", color: "#A66E2E" };
        return { grade: "C", label: "참고용", color: "#A94442" };
    }

    function resolveSeasonMeta(r, seasonMeta) {
        const key = (r && r.season_type) || "spring_warm";
        const base = SEASON_META[key] || SEASON_META.spring_warm;
        if (!seasonMeta || typeof seasonMeta !== "object") return base;
        return Object.assign({}, base, seasonMeta, {
            accent: sanitizeHex(seasonMeta.accent || base.accent, base.accent),
        });
    }

    function extractBestSwatches(r, meta) {
        const rawBest =
            (Array.isArray(r && r.best_colors) && r.best_colors.length > 0 && r.best_colors) ||
            (Array.isArray(r && r.draping_simulation && r.draping_simulation.good_colors) &&
                r.draping_simulation.good_colors.length > 0 &&
                r.draping_simulation.good_colors) ||
            meta.defaultBest;
        return rawBest.map(function (c, idx) {
            return {
                color: String((c && (c.color || c.name)) || ("베스트 컬러 " + (idx + 1))),
                hex: sanitizeHex(c && c.hex, meta.defaultBest[idx % meta.defaultBest.length].hex),
                effect: String((c && (c.effect || c.reason)) || "얼굴에 자연스러운 생기와 화사함을 더해줍니다"),
                type: "best",
            };
        });
    }

    function extractWorstSwatches(r, meta) {
        const rawWorst =
            (Array.isArray(r && r.worst_colors) && r.worst_colors.length > 0 && r.worst_colors) ||
            (Array.isArray(r && r.draping_simulation && r.draping_simulation.bad_colors) &&
                r.draping_simulation.bad_colors.length > 0 &&
                r.draping_simulation.bad_colors) ||
            meta.defaultWorst;
        return rawWorst.map(function (c, idx) {
            return {
                color: String((c && (c.color || c.name)) || ("피해야 할 컬러 " + (idx + 1))),
                hex: sanitizeHex(c && c.hex, meta.defaultWorst[idx % meta.defaultWorst.length].hex),
                effect: String((c && (c.effect || c.reason)) || "안색이 다소 어둡거나 무거워 보일 수 있어요"),
                type: "worst",
            };
        });
    }

    function getContrastTextColor(hex) {
        const clean = sanitizeHex(hex, "#1C1917").slice(1);
        const r = parseInt(clean.slice(0, 2), 16);
        const g = parseInt(clean.slice(2, 4), 16);
        const b = parseInt(clean.slice(4, 6), 16);
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        return luma > 165 ? "#1C1917" : "#FFFFFF";
    }

    function defaultAppendUtm(url, season) {
        if (!isSafeHttpUrl(url)) return "";
        try {
            const u = new URL(url);
            u.searchParams.set("utm_source", "beautyai");
            u.searchParams.set("utm_medium", "referral");
            u.searchParams.set("utm_campaign", season || "general");
            return u.toString();
        } catch (_) {
            return url;
        }
    }

    // ─── Feature 1: Editorial Magazine Hero ───
    function renderEditorialHero(r, photoDataUrl, seasonMeta) {
        const data = r || {};
        const meta = resolveSeasonMeta(data, seasonMeta);
        const bestSwatches = extractBestSwatches(data, meta);
        const ringColors = bestSwatches.slice(0, 4);
        while (ringColors.length < 4) {
            ringColors.push(meta.defaultBest[ringColors.length % meta.defaultBest.length]);
        }

        const conf = Math.max(0, Math.min(100, Math.round((Number(data.confidence) || 0) * 100)));
        const rates = data.season_rates || {};
        const matchPct = Math.max(
            0,
            Math.min(100, Math.round(Number(rates[data.season_type]) || conf || 88))
        );
        const grade = getConfidenceGrade(conf || matchPct);
        const seasonTitle = String(data.season_detail || meta.ko);
        const safePhoto = isSafeImageSrc(photoDataUrl) ? photoDataUrl : "";

        const personaLines = [
            String(data.one_line_conclusion || "").trim() || meta.vibe,
            String(data.skin_description || "").trim() ||
                ((data.undertone ? data.undertone + " 기반의 " : "") +
                    (data.contrast_level ? data.contrast_level + " 대비감" : "조화로운 피부 톤")),
            String(data.celebrity_reference || "").trim()
                ? "무드 레퍼런스 · " + String(data.celebrity_reference).trim()
                : meta.en + " 시그니처 팔레트로 가장 맑은 인상을 완성해보세요.",
        ];

        const conicGradient =
            "conic-gradient(" +
            ringColors[0].hex + " 0deg 90deg, " +
            ringColors[1].hex + " 90deg 180deg, " +
            ringColors[2].hex + " 180deg 270deg, " +
            ringColors[3].hex + " 270deg 360deg)";

        const ringOrbitDots = ringColors
            .map(function (c, i) {
                return (
                    '<button type="button" class="editorial-ring-chip editorial-ring-chip-' + (i + 1) + '"' +
                    ' data-copy-hex="' + escapeHtml(c.hex) + '"' +
                    ' title="' + escapeHtml(c.color + " (" + c.hex + ")") + '"' +
                    ' aria-label="' + escapeHtml(c.color + " " + c.hex + " 복사") + '"' +
                    ' style="background:' + escapeHtml(c.hex) + ';"></button>'
                );
            })
            .join("");

        const miniPalettePills = ringColors
            .map(function (c) {
                return (
                    '<button type="button" class="editorial-palette-pill" data-copy-hex="' + escapeHtml(c.hex) + '">' +
                    '<span class="editorial-pill-dot" style="background:' + escapeHtml(c.hex) + ';"></span>' +
                    '<span class="editorial-pill-name">' + escapeHtml(c.color) + "</span>" +
                    '<span class="editorial-pill-hex">' + escapeHtml(c.hex) + "</span>" +
                    "</button>"
                );
            })
            .join("");

        const photoInner = safePhoto
            ? '<img src="' + escapeHtml(safePhoto) + '" class="editorial-arch-photo" alt="분석 프로필 사진">'
            : '<div class="editorial-arch-placeholder" style="background:' + escapeHtml(meta.softBg) + ';">' +
              '<span class="editorial-arch-emoji" aria-hidden="true">' + escapeHtml(meta.emoji) + "</span>" +
              '<span class="editorial-arch-monogram">' + escapeHtml(meta.en) + "</span>" +
              "</div>";

        return (
            '<section class="editorial-hero card" data-season="' + escapeHtml(meta.key) + '">' +
                '<div class="editorial-hero-grid">' +
                    '<div class="editorial-hero-visual">' +
                        '<div class="editorial-palette-ring" style="background:' + escapeHtml(conicGradient) + ';">' +
                            '<div class="editorial-hero-arch">' +
                                photoInner +
                            "</div>" +
                            ringOrbitDots +
                        "</div>" +
                        '<div class="editorial-ring-caption">BEST 4 SIGNATURE PALETTE</div>' +
                    "</div>" +
                    '<div class="editorial-hero-copy">' +
                        '<div class="editorial-eyebrow-row">' +
                            '<span class="editorial-eyebrow">PERSONAL COLOR EDITORIAL</span>' +
                            '<span class="editorial-conf-badge" style="--badge-color:' + escapeHtml(grade.color) + ';">' +
                                '<span class="editorial-conf-dot" style="background:' + escapeHtml(grade.color) + ';"></span>' +
                                "확신도 " + escapeHtml(String(conf)) + "% · " + escapeHtml(grade.grade) + "등급" +
                            "</span>" +
                        "</div>" +
                        '<h2 class="editorial-season-title">' +
                            '<span class="editorial-season-emoji" aria-hidden="true">' + escapeHtml(meta.emoji) + "</span> " +
                            escapeHtml(seasonTitle) +
                        "</h2>" +
                        '<div class="editorial-season-meta">' +
                            '<span class="editorial-season-en">' + escapeHtml(meta.en) + "</span>" +
                            '<span class="editorial-match-pill" style="color:' + escapeHtml(meta.accent) + ';">' +
                                "Match <strong>" + escapeHtml(String(matchPct)) + "%</strong>" +
                            "</span>" +
                        "</div>" +
                        '<div class="editorial-persona-summary">' +
                            personaLines
                                .map(function (line, idx) {
                                    return (
                                        '<p class="editorial-persona-line editorial-persona-line-' + (idx + 1) + '">' +
                                        escapeHtml(line) +
                                        "</p>"
                                    );
                                })
                                .join("") +
                        "</div>" +
                        '<div class="editorial-hero-swatches" aria-label="베스트 4 컬러">' +
                            miniPalettePills +
                        "</div>" +
                        '<div class="editorial-hero-actions">' +
                            '<button type="button" class="editorial-action-btn is-primary" data-editorial-action="story">9:16 스토리 카드 저장</button>' +
                            '<button type="button" class="editorial-action-btn" data-editorial-action="fitting">3D 마네킹 가상 피팅</button>' +
                            '<button type="button" class="editorial-action-btn" data-editorial-action="draping">실시간 드레이핑</button>' +
                            '<button type="button" class="editorial-action-btn" data-editorial-action="share">결과 공유</button>' +
                        "</div>" +
                    "</div>" +
                "</div>" +
            "</section>"
        );
    }

    // ─── Feature 2: Interactive Live Photo Draping ───
    function renderLivePhotoDraping(r, photoDataUrl, seasonMeta) {
        const data = r || {};
        const meta = resolveSeasonMeta(data, seasonMeta);
        const bestSwatches = extractBestSwatches(data, meta);
        const worstSwatches = extractWorstSwatches(data, meta);
        const firstBest = bestSwatches[0];
        const firstWorst = worstSwatches[0];
        const safePhoto = isSafeImageSrc(photoDataUrl) ? photoDataUrl : "";

        const portraitHtml = safePhoto
            ? '<img src="' + escapeHtml(safePhoto) + '" class="draping-portrait-img" alt="드레이핑 프로필 사진">'
            : '<div class="draping-portrait-fallback" aria-hidden="true">' + escapeHtml(meta.emoji) + "</div>";

        const renderSwatchBtn = function (item, idx, isSelected) {
            return (
                '<button type="button" class="draping-swatch-btn ' +
                (item.type === "best" ? "is-best" : "is-worst") +
                (isSelected ? " is-active" : "") + '"' +
                ' data-drape-index="' + idx + '"' +
                ' data-drape-type="' + escapeHtml(item.type) + '"' +
                ' data-drape-hex="' + escapeHtml(item.hex) + '"' +
                ' data-drape-name="' + escapeHtml(item.color) + '"' +
                ' data-drape-effect="' + escapeHtml(item.effect) + '"' +
                ' aria-pressed="' + (isSelected ? "true" : "false") + '">' +
                    '<span class="draping-swatch-chip" style="background:' + escapeHtml(item.hex) + ';"></span>' +
                    '<span class="draping-swatch-label">' + escapeHtml(item.color) + "</span>" +
                "</button>"
            );
        };

        return (
            '<section class="live-draping card" data-draping-mode="single">' +
                '<div class="draping-header">' +
                    '<div>' +
                        '<span class="editorial-eyebrow">INTERACTIVE STUDIO DRAPING</span>' +
                        '<h3 class="section-title">실시간 포토 드레이핑</h3>' +
                        '<p class="section-sub">컬러 칩을 탭하거나 좌우로 스와이프해 내 얼굴 아래 드레이프 천 색상을 실시간 비교해보세요.</p>' +
                    "</div>" +
                    '<div class="draping-mode-toggle" role="group" aria-label="드레이핑 보기 모드">' +
                        '<button type="button" class="draping-mode-btn is-active" data-draping-mode-btn="single" aria-pressed="true">싱글 드레이핑</button>' +
                        '<button type="button" class="draping-mode-btn" data-draping-mode-btn="compare" aria-pressed="false">BEST vs WORST 비교</button>' +
                    "</div>" +
                "</div>" +

                '<!-- Single Draping Stage -->' +
                '<div class="draping-stage-single" data-draping-panel="single">' +
                    '<div class="draping-fabric-stage" data-drape-stage style="background:' + escapeHtml(firstBest.hex) + ';--drape-color:' + escapeHtml(firstBest.hex) + ';">' +
                        '<div class="draping-fabric-sheen" aria-hidden="true"></div>' +
                        '<button type="button" class="draping-nav-btn is-prev" data-draping-nav="prev" aria-label="이전 컬러">‹</button>' +
                        '<div class="draping-portrait-wrap">' +
                            portraitHtml +
                        "</div>" +
                        '<button type="button" class="draping-nav-btn is-next" data-draping-nav="next" aria-label="다음 컬러">›</button>' +
                        '<div class="draping-fabric-collar" style="background:' + escapeHtml(firstBest.hex) + ';" aria-hidden="true"></div>' +
                    "</div>" +
                    '<div class="draping-readout">' +
                        '<div class="draping-readout-top">' +
                            '<span class="draping-type-badge is-best" data-drape-badge>BEST</span>' +
                            '<strong class="draping-color-name" data-drape-name-display>' + escapeHtml(firstBest.color) + "</strong>" +
                            '<button type="button" class="draping-hex-copy" data-drape-hex-display data-copy-hex="' + escapeHtml(firstBest.hex) + '">' + escapeHtml(firstBest.hex) + "</button>" +
                        "</div>" +
                        '<p class="draping-effect-text" data-drape-effect-display>' + escapeHtml(firstBest.effect) + "</p>" +
                    "</div>" +
                "</div>" +

                '<!-- BEST vs WORST 2-Split Comparison Stage -->' +
                '<div class="draping-stage-compare hidden" data-draping-panel="compare">' +
                    '<div class="draping-split-grid">' +
                        '<div class="draping-split-card is-best">' +
                            '<div class="draping-split-header">' +
                                '<span class="draping-type-badge is-best">BEST</span>' +
                                '<span class="draping-split-name" data-compare-best-name>' + escapeHtml(firstBest.color) + "</span>" +
                                '<span class="draping-split-hex" data-compare-best-hex>' + escapeHtml(firstBest.hex) + "</span>" +
                            "</div>" +
                            '<div class="draping-split-stage" data-compare-best-stage style="background:' + escapeHtml(firstBest.hex) + ';">' +
                                '<div class="draping-fabric-sheen" aria-hidden="true"></div>' +
                                '<div class="draping-portrait-wrap is-compact">' + portraitHtml + "</div>" +
                            "</div>" +
                            '<p class="draping-split-effect" data-compare-best-effect>' + escapeHtml(firstBest.effect) + "</p>" +
                        "</div>" +
                        '<div class="draping-split-card is-worst">' +
                            '<div class="draping-split-header">' +
                                '<span class="draping-type-badge is-worst">WORST</span>' +
                                '<span class="draping-split-name" data-compare-worst-name>' + escapeHtml(firstWorst.color) + "</span>" +
                                '<span class="draping-split-hex" data-compare-worst-hex>' + escapeHtml(firstWorst.hex) + "</span>" +
                            "</div>" +
                            '<div class="draping-split-stage" data-compare-worst-stage style="background:' + escapeHtml(firstWorst.hex) + ';">' +
                                '<div class="draping-fabric-sheen" aria-hidden="true"></div>' +
                                '<div class="draping-portrait-wrap is-compact">' + portraitHtml + "</div>" +
                            "</div>" +
                            '<p class="draping-split-effect" data-compare-worst-effect>' + escapeHtml(firstWorst.effect) + "</p>" +
                        "</div>" +
                    "</div>" +
                "</div>" +

                '<!-- Interactive Swatch Rails -->' +
                '<div class="draping-rails">' +
                    '<div class="draping-rail-group">' +
                        '<div class="draping-rail-label is-best">BEST 드레이프 컬러</div>' +
                        '<div class="draping-swatch-rail">' +
                            bestSwatches.map(function (c, i) { return renderSwatchBtn(c, i, i === 0); }).join("") +
                        "</div>" +
                    "</div>" +
                    '<div class="draping-rail-group">' +
                        '<div class="draping-rail-label is-worst">WORST 비교 컬러</div>' +
                        '<div class="draping-swatch-rail">' +
                            worstSwatches.map(function (c, i) { return renderSwatchBtn(c, bestSwatches.length + i, false); }).join("") +
                        "</div>" +
                    "</div>" +
                "</div>" +
            "</section>"
        );
    }

    function initLiveDraping(container, r, photoDataUrl) {
        if (!container) return;
        const root = container.querySelector(".live-draping") || container;
        const swatchBtns = Array.prototype.slice.call(root.querySelectorAll(".draping-swatch-btn"));
        const modeBtns = Array.prototype.slice.call(root.querySelectorAll("[data-draping-mode-btn]"));
        const singlePanel = root.querySelector('[data-draping-panel="single"]');
        const comparePanel = root.querySelector('[data-draping-panel="compare"]');
        const stage = root.querySelector("[data-drape-stage]");
        const collar = root.querySelector(".draping-fabric-collar");
        const badgeEl = root.querySelector("[data-drape-badge]");
        const nameEl = root.querySelector("[data-drape-name-display]");
        const hexEl = root.querySelector("[data-drape-hex-display]");
        const effectEl = root.querySelector("[data-drape-effect-display]");

        const bestStage = root.querySelector("[data-compare-best-stage]");
        const bestName = root.querySelector("[data-compare-best-name]");
        const bestHex = root.querySelector("[data-compare-best-hex]");
        const bestEffect = root.querySelector("[data-compare-best-effect]");
        const worstStage = root.querySelector("[data-compare-worst-stage]");
        const worstName = root.querySelector("[data-compare-worst-name]");
        const worstHex = root.querySelector("[data-compare-worst-hex]");
        const worstEffect = root.querySelector("[data-compare-worst-effect]");

        let activeIndex = 0;

        function applySwatch(btn) {
            if (!btn) return;
            const hex = sanitizeHex(btn.dataset.drapeHex, "#D9828B");
            const name = btn.dataset.drapeName || "";
            const type = btn.dataset.drapeType === "worst" ? "worst" : "best";
            const effect = btn.dataset.drapeEffect || "";

            activeIndex = swatchBtns.indexOf(btn);
            swatchBtns.forEach(function (b) {
                const isActive = b === btn;
                b.classList.toggle("is-active", isActive);
                b.setAttribute("aria-pressed", isActive ? "true" : "false");
            });

            if (stage) {
                stage.style.background = hex;
                if (stage.style.setProperty) stage.style.setProperty("--drape-color", hex);
            }
            if (collar) collar.style.background = hex;
            if (badgeEl) {
                badgeEl.textContent = type === "best" ? "BEST" : "WORST";
                badgeEl.classList.toggle("is-best", type === "best");
                badgeEl.classList.toggle("is-worst", type === "worst");
            }
            if (nameEl) nameEl.textContent = name;
            if (hexEl) {
                hexEl.textContent = hex;
                hexEl.dataset.copyHex = hex;
            }
            if (effectEl) effectEl.textContent = effect;

            // Also keep BEST vs WORST split panel synced in real time
            if (type === "best") {
                if (bestStage) bestStage.style.background = hex;
                if (bestName) bestName.textContent = name;
                if (bestHex) bestHex.textContent = hex;
                if (bestEffect) bestEffect.textContent = effect;
            } else {
                if (worstStage) worstStage.style.background = hex;
                if (worstName) worstName.textContent = name;
                if (worstHex) worstHex.textContent = hex;
                if (worstEffect) worstEffect.textContent = effect;
            }
        }

        function setMode(mode) {
            const isCompare = mode === "compare";
            root.dataset.drapingMode = isCompare ? "compare" : "single";
            modeBtns.forEach(function (b) {
                const active = b.dataset.drapingModeBtn === (isCompare ? "compare" : "single");
                b.classList.toggle("is-active", active);
                b.setAttribute("aria-pressed", active ? "true" : "false");
            });
            if (singlePanel) singlePanel.classList.toggle("hidden", isCompare);
            if (comparePanel) comparePanel.classList.toggle("hidden", !isCompare);
        }

        modeBtns.forEach(function (btn) {
            btn.addEventListener("click", function () {
                setMode(btn.dataset.drapingModeBtn);
            });
        });

        swatchBtns.forEach(function (btn) {
            btn.addEventListener("click", function () {
                applySwatch(btn);
            });
        });

        const prevBtn = root.querySelector('[data-draping-nav="prev"]');
        const nextBtn = root.querySelector('[data-draping-nav="next"]');
        if (prevBtn && swatchBtns.length > 0) {
            prevBtn.addEventListener("click", function () {
                const nextIdx = (activeIndex - 1 + swatchBtns.length) % swatchBtns.length;
                applySwatch(swatchBtns[nextIdx]);
            });
        }
        if (nextBtn && swatchBtns.length > 0) {
            nextBtn.addEventListener("click", function () {
                const nextIdx = (activeIndex + 1) % swatchBtns.length;
                applySwatch(swatchBtns[nextIdx]);
            });
        }

        if (stage && swatchBtns.length > 1) {
            let touchStartX = null;
            stage.addEventListener("touchstart", function (e) {
                if (e.touches && e.touches[0]) touchStartX = e.touches[0].clientX;
            }, { passive: true });
            stage.addEventListener("touchend", function (e) {
                if (touchStartX == null || !e.changedTouches || !e.changedTouches[0]) return;
                const dx = e.changedTouches[0].clientX - touchStartX;
                touchStartX = null;
                if (Math.abs(dx) < 30) return;
                const delta = dx < 0 ? 1 : -1;
                const nextIdx = (activeIndex + delta + swatchBtns.length) % swatchBtns.length;
                applySwatch(swatchBtns[nextIdx]);
            }, { passive: true });
        }

        if (hexEl) {
            hexEl.addEventListener("click", function () {
                copyHexColor(hexEl.dataset.copyHex || hexEl.textContent, hexEl);
            });
        }
    }

    // ─── Feature 3: 4-Chapter Story Navigation & Detail Accordion ───
    function renderChapterNav(activeChapter) {
        const current = CHAPTERS.some(function (c) { return c.id === activeChapter; })
            ? activeChapter
            : CHAPTERS[0].id;

        const buttons = CHAPTERS.map(function (ch) {
            const isActive = ch.id === current;
            return (
                '<button type="button" role="tab" class="chapter-tab' + (isActive ? " is-active" : "") + '"' +
                ' data-chapter="' + escapeHtml(ch.id) + '"' +
                ' aria-selected="' + (isActive ? "true" : "false") + '">' +
                    '<span class="chapter-tab-num">' + escapeHtml(ch.number) + "</span>" +
                    '<span class="chapter-tab-text">' +
                        '<span class="chapter-tab-title">' + escapeHtml(ch.title) + "</span>" +
                        '<span class="chapter-tab-sub">' + escapeHtml(ch.subtitle) + "</span>" +
                    "</span>" +
                "</button>"
            );
        }).join("");

        return (
            '<nav class="chapter-nav" role="tablist" aria-label="퍼스널컬러 결과 스토리 챕터">' +
                buttons +
            "</nav>"
        );
    }

    function renderDetailAccordion(r, seasonMeta) {
        const data = r || {};
        const meta = resolveSeasonMeta(data, seasonMeta);
        const sections = [
            {
                title: "언더톤 판정 근거",
                body: [data.undertone, data.undertone_reason].filter(Boolean).join(" — "),
            },
            {
                title: "피부톤 & 종합 분석 근거",
                body: [data.skin_description, data.analysis_reasoning].filter(Boolean).join("\n"),
            },
            {
                title: "유사 퍼스널컬러 연예인 레퍼런스",
                body: data.celebrity_reference || "",
            },
            {
                title: "컨설턴트 참고사항",
                body: data.special_notes || "",
            },
        ].filter(function (s) { return Boolean(String(s.body || "").trim()); });

        if (!sections.length) return "";

        return (
            '<details class="editorial-accordion card">' +
                '<summary class="editorial-accordion-summary">' +
                    '<span>' + escapeHtml(meta.emoji) + " 상세 진단 리포트 보기 (언더톤 근거 · 유사 연예인)</span>" +
                    '<span class="editorial-accordion-chevron" aria-hidden="true">▾</span>' +
                "</summary>" +
                '<div class="editorial-accordion-body">' +
                    sections
                        .map(function (sec) {
                            return (
                                '<div class="editorial-accordion-item">' +
                                    '<h4 class="editorial-accordion-title">' + escapeHtml(sec.title) + "</h4>" +
                                    '<p class="editorial-accordion-text">' + escapeHtml(sec.body) + "</p>" +
                                "</div>"
                            );
                        })
                        .join("") +
                "</div>" +
            "</details>"
        );
    }

    // ─── Feature 4: Pantone Outfit Color Sets & 1-Click HEX Copy ───
    function copyHexColor(hex, el) {
        const cleanHex = sanitizeHex(hex, "");
        if (!cleanHex) {
            return Promise.resolve({ ok: false, hex: "" });
        }

        const applyFeedback = function () {
            if (!el) return;
            const prevFeedback = el.dataset.prevCopyLabel || el.getAttribute("data-copy-feedback") || "";
            el.classList.add("is-copied");
            el.setAttribute("data-copy-status", "복사됨");
            const badge = el.querySelector && el.querySelector("[data-copy-badge]");
            const origText = badge ? badge.textContent : el.textContent;
            if (badge) {
                badge.textContent = "복사됨";
            } else if (el.classList.contains("draping-hex-copy")) {
                el.textContent = "복사됨 " + cleanHex;
            }
            if (typeof setTimeout === "function") {
                setTimeout(function () {
                    el.classList.remove("is-copied");
                    if (prevFeedback) {
                        el.setAttribute("data-copy-status", prevFeedback);
                    } else {
                        el.removeAttribute("data-copy-status");
                    }
                    if (badge) {
                        badge.textContent = origText;
                    } else if (el.classList.contains("draping-hex-copy")) {
                        el.textContent = cleanHex;
                    }
                }, 1500);
            }
        };

        const nav = global.navigator;
        if (nav && nav.clipboard && typeof nav.clipboard.writeText === "function") {
            return Promise.resolve(nav.clipboard.writeText(cleanHex))
                .then(function () {
                    applyFeedback();
                    return { ok: true, hex: cleanHex };
                })
                .catch(function () {
                    applyFeedback();
                    return { ok: true, hex: cleanHex, fallback: true };
                });
        }

        try {
            if (global.document && typeof global.document.createElement === "function") {
                const ta = global.document.createElement("textarea");
                ta.value = cleanHex;
                ta.setAttribute("readonly", "");
                ta.style.position = "fixed";
                ta.style.opacity = "0";
                global.document.body.appendChild(ta);
                ta.select();
                if (typeof global.document.execCommand === "function") {
                    global.document.execCommand("copy");
                }
                global.document.body.removeChild(ta);
            }
        } catch (_) {
            // Non-DOM or restricted environment
        }
        applyFeedback();
        return Promise.resolve({ ok: true, hex: cleanHex });
    }

    function getPantoneOutfitSets(r, seasonMeta) {
        const meta = resolveSeasonMeta(r, seasonMeta);
        const bestSwatches = extractBestSwatches(r, meta);
        return meta.outfitSets.map(function (set, setIdx) {
            const items = set.items.map(function (it, itemIdx) {
                // Keep curated outfit harmony while subtly grounding the point lip/top with user's top best color on set 2
                const override =
                    setIdx === 2 && itemIdx === 0 && bestSwatches[0]
                        ? { name: bestSwatches[0].color, hex: bestSwatches[0].hex }
                        : null;
                return {
                    role: it.role,
                    name: override ? override.name : it.name,
                    hex: sanitizeHex(override ? override.hex : it.hex, it.hex),
                    pantone: it.pantone,
                };
            });
            return {
                id: set.id,
                title: set.title,
                en: set.en,
                mood: set.mood,
                items: items,
            };
        });
    }

    function renderPantonePaletteSection(r, seasonMeta) {
        const data = r || {};
        const meta = resolveSeasonMeta(data, seasonMeta);
        const bestSwatches = extractBestSwatches(data, meta);
        const worstSwatches = extractWorstSwatches(data, meta);
        const outfitSets = getPantoneOutfitSets(data, meta);

        const renderChip = function (c, idx, isWorst) {
            const code = (isWorst ? "AVOID " : "PANTONE ") + String(11 + idx * 2) + "-" + String(1400 + idx * 37);
            return (
                '<button type="button" class="pantone-chip' + (isWorst ? " is-worst" : "") + '"' +
                ' data-copy-hex="' + escapeHtml(c.hex) + '"' +
                ' aria-label="' + escapeHtml(c.color + " " + c.hex + " 복사") + '">' +
                    '<div class="pantone-chip-color" style="background:' + escapeHtml(c.hex) + ';">' +
                        '<span class="pantone-chip-copy-badge" data-copy-badge>COPY</span>' +
                    "</div>" +
                    '<div class="pantone-chip-meta">' +
                        '<div class="pantone-chip-code">' + escapeHtml(code) + "</div>" +
                        '<div class="pantone-chip-name">' + escapeHtml(c.color) + "</div>" +
                        '<div class="pantone-chip-hex">' + escapeHtml(c.hex) + "</div>" +
                    "</div>" +
                "</button>"
            );
        };

        const setsHtml = outfitSets
            .map(function (set) {
                const stripHtml = set.items
                    .map(function (it) {
                        return '<span class="pantone-outfit-strip-seg" style="background:' + escapeHtml(it.hex) + ';"></span>';
                    })
                    .join("");

                const itemsHtml = set.items
                    .map(function (it) {
                        return (
                            '<button type="button" class="pantone-outfit-swatch" data-copy-hex="' + escapeHtml(it.hex) + '">' +
                                '<div class="pantone-outfit-color" style="background:' + escapeHtml(it.hex) + ';">' +
                                    '<span class="pantone-outfit-role" style="color:' + escapeHtml(getContrastTextColor(it.hex)) + ';">' + escapeHtml(it.role) + "</span>" +
                                "</div>" +
                                '<div class="pantone-outfit-info">' +
                                    '<span class="pantone-outfit-name">' + escapeHtml(it.name) + "</span>" +
                                    '<span class="pantone-outfit-hex" data-copy-badge>' + escapeHtml(it.hex) + "</span>" +
                                "</div>" +
                            "</button>"
                        );
                    })
                    .join("");

                return (
                    '<article class="pantone-outfit-card" data-outfit-set="' + escapeHtml(set.id) + '">' +
                        '<div class="pantone-outfit-strip">' + stripHtml + "</div>" +
                        '<div class="pantone-outfit-head">' +
                            '<div>' +
                                '<div class="pantone-outfit-en">' + escapeHtml(set.en) + "</div>" +
                                '<h4 class="pantone-outfit-title">' + escapeHtml(set.title) + "</h4>" +
                            "</div>" +
                            '<span class="pantone-outfit-mood">' + escapeHtml(set.mood) + "</span>" +
                        "</div>" +
                        '<div class="pantone-outfit-grid">' + itemsHtml + "</div>" +
                    "</article>"
                );
            })
            .join("");

        return (
            '<section class="pantone-section card">' +
                '<div class="pantone-header">' +
                    '<span class="editorial-eyebrow">PANTONE SIGNATURE &amp; OUTFIT SETS</span>' +
                    '<h3 class="section-title">' + escapeHtml(meta.emoji) + " 팬톤 컬러칩 &amp; 3가지 코디 컬러 세트</h3>" +
                    '<p class="section-sub">원하는 컬러 칩을 클릭하면 HEX 코드가 클립보드에 즉시 복사됩니다.</p>' +
                "</div>" +

                '<div class="pantone-block">' +
                    '<h4 class="pantone-block-title is-best">BEST SIGNATURE CHIPS</h4>' +
                    '<div class="pantone-chip-grid">' +
                        bestSwatches.map(function (c, i) { return renderChip(c, i, false); }).join("") +
                    "</div>" +
                "</div>" +

                '<div class="pantone-block">' +
                    '<h4 class="pantone-block-title">COORDINATED OUTFIT COLOR SETS</h4>' +
                    '<div class="pantone-outfit-sets">' + setsHtml + "</div>" +
                "</div>" +

                '<div class="pantone-block">' +
                    '<h4 class="pantone-block-title is-worst">WORST COLORS TO AVOID</h4>' +
                    '<div class="pantone-chip-grid is-compact">' +
                        worstSwatches.map(function (c, i) { return renderChip(c, i, true); }).join("") +
                    "</div>" +
                "</div>" +
            "</section>"
        );
    }

    function initPantonePalette(container) {
        if (!container) return;
        container.addEventListener("click", function (e) {
            const target = e.target && e.target.closest ? e.target.closest("[data-copy-hex]") : null;
            if (!target || !container.contains(target)) return;
            copyHexColor(target.dataset.copyHex, target);
        });
    }

    // ─── Feature 5: 29CM / Olive Young Lookbook Shop ───
    function getWishlist() {
        try {
            if (!global.localStorage || typeof global.localStorage.getItem !== "function") return [];
            const raw = global.localStorage.getItem(WISHLIST_STORAGE_KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed.map(String) : [];
        } catch (_) {
            return [];
        }
    }

    function saveWishlist(list) {
        try {
            if (!global.localStorage || typeof global.localStorage.setItem !== "function") return;
            global.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(list));
        } catch (_) {
            // ignore storage quota / private mode errors
        }
    }

    function toggleWishlist(itemId, legacyPrefix) {
        const id = String(itemId || "").trim();
        if (!id) return { wishlisted: false, list: getWishlist() };
        const current = getWishlist();
        const idx = current.indexOf(id);
        const legacyIdx = legacyPrefix
            ? current.findIndex(function (entry) {
                  return entry === legacyPrefix || entry.indexOf(legacyPrefix + "::") === 0;
              })
            : -1;
        let wishlisted = false;
        if (idx >= 0 || legacyIdx >= 0) {
            const filtered = current.filter(function (entry) {
                if (entry === id) return false;
                if (legacyPrefix && (entry === legacyPrefix || entry.indexOf(legacyPrefix + "::") === 0)) {
                    return false;
                }
                return true;
            });
            saveWishlist(filtered);
            return { wishlisted: false, list: filtered };
        } else {
            current.push(id);
            wishlisted = true;
        }
        saveWishlist(current);
        return { wishlisted: wishlisted, list: current };
    }

    function getPriceBucket(price) {
        const n = Number(price) || 0;
        if (n < 20000) return "under20k";
        if (n <= 50000) return "20k_50k";
        return "over50k";
    }

    function buildLegacyLookbookPrefix(item, type, catKey) {
        const base = [type, catKey, item.brand || "", item.name || ""].join("::");
        return base.toLowerCase().replace(/\s+/g, "_");
    }

    function buildLookbookItemId(item, type, catKey) {
        if (item && typeof item === "object" && item.id && String(item.id).trim()) {
            return String(item.id).trim();
        }
        return buildLegacyLookbookPrefix(item || {}, type, catKey);
    }

    function isWishlistMatch(wishlist, itemId, legacyPrefix) {
        if (!Array.isArray(wishlist) || !wishlist.length) return false;
        if (wishlist.indexOf(itemId) >= 0) return true;
        if (!legacyPrefix) return false;
        return wishlist.some(function (entry) {
            return entry === legacyPrefix || entry.indexOf(legacyPrefix + "::") === 0;
        });
    }

    function flattenLookbookProducts(productsData) {
        const payload = productsData || {};
        const items = [];
        const groups = [
            { type: "beauty", cats: ["lip", "eye", "cheek", "base"], source: payload.beauty || {} },
            { type: "fashion", cats: ["top", "bottom", "outer"], source: payload.fashion || {} },
        ];
        groups.forEach(function (grp) {
            grp.cats.forEach(function (catKey) {
                const list = Array.isArray(grp.source[catKey]) ? grp.source[catKey] : [];
                list.forEach(function (item) {
                    if (!item || typeof item !== "object") return;
                    const legacyPrefix = buildLegacyLookbookPrefix(item, grp.type, catKey);
                    items.push({
                        id: buildLookbookItemId(item, grp.type, catKey),
                        legacy_prefix: legacyPrefix,
                        type: grp.type,
                        category: catKey,
                        brand: String(item.brand || "").trim(),
                        name: String(item.name || "").trim(),
                        price: Number(item.price) || 0,
                        reason: String(item.reason || "").trim(),
                        color_hex: item.color_hex ? sanitizeHex(item.color_hex, "#B8965A") : "",
                        image_url: String(item.image_url || "").trim(),
                        buy_url: String(item.buy_url || "").trim(),
                        is_trending: Boolean(item.is_trending),
                        ctr_score: Number(item.ctr_score) || 0,
                    });
                });
            });
        });
        return items;
    }

    function getBrandMonogram(brand) {
        const cleaned = String(brand || "").trim();
        if (!cleaned) return "AI";
        const ascii = cleaned.replace(/[^A-Za-z0-9]/g, "");
        if (ascii.length >= 2 && /^[A-Za-z0-9\s&.-]+$/.test(cleaned)) {
            return ascii.slice(0, 2).toUpperCase();
        }
        return cleaned.replace(/\s+/g, "").slice(0, 2);
    }

    function renderLookbookShop(productsData, r, helpers) {
        const data = r || {};
        const meta = resolveSeasonMeta(data);
        const h = helpers || {};
        const appendUtmFn = typeof h.appendUtm === "function" ? h.appendUtm : defaultAppendUtm;
        const items = flattenLookbookProducts(productsData);
        const wishlist = getWishlist();

        const catChips = LOOKBOOK_CATEGORIES.map(function (c, idx) {
            return (
                '<button type="button" class="lookbook-chip' + (idx === 0 ? " is-active" : "") + '"' +
                ' data-filter-category="' + escapeHtml(c.key) + '"' +
                ' aria-pressed="' + (idx === 0 ? "true" : "false") + '">' +
                escapeHtml(c.label) +
                "</button>"
            );
        }).join("");

        const priceChips = LOOKBOOK_PRICE_RANGES.map(function (p, idx) {
            return (
                '<button type="button" class="lookbook-price-chip' + (idx === 0 ? " is-active" : "") + '"' +
                ' data-filter-price="' + escapeHtml(p.key) + '"' +
                ' aria-pressed="' + (idx === 0 ? "true" : "false") + '">' +
                escapeHtml(p.label) +
                "</button>"
            );
        }).join("");

        const cardsHtml = items
            .map(function (item) {
                const isFashion = item.type === "fashion";
                const retailer = isFashion ? "MUSINSA" : "OLIVE YOUNG";
                const ctaLabel = isFashion ? "무신사 보기 ↗" : "올리브영 보기 ↗";
                const safeImg = isSafeHttpUrl(item.image_url) ? item.image_url : "";
                const safeBuy = isSafeHttpUrl(item.buy_url) ? appendUtmFn(item.buy_url, data.season_type || "") : "";
                const accentHex = item.color_hex || meta.accent;
                const isLiked = isWishlistMatch(wishlist, item.id, item.legacy_prefix);
                const priceBucket = getPriceBucket(item.price);

                const placeholderHtml =
                    '<div class="lookbook-placeholder' + (safeImg ? " hidden" : "") + '" style="--card-aura:' + escapeHtml(accentHex) + ';">' +
                        '<span class="lookbook-placeholder-swatch" style="background:' + escapeHtml(accentHex) + ';"></span>' +
                        '<span class="lookbook-placeholder-monogram">' + escapeHtml(getBrandMonogram(item.brand)) + "</span>" +
                    "</div>";

                const mediaHtml = safeImg
                    ? '<img src="' + escapeHtml(safeImg) + '" class="lookbook-photo" referrerpolicy="no-referrer" loading="lazy" alt="' + escapeHtml(item.name) + '" onerror="this.hidden=true;this.nextElementSibling.classList.remove(\'hidden\');">' + placeholderHtml
                    : placeholderHtml;

                const buyLinkHtml = safeBuy
                    ? '<a href="' + escapeHtml(safeBuy) + '" target="_blank" rel="noopener noreferrer" class="lookbook-buy-link ' + (isFashion ? "is-fashion" : "is-beauty") + '"' +
                      ' data-brand="' + escapeHtml(item.brand) + '"' +
                      ' data-name="' + escapeHtml(item.name) + '"' +
                      ' data-category="' + escapeHtml(item.category) + '"' +
                      ' data-price="' + escapeHtml(String(item.price)) + '">' +
                      escapeHtml(ctaLabel) +
                      "</a>"
                    : "";

                return (
                    '<article class="lookbook-card"' +
                    ' data-item-id="' + escapeHtml(item.id) + '"' +
                    ' data-category="' + escapeHtml(item.category) + '"' +
                    ' data-price="' + escapeHtml(String(item.price)) + '"' +
                    ' data-price-bucket="' + escapeHtml(priceBucket) + '"' +
                    ' data-wishlisted="' + (isLiked ? "true" : "false") + '">' +
                        '<div class="lookbook-media">' +
                            '<span class="lookbook-retailer-badge ' + (isFashion ? "is-fashion" : "is-beauty") + '">' + escapeHtml(retailer) + "</span>" +
                            (item.is_trending ? '<span class="lookbook-trending-badge">🔥 인기</span>' : "") +
                            '<button type="button" class="lookbook-heart-btn' + (isLiked ? " is-liked" : "") + '"' +
                            ' data-wishlist-toggle="' + escapeHtml(item.id) + '"' +
                            ' data-wishlist-legacy="' + escapeHtml(item.legacy_prefix || "") + '"' +
                            ' aria-pressed="' + (isLiked ? "true" : "false") + '"' +
                            ' aria-label="' + escapeHtml(item.name + " 찜하기") + '">' +
                                (isLiked ? "♥" : "♡") +
                            "</button>" +
                            mediaHtml +
                        "</div>" +
                        '<div class="lookbook-body">' +
                            '<div class="lookbook-brand">' + escapeHtml(item.brand) + "</div>" +
                            '<h4 class="lookbook-name">' +
                                (item.color_hex ? '<span class="lookbook-color-dot" style="background:' + escapeHtml(item.color_hex) + ';"></span>' : "") +
                                escapeHtml(item.name) +
                            "</h4>" +
                            '<div class="lookbook-price">' + escapeHtml(formatKrw(item.price)) + "</div>" +
                            (item.reason ? '<p class="lookbook-reason">' + escapeHtml(item.reason) + "</p>" : "") +
                            buyLinkHtml +
                        "</div>" +
                    "</article>"
                );
            })
            .join("");

        return (
            '<section class="lookbook-shop card">' +
                '<div class="lookbook-header">' +
                    '<span class="editorial-eyebrow">CURATED EDITORIAL SHOP · 29CM &amp; OLIVE YOUNG</span>' +
                    '<h3 class="section-title">' + escapeHtml(meta.emoji) + " " + escapeHtml(data.season_detail || meta.ko) + " 맞춤 룩북 숍</h3>" +
                    '<p class="section-sub">뷰티와 패션을 한 곳에서 카테고리·가격대별로 골라보고 마음에 드는 아이템을 찜해두세요.</p>' +
                "</div>" +

                '<div class="lookbook-filters">' +
                    '<div class="lookbook-filter-row" role="group" aria-label="카테고리 필터">' +
                        catChips +
                    "</div>" +
                    '<div class="lookbook-filter-subrow">' +
                        '<div class="lookbook-price-group" role="group" aria-label="가격대 필터">' +
                            priceChips +
                        "</div>" +
                        '<button type="button" class="lookbook-wishlist-filter" data-filter-wishlist aria-pressed="false">' +
                            '❤️ 찜한 상품만 <span class="lookbook-wishlist-count" data-wishlist-count>' + escapeHtml(String(wishlist.length)) + "</span>" +
                        "</button>" +
                    "</div>" +
                "</div>" +

                '<div class="lookbook-grid">' +
                    cardsHtml +
                "</div>" +
                '<div class="lookbook-empty' + (items.length ? " hidden" : "") + '" data-lookbook-empty>' +
                    "조건에 맞는 상품이 없어요. 필터를 변경해보세요." +
                "</div>" +
            "</section>"
        );
    }

    function initLookbookFilters(container, helpers) {
        if (!container) return;
        const root = container.querySelector(".lookbook-shop") || container;
        const h = helpers || {};
        const state = {
            category: "all",
            price: "all",
            wishlistOnly: false,
        };

        const catBtns = Array.prototype.slice.call(root.querySelectorAll("[data-filter-category]"));
        const priceBtns = Array.prototype.slice.call(root.querySelectorAll("[data-filter-price]"));
        const wishFilterBtn = root.querySelector("[data-filter-wishlist]");
        const wishCountEl = root.querySelector("[data-wishlist-count]");
        const cards = Array.prototype.slice.call(root.querySelectorAll(".lookbook-card"));
        const emptyEl = root.querySelector("[data-lookbook-empty]");

        function syncCount() {
            if (!wishCountEl) return;
            const likedCount = cards.filter(function (c) { return c.dataset.wishlisted === "true"; }).length;
            wishCountEl.textContent = String(likedCount);
        }

        function applyFilters() {
            let visibleCount = 0;
            cards.forEach(function (card) {
                const matchCat = state.category === "all" || card.dataset.category === state.category;
                const matchPrice = state.price === "all" || card.dataset.priceBucket === state.price;
                const matchWish = !state.wishlistOnly || card.dataset.wishlisted === "true";
                const show = matchCat && matchPrice && matchWish;
                card.classList.toggle("hidden", !show);
                if (show) visibleCount += 1;
            });
            if (emptyEl) {
                emptyEl.classList.toggle("hidden", visibleCount > 0);
            }
        }

        catBtns.forEach(function (btn) {
            btn.addEventListener("click", function () {
                state.category = btn.dataset.filterCategory || "all";
                catBtns.forEach(function (b) {
                    const active = b === btn;
                    b.classList.toggle("is-active", active);
                    b.setAttribute("aria-pressed", active ? "true" : "false");
                });
                applyFilters();
            });
        });

        priceBtns.forEach(function (btn) {
            btn.addEventListener("click", function () {
                state.price = btn.dataset.filterPrice || "all";
                priceBtns.forEach(function (b) {
                    const active = b === btn;
                    b.classList.toggle("is-active", active);
                    b.setAttribute("aria-pressed", active ? "true" : "false");
                });
                applyFilters();
            });
        });

        if (wishFilterBtn) {
            wishFilterBtn.addEventListener("click", function () {
                state.wishlistOnly = !state.wishlistOnly;
                wishFilterBtn.classList.toggle("is-active", state.wishlistOnly);
                wishFilterBtn.setAttribute("aria-pressed", state.wishlistOnly ? "true" : "false");
                applyFilters();
            });
        }

        root.addEventListener("click", function (e) {
            const heartBtn = e.target && e.target.closest ? e.target.closest("[data-wishlist-toggle]") : null;
            if (heartBtn && root.contains(heartBtn)) {
                const itemId = heartBtn.dataset.wishlistToggle;
                const legacyPrefix = heartBtn.dataset.wishlistLegacy || "";
                const res = toggleWishlist(itemId, legacyPrefix);
                const card = heartBtn.closest(".lookbook-card");
                if (card) card.dataset.wishlisted = res.wishlisted ? "true" : "false";
                heartBtn.classList.toggle("is-liked", res.wishlisted);
                heartBtn.setAttribute("aria-pressed", res.wishlisted ? "true" : "false");
                heartBtn.textContent = res.wishlisted ? "♥" : "♡";
                syncCount();
                applyFilters();
                return;
            }

            const buyLink = e.target && e.target.closest ? e.target.closest(".lookbook-buy-link") : null;
            if (buyLink && root.contains(buyLink)) {
                const tracker = typeof h.trackClick === "function"
                    ? h.trackClick
                    : (typeof global.trackClick === "function" ? global.trackClick : null);
                if (tracker) {
                    tracker(
                        buyLink.dataset.brand || "",
                        buyLink.dataset.name || "",
                        buyLink.dataset.category || "",
                        Number(buyLink.dataset.price) || 0
                    );
                }
            }
        });

        syncCount();
        applyFilters();
    }

    // ─── Feature 6: 3 Instagram Story 9:16 Share Card Templates ───
    function renderStoryTemplateSvg(templateId, r, photoDataUrl, seasonMeta) {
        const data = r || {};
        const meta = resolveSeasonMeta(data, seasonMeta);
        const best = extractBestSwatches(data, meta).slice(0, 4);
        const seasonTitle = String(data.season_detail || meta.ko);
        const conf = Math.max(0, Math.min(100, Math.round((Number(data.confidence) || 0.88) * 100)));
        const rates = data.season_rates || {};
        const matchPct = Math.max(0, Math.min(100, Math.round(Number(rates[data.season_type]) || conf)));
        const conclusion = String(data.one_line_conclusion || meta.vibe).slice(0, 38);
        const safePhoto = isSafeImageSrc(photoDataUrl) ? photoDataUrl : "";
        const primaryHex = best[0] ? best[0].hex : meta.accent;

        if (templateId === "pantone") {
            const chips = best
                .map(function (c, i) {
                    const x = 32 + i * 76;
                    return (
                        '<rect x="' + x + '" y="468" width="64" height="58" rx="6" fill="' + escapeHtml(c.hex) + '" stroke="#E6E0D8"/>' +
                        '<text x="' + (x + 32) + '" y="542" text-anchor="middle" font-size="9" font-weight="600" fill="#1C1917">' + escapeHtml(c.hex) + "</text>" +
                        '<text x="' + (x + 32) + '" y="556" text-anchor="middle" font-size="8" fill="#6B6560">' + escapeHtml(c.color.slice(0, 6)) + "</text>"
                    );
                })
                .join("");

            return (
                '<svg class="story-preview-svg" viewBox="0 0 360 640" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="팬톤 컬러칩형 9:16 미리보기">' +
                    '<rect width="360" height="640" fill="#FAF8F5"/>' +
                    '<rect x="24" y="28" width="312" height="584" rx="14" fill="#FFFFFF" stroke="#E6E0D8"/>' +
                    '<rect x="36" y="40" width="288" height="292" rx="10" fill="' + escapeHtml(primaryHex) + '"/>' +
                    (safePhoto
                        ? '<defs><clipPath id="pantone-photo-clip"><circle cx="180" cy="186" r="78"/></clipPath></defs>' +
                          '<circle cx="180" cy="186" r="82" fill="rgba(255,255,255,0.88)"/>' +
                          '<image href="' + escapeHtml(safePhoto) + '" x="102" y="108" width="156" height="156" preserveAspectRatio="xMidYMid slice" clip-path="url(#pantone-photo-clip)"/>'
                        : '<text x="180" y="198" text-anchor="middle" font-size="56">' + escapeHtml(meta.emoji) + "</text>") +
                    '<text x="38" y="370" font-size="22" font-weight="700" letter-spacing="1.5" fill="#1C1917">PANTONE</text>' +
                    '<text x="322" y="370" text-anchor="end" font-size="11" font-weight="600" fill="' + escapeHtml(meta.accent) + '">MATCH ' + escapeHtml(String(matchPct)) + "%</text>" +
                    '<text x="38" y="402" font-size="21" font-weight="700" fill="#1C1917">' + escapeHtml(seasonTitle) + "</text>" +
                    '<text x="38" y="424" font-size="11" fill="#6B6560">' + escapeHtml(meta.en + " · " + primaryHex) + "</text>" +
                    '<text x="38" y="446" font-size="10.5" fill="#6B6560">' + escapeHtml(conclusion) + "</text>" +
                    chips +
                    '<text x="180" y="594" text-anchor="middle" font-size="9" letter-spacing="2" fill="#9C948C">BEAUTY AI ANALYZE</text>' +
                "</svg>"
            );
        }

        if (templateId === "receipt") {
            const rows = best
                .map(function (c, i) {
                    const y = 304 + i * 34;
                    return (
                        '<rect x="46" y="' + (y - 12) + '" width="14" height="14" rx="3" fill="' + escapeHtml(c.hex) + '" stroke="#D4CBC0"/>' +
                        '<text x="68" y="' + y + '" font-size="11" fill="#1C1917">' + escapeHtml(c.color) + "</text>" +
                        '<text x="314" y="' + y + '" text-anchor="end" font-size="10.5" font-family="monospace" fill="#6B6560">' + escapeHtml(c.hex) + "</text>"
                    );
                })
                .join("");

            const bars = [2, 4, 1, 3, 2, 5, 1, 2, 4, 2, 1, 3, 4, 1, 2, 3, 1, 4, 2, 2, 5, 1, 3, 2];
            let bx = 76;
            const barcodeSvg = bars
                .map(function (w, i) {
                    const rect = '<rect x="' + bx + '" y="510" width="' + (w * 2) + '" height="42" fill="#1C1917"/>';
                    bx += w * 2 + (i % 2 === 0 ? 4 : 3);
                    return rect;
                })
                .join("");

            return (
                '<svg class="story-preview-svg" viewBox="0 0 360 640" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="미니멀 영수증형 9:16 미리보기">' +
                    '<rect width="360" height="640" fill="#EAE6DF"/>' +
                    '<rect x="28" y="34" width="304" height="572" rx="8" fill="#FFFDF9" stroke="#D8D1C7"/>' +
                    '<text x="180" y="76" text-anchor="middle" font-size="11" font-family="monospace" letter-spacing="3" fill="#6B6560">COLOR RECEIPT #2026</text>' +
                    '<text x="180" y="108" text-anchor="middle" font-size="20" font-weight="700" fill="#1C1917">BEAUTY AI ANALYZE</text>' +
                    '<line x1="46" y1="126" x2="314" y2="126" stroke="#D4CBC0" stroke-dasharray="4 4"/>' +
                    '<text x="46" y="154" font-size="10" font-family="monospace" fill="#6B6560">DIAGNOSIS</text>' +
                    '<text x="314" y="154" text-anchor="end" font-size="12" font-weight="700" fill="#1C1917">' + escapeHtml(seasonTitle) + "</text>" +
                    '<text x="46" y="180" font-size="10" font-family="monospace" fill="#6B6560">SEASON CODE</text>' +
                    '<text x="314" y="180" text-anchor="end" font-size="11" font-family="monospace" fill="#1C1917">' + escapeHtml(meta.en.toUpperCase()) + "</text>" +
                    '<text x="46" y="206" font-size="10" font-family="monospace" fill="#6B6560">MATCH RATE</text>' +
                    '<text x="314" y="206" text-anchor="end" font-size="12" font-weight="700" fill="' + escapeHtml(meta.accent) + '">' + escapeHtml(String(matchPct)) + "%</text>" +
                    '<text x="46" y="232" font-size="10" font-family="monospace" fill="#6B6560">CONFIDENCE</text>' +
                    '<text x="314" y="232" text-anchor="end" font-size="11" font-family="monospace" fill="#1C1917">' + escapeHtml(String(conf)) + "%</text>" +
                    '<line x1="46" y1="252" x2="314" y2="252" stroke="#D4CBC0" stroke-dasharray="4 4"/>' +
                    '<text x="46" y="276" font-size="10" font-family="monospace" fill="#6B6560">BEST SIGNATURE PALETTE</text>' +
                    rows +
                    '<line x1="46" y1="446" x2="314" y2="446" stroke="#D4CBC0" stroke-dasharray="4 4"/>' +
                    '<text x="180" y="476" text-anchor="middle" font-size="10.5" fill="#1C1917">' + escapeHtml(conclusion) + "</text>" +
                    barcodeSvg +
                    '<text x="180" y="574" text-anchor="middle" font-size="9" font-family="monospace" letter-spacing="2" fill="#9C948C">THANK YOU · BEAUTY-AI</text>' +
                "</svg>"
            );
        }

        // Default: editorial (매거진 화보형)
        const swatchCircles = best
            .map(function (c, i) {
                const cx = 114 + i * 44;
                return (
                    '<circle cx="' + cx + '" cy="516" r="14" fill="' + escapeHtml(c.hex) + '" stroke="#FFFFFF" stroke-width="2"/>'
                );
            })
            .join("");

        return (
            '<svg class="story-preview-svg" viewBox="0 0 360 640" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="매거진 화보형 9:16 미리보기">' +
                '<rect width="360" height="640" fill="' + escapeHtml(meta.softBg) + '"/>' +
                '<rect x="18" y="18" width="324" height="604" rx="18" fill="none" stroke="' + escapeHtml(meta.accent) + '" stroke-opacity="0.35"/>' +
                '<text x="180" y="64" text-anchor="middle" font-size="10" letter-spacing="3.5" fill="#9C948C">BEAUTY AI EDITORIAL</text>' +
                '<text x="180" y="96" text-anchor="middle" font-size="22" font-family="Georgia, serif" fill="#1C1917">' + escapeHtml(meta.en) + "</text>" +
                '<path d="M 88 210 A 92 92 0 0 1 272 210 L 272 362 L 88 362 Z" fill="#FFFFFF" stroke="' + escapeHtml(meta.accent) + '" stroke-width="3"/>' +
                (safePhoto
                    ? '<defs><clipPath id="editorial-arch-clip"><path d="M 94 210 A 86 86 0 0 1 266 210 L 266 356 L 94 356 Z"/></clipPath></defs>' +
                      '<image href="' + escapeHtml(safePhoto) + '" x="94" y="124" width="172" height="232" preserveAspectRatio="xMidYMid slice" clip-path="url(#editorial-arch-clip)"/>'
                    : '<text x="180" y="264" text-anchor="middle" font-size="60">' + escapeHtml(meta.emoji) + "</text>") +
                '<text x="180" y="408" text-anchor="middle" font-size="24" font-weight="700" fill="#1C1917">' + escapeHtml(seasonTitle) + "</text>" +
                '<text x="180" y="434" text-anchor="middle" font-size="11.5" font-weight="600" fill="' + escapeHtml(meta.accent) + '">MATCH ' + escapeHtml(String(matchPct)) + "% · CONFIDENCE " + escapeHtml(String(conf)) + "%</text>" +
                '<text x="180" y="468" text-anchor="middle" font-size="11" fill="#6B6560">' + escapeHtml(conclusion) + "</text>" +
                swatchCircles +
                '<text x="180" y="590" text-anchor="middle" font-size="9" letter-spacing="2.5" fill="#9C948C">BEAUTY-AI-ANALYZE.ONRENDER.COM</text>' +
            "</svg>"
        );
    }

    function renderStoryTemplatePicker(r, photoDataUrl, seasonMeta) {
        const defaultTemplate = STORY_TEMPLATES[0].id;
        const buttonsHtml = STORY_TEMPLATES.map(function (tpl, idx) {
            return (
                '<button type="button" class="story-template-btn' + (idx === 0 ? " is-active" : "") + '"' +
                ' data-story-template="' + escapeHtml(tpl.id) + '"' +
                ' aria-pressed="' + (idx === 0 ? "true" : "false") + '">' +
                    '<span class="story-template-en">' + escapeHtml(tpl.en) + "</span>" +
                    '<strong class="story-template-name">' + escapeHtml(tpl.name) + "</strong>" +
                    '<span class="story-template-desc">' + escapeHtml(tpl.description) + "</span>" +
                "</button>"
            );
        }).join("");

        return (
            '<section class="story-picker card" data-active-template="' + escapeHtml(defaultTemplate) + '">' +
                '<div class="story-picker-header">' +
                    '<span class="editorial-eyebrow">INSTAGRAM STORY 9:16 SHARE STUDIO</span>' +
                    '<h3 class="section-title">인스타 스토리 9:16 공유 카드</h3>' +
                    '<p class="section-sub">3가지 에디토리얼 템플릿 중 원하는 스타일을 선택해 1080×1920 고화질 PNG로 저장하세요.</p>' +
                "</div>" +
                '<div class="story-picker-layout">' +
                    '<div class="story-preview-wrap">' +
                        '<div class="story-preview-stage" data-story-preview>' +
                            renderStoryTemplateSvg(defaultTemplate, r, photoDataUrl, seasonMeta) +
                        "</div>" +
                    "</div>" +
                    '<div class="story-controls">' +
                        '<div class="story-template-list" role="radiogroup" aria-label="스토리 카드 템플릿 선택">' +
                            buttonsHtml +
                        "</div>" +
                        '<div class="story-actions">' +
                            '<button type="button" class="btn-primary story-download-btn" data-story-download>1080×1920 PNG 저장하기</button>' +
                        "</div>" +
                    "</div>" +
                "</div>" +
            "</section>"
        );
    }

    function loadCanvasImage(src) {
        if (!isSafeImageSrc(src) || typeof global.Image !== "function") {
            return Promise.resolve(null);
        }
        return new Promise(function (resolve) {
            const img = new global.Image();
            img.crossOrigin = "anonymous";
            img.onload = function () { resolve(img); };
            img.onerror = function () { resolve(null); };
            img.src = src;
        });
    }

    function drawRoundedRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    function drawCoverImage(ctx, img, x, y, w, h) {
        if (!img || !img.width || !img.height) return;
        const scale = Math.max(w / img.width, h / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        const dx = x + (w - dw) / 2;
        const dy = y + (h - dh) / 2;
        ctx.drawImage(img, dx, dy, dw, dh);
    }

    async function renderStoryCanvas(templateId, r, photoDataUrl, seasonMeta) {
        if (!global.document || typeof global.document.createElement !== "function") {
            throw new Error("Canvas is not available in this environment");
        }
        const W = 1080;
        const H = 1920;
        const canvas = global.document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("2D canvas context unavailable");

        const data = r || {};
        const meta = resolveSeasonMeta(data, seasonMeta);
        const best = extractBestSwatches(data, meta).slice(0, 4);
        const seasonTitle = String(data.season_detail || meta.ko);
        const conf = Math.max(0, Math.min(100, Math.round((Number(data.confidence) || 0.88) * 100)));
        const rates = data.season_rates || {};
        const matchPct = Math.max(0, Math.min(100, Math.round(Number(rates[data.season_type]) || conf)));
        const conclusion = String(data.one_line_conclusion || meta.vibe).slice(0, 44);
        const primaryHex = best[0] ? best[0].hex : meta.accent;
        const img = await loadCanvasImage(photoDataUrl);

        const serifFont = "'Noto Serif KR', Georgia, serif";
        const sansFont = "'Pretendard', -apple-system, BlinkMacSystemFont, sans-serif";

        if (templateId === "pantone") {
            ctx.fillStyle = "#FAF8F5";
            ctx.fillRect(0, 0, W, H);

            drawRoundedRect(ctx, 72, 84, 936, 1752, 42);
            ctx.fillStyle = "#FFFFFF";
            ctx.fill();
            ctx.strokeStyle = "#E6E0D8";
            ctx.lineWidth = 3;
            ctx.stroke();

            drawRoundedRect(ctx, 108, 120, 864, 876, 30);
            ctx.fillStyle = primaryHex;
            ctx.fill();

            if (img) {
                ctx.save();
                ctx.beginPath();
                ctx.arc(540, 558, 246, 0, Math.PI * 2);
                ctx.fillStyle = "rgba(255,255,255,0.9)";
                ctx.fill();
                ctx.beginPath();
                ctx.arc(540, 558, 232, 0, Math.PI * 2);
                ctx.clip();
                drawCoverImage(ctx, img, 308, 326, 464, 464);
                ctx.restore();
            } else {
                ctx.fillStyle = "#FFFFFF";
                ctx.font = "160px " + sansFont;
                ctx.textAlign = "center";
                ctx.fillText(meta.emoji, 540, 610);
            }

            ctx.textAlign = "left";
            ctx.fillStyle = "#1C1917";
            ctx.font = "700 64px " + sansFont;
            ctx.fillText("PANTONE", 116, 1106);

            ctx.textAlign = "right";
            ctx.fillStyle = meta.accent;
            ctx.font = "700 34px " + sansFont;
            ctx.fillText("MATCH " + matchPct + "%", 964, 1106);

            ctx.textAlign = "left";
            ctx.fillStyle = "#1C1917";
            ctx.font = "700 62px " + serifFont;
            ctx.fillText(seasonTitle, 116, 1204);

            ctx.fillStyle = "#6B6560";
            ctx.font = "500 34px " + sansFont;
            ctx.fillText(meta.en + " · " + primaryHex, 116, 1268);
            ctx.fillText(conclusion, 116, 1332);

            best.forEach(function (c, i) {
                const x = 116 + i * 220;
                drawRoundedRect(ctx, x, 1410, 192, 174, 18);
                ctx.fillStyle = c.hex;
                ctx.fill();
                ctx.strokeStyle = "#E6E0D8";
                ctx.lineWidth = 2;
                ctx.stroke();

                ctx.textAlign = "center";
                ctx.fillStyle = "#1C1917";
                ctx.font = "700 26px " + sansFont;
                ctx.fillText(c.hex, x + 96, 1626);
                ctx.fillStyle = "#6B6560";
                ctx.font = "500 24px " + sansFont;
                ctx.fillText(c.color.slice(0, 8), x + 96, 1666);
            });

            ctx.textAlign = "center";
            ctx.fillStyle = "#9C948C";
            ctx.font = "600 26px " + sansFont;
            ctx.fillText("BEAUTY AI ANALYZE", 540, 1778);
            return canvas;
        }

        if (templateId === "receipt") {
            ctx.fillStyle = "#EAE6DF";
            ctx.fillRect(0, 0, W, H);

            drawRoundedRect(ctx, 84, 102, 912, 1716, 24);
            ctx.fillStyle = "#FFFDF9";
            ctx.fill();
            ctx.strokeStyle = "#D8D1C7";
            ctx.lineWidth = 3;
            ctx.stroke();

            ctx.textAlign = "center";
            ctx.fillStyle = "#6B6560";
            ctx.font = "600 32px monospace";
            ctx.fillText("COLOR RECEIPT #2026", 540, 224);

            ctx.fillStyle = "#1C1917";
            ctx.font = "700 58px " + sansFont;
            ctx.fillText("BEAUTY AI ANALYZE", 540, 318);

            const drawDash = function (y) {
                ctx.save();
                ctx.setLineDash([12, 12]);
                ctx.strokeStyle = "#D4CBC0";
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.moveTo(138, y);
                ctx.lineTo(942, y);
                ctx.stroke();
                ctx.restore();
            };

            drawDash(376);
            const metaRows = [
                ["DIAGNOSIS", seasonTitle, "#1C1917"],
                ["SEASON CODE", meta.en.toUpperCase(), "#1C1917"],
                ["MATCH RATE", matchPct + "%", meta.accent],
                ["CONFIDENCE", conf + "%", "#1C1917"],
            ];
            metaRows.forEach(function (row, idx) {
                const y = 462 + idx * 78;
                ctx.textAlign = "left";
                ctx.fillStyle = "#6B6560";
                ctx.font = "600 30px monospace";
                ctx.fillText(row[0], 138, y);
                ctx.textAlign = "right";
                ctx.fillStyle = row[2];
                ctx.font = "700 34px " + sansFont;
                ctx.fillText(row[1], 942, y);
            });

            drawDash(756);
            ctx.textAlign = "left";
            ctx.fillStyle = "#6B6560";
            ctx.font = "600 30px monospace";
            ctx.fillText("BEST SIGNATURE PALETTE", 138, 828);

            best.forEach(function (c, i) {
                const y = 916 + i * 102;
                drawRoundedRect(ctx, 138, y - 36, 44, 44, 10);
                ctx.fillStyle = c.hex;
                ctx.fill();
                ctx.strokeStyle = "#D4CBC0";
                ctx.lineWidth = 2;
                ctx.stroke();

                ctx.textAlign = "left";
                ctx.fillStyle = "#1C1917";
                ctx.font = "600 34px " + sansFont;
                ctx.fillText(c.color, 204, y);
                ctx.textAlign = "right";
                ctx.fillStyle = "#6B6560";
                ctx.font = "600 32px monospace";
                ctx.fillText(c.hex, 942, y);
            });

            drawDash(1340);
            ctx.textAlign = "center";
            ctx.fillStyle = "#1C1917";
            ctx.font = "500 32px " + sansFont;
            ctx.fillText(conclusion, 540, 1430);

            const bars = [2, 4, 1, 3, 2, 5, 1, 2, 4, 2, 1, 3, 4, 1, 2, 3, 1, 4, 2, 2, 5, 1, 3, 2];
            let bx = 228;
            ctx.fillStyle = "#1C1917";
            bars.forEach(function (w, i) {
                ctx.fillRect(bx, 1528, w * 6, 128);
                bx += w * 6 + (i % 2 === 0 ? 12 : 9);
            });

            ctx.fillStyle = "#9C948C";
            ctx.font = "600 26px monospace";
            ctx.fillText("THANK YOU · BEAUTY-AI", 540, 1726);
            return canvas;
        }

        // Default: editorial (매거진 화보형)
        ctx.fillStyle = meta.softBg;
        ctx.fillRect(0, 0, W, H);

        drawRoundedRect(ctx, 54, 54, 972, 1812, 54);
        ctx.strokeStyle = meta.accent;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.globalAlpha = 1;

        ctx.textAlign = "center";
        ctx.fillStyle = "#9C948C";
        ctx.font = "600 30px " + sansFont;
        ctx.fillText("BEAUTY AI EDITORIAL", 540, 192);

        ctx.fillStyle = "#1C1917";
        ctx.font = "500 66px " + serifFont;
        ctx.fillText(meta.en, 540, 290);

        // Arch frame
        ctx.save();
        ctx.beginPath();
        ctx.arc(540, 630, 276, Math.PI, 0, false);
        ctx.lineTo(816, 1086);
        ctx.lineTo(264, 1086);
        ctx.closePath();
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.strokeStyle = meta.accent;
        ctx.lineWidth = 9;
        ctx.stroke();

        if (img) {
            ctx.beginPath();
            ctx.arc(540, 630, 258, Math.PI, 0, false);
            ctx.lineTo(798, 1068);
            ctx.lineTo(282, 1068);
            ctx.closePath();
            ctx.clip();
            drawCoverImage(ctx, img, 282, 372, 516, 696);
        } else {
            ctx.fillStyle = meta.accent;
            ctx.font = "180px " + sansFont;
            ctx.fillText(meta.emoji, 540, 790);
        }
        ctx.restore();

        ctx.textAlign = "center";
        ctx.fillStyle = "#1C1917";
        ctx.font = "700 72px " + serifFont;
        ctx.fillText(seasonTitle, 540, 1226);

        ctx.fillStyle = meta.accent;
        ctx.font = "700 34px " + sansFont;
        ctx.fillText("MATCH " + matchPct + "%  ·  CONFIDENCE " + conf + "%", 540, 1304);

        ctx.fillStyle = "#6B6560";
        ctx.font = "500 34px " + sansFont;
        ctx.fillText(conclusion, 540, 1404);

        best.forEach(function (c, i) {
            const cx = 342 + i * 132;
            ctx.beginPath();
            ctx.arc(cx, 1548, 42, 0, Math.PI * 2);
            ctx.fillStyle = c.hex;
            ctx.fill();
            ctx.strokeStyle = "#FFFFFF";
            ctx.lineWidth = 6;
            ctx.stroke();
        });

        ctx.fillStyle = "#9C948C";
        ctx.font = "600 26px " + sansFont;
        ctx.fillText("BEAUTY-AI-ANALYZE.ONRENDER.COM", 540, 1770);
        return canvas;
    }

    async function downloadStoryTemplate(templateId, r, photoDataUrl, seasonMeta) {
        const validId = STORY_TEMPLATES.some(function (t) { return t.id === templateId; })
            ? templateId
            : "editorial";
        const canvas = await renderStoryCanvas(validId, r, photoDataUrl, seasonMeta);
        const seasonKey = String((r && r.season_type) || "result").replace(/[^a-z0-9_-]/gi, "");
        const filename = "beauty_ai_story_" + validId + "_" + seasonKey + ".png";
        const dataUrl = canvas.toDataURL("image/png");

        const link = global.document.createElement("a");
        link.download = filename;
        link.href = dataUrl;
        if (typeof link.click === "function") {
            link.click();
        }
        return {
            ok: true,
            templateId: validId,
            filename: filename,
            width: canvas.width,
            height: canvas.height,
        };
    }

    function initStoryTemplatePicker(container, r, photoDataUrl, seasonMeta) {
        if (!container) return;
        const root = container.querySelector(".story-picker") || container;
        const previewEl = root.querySelector("[data-story-preview]");
        const templateBtns = Array.prototype.slice.call(root.querySelectorAll("[data-story-template]"));
        const downloadBtn = root.querySelector("[data-story-download]");

        let activeTemplate = root.dataset.activeTemplate || STORY_TEMPLATES[0].id;

        templateBtns.forEach(function (btn) {
            btn.addEventListener("click", function () {
                activeTemplate = btn.dataset.storyTemplate || STORY_TEMPLATES[0].id;
                root.dataset.activeTemplate = activeTemplate;
                templateBtns.forEach(function (b) {
                    const active = b === btn;
                    b.classList.toggle("is-active", active);
                    b.setAttribute("aria-pressed", active ? "true" : "false");
                });
                if (previewEl) {
                    previewEl.innerHTML = renderStoryTemplateSvg(activeTemplate, r, photoDataUrl, seasonMeta);
                }
            });
        });

        if (downloadBtn) {
            downloadBtn.addEventListener("click", function () {
                const origText = downloadBtn.textContent;
                downloadBtn.disabled = true;
                downloadBtn.textContent = "스토리 카드 생성 중...";
                downloadStoryTemplate(activeTemplate, r, photoDataUrl, seasonMeta)
                    .then(function () {
                        downloadBtn.textContent = "저장 완료!";
                        if (typeof setTimeout === "function") {
                            setTimeout(function () {
                                downloadBtn.textContent = origText;
                                downloadBtn.disabled = false;
                            }, 1600);
                        } else {
                            downloadBtn.textContent = origText;
                            downloadBtn.disabled = false;
                        }
                    })
                    .catch(function () {
                        downloadBtn.textContent = origText;
                        downloadBtn.disabled = false;
                    });
            });
        }
    }

    // ─── Feature 7: Premium 10-Section Style Book PDF (₩2,900) ───
    const STYLEBOOK_PRICE_KRW = 2900;
    const STYLEBOOK_DEMO_COUPON = "BEAUTY2026";

    const STYLEBOOK_SECTIONS = [
        { num: "01", title: "시즌 드레이핑 요약", free: true },
        { num: "02", title: "시그니처 BEST 3 & WORST 팔레트", free: true },
        { num: "03", title: "캡슐 워드로브 12피스", free: false },
        { num: "04", title: "헤어 컬러 & 펌·컷 가이드", free: false },
        { num: "05", title: "아이웨어 프레임 & 렌즈 가이드", free: false },
        { num: "06", title: "메이크업 쉐이드 카드", free: false },
        { num: "07", title: "주얼리 메탈 & 패브릭 텍스처", free: false },
        { num: "08", title: "TPO 상황별 코디 포뮬러", free: false },
        { num: "09", title: "60-30-10 컬러 배색 공식", free: false },
        { num: "10", title: "올리브영·무신사 쇼핑 체크리스트", free: false },
    ];

    const STYLEBOOK_SEASON_GUIDES = {
        spring_warm: {
            capsule: [
                "크림 아이보리 코튼 셔츠", "피치 블러쉬 캐시미어 니트", "코랄 포인트 가디건",
                "라이트 카멜 트렌치코트", "웜 베이지 와이드 슬랙스", "라이트 블루 스트레이트 데님",
                "버터 크림 플리츠 스커트", "샴페인 골드 실크 블라우스", "에크루 트위드 자켓",
                "탄 레더 로퍼", "크림 캔버스 토트백", "라이트 골드 미니 이어링",
            ],
            hair: "밀크 브라운 · 허니 브라운 · 애프리콧 베이지 (명도 7~9레벨) / 가벼운 C컬·레이어드 컷",
            eyewear: "라이트 샴페인 골드 메탈테 · 클리어 피치/베이지 아세테이트 · 브라운 틴트 렌즈",
            makeup: {
                base: "21호 뉴트럴 웜 · 글로우/새틴 피니시",
                lip: "코랄 피치 · 살몬 핑크 · 맑은 탠저린 글로스",
                eye: "애프리콧 쉬머 · 피치 브라운 · 골드 펄 포인트",
                cheek: "살구 블러셔 · 라이트 코랄 크림 치크",
            },
            jewelry: "라이트 옐로우 골드 · 샴페인 골드 · 담수 진주 / 가벼운 코튼·리넨·실크·부클레",
            tpo: [
                "오피스: 피치 블러쉬 블라우스 + 웜 토프 슬랙스 + 로지 살몬 립",
                "데이트: 코랄 니트 + 버터 크림 스커트 + 진주 포인트 이어링",
                "하객룩: 샴페인 아이보리 원피스 + 라이트 카멜 자켓 + 누드 베이지 펌프스",
            ],
            ratio: "베이스 60% (웜 아이보리/크림) · 서브 30% (라이트 카멜/베이지) · 포인트 10% (코랄 피치)",
            checklist: [
                "[올리브영] 맑은 코랄·피치 계열 글로시 틴트 1종",
                "[올리브영] 살구빛 쉬머 4구 아이섀도우 팔레트",
                "[무신사] 웜 아이보리 코튼 옥스포드 셔츠",
                "[무신사] 라이트 카멜 세미와이드 슬랙스",
            ],
        },
        summer_cool: {
            capsule: [
                "소프트 화이트 포플린 셔츠", "파우더 블루 옥스포드 셔츠", "소프트 라벤더 가디건",
                "쿨 라이트 그레이 울 자켓", "슬레이트 네이비 테일러드 슬랙스", "아이스 블루 데님",
                "더스티 로즈 플레어 스커트", "실버 그레이 캐시미어 니트", "차콜 싱글 코트",
                "화이트 스니커즈 / 실버 플랫", "쿨 그레이지 레더 숄더백", "화이트 실버 드롭 이어링",
            ],
            hair: "애쉬 브라운 · 코코아 브라운 · 블루 블랙 (붉은기·노란기 최소화) / 내추럴 S컬·중단발 레이어드",
            eyewear: "실버·로즈골드 슬림 메탈테 · 클리어 그레이/라벤더 뿔테 · 그레이/로즈 틴트 렌즈",
            makeup: {
                base: "19~21호 핑크 베이스 · 세미매트/투명 광채",
                lip: "모브 로즈 · 더스티 핑크 · 라즈베리 틴트",
                eye: "소프트 모브 · 쿨 토프 · 실버 핑크 펄",
                cheek: "라벤더 핑크 · 파스텔 로즈 파우더 치크",
            },
            jewelry: "화이트 실버 · 플래티넘 · 화이트 골드 · 쿨 펄 / 시폰·실크·파인울·코튼",
            tpo: [
                "오피스: 소프트 화이트 셔츠 + 슬레이트 네이비 슬랙스 + 더스티 핑크 립",
                "데이트: 라일락 라벤더 니트 + 차콜 스커트 + 실버 진주 주얼리",
                "하객룩: 파우더 블루 원피스 + 쿨 그레이 자켓 + 실버 스트랩 힐",
            ],
            ratio: "베이스 60% (소프트 화이트/쿨 그레이) · 서브 30% (슬레이트 네이비) · 포인트 10% (라벤더/로즈)",
            checklist: [
                "[올리브영] 모브 로즈·쿨 핑크 벨벳/워터 틴트",
                "[올리브영] 라벤더 파스텔 파우더 블러셔",
                "[무신사] 파우더 블루 릴렉스 핏 셔츠",
                "[무신사] 슬레이트 네이비 투턱 슬랙스",
            ],
        },
        autumn_warm: {
            capsule: [
                "오트밀 크림 리브드 니트", "웜 카멜 테일러드 자켓", "테라코타 브릭 가디건",
                "딥 올리브 필드 자켓", "초콜릿 브라운 와이드 팬츠", "인디고 생지 데님",
                "샌드 베이지 롱 스커트", "에스프레소 터틀넥 니트", "카멜 핸드메이드 코트",
                "스웨이드 브라운 앵클부츠", "코냑 레더 토트백", "앤틱 골드 볼드 링/이어링",
            ],
            hair: "초코 브라운 · 모카 브라운 · 카퍼/마호가니 브라운 / 풍성한 굵은 웨이브·롱 레이어드",
            eyewear: "앤틱 골드·브론즈 메탈테 · 호피(토터스쉘) 아세테이트 · 브라운/그린 선글라스 렌즈",
            makeup: {
                base: "21~23호 옐로우/골든 베이지 · 벨벳 매트 피니시",
                lip: "칠리 테라코타 · 누드 브릭 · 메이플 레드",
                eye: "매트 음영 브라운 · 번트 시에나 · 브론즈 펄",
                cheek: "베이크드 누드 · 시나몬 베이지 블러셔",
            },
            jewelry: "앤틱 골드 · 브러시드 골드 · 브론즈 · 호박(앰버) / 스웨이드·트위드·코듀로이·울",
            tpo: [
                "오피스: 웜 카멜 자켓 + 초콜릿 브라운 팬츠 + 누드 브릭 립",
                "데이트: 번트 시에나 니트 + 샌드 베이지 스커트 + 앤틱 골드 이어링",
                "하객룩: 에스프레소 브라운 원피스 + 오트밀 코트 + 스웨이드 펌프스",
            ],
            ratio: "베이스 60% (오트밀/카멜) · 서브 30% (초콜릿/올리브) · 포인트 10% (테라코타/머스타드)",
            checklist: [
                "[올리브영] 브릭·칠리 테라코타 매트 립스틱",
                "[올리브영] 음영 브라운·카멜 9구 아이 팔레트",
                "[무신사] 웜 카멜 싱글 블레이저",
                "[무신사] 초콜릿 브라운 와이드 울 팬츠",
            ],
        },
        winter_cool: {
            capsule: [
                "크리스프 퓨어 화이트 셔츠", "제트 블랙 테일러드 블레이저", "미드나잇 네이비 니트",
                "크림슨 와인 포인트 가디건", "옵시디언 블랙 슬랙스", "블랙 생지 스트레이트 데님",
                "아이스 실버 새틴 스커트", "로열 블루 스트라이프 셔츠", "블랙 롱 캐시미어 코트",
                "페이턴트 블랙 로퍼/힐", "블랙 미니멀 레더 백", "미러 실버/크리스탈 이어링",
            ],
            hair: "제트 블랙 · 블루 블랙 · 다크 에스프레소 (윤기 있는 생머리) / 칼단발·슬릭 스트레이트",
            eyewear: "블랙 유광 아세테이트 · 미러 실버/건메탈 프레임 · 다크 그레이/블랙 렌즈",
            makeup: {
                base: "19~21호 쿨 아이보리/포슬린 · 매끈한 세미매트",
                lip: "체리 플럼 · 딥 버건디 · 푸시아 베리 · 트루 레드",
                eye: "쿨 그레이 · 플럼 브라운 · 크리스탈 실버 글리터",
                cheek: "쿨 핑크 · 아주 옅은 베리 틴트 치크",
            },
            jewelry: "미러 실버 · 플래티넘 · 화이트 골드 · 다이아/크리스탈 / 가죽·새틴·하이게이지 울",
            tpo: [
                "오피스: 아이스 실버 셔츠 + 미드나잇 네이비 팬츠 + 딥 버건디 립",
                "데이트: 크림슨 와인 니트 + 제트 블랙 스커트 + 크리스탈 실버 이어링",
                "하객룩: 제트 블랙 드레스 + 퓨어 화이트 칼라/백 + 미러 실버 주얼리",
            ],
            ratio: "베이스 60% (제트 블랙/퓨어 화이트) · 서브 30% (미드나잇 네이비) · 포인트 10% (트루 레드/버건디)",
            checklist: [
                "[올리브영] 체리 플럼·트루 레드 고발색 립 틴트",
                "[올리브영] 쿨 모노톤·실버 글리터 아이 팔레트",
                "[무신사] 크리스프 퓨어 화이트 포플린 셔츠",
                "[무신사] 제트 블랙 오버핏 테일러드 자켓",
            ],
        },
    };

    function renderPremiumStyleBookCard(r, seasonMeta) {
        const data = r || {};
        const meta = resolveSeasonMeta(data, seasonMeta);
        const bestTop3 = extractBestSwatches(data, meta).slice(0, 3);
        const summaryLine =
            String(data.one_line_conclusion || "").trim() || meta.vibe;
        const seasonTitle = String(data.season_detail || meta.ko);

        const top3Html = bestTop3
            .map(function (sw) {
                return (
                    '<div class="stylebook-preview-swatch">' +
                        '<span class="stylebook-preview-chip" style="background:' + escapeHtml(sw.hex) + ';"></span>' +
                        '<div class="stylebook-preview-swatch-meta">' +
                            '<strong>' + escapeHtml(sw.color) + "</strong>" +
                            '<span>' + escapeHtml(sw.hex) + "</span>" +
                        "</div>" +
                    "</div>"
                );
            })
            .join("");

        const lockedListHtml = STYLEBOOK_SECTIONS.slice(2)
            .map(function (sec) {
                return (
                    '<li class="stylebook-toc-item is-locked">' +
                        '<span class="stylebook-toc-num">' + escapeHtml(sec.num) + "</span>" +
                        '<span class="stylebook-toc-title">' + escapeHtml(sec.title) + "</span>" +
                        '<span class="stylebook-toc-lock" aria-hidden="true">LOCKED</span>' +
                    "</li>"
                );
            })
            .join("");

        return (
            '<section class="stylebook-card card" data-stylebook-card data-season="' + escapeHtml(meta.key) + '">' +
                '<div class="stylebook-card-head">' +
                    '<div>' +
                        '<span class="editorial-eyebrow">PREMIUM EDITORIAL EDITION · 10 SECTIONS</span>' +
                        '<h3 class="stylebook-card-title">프리미엄 스타일 북 PDF <span class="stylebook-price-pill">₩2,900</span></h3>' +
                        '<p class="section-sub">진단 결과를 평생 소장하는 10-섹션 맞춤 스타일 매뉴얼 · 인쇄 및 PDF 1-클릭 저장</p>' +
                    "</div>" +
                    '<div class="stylebook-price-box">' +
                        '<span class="stylebook-price-orig">₩9,900</span>' +
                        '<strong class="stylebook-price-now">₩2,900</strong>' +
                        '<span class="stylebook-price-tag">71% 런칭 특가 · 평생 소장</span>' +
                    "</div>" +
                "</div>" +

                '<div class="stylebook-preview-box">' +
                    '<div class="stylebook-preview-label">FREE PREVIEW · 무료 미리보기 (01~02 섹션)</div>' +
                    '<div class="stylebook-preview-season">' +
                        '<span class="stylebook-preview-badge" style="color:' + escapeHtml(meta.accent) + ';">' +
                            escapeHtml(meta.emoji + " " + seasonTitle) +
                        "</span>" +
                        '<p class="stylebook-preview-summary">' + escapeHtml(summaryLine) + "</p>" +
                    "</div>" +
                    '<div class="stylebook-preview-swatches">' + top3Html + "</div>" +
                "</div>" +

                '<div class="stylebook-locked-wrap">' +
                    '<div class="stylebook-locked-label">잠금 해제 시 열람 가능한 03~10 프리미엄 섹션</div>' +
                    '<ul class="stylebook-toc-grid">' + lockedListHtml + "</ul>" +
                "</div>" +

                '<div class="stylebook-card-actions">' +
                    '<button type="button" class="btn-primary stylebook-open-btn" data-stylebook-open>' +
                        "프리미엄 스타일 북 PDF 열기 (₩2,900)" +
                    "</button>" +
                    '<p class="stylebook-demo-hint">체험·리뷰용 데모 쿠폰 <code>' + escapeHtml(STYLEBOOK_DEMO_COUPON) + "</code>으로 무료 잠금 해제를 바로 테스트할 수 있어요.</p>" +
                "</div>" +
            "</section>"
        );
    }

    function renderStyleBookPrintableHtml(r, seasonMeta, unlockInfo) {
        const data = r || {};
        const meta = resolveSeasonMeta(data, seasonMeta);
        const guide = STYLEBOOK_SEASON_GUIDES[meta.key] || STYLEBOOK_SEASON_GUIDES.spring_warm;
        const bestSwatches = extractBestSwatches(data, meta).slice(0, 5);
        const worstSwatches = extractWorstSwatches(data, meta).slice(0, 4);
        const seasonTitle = String(data.season_detail || meta.ko);
        const summaryLine = String(data.one_line_conclusion || "").trim() || meta.vibe;
        const unlockMethod = unlockInfo && unlockInfo.coupon_code
            ? "쿠폰 적용 (" + unlockInfo.coupon_code + ")"
            : "결제 완료 (₩2,900)";

        const bestChips = bestSwatches
            .map(function (c) {
                return (
                    '<div class="sb-swatch-item">' +
                        '<span class="sb-swatch-color" style="background:' + escapeHtml(c.hex) + ';"></span>' +
                        '<strong>' + escapeHtml(c.color) + "</strong>" +
                        '<small>' + escapeHtml(c.hex) + "</small>" +
                    "</div>"
                );
            })
            .join("");

        const worstChips = worstSwatches
            .map(function (c) {
                return (
                    '<div class="sb-swatch-item is-worst">' +
                        '<span class="sb-swatch-color" style="background:' + escapeHtml(c.hex) + ';"></span>' +
                        '<strong>' + escapeHtml(c.color) + "</strong>" +
                        '<small>' + escapeHtml(c.hex) + "</small>" +
                    "</div>"
                );
            })
            .join("");

        const capsuleHtml = guide.capsule
            .map(function (item, idx) {
                return (
                    '<li><span class="sb-idx">' + String(idx + 1).padStart(2, "0") + "</span> " +
                    escapeHtml(item) + "</li>"
                );
            })
            .join("");

        const tpoHtml = guide.tpo
            .map(function (line) {
                return "<li>" + escapeHtml(line) + "</li>";
            })
            .join("");

        const checklistHtml = guide.checklist
            .map(function (line) {
                return '<li><span class="sb-check-box">☐</span> ' + escapeHtml(line) + "</li>";
            })
            .join("");

        return (
            '<article class="stylebook-print-sheet" data-stylebook-printable>' +
                '<header class="sb-print-cover">' +
                    '<div class="sb-print-eyebrow">BEAUTY AI ANALYZE · PERSONAL STYLE BOOK</div>' +
                    '<h2 class="sb-print-title">' + escapeHtml(seasonTitle) + " 10-섹션 스타일 북</h2>" +
                    '<p class="sb-print-sub">' + escapeHtml(meta.en) + " · " + escapeHtml(unlockMethod) + "</p>" +
                "</header>" +

                '<section class="sb-section"><h4>01. 시즌 드레이핑 요약</h4>' +
                    '<p>' + escapeHtml(summaryLine) + "</p>" +
                    '<p class="sb-muted">' + escapeHtml(String(data.undertone || meta.en)) + " · " + escapeHtml(String(data.skin_description || meta.vibe)) + "</p>" +
                "</section>" +

                '<section class="sb-section"><h4>02. 시그니처 BEST &amp; WORST 팔레트</h4>' +
                    '<div class="sb-sublabel">BEST PALETTE</div><div class="sb-swatch-grid">' + bestChips + "</div>" +
                    '<div class="sb-sublabel">WORST PALETTE</div><div class="sb-swatch-grid">' + worstChips + "</div>" +
                "</section>" +

                '<section class="sb-section"><h4>03. 캡슐 워드로브 12피스 (Capsule Wardrobe)</h4>' +
                    '<ul class="sb-capsule-grid">' + capsuleHtml + "</ul>" +
                "</section>" +

                '<section class="sb-section"><h4>04. 헤어 컬러 &amp; 펌·컷 가이드</h4>' +
                    '<p>' + escapeHtml(guide.hair) + "</p>" +
                "</section>" +

                '<section class="sb-section"><h4>05. 아이웨어(안경·선글라스) 프레임 &amp; 렌즈 가이드</h4>' +
                    '<p>' + escapeHtml(guide.eyewear) + "</p>" +
                "</section>" +

                '<section class="sb-section"><h4>06. 메이크업 쉐이드 카드</h4>' +
                    '<dl class="sb-makeup-grid">' +
                        '<div><dt>BASE</dt><dd>' + escapeHtml(guide.makeup.base) + "</dd></div>" +
                        '<div><dt>LIP</dt><dd>' + escapeHtml(guide.makeup.lip) + "</dd></div>" +
                        '<div><dt>EYE</dt><dd>' + escapeHtml(guide.makeup.eye) + "</dd></div>" +
                        '<div><dt>CHEEK</dt><dd>' + escapeHtml(guide.makeup.cheek) + "</dd></div>" +
                    "</dl>" +
                "</section>" +

                '<section class="sb-section"><h4>07. 주얼리 메탈 &amp; 패브릭 텍스처 매칭</h4>' +
                    '<p>' + escapeHtml(guide.jewelry) + "</p>" +
                "</section>" +

                '<section class="sb-section"><h4>08. 상황별 TPO 코디 포뮬러</h4>' +
                    '<ul class="sb-list">' + tpoHtml + "</ul>" +
                "</section>" +

                '<section class="sb-section"><h4>09. 60-30-10 컬러 배색 공식</h4>' +
                    '<p>' + escapeHtml(guide.ratio) + "</p>" +
                "</section>" +

                '<section class="sb-section"><h4>10. 올리브영·무신사 쇼핑 체크리스트</h4>' +
                    '<ul class="sb-checklist">' + checklistHtml + "</ul>" +
                "</section>" +
            "</article>"
        );
    }

    function renderStyleBookModalHtml(r, seasonMeta, state) {
        const data = r || {};
        const meta = resolveSeasonMeta(data, seasonMeta);
        const st = state || {};
        const unlocked = Boolean(st.unlocked);
        const couponVal = String(st.couponCode || "");
        const errorMsg = String(st.error || "");
        const bestTop3 = extractBestSwatches(data, meta).slice(0, 3);
        const seasonTitle = String(data.season_detail || meta.ko);
        const summaryLine = String(data.one_line_conclusion || "").trim() || meta.vibe;

        const bodyHtml = unlocked
            ? '<div class="stylebook-unlocked-bar">' +
                  '<span class="stylebook-unlocked-badge">UNLOCKED · 10개 전체 섹션 열람 가능</span>' +
                  '<button type="button" class="btn-primary stylebook-print-btn" data-stylebook-print-btn>1-클릭 PDF 인쇄 / 저장</button>' +
              "</div>" +
              renderStyleBookPrintableHtml(data, meta, st.unlockInfo)
            : '<div class="stylebook-paywall-body">' +
                  '<div class="stylebook-preview-box">' +
                      '<div class="stylebook-preview-label">무료 미리보기 · ' + escapeHtml(seasonTitle) + "</div>" +
                      '<p class="stylebook-preview-summary">' + escapeHtml(summaryLine) + "</p>" +
                      '<div class="stylebook-preview-swatches">' +
                          bestTop3.map(function (sw) {
                              return (
                                  '<div class="stylebook-preview-swatch">' +
                                      '<span class="stylebook-preview-chip" style="background:' + escapeHtml(sw.hex) + ';"></span>' +
                                      '<div class="stylebook-preview-swatch-meta">' +
                                          '<strong>' + escapeHtml(sw.color) + "</strong>" +
                                          '<span>' + escapeHtml(sw.hex) + "</span>" +
                                      "</div>" +
                                  "</div>"
                              );
                          }).join("") +
                      "</div>" +
                  "</div>" +

                  '<div class="stylebook-checkout-panel">' +
                      '<div class="stylebook-checkout-row">' +
                          '<span>프리미엄 10-섹션 스타일 북 PDF</span>' +
                          '<strong>₩' + STYLEBOOK_PRICE_KRW.toLocaleString("ko-KR") + "</strong>" +
                      "</div>" +
                      '<div class="stylebook-demo-bar">' +
                          '<label class="stylebook-demo-toggle">' +
                              '<input type="checkbox" data-stylebook-demo-toggle' + (couponVal === STYLEBOOK_DEMO_COUPON ? " checked" : "") + '>' +
                              '<span>체험용 데모 쿠폰 <strong>' + escapeHtml(STYLEBOOK_DEMO_COUPON) + "</strong> 자동 적용 (₩0 무료 체험)</span>" +
                          "</label>" +
                      "</div>" +
                      '<div class="stylebook-coupon-row">' +
                          '<input type="text" class="stylebook-coupon-input" data-stylebook-coupon-input placeholder="쿠폰 코드 입력 (예: ' + escapeHtml(STYLEBOOK_DEMO_COUPON) + ')" value="' + escapeHtml(couponVal) + '">' +
                          '<button type="button" class="btn-primary stylebook-unlock-btn" data-stylebook-unlock-btn>' +
                              "잠금 해제하기" +
                          "</button>" +
                      "</div>" +
                      (errorMsg ? '<p class="stylebook-error-msg" data-stylebook-error>' + escapeHtml(errorMsg) + "</p>" : '<p class="stylebook-error-msg hidden" data-stylebook-error></p>') +
                      '<p class="stylebook-payment-note">Toss Payments / PortOne ₩2,900 결제 연동 지원 · 테스트 시 위 데모 쿠폰 토글을 켜고 즉시 PDF를 확인할 수 있습니다.</p>' +
                  "</div>" +
              "</div>";

        return (
            '<div class="stylebook-modal-backdrop" data-stylebook-modal role="dialog" aria-modal="true" aria-label="프리미엄 스타일 북 PDF">' +
                '<div class="stylebook-modal-dialog">' +
                    '<div class="stylebook-modal-head">' +
                        '<div>' +
                            '<span class="editorial-eyebrow">BEAUTY AI · PREMIUM STYLE BOOK</span>' +
                            '<h3>프리미엄 스타일 북 PDF (₩2,900)</h3>' +
                        "</div>" +
                        '<button type="button" class="stylebook-modal-close" data-stylebook-close aria-label="닫기">&times;</button>' +
                    "</div>" +
                    '<div class="stylebook-modal-content">' + bodyHtml + "</div>" +
                "</div>" +
            "</div>"
        );
    }

    function initPremiumStyleBook(container, r, seasonMeta) {
        if (!container || typeof document === "undefined") return;
        const openBtn = container.querySelector("[data-stylebook-open]");
        if (!openBtn) return;

        let modalState = {
            unlocked: false,
            couponCode: "",
            error: "",
            unlockInfo: null,
        };

        function closeExistingModal() {
            const existing = document.querySelector("[data-stylebook-modal]");
            if (existing && existing.parentNode) {
                existing.parentNode.removeChild(existing);
            }
            if (document.body && document.body.classList) {
                document.body.classList.remove("stylebook-printing-open");
            }
        }

        function mountModal() {
            closeExistingModal();
            const wrap = document.createElement("div");
            wrap.innerHTML = renderStyleBookModalHtml(r, seasonMeta, modalState);
            const backdrop = wrap.firstElementChild;
            if (!backdrop || !document.body) return;
            document.body.appendChild(backdrop);
            if (modalState.unlocked && document.body.classList) {
                document.body.classList.add("stylebook-printing-open");
            }

            const closeBtn = backdrop.querySelector("[data-stylebook-close]");
            if (closeBtn) closeBtn.addEventListener("click", closeExistingModal);
            backdrop.addEventListener("click", function (e) {
                if (e.target === backdrop) closeExistingModal();
            });

            const demoToggle = backdrop.querySelector("[data-stylebook-demo-toggle]");
            const couponInput = backdrop.querySelector("[data-stylebook-coupon-input]");
            const unlockBtn = backdrop.querySelector("[data-stylebook-unlock-btn]");
            const printBtn = backdrop.querySelector("[data-stylebook-print-btn]");

            if (demoToggle && couponInput) {
                demoToggle.addEventListener("change", function () {
                    couponInput.value = demoToggle.checked ? STYLEBOOK_DEMO_COUPON : "";
                    modalState.couponCode = couponInput.value;
                    modalState.error = "";
                });
            }

            if (unlockBtn) {
                unlockBtn.addEventListener("click", function () {
                    const code = couponInput ? String(couponInput.value || "").trim().toUpperCase() : "";
                    modalState.couponCode = code;
                    if (!code) {
                        modalState.error = "데모 쿠폰(BEAUTY2026) 토글을 선택하거나 쿠폰 코드를 입력해주세요.";
                        mountModal();
                        return;
                    }
                    unlockBtn.disabled = true;
                    unlockBtn.textContent = "잠금 해제 중...";

                    const payload = {
                        season_type: (r && r.season_type) || "spring_warm",
                        coupon_code: code,
                        analysis_id: (r && (r.share_id || r.id)) || null,
                    };

                    const finishUnlock = function (resData) {
                        modalState.unlocked = true;
                        modalState.error = "";
                        modalState.unlockInfo = resData;
                        mountModal();
                    };

                    if (typeof fetch === "function") {
                        fetch("/api/billing/stylebook/unlock", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify(payload),
                        })
                            .then(function (resp) {
                                return resp.json().then(function (json) {
                                    if (!resp.ok) {
                                        throw new Error(json.detail || "잠금 해제에 실패했습니다.");
                                    }
                                    return json;
                                });
                            })
                            .then(finishUnlock)
                            .catch(function (err) {
                                modalState.error = (err && err.message) || "잠금 해제 중 오류가 발생했습니다.";
                                mountModal();
                            });
                    } else if (code === STYLEBOOK_DEMO_COUPON) {
                        finishUnlock({ unlocked: true, coupon_code: STYLEBOOK_DEMO_COUPON });
                    } else {
                        modalState.error = "유효하지 않은 쿠폰 코드입니다.";
                        mountModal();
                    }
                });
            }

            if (printBtn) {
                printBtn.addEventListener("click", function () {
                    if (typeof window !== "undefined" && typeof window.print === "function") {
                        window.print();
                    }
                });
            }
        }

        openBtn.addEventListener("click", mountModal);
    }

    // ─── Export Public Namespace ───
    const BeautyPremium = {
        // Constants
        CHAPTERS: CHAPTERS,
        STORY_TEMPLATES: STORY_TEMPLATES,
        SEASON_META: SEASON_META,
        WISHLIST_STORAGE_KEY: WISHLIST_STORAGE_KEY,
        STYLEBOOK_SECTIONS: STYLEBOOK_SECTIONS,
        STYLEBOOK_PRICE_KRW: STYLEBOOK_PRICE_KRW,
        STYLEBOOK_DEMO_COUPON: STYLEBOOK_DEMO_COUPON,

        // Security & Utility Helpers
        escapeHtml: escapeHtml,
        sanitizeHex: sanitizeHex,
        isSafeHttpUrl: isSafeHttpUrl,
        isSafeImageSrc: isSafeImageSrc,

        // 1. Editorial Magazine Hero
        renderEditorialHero: renderEditorialHero,

        // 2. Interactive Live Photo Draping
        renderLivePhotoDraping: renderLivePhotoDraping,
        initLiveDraping: initLiveDraping,

        // 3. 4-Chapter Story Navigation & Detail Accordion
        renderChapterNav: renderChapterNav,
        renderDetailAccordion: renderDetailAccordion,

        // 4. Pantone Outfit Color Sets & 1-Click HEX Copy
        getPantoneOutfitSets: getPantoneOutfitSets,
        renderPantonePaletteSection: renderPantonePaletteSection,
        initPantonePalette: initPantonePalette,
        copyHexColor: copyHexColor,

        // 5. 29CM / Olive Young Lookbook Shop
        getWishlist: getWishlist,
        toggleWishlist: toggleWishlist,
        renderLookbookShop: renderLookbookShop,
        initLookbookFilters: initLookbookFilters,

        // 6. 3 Instagram Story 9:16 Share Card Templates
        renderStoryTemplateSvg: renderStoryTemplateSvg,
        renderStoryTemplatePicker: renderStoryTemplatePicker,
        initStoryTemplatePicker: initStoryTemplatePicker,
        renderStoryCanvas: renderStoryCanvas,
        downloadStoryTemplate: downloadStoryTemplate,

        // 7. Premium 10-Section Style Book PDF (₩2,900)
        renderPremiumStyleBookCard: renderPremiumStyleBookCard,
        renderStyleBookModalHtml: renderStyleBookModalHtml,
        renderStyleBookPrintableHtml: renderStyleBookPrintableHtml,
        initPremiumStyleBook: initPremiumStyleBook,
    };

    if (typeof global.window !== "undefined") {
        global.window.BeautyPremium = BeautyPremium;
    }
    global.BeautyPremium = BeautyPremium;
})(typeof globalThis !== "undefined" ? globalThis : (typeof window !== "undefined" ? window : this));
