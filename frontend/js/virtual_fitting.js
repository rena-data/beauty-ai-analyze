/* Beauty AI Analyze — 1-Click 3D Preset Body Mannequin Virtual Fitting & Skeletal Guide (window.BeautyVirtualFitting) */
(function (root) {
    "use strict";

    var DEFAULT_PRESETS = [
        {
            id: "f_wave_petite",
            gender: "female",
            name: "웨이브 쁘띠",
            english_name: "Wave Petite",
            skeletal_type: "웨이브",
            height_cm: 158,
            height_range: "154~160cm",
            weight_range: "44~50kg",
            summary: "아담하고 여리여리한 상체, 크롭·하이웨이스트로 다리 비율이 살아나는 쁘띠 웨이브",
            body_cues: {
                shoulder_line: "좁고 부드럽게 떨어지는 직각·슬림 어깨",
                waist_position: "허리가 가늘고 잘록하며 무게중심이 아래쪽",
                lower_body_ratio: "골반에 은은한 곡선감, 하이웨이스트 시 비율 극대화",
            },
            best_necklines: ["스퀘어넥", "보트넥", "라운드넥"],
            best_fabrics: ["소프트 코튼", "시폰·레이스", "얇은 립 니트", "트위드"],
            avoid_silhouettes: ["발목까지 덮는 헤비 오버핏", "어깨선이 많이 내려온 빅사이즈 자켓"],
            base_size: "S",
            proportions: { height_scale: 0.91, shoulder_w: 0.86, bust_w: 0.88, waist_w: 0.78, hip_w: 0.96, leg_ratio: 0.95 },
        },
        {
            id: "f_straight_std",
            gender: "female",
            name: "스트레이트 밸런스",
            english_name: "Straight Balance",
            skeletal_type: "스트레이트",
            height_cm: 164,
            height_range: "161~167cm",
            weight_range: "50~56kg",
            summary: "탄탄한 바디 밸런스와 직선적 실루엣, 브이넥·테일러드 정핏이 가장 고급스러운 체형",
            body_cues: {
                shoulder_line: "탄탄하고 균형 잡힌 직선형 어깨 라인",
                waist_position: "허리 위치가 높고 상체에 입체적인 볼륨감",
                lower_body_ratio: "허벅지는 탄탄하고 무릎 아래로 곧게 뻗은 다리 라인",
            },
            best_necklines: ["브이넥", "오픈 카라", "스퀘어넥"],
            best_fabrics: ["탄탄한 코튼", "울 테일러드", "실크 블렌드", "하이게이지 니트"],
            avoid_silhouettes: ["과한 퍼프 소매·프릴 상의", "목이 꽉 막히는 두꺼운 터틀넥"],
            base_size: "M",
            proportions: { height_scale: 0.96, shoulder_w: 0.96, bust_w: 0.98, waist_w: 0.88, hip_w: 0.95, leg_ratio: 1.0 },
        },
        {
            id: "f_wave_curve",
            gender: "female",
            name: "로맨틱 커브",
            english_name: "Romantic Curve",
            skeletal_type: "웨이브",
            height_cm: 162,
            height_range: "159~165cm",
            weight_range: "54~62kg",
            summary: "허리-골반 곡선 대비가 매력적인 페미닌 체형, 허리선 강조 X라인이 가장 돋보임",
            body_cues: {
                shoulder_line: "둥글고 부드러운 쇄골·어깨 라인",
                waist_position: "잘록한 허리 대비 골반·바스트 곡선이 또렷함",
                lower_body_ratio: "풍성한 힙·허벅지 곡선, 플레어·A라인과 환상 궁합",
            },
            best_necklines: ["스퀘어넥", "하트넥", "라운드넥"],
            best_fabrics: ["드레이프 저지", "소프트 모달", "실키 블라우스", "미디엄 니트"],
            avoid_silhouettes: ["허리선 없는 일자 박시핏", "뻣뻣하고 두꺼운 오버사이즈 아우터"],
            base_size: "M",
            proportions: { height_scale: 0.95, shoulder_w: 0.9, bust_w: 1.02, waist_w: 0.8, hip_w: 1.08, leg_ratio: 0.96 },
        },
        {
            id: "f_natural_tall",
            gender: "female",
            name: "내추럴 롱실루엣",
            english_name: "Natural Tall",
            skeletal_type: "내추럴",
            height_cm: 172,
            height_range: "168~176cm",
            weight_range: "54~62kg",
            summary: "시원한 어깨 프레임과 긴 팔다리, 루즈핏·롱코트를 런웨이처럼 소화하는 체형",
            body_cues: {
                shoulder_line: "넓고 쇄골·견봉이 또렷한 모델형 프레임",
                waist_position: "허리 곡선이 과하지 않고 길고 시원한 토르소",
                lower_body_ratio: "긴 하체 비율, 맥시·롱 기장과 와이드 팬츠 최적화",
            },
            best_necklines: ["루즈 터틀넥", "크루넥", "보트넥"],
            best_fabrics: ["린넨", "헤비 코튼", "로게이지 니트", "워시드 데님"],
            avoid_silhouettes: ["몸에 딱 달라붙는 미니 타이트핏", "짧고 얇은 베이비티 단독 착용"],
            base_size: "L",
            proportions: { height_scale: 1.04, shoulder_w: 1.04, bust_w: 0.94, waist_w: 0.9, hip_w: 0.96, leg_ratio: 1.08 },
        },
        {
            id: "m_wave_slim",
            gender: "male",
            name: "슬림 웨이브",
            english_name: "Slim Wave",
            skeletal_type: "웨이브",
            height_cm: 174,
            height_range: "170~176cm",
            weight_range: "58~65kg",
            summary: "가볍고 슬림한 상체 라인, 레이어드·세미크롭·소프트 니트로 비율을 살리는 체형",
            body_cues: {
                shoulder_line: "좁고 슬림한 어깨, 가벼운 상체 두께",
                waist_position: "허리가 슬림하고 상체 대비 하체 라인이 부드러움",
                lower_body_ratio: "세미 크롭·테이퍼드 팬츠로 다리가 길어 보이는 비율",
            },
            best_necklines: ["크루넥", "모크넥", "레이어드 셔츠"],
            best_fabrics: ["소프트 니트", "모헤어·부클", "가벼운 코튼", "트윌"],
            avoid_silhouettes: ["너무 크고 무거운 빅 오버핏 코트", "깊게 파인 브이넥 단독 착용"],
            base_size: "M",
            proportions: { height_scale: 0.96, shoulder_w: 0.94, bust_w: 0.9, waist_w: 0.84, hip_w: 0.9, leg_ratio: 0.98 },
        },
        {
            id: "m_straight_std",
            gender: "male",
            name: "스트레이트 스탠다드",
            english_name: "Straight Standard",
            skeletal_type: "스트레이트",
            height_cm: 178,
            height_range: "175~181cm",
            weight_range: "70~78kg",
            summary: "탄탄한 가슴과 균형 잡힌 역삼각 프레임, 정핏 테일러드·오픈카라가 가장 깔끔한 체형",
            body_cues: {
                shoulder_line: "두께감 있고 탄탄한 직선형 어깨와 가슴",
                waist_position: "허리 위치가 안정적이며 상체 입체감이 뚜렷함",
                lower_body_ratio: "일자·세미 테이퍼드 슬랙스가 깔끔하게 떨어지는 비율",
            },
            best_necklines: ["브이넥", "오픈 카라 셔츠", "세미 크루넥"],
            best_fabrics: ["탄탄한 옥스포드 코튼", "울 수트지", "하이게이지 니트", "레더"],
            avoid_silhouettes: ["부해 보이는 드롭숄더 빅오버핏", "목이 꽉 끼는 두꺼운 터틀넥"],
            base_size: "L",
            proportions: { height_scale: 1.0, shoulder_w: 1.06, bust_w: 1.04, waist_w: 0.94, hip_w: 0.96, leg_ratio: 1.0 },
        },
        {
            id: "m_natural_athletic",
            gender: "male",
            name: "내추럴 애슬레틱",
            english_name: "Natural Athletic",
            skeletal_type: "내추럴",
            height_cm: 182,
            height_range: "180~188cm",
            weight_range: "76~86kg",
            summary: "넓은 어깨 프레임과 큰 골격, 여유로운 오버핏·롱 아우터에서 존재감이 폭발하는 체형",
            body_cues: {
                shoulder_line: "넓고 각진 어깨 프레임과 뚜렷한 쇄골·관절",
                waist_position: "긴 상체와 넉넉한 프레임, 루즈 실루엣이 자연스러움",
                lower_body_ratio: "긴 다리와 큰 키, 와이드 데님·맥시 코트 최적화",
            },
            best_necklines: ["루즈 터틀넥", "헤비 크루넥", "헨리넥"],
            best_fabrics: ["헤비웨이트 코튼", "생지 데님", "코듀로이", "트위드·헤링본 울"],
            avoid_silhouettes: ["어깨·팔이 꽉 끼는 스키니 슬림핏", "기장이 짧은 크롭 상의"],
            base_size: "XL",
            proportions: { height_scale: 1.06, shoulder_w: 1.15, bust_w: 1.08, waist_w: 0.98, hip_w: 1.0, leg_ratio: 1.06 },
        },
    ];

    var SEASON_SWATCHES = {
        spring_warm: [
            { hex: "#E8836B", name: "코랄" },
            { hex: "#F5C396", name: "피치" },
            { hex: "#F0D8B8", name: "크림 베이지" },
            { hex: "#7CB86C", name: "웜 그린" },
            { hex: "#4CB8A8", name: "터콰이즈" },
            { hex: "#B89868", name: "캐멀" },
            { hex: "#1A1A1A", name: "블랙(주의)" },
        ],
        summer_cool: [
            { hex: "#C088A0", name: "로즈 핑크" },
            { hex: "#9888B0", name: "라벤더" },
            { hex: "#7898B8", name: "소프트 블루" },
            { hex: "#B890A4", name: "모브 핑크" },
            { hex: "#D4DCE6", name: "쿨 화이트" },
            { hex: "#8A92A0", name: "실버 그레이" },
            { hex: "#C86830", name: "오렌지(주의)" },
        ],
        autumn_warm: [
            { hex: "#B2743B", name: "카멜" },
            { hex: "#C46248", name: "테라코타" },
            { hex: "#6B7B4A", name: "올리브 카키" },
            { hex: "#D8C4A8", name: "오트밀" },
            { hex: "#7A4B32", name: "딥 브라운" },
            { hex: "#B88B4A", name: "머스타드" },
            { hex: "#E050A0", name: "네온 핑크(주의)" },
        ],
        winter_cool: [
            { hex: "#8F243E", name: "버건디" },
            { hex: "#1C2438", name: "다크 네이비" },
            { hex: "#F6F7FA", name: "퓨어 화이트" },
            { hex: "#1F1F24", name: "트루 블랙" },
            { hex: "#2850A8", name: "로열 블루" },
            { hex: "#787E8C", name: "차콜" },
            { hex: "#D49B54", name: "머스타드(주의)" },
        ],
    };

    var SKELETAL_BADGE_CLASS = {
        "스트레이트": "vf-badge-straight",
        "웨이브": "vf-badge-wave",
        "내추럴": "vf-badge-natural",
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
        var s = String(hex || "").trim();
        if (/^#[0-9A-Fa-f]{6}$/.test(s)) return s.toUpperCase();
        if (/^[0-9A-Fa-f]{6}$/.test(s)) return "#" + s.toUpperCase();
        return fallback || "#E8836B";
    }

    function shadeHex(hex, factor) {
        var clean = sanitizeHex(hex, "#9D4E6C").slice(1);
        var r = parseInt(clean.slice(0, 2), 16);
        var g = parseInt(clean.slice(2, 4), 16);
        var b = parseInt(clean.slice(4, 6), 16);
        var adj = function (c) {
            if (factor >= 0) return Math.round(c + (255 - c) * factor);
            return Math.round(c * (1 + factor));
        };
        var toHex = function (v) {
            return Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0");
        };
        return "#" + toHex(adj(r)) + toHex(adj(g)) + toHex(adj(b));
    }

    /**
     * Render a sculpted 3D-shaded studio SVG mannequin with optional live draped garment.
     * Uses multi-stop radial/linear studio lighting gradients, realistic anatomical proportions
     * per preset, and a soft studio floor shadow.
     */
    function renderMannequinSvg(preset, options) {
        var opts = options || {};
        var uid = String(opts.uid || preset.id || "m").replace(/[^a-zA-Z0-9_-]/g, "");
        var p = preset.proportions || { height_scale: 1, shoulder_w: 1, bust_w: 1, waist_w: 0.88, hip_w: 0.96, leg_ratio: 1 };
        var isMale = preset.gender === "male";
        var showGarment = Boolean(opts.showGarment);
        var colorHex = sanitizeHex(opts.garmentColorHex, "#E8836B");
        var category = opts.garmentCategory || "top";
        var fitStyle = opts.fitStyle || "regular";
        var lengthStyle = opts.lengthStyle || "regular";
        var neckline = opts.neckline || "vneck";

        var cx = 100;
        var sw = (isMale ? 33 : 27) * (p.shoulder_w || 1);
        var bw = (isMale ? 29 : 25) * (p.bust_w || 1);
        var ww = (isMale ? 24 : 18.5) * (p.waist_w || 0.88);
        var hw = (isMale ? 26 : 27.5) * (p.hip_w || 0.96);
        var hScale = p.height_scale || 1;
        var yOffset = (1 - hScale) * 28;

        var headCy = 36 + yOffset;
        var neckTop = 50 + yOffset;
        var shoulderY = 66 + yOffset;
        var bustY = 98 + yOffset;
        var waistY = 134 + yOffset;
        var hipY = 166 + yOffset;
        var crotchY = 186 + yOffset;
        var kneeY = 252 + yOffset * 0.4;
        var ankleY = 316;

        var armOut = sw + (isMale ? 9 : 7.5);
        var armIn = sw - (isMale ? 5 : 4.5);
        var handY = hipY + 26;

        // Torso & pelvis sculpted contour
        var torsoPath = [
            "M", cx - 7, neckTop,
            "L", cx - 8.5, shoulderY - 5,
            "C", cx - sw * 0.6, shoulderY - 4, cx - sw, shoulderY - 1, cx - sw, shoulderY + 6,
            "C", cx - sw, bustY - 10, cx - bw, bustY - 2, cx - bw, bustY + 6,
            "C", cx - bw * 0.96, waistY - 14, cx - ww, waistY - 6, cx - ww, waistY,
            "C", cx - ww, waistY + 12, cx - hw, hipY - 14, cx - hw, hipY,
            "C", cx - hw, crotchY - 2, cx - hw * 0.84, crotchY + 4, cx - 2, crotchY + 4,
            "L", cx + 2, crotchY + 4,
            "C", cx + hw * 0.84, crotchY + 4, cx + hw, crotchY - 2, cx + hw, hipY,
            "C", cx + hw, hipY - 14, cx + ww, waistY + 12, cx + ww, waistY,
            "C", cx + ww, waistY - 6, cx + bw * 0.96, waistY - 14, cx + bw, bustY + 6,
            "C", cx + bw, bustY - 2, cx + sw, bustY - 10, cx + sw, shoulderY + 6,
            "C", cx + sw, shoulderY - 1, cx + sw * 0.6, shoulderY - 4, cx + 8.5, shoulderY - 5,
            "L", cx + 7, neckTop,
            "Z",
        ].join(" ");

        // Sculpted legs
        var legW = isMale ? 11.5 : 10.5;
        var calfW = isMale ? 7.8 : 7.0;
        var leftLeg = [
            "M", cx - hw * 0.88, hipY + 10,
            "C", cx - hw * 0.86, kneeY - 20, cx - legW - 4, kneeY - 4, cx - legW - 2, kneeY + 4,
            "C", cx - legW - 5, kneeY + 26, cx - calfW - 4, ankleY - 14, cx - calfW - 3, ankleY,
            "L", cx - 4.5, ankleY,
            "C", cx - 4, ankleY - 16, cx - 3.5, kneeY + 14, cx - 4, kneeY,
            "C", cx - 3, kneeY - 22, cx - 2, crotchY + 8, cx - 1.5, crotchY + 2,
            "Z",
        ].join(" ");

        var rightLeg = [
            "M", cx + hw * 0.88, hipY + 10,
            "C", cx + hw * 0.86, kneeY - 20, cx + legW + 4, kneeY - 4, cx + legW + 2, kneeY + 4,
            "C", cx + legW + 5, kneeY + 26, cx + calfW + 4, ankleY - 14, cx + calfW + 3, ankleY,
            "L", cx + 4.5, ankleY,
            "C", cx + 4, ankleY - 16, cx + 3.5, kneeY + 14, cx + 4, kneeY,
            "C", cx + 3, kneeY - 22, cx + 2, crotchY + 8, cx + 1.5, crotchY + 2,
            "Z",
        ].join(" ");

        // Sculpted arms
        var leftArm = [
            "M", cx - sw + 2, shoulderY + 4,
            "C", cx - armOut - 2, shoulderY + 22, cx - armOut - 3, waistY + 10, cx - armOut + 1, handY,
            "C", cx - armOut + 5, handY + 4, cx - armIn - 1, handY + 2, cx - armIn, handY - 6,
            "C", cx - armIn - 1, waistY + 4, cx - sw + 4, bustY + 6, cx - sw + 3, shoulderY + 18,
            "Z",
        ].join(" ");

        var rightArm = [
            "M", cx + sw - 2, shoulderY + 4,
            "C", cx + armOut + 2, shoulderY + 22, cx + armOut + 3, waistY + 10, cx + armOut - 1, handY,
            "C", cx + armOut - 5, handY + 4, cx + armIn + 1, handY + 2, cx + armIn, handY - 6,
            "C", cx + armIn + 1, waistY + 4, cx + sw - 4, bustY + 6, cx + sw - 3, shoulderY + 18,
            "Z",
        ].join(" ");

        // Garment overlay SVG (Stage 1 live $0 3D draping)
        var garmentMarkup = "";
        if (showGarment) {
            var gLight = shadeHex(colorHex, 0.24);
            var gMid = colorHex;
            var gDark = shadeHex(colorHex, -0.28);
            var gStroke = shadeHex(colorHex, -0.36);

            var fitPad = fitStyle === "oversized" ? 8.5 : (fitStyle === "slim" ? 0.8 : 4.0);
            var waistPad = fitStyle === "oversized" ? 11.5 : (fitStyle === "slim" ? 1.0 : 5.2);
            var sleeveEndY = fitStyle === "oversized" ? waistY + 18 : (category === "outer" ? handY - 4 : waistY + 4);

            var hemY = hipY - 2;
            if (category === "onepiece") {
                hemY = lengthStyle === "crop" ? crotchY + 24 : (lengthStyle === "long" ? ankleY - 22 : kneeY - 4);
            } else if (category === "outer") {
                hemY = lengthStyle === "crop" ? waistY + 14 : (lengthStyle === "long" ? kneeY + 12 : hipY + 18);
            } else if (category === "top") {
                hemY = lengthStyle === "crop" ? waistY - 4 : (lengthStyle === "long" ? hipY + 24 : hipY - 4);
            }

            if (category === "bottom") {
                var bTopY = lengthStyle === "crop" ? waistY - 6 : waistY + 4;
                var bHemY = lengthStyle === "crop" ? kneeY - 12 : (lengthStyle === "long" ? ankleY - 2 : kneeY + 34);
                var bFlare = fitStyle === "oversized" ? 10 : (fitStyle === "slim" ? 0.5 : 4.5);
                var bottomPath = [
                    "M", cx - ww - 2, bTopY,
                    "L", cx + ww + 2, bTopY,
                    "C", cx + hw + bFlare, hipY - 6, cx + hw + bFlare, hipY + 8, cx + legW + bFlare + 4, bHemY,
                    "L", cx + 3.5, bHemY,
                    "L", cx, crotchY + 12,
                    "L", cx - 3.5, bHemY,
                    "L", cx - legW - bFlare - 4, bHemY,
                    "C", cx - hw - bFlare, hipY + 8, cx - hw - bFlare, hipY - 6, cx - ww - 2, bTopY,
                    "Z",
                ].join(" ");
                garmentMarkup =
                    '<g class="vf-garment-layer" data-category="bottom">' +
                    '<path d="' + bottomPath + '" fill="url(#vf-garment-' + uid + ')" stroke="' + gStroke + '" stroke-width="0.9" opacity="0.96"/>' +
                    '<path d="M ' + (cx - ww - 1) + " " + (bTopY + 5) + " L " + (cx + ww + 1) + " " + (bTopY + 5) + '" stroke="' + gLight + '" stroke-width="1.2" opacity="0.55"/>' +
                    '<path d="M ' + (cx - hw * 0.45) + " " + (hipY + 12) + " L " + (cx - legW * 0.6) + " " + (bHemY - 8) + '" stroke="' + gLight + '" stroke-width="1.4" opacity="0.35" stroke-linecap="round"/>' +
                    '<path d="M ' + (cx + hw * 0.45) + " " + (hipY + 12) + " L " + (cx + legW * 0.6) + " " + (bHemY - 8) + '" stroke="' + gDark + '" stroke-width="1.4" opacity="0.32" stroke-linecap="round"/>' +
                    "</g>";
            } else {
                var gShoulderW = sw + fitPad;
                var gWaistW = (fitStyle === "oversized" ? bw + waistPad : ww + waistPad);
                var gHemW = category === "onepiece"
                    ? hw + (fitStyle === "slim" ? 2 : (fitStyle === "oversized" ? 16 : 9))
                    : (fitStyle === "oversized" ? hw + 8 : (fitStyle === "slim" ? ww + 3 : hw + 1));

                // Neckline cutout / collar path
                var neckTopSeg = "";
                if (neckline === "vneck") {
                    neckTopSeg = "M " + (cx - 12) + " " + (shoulderY - 3) + " L " + cx + " " + (shoulderY + 24) + " L " + (cx + 12) + " " + (shoulderY - 3);
                } else if (neckline === "square") {
                    neckTopSeg = "M " + (cx - 14) + " " + (shoulderY - 2) + " L " + (cx - 13) + " " + (shoulderY + 16) + " L " + (cx + 13) + " " + (shoulderY + 16) + " L " + (cx + 14) + " " + (shoulderY - 2);
                } else if (neckline === "turtleneck") {
                    neckTopSeg = "M " + (cx - 9) + " " + (neckTop + 1) + " L " + (cx + 9) + " " + (neckTop + 1);
                } else {
                    // crew
                    neckTopSeg = "M " + (cx - 12) + " " + (shoulderY - 3) + " Q " + cx + " " + (shoulderY + 12) + " " + (cx + 12) + " " + (shoulderY - 3);
                }

                var shoulderStartL = neckline === "turtleneck" ? (cx - 9) : (neckline === "square" ? (cx - 14) : (cx - 12));
                var shoulderStartR = neckline === "turtleneck" ? (cx + 9) : (neckline === "square" ? (cx + 14) : (cx + 12));
                var neckStartY = neckline === "turtleneck" ? (neckTop + 1) : (shoulderY - 3);

                var topPath = [
                    neckTopSeg,
                    "L", cx + gShoulderW, shoulderY + (fitStyle === "oversized" ? 8 : 3),
                    "L", cx + armOut + fitPad * 0.65, sleeveEndY,
                    "L", cx + armIn + fitPad * 0.2, sleeveEndY + 2,
                    "L", cx + bw + fitPad * 0.65, bustY + 8,
                    "C", cx + gWaistW, waistY - 4, cx + gWaistW, waistY + 8, cx + gHemW, hemY,
                    "Q", cx, hemY + 5, cx - gHemW, hemY,
                    "C", cx - gWaistW, waistY + 8, cx - gWaistW, waistY - 4, cx - bw - fitPad * 0.65, bustY + 8,
                    "L", cx - armIn - fitPad * 0.2, sleeveEndY + 2,
                    "L", cx - armOut - fitPad * 0.65, sleeveEndY,
                    "L", cx - gShoulderW, shoulderY + (fitStyle === "oversized" ? 8 : 3),
                    "L", shoulderStartL, neckStartY,
                    "Z",
                ].join(" ");

                var outerLapel = "";
                if (category === "outer") {
                    outerLapel =
                        '<path d="M ' + cx + " " + (shoulderY + 22) + " L " + cx + " " + (hemY + 2) + '" stroke="' + gDark + '" stroke-width="1.3" opacity="0.65"/>' +
                        '<circle cx="' + (cx + 5) + '" cy="' + (waistY - 6) + '" r="2" fill="' + gDark + '" opacity="0.7"/>' +
                        '<circle cx="' + (cx + 5) + '" cy="' + (waistY + 12) + '" r="2" fill="' + gDark + '" opacity="0.7"/>';
                }

                garmentMarkup =
                    '<g class="vf-garment-layer" data-category="' + escapeHtml(category) + '" data-fit="' + escapeHtml(fitStyle) + '" data-length="' + escapeHtml(lengthStyle) + '" data-neckline="' + escapeHtml(neckline) + '">' +
                    '<path d="' + topPath + '" fill="url(#vf-garment-' + uid + ')" stroke="' + gStroke + '" stroke-width="0.9" opacity="0.95"/>' +
                    '<path d="M ' + (cx - gWaistW * 0.55) + " " + (bustY + 10) + " Q " + (cx - gWaistW * 0.45) + " " + waistY + " " + (cx - gHemW * 0.55) + " " + (hemY - 8) + '" fill="none" stroke="' + gLight + '" stroke-width="1.6" opacity="0.35" stroke-linecap="round"/>' +
                    '<path d="M ' + (cx + gWaistW * 0.48) + " " + (bustY + 12) + " Q " + (cx + gWaistW * 0.4) + " " + waistY + " " + (cx + gHemW * 0.48) + " " + (hemY - 8) + '" fill="none" stroke="' + gDark + '" stroke-width="1.5" opacity="0.3" stroke-linecap="round"/>' +
                    outerLapel +
                    "</g>";
            }
        }

        var gLightDef = shadeHex(colorHex, 0.24);
        var gDarkDef = shadeHex(colorHex, -0.28);

        return (
            '<svg class="vf-mannequin-svg" viewBox="0 0 200 340" role="img" aria-label="' + escapeHtml(preset.name + " 3D 마네킹") + '">' +
            "<defs>" +
            '<radialGradient id="vf-skin-' + uid + '" cx="38%" cy="28%" r="72%">' +
            '<stop offset="0%" stop-color="#FBF7F2"/>' +
            '<stop offset="48%" stop-color="#EAE0D5"/>' +
            '<stop offset="82%" stop-color="#D4C5B6"/>' +
            '<stop offset="100%" stop-color="#B9A694"/>' +
            "</radialGradient>" +
            '<linearGradient id="vf-limb-' + uid + '" x1="0%" y1="0%" x2="100%" y2="0%">' +
            '<stop offset="0%" stop-color="#F6EFE8"/>' +
            '<stop offset="55%" stop-color="#E1D4C6"/>' +
            '<stop offset="100%" stop-color="#BEA997"/>' +
            "</linearGradient>" +
            '<radialGradient id="vf-shadow-' + uid + '" cx="50%" cy="50%" r="50%">' +
            '<stop offset="0%" stop-color="rgba(28,25,23,0.22)"/>' +
            '<stop offset="70%" stop-color="rgba(28,25,23,0.08)"/>' +
            '<stop offset="100%" stop-color="rgba(28,25,23,0)"/>' +
            "</radialGradient>" +
            '<linearGradient id="vf-garment-' + uid + '" x1="15%" y1="0%" x2="90%" y2="100%">' +
            '<stop offset="0%" stop-color="' + gLightDef + '"/>' +
            '<stop offset="45%" stop-color="' + colorHex + '"/>' +
            '<stop offset="100%" stop-color="' + gDarkDef + '"/>' +
            "</linearGradient>" +
            "</defs>" +
            // Soft studio floor shadow
            '<ellipse cx="100" cy="322" rx="44" ry="9" fill="url(#vf-shadow-' + uid + ')"/>' +
            // Sculpted studio mannequin body
            '<g class="vf-body-mesh">' +
            '<path d="' + leftArm + '" fill="url(#vf-limb-' + uid + ')" stroke="#B7A492" stroke-width="0.6"/>' +
            '<path d="' + rightArm + '" fill="url(#vf-limb-' + uid + ')" stroke="#B7A492" stroke-width="0.6"/>' +
            '<path d="' + leftLeg + '" fill="url(#vf-limb-' + uid + ')" stroke="#B7A492" stroke-width="0.6"/>' +
            '<path d="' + rightLeg + '" fill="url(#vf-limb-' + uid + ')" stroke="#B7A492" stroke-width="0.6"/>' +
            '<path d="' + torsoPath + '" fill="url(#vf-skin-' + uid + ')" stroke="#B5A18E" stroke-width="0.7"/>' +
            // Sculpted oval mannequin head
            '<ellipse cx="' + cx + '" cy="' + headCy + '" rx="' + (isMale ? 13.5 : 12.2) + '" ry="' + (isMale ? 16.5 : 15.5) + '" fill="url(#vf-skin-' + uid + ')" stroke="#B5A18E" stroke-width="0.7"/>' +
            // Subtle collarbone & waist studio contour lines
            '<path d="M ' + (cx - sw * 0.45) + " " + (shoulderY + 5) + " Q " + cx + " " + (shoulderY + 9) + " " + (cx + sw * 0.45) + " " + (shoulderY + 5) + '" fill="none" stroke="rgba(145,124,104,0.38)" stroke-width="1"/>' +
            '<path d="M ' + (cx - ww * 0.72) + " " + waistY + " Q " + cx + " " + (waistY + 3) + " " + (cx + ww * 0.72) + " " + waistY + '" fill="none" stroke="rgba(145,124,104,0.22)" stroke-width="0.8" stroke-dasharray="2 3"/>' +
            // Studio rim highlight on left torso
            '<path d="M ' + (cx - bw * 0.58) + " " + (bustY - 4) + " Q " + (cx - ww * 0.6) + " " + waistY + " " + (cx - hw * 0.55) + " " + (hipY - 4) + '" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="2" stroke-linecap="round"/>' +
            "</g>" +
            garmentMarkup +
            "</svg>"
        );
    }

    function renderScoreRingSvg(score, label, accentColor) {
        var safeScore = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
        var radius = 32;
        var circumference = 2 * Math.PI * radius;
        var offset = circumference * (1 - safeScore / 100);
        return (
            '<div class="vf-score-ring-item">' +
            '<svg class="vf-score-ring-svg" viewBox="0 0 80 80" aria-label="' + escapeHtml(label + " " + safeScore + "점") + '">' +
            '<circle class="vf-ring-bg" cx="40" cy="40" r="' + radius + '"/>' +
            '<circle class="vf-ring-fg" cx="40" cy="40" r="' + radius + '" stroke="' + escapeHtml(accentColor) + '" stroke-dasharray="' + circumference.toFixed(1) + '" stroke-dashoffset="' + offset.toFixed(1) + '"/>' +
            '<text x="40" y="44" text-anchor="middle" class="vf-ring-num">' + safeScore + "</text>" +
            "</svg>" +
            '<span class="vf-ring-label">' + escapeHtml(label) + "</span>" +
            "</div>"
        );
    }

    function pickInitialPresetId(profile) {
        var gender = (profile && profile.gender) || "";
        var body = (profile && profile.body) || "";
        if (gender === "male") {
            if (body === "웨이브") return "m_wave_slim";
            if (body === "내추럴") return "m_natural_athletic";
            return "m_straight_std";
        }
        if (body === "웨이브") return "f_wave_petite";
        if (body === "내추럴") return "f_natural_tall";
        return "f_straight_std";
    }

    function renderMannequinLineupCards(presets, activePresetId, genderFilter) {
        var filtered = presets.filter(function (p) {
            return genderFilter === "all" || p.gender === genderFilter;
        });
        return filtered.map(function (p) {
            var isActive = p.id === activePresetId;
            var badgeCls = SKELETAL_BADGE_CLASS[p.skeletal_type] || "vf-badge-straight";
            return (
                '<button type="button" class="vf-preset-card' + (isActive ? " is-active" : "") + '" data-vf-preset="' + escapeHtml(p.id) + '" aria-pressed="' + (isActive ? "true" : "false") + '">' +
                '<span class="vf-skeletal-badge ' + badgeCls + '">' + escapeHtml(p.skeletal_type) + "</span>" +
                '<div class="vf-preset-thumb">' + renderMannequinSvg(p, { uid: "card-" + p.id, showGarment: false }) + "</div>" +
                '<div class="vf-preset-name">' + escapeHtml(p.name) + "</div>" +
                '<div class="vf-preset-spec">' + escapeHtml(p.height_range + " · " + p.weight_range) + "</div>" +
                '<p class="vf-preset-cue">' + escapeHtml(p.summary) + "</p>" +
                "</button>"
            );
        }).join("");
    }

    function renderVirtualFittingSection(result, seasonMeta, profile) {
        var season = (result && result.season_type) || "spring_warm";
        var sName = (result && result.season_detail) || (seasonMeta && seasonMeta.ko) || "봄 웜톤";
        var swatches = SEASON_SWATCHES[season] || SEASON_SWATCHES.spring_warm;
        var defaultColor = swatches[0].hex;
        var initialPresetId = pickInitialPresetId(profile);
        var initialPreset = DEFAULT_PRESETS.find(function (p) { return p.id === initialPresetId; }) || DEFAULT_PRESETS[1];
        var initialGenderFilter = (profile && (profile.gender === "female" || profile.gender === "male")) ? profile.gender : "all";

        var swatchButtons = swatches.map(function (sw, idx) {
            return (
                '<button type="button" class="vf-swatch-btn' + (idx === 0 ? " is-active" : "") + '" data-vf-color="' + escapeHtml(sw.hex) + '" title="' + escapeHtml(sw.name + " " + sw.hex) + '">' +
                '<span class="vf-swatch-dot" style="background:' + escapeHtml(sw.hex) + ';"></span>' +
                '<span class="vf-swatch-name">' + escapeHtml(sw.name) + "</span>" +
                "</button>"
            );
        }).join("");

        return (
            '<section class="card vf-studio-card" id="virtual-fitting-section" data-vf-season="' + escapeHtml(season) + '">' +
            '<div class="vf-header">' +
            '<div>' +
            '<span class="vf-eyebrow">1-CLICK 3D MANNEQUIN FITTING · 한국형 골격 가이드</span>' +
            '<h3 class="vf-title">3D 마네킹 가상 피팅 스튜디오</h3>' +
            '<p class="vf-sub">내 체형과 가장 비슷한 3D 마네킹을 1클릭으로 고르고, <strong>' + escapeHtml(sName) + "</strong> 컬러 + 골격 핏(스트레이트·웨이브·내추럴)을 실시간으로 시뮬레이션해 보세요.</p>" +
            "</div>" +
            '<button type="button" class="vf-quiz-toggle-btn" id="vf-quiz-toggle" aria-expanded="false">🧭 내 골격이 헷갈린다면? 10초 퀵 진단</button>' +
            "</div>" +

            // 10-Second 3-Question Skeletal Quiz Drawer (Collapsible)
            '<div class="vf-quiz-panel hidden" id="vf-quiz-panel">' +
            '<div class="vf-quiz-head"><strong>10초 3문항 퀵 골격 진단</strong><span>어깨 · 허리 · 뼈대 3가지만 고르면 내 3D 마네킹을 자동 선택해 드려요.</span></div>' +
            '<div class="vf-quiz-grid">' +
            '<div class="vf-quiz-q"><label>Q1. 어깨 라인은?</label><div class="vf-pill-group" data-quiz-field="shoulder">' +
            '<button type="button" class="vf-pill is-active" data-val="narrow_sloped">좁고 부드러움</button>' +
            '<button type="button" class="vf-pill" data-val="balanced_thick">탄탄·직선형</button>' +
            '<button type="button" class="vf-pill" data-val="wide_bony">넓고 쇄골 또렷</button>' +
            "</div></div>" +
            '<div class="vf-quiz-q"><label>Q2. 허리·상체 비율은?</label><div class="vf-pill-group" data-quiz-field="waist">' +
            '<button type="button" class="vf-pill is-active" data-val="low_defined">허리 잘록·하체 볼륨</button>' +
            '<button type="button" class="vf-pill" data-val="high_short">허리 높음·상체 탄탄</button>' +
            '<button type="button" class="vf-pill" data-val="straight_long">일자형·긴 토르소</button>' +
            "</div></div>" +
            '<div class="vf-quiz-q"><label>Q3. 손목·관절 뼈대는?</label><div class="vf-pill-group" data-quiz-field="bone_structure">' +
            '<button type="button" class="vf-pill is-active" data-val="delicate_small">가늘고 여리여리</button>' +
            '<button type="button" class="vf-pill" data-val="moderate_firm">작고 탄력 있음</button>' +
            '<button type="button" class="vf-pill" data-val="prominent_frame">프레임·관절 존재감</button>' +
            "</div></div>" +
            "</div>" +
            '<div class="vf-quiz-footer">' +
            '<div class="vf-quiz-inline-inputs">' +
            '<select id="vf-quiz-gender" aria-label="진단 성별"><option value="female"' + (initialPreset.gender === "female" ? " selected" : "") + '>여성</option><option value="male"' + (initialPreset.gender === "male" ? " selected" : "") + ">남성</option></select>" +
            '<input type="number" id="vf-quiz-height" min="135" max="210" placeholder="키(cm, 선택)" value="' + escapeHtml(initialPreset.height_cm) + '">' +
            "</div>" +
            '<button type="button" class="vf-quiz-submit-btn" id="vf-quiz-submit">내 3D 마네킹 자동 추천</button>' +
            "</div>" +
            '<div class="vf-quiz-result hidden" id="vf-quiz-result" aria-live="polite"></div>' +
            "</div>" +

            // Horizontal 3D Mannequin Lineup
            '<div class="vf-lineup-toolbar">' +
            '<span class="vf-lineup-label">STEP 1 · 3D 프리셋 마네킹 선택 (7종)</span>' +
            '<div class="vf-gender-tabs" id="vf-gender-tabs">' +
            '<button type="button" class="vf-gender-tab' + (initialGenderFilter === "all" ? " is-active" : "") + '" data-vf-gender="all">전체 (7)</button>' +
            '<button type="button" class="vf-gender-tab' + (initialGenderFilter === "female" ? " is-active" : "") + '" data-vf-gender="female">여성 (4)</button>' +
            '<button type="button" class="vf-gender-tab' + (initialGenderFilter === "male" ? " is-active" : "") + '" data-vf-gender="male">남성 (3)</button>' +
            "</div>" +
            "</div>" +
            '<div class="vf-lineup-strip" id="vf-lineup-strip">' +
            renderMannequinLineupCards(DEFAULT_PRESETS, initialPreset.id, initialGenderFilter) +
            "</div>" +

            // Live $0 3D Draping Stage + 2-Axis Score Dashboard
            '<div class="vf-stage-grid">' +
            // Left: 3D Stage + Controls
            '<div class="vf-stage-panel">' +
            '<div class="vf-stage-canvas" id="vf-stage-canvas">' +
            renderMannequinSvg(initialPreset, {
                uid: "stage",
                showGarment: true,
                garmentCategory: "top",
                garmentColorHex: defaultColor,
                fitStyle: "regular",
                lengthStyle: "regular",
                neckline: "vneck",
            }) +
            '<div class="vf-stage-caption" id="vf-stage-caption">' +
            '<span class="vf-skeletal-badge ' + (SKELETAL_BADGE_CLASS[initialPreset.skeletal_type] || "vf-badge-straight") + '">' + escapeHtml(initialPreset.skeletal_type) + "</span>" +
            '<strong>' + escapeHtml(initialPreset.name) + "</strong>" +
            '<span>' + escapeHtml(initialPreset.height_range) + "</span>" +
            "</div>" +
            "</div>" +

            // Controls
            '<div class="vf-controls">' +
            '<div class="vf-control-row"><label>의류 카테고리</label><div class="vf-pill-group" data-vf-control="garment_category">' +
            '<button type="button" class="vf-pill is-active" data-val="top">상의</button>' +
            '<button type="button" class="vf-pill" data-val="outer">아우터</button>' +
            '<button type="button" class="vf-pill" data-val="onepiece">원피스</button>' +
            '<button type="button" class="vf-pill" data-val="bottom">하의</button>' +
            "</div></div>" +

            '<div class="vf-control-row"><label>의류 컬러 <span class="vf-color-hex-tag" id="vf-color-hex-tag">' + escapeHtml(defaultColor) + '</span></label>' +
            '<div class="vf-color-bar">' +
            '<input type="color" id="vf-color-picker" value="' + escapeHtml(defaultColor) + '" aria-label="의류 색상 선택">' +
            '<div class="vf-swatch-row" id="vf-swatch-row">' + swatchButtons + "</div>" +
            "</div></div>" +

            '<div class="vf-control-row"><label>핏 스타일</label><div class="vf-pill-group" data-vf-control="fit_style">' +
            '<button type="button" class="vf-pill" data-val="slim">슬림</button>' +
            '<button type="button" class="vf-pill is-active" data-val="regular">레귤러</button>' +
            '<button type="button" class="vf-pill" data-val="oversized">오버핏</button>' +
            "</div></div>" +

            '<div class="vf-control-row"><label>기장</label><div class="vf-pill-group" data-vf-control="length_style">' +
            '<button type="button" class="vf-pill" data-val="crop">크롭</button>' +
            '<button type="button" class="vf-pill is-active" data-val="regular">레귤러</button>' +
            '<button type="button" class="vf-pill" data-val="long">롱</button>' +
            "</div></div>" +

            '<div class="vf-control-row" id="vf-neckline-row"><label>넥라인</label><div class="vf-pill-group" data-vf-control="neckline">' +
            '<button type="button" class="vf-pill" data-val="crew">라운드</button>' +
            '<button type="button" class="vf-pill is-active" data-val="vneck">브이넥</button>' +
            '<button type="button" class="vf-pill" data-val="square">스퀘어</button>' +
            '<button type="button" class="vf-pill" data-val="turtleneck">터틀넥</button>' +
            "</div></div>" +
            "</div>" +
            "</div>" +

            // Right: 2-Axis Score Dashboard + Skeletal Guide + Stage 2 Pro CTA
            '<div class="vf-score-panel" id="vf-score-panel">' +
            '<div class="vf-score-top">' +
            '<div class="vf-rings-row" id="vf-rings-row">' +
            renderScoreRingSvg(88, "컬러 조화", "#9D4E6C") +
            renderScoreRingSvg(92, "골격 핏", "#B8965A") +
            "</div>" +
            '<div class="vf-overall-box" id="vf-overall-box">' +
            '<div class="vf-overall-label">종합 피팅 지수</div>' +
            '<div class="vf-overall-score"><span id="vf-overall-num">90</span><small>/100</small> <span class="vf-grade-badge" id="vf-grade-badge">S</span></div>' +
            '<div class="vf-size-pill">추천 사이즈 <strong id="vf-size-badge">' + escapeHtml(initialPreset.base_size) + "</strong></div>" +
            "</div>" +
            "</div>" +

            '<div class="vf-feedback-box">' +
            '<div class="vf-feedback-group"><div class="vf-feedback-title is-good">✓ 베스트 스타일링 포인트</div><ul id="vf-best-points"><li>선택한 마네킹과 퍼스널컬러 기준으로 실시간 점수를 계산 중입니다...</li></ul></div>' +
            '<div class="vf-feedback-group"><div class="vf-feedback-title is-warn">! 솔직 체크 포인트</div><ul id="vf-watch-outs"><li>핏·기장·넥라인 조합을 바꿔보며 최적 실루엣을 비교해 보세요.</li></ul></div>' +
            "</div>" +

            '<div class="vf-guide-card" id="vf-guide-card"></div>' +

            // Stage 2 Pluggable VTON Upsell Box
            '<div class="vf-pro-box">' +
            '<div class="vf-pro-head">' +
            '<div><span class="vf-pro-tag">STAGE 2 · REALISTIC AI TRY-ON</span><strong>실사 AI 가상 피팅 (Pro)</strong></div>' +
            '<span class="vf-pro-price">10회 ₩2,900</span>' +
            "</div>" +
            '<p class="vf-pro-desc">내 체형 마네킹에 실제 쇼핑몰 옷 이미지를 실사 퀄리티로 입혀보세요. 데모 쿠폰(<code>BEAUTY2026</code>)으로 즉시 체험 가능합니다.</p>' +
            '<div class="vf-pro-actions">' +
            '<input type="text" id="vf-pro-coupon" class="vf-pro-coupon-input" placeholder="쿠폰 코드 (예: BEAUTY2026)" autocomplete="off">' +
            '<button type="button" class="vf-pro-cta-btn" id="vf-pro-tryon-btn">✨ 실사 AI 가상 피팅 (Pro · 10회 ₩2,900)</button>' +
            "</div>" +
            '<div class="vf-pro-status hidden" id="vf-pro-status" aria-live="polite"></div>' +
            "</div>" +
            "</div>" +
            "</div>" +
            "</section>"
        );
    }

    function renderGuideCardHtml(preset) {
        if (!preset) return "";
        return (
            '<div class="vf-guide-head"><strong>' + escapeHtml(preset.skeletal_type) + " 골격 가이드 · " + escapeHtml(preset.name) + "</strong></div>" +
            '<div class="vf-guide-rows">' +
            '<div><span class="vf-guide-k">어울리는 넥라인</span><span class="vf-guide-v">' + escapeHtml((preset.best_necklines || []).join(" · ")) + "</span></div>" +
            '<div><span class="vf-guide-k">추천 소재</span><span class="vf-guide-v">' + escapeHtml((preset.best_fabrics || []).join(" · ")) + "</span></div>" +
            '<div><span class="vf-guide-k">피해야 할 실루엣</span><span class="vf-guide-v">' + escapeHtml((preset.avoid_silhouettes || []).join(" · ")) + "</span></div>" +
            "</div>"
        );
    }

    function initVirtualFitting(container, result, options) {
        if (!container) return;
        var rootEl = container.querySelector("#virtual-fitting-section") || container;
        if (!rootEl) return;

        var opts = options || {};
        var profile = opts.profile || {};
        var season = (result && result.season_type) || rootEl.getAttribute("data-vf-season") || "spring_warm";
        var swatches = SEASON_SWATCHES[season] || SEASON_SWATCHES.spring_warm;

        var state = {
            presets: DEFAULT_PRESETS.slice(),
            genderFilter: (profile.gender === "female" || profile.gender === "male") ? profile.gender : "all",
            presetId: pickInitialPresetId(profile),
            season: season,
            garmentCategory: "top",
            garmentColorHex: swatches[0].hex,
            fitStyle: "regular",
            lengthStyle: "regular",
            neckline: "vneck",
            heightCm: profile.heightCm || null,
            weightKg: profile.weightKg || null,
        };

        var lineupStrip = rootEl.querySelector("#vf-lineup-strip");
        var stageCanvas = rootEl.querySelector("#vf-stage-canvas");
        var colorPicker = rootEl.querySelector("#vf-color-picker");
        var colorHexTag = rootEl.querySelector("#vf-color-hex-tag");
        var swatchRow = rootEl.querySelector("#vf-swatch-row");
        var guideCard = rootEl.querySelector("#vf-guide-card");
        var necklineRow = rootEl.querySelector("#vf-neckline-row");

        function getActivePreset() {
            return state.presets.find(function (p) { return p.id === state.presetId; }) || state.presets[0];
        }

        function updateStageVisual() {
            var preset = getActivePreset();
            if (!preset || !stageCanvas) return;
            var badgeCls = SKELETAL_BADGE_CLASS[preset.skeletal_type] || "vf-badge-straight";
            stageCanvas.innerHTML =
                renderMannequinSvg(preset, {
                    uid: "stage",
                    showGarment: true,
                    garmentCategory: state.garmentCategory,
                    garmentColorHex: state.garmentColorHex,
                    fitStyle: state.fitStyle,
                    lengthStyle: state.lengthStyle,
                    neckline: state.neckline,
                }) +
                '<div class="vf-stage-caption" id="vf-stage-caption">' +
                '<span class="vf-skeletal-badge ' + badgeCls + '">' + escapeHtml(preset.skeletal_type) + "</span>" +
                "<strong>" + escapeHtml(preset.name) + "</strong>" +
                "<span>" + escapeHtml(preset.height_range) + "</span>" +
                "</div>";
            if (guideCard) {
                guideCard.innerHTML = renderGuideCardHtml(preset);
            }
            if (necklineRow) {
                necklineRow.classList.toggle("vf-control-muted", state.garmentCategory === "bottom");
            }
        }

        function renderLineup() {
            if (!lineupStrip) return;
            lineupStrip.innerHTML = renderMannequinLineupCards(state.presets, state.presetId, state.genderFilter);
            lineupStrip.querySelectorAll("[data-vf-preset]").forEach(function (btn) {
                btn.addEventListener("click", function () {
                    state.presetId = btn.getAttribute("data-vf-preset");
                    renderLineup();
                    updateStageVisual();
                    requestEvaluation();
                });
            });
        }

        function applyEvaluation(data) {
            if (!data) return;
            var ringsRow = rootEl.querySelector("#vf-rings-row");
            var overallNum = rootEl.querySelector("#vf-overall-num");
            var gradeBadge = rootEl.querySelector("#vf-grade-badge");
            var sizeBadge = rootEl.querySelector("#vf-size-badge");
            var bestList = rootEl.querySelector("#vf-best-points");
            var warnList = rootEl.querySelector("#vf-watch-outs");

            if (ringsRow) {
                ringsRow.innerHTML =
                    renderScoreRingSvg(data.color_score, "컬러 조화", "#9D4E6C") +
                    renderScoreRingSvg(data.fit_score, "골격 핏", "#B8965A");
            }
            if (overallNum) overallNum.textContent = String(data.overall_score);
            if (gradeBadge) gradeBadge.textContent = String(data.grade || "A");
            if (sizeBadge) sizeBadge.textContent = String(data.recommended_size || "M");
            if (bestList && Array.isArray(data.best_points)) {
                bestList.innerHTML = data.best_points.map(function (t) {
                    return "<li>" + escapeHtml(t) + "</li>";
                }).join("");
            }
            if (warnList && Array.isArray(data.watch_outs)) {
                warnList.innerHTML = data.watch_outs.map(function (t) {
                    return "<li>" + escapeHtml(t) + "</li>";
                }).join("");
            }
        }

        var evalSeq = 0;
        function requestEvaluation() {
            var currentSeq = ++evalSeq;
            if (typeof fetch !== "function") return;
            fetch("/api/fitting/evaluate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    preset_id: state.presetId,
                    season: state.season,
                    garment_category: state.garmentCategory,
                    garment_color_hex: state.garmentColorHex,
                    fit_style: state.fitStyle,
                    length_style: state.lengthStyle,
                    neckline: state.neckline,
                    height_cm: state.heightCm,
                    weight_kg: state.weightKg,
                }),
            })
                .then(function (resp) { return resp.ok ? resp.json() : null; })
                .then(function (data) {
                    if (currentSeq !== evalSeq || !data) return;
                    applyEvaluation(data);
                })
                .catch(function () {});
        }

        // Gender filter tabs
        rootEl.querySelectorAll("[data-vf-gender]").forEach(function (tab) {
            tab.addEventListener("click", function () {
                state.genderFilter = tab.getAttribute("data-vf-gender") || "all";
                rootEl.querySelectorAll("[data-vf-gender]").forEach(function (b) {
                    b.classList.toggle("is-active", b === tab);
                });
                renderLineup();
            });
        });

        // Garment pill controls
        rootEl.querySelectorAll("[data-vf-control]").forEach(function (group) {
            var field = group.getAttribute("data-vf-control");
            group.querySelectorAll(".vf-pill").forEach(function (pill) {
                pill.addEventListener("click", function () {
                    group.querySelectorAll(".vf-pill").forEach(function (p) { p.classList.remove("is-active"); });
                    pill.classList.add("is-active");
                    var val = pill.getAttribute("data-val");
                    if (field === "garment_category") state.garmentCategory = val;
                    else if (field === "fit_style") state.fitStyle = val;
                    else if (field === "length_style") state.lengthStyle = val;
                    else if (field === "neckline") state.neckline = val;
                    updateStageVisual();
                    requestEvaluation();
                });
            });
        });

        // Color picker & swatches
        function setColor(hex) {
            state.garmentColorHex = sanitizeHex(hex, "#E8836B");
            if (colorPicker) colorPicker.value = state.garmentColorHex;
            if (colorHexTag) colorHexTag.textContent = state.garmentColorHex;
            if (swatchRow) {
                swatchRow.querySelectorAll("[data-vf-color]").forEach(function (btn) {
                    btn.classList.toggle("is-active", sanitizeHex(btn.getAttribute("data-vf-color")) === state.garmentColorHex);
                });
            }
            updateStageVisual();
            requestEvaluation();
        }

        if (colorPicker) {
            colorPicker.addEventListener("input", function () { setColor(colorPicker.value); });
        }
        if (swatchRow) {
            swatchRow.querySelectorAll("[data-vf-color]").forEach(function (btn) {
                btn.addEventListener("click", function () { setColor(btn.getAttribute("data-vf-color")); });
            });
        }

        // 10-Second Quick Skeletal Quiz Toggle & Submit
        var quizToggle = rootEl.querySelector("#vf-quiz-toggle");
        var quizPanel = rootEl.querySelector("#vf-quiz-panel");
        var quizSubmit = rootEl.querySelector("#vf-quiz-submit");
        var quizResult = rootEl.querySelector("#vf-quiz-result");
        var quizState = { shoulder: "narrow_sloped", waist: "low_defined", bone_structure: "delicate_small" };

        if (quizToggle && quizPanel) {
            quizToggle.addEventListener("click", function () {
                var isHidden = quizPanel.classList.toggle("hidden");
                quizToggle.setAttribute("aria-expanded", isHidden ? "false" : "true");
            });
        }
        rootEl.querySelectorAll("[data-quiz-field]").forEach(function (group) {
            var field = group.getAttribute("data-quiz-field");
            group.querySelectorAll(".vf-pill").forEach(function (pill) {
                pill.addEventListener("click", function () {
                    group.querySelectorAll(".vf-pill").forEach(function (p) { p.classList.remove("is-active"); });
                    pill.classList.add("is-active");
                    quizState[field] = pill.getAttribute("data-val");
                });
            });
        });

        if (quizSubmit) {
            quizSubmit.addEventListener("click", function () {
                var gSel = rootEl.querySelector("#vf-quiz-gender");
                var hInput = rootEl.querySelector("#vf-quiz-height");
                var qGender = (gSel && gSel.value) || "female";
                var qHeight = hInput && hInput.value ? Number(hInput.value) : null;
                quizSubmit.disabled = true;
                quizSubmit.textContent = "진단 중...";
                fetch("/api/fitting/quick-diagnose", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        shoulder: quizState.shoulder,
                        waist: quizState.waist,
                        bone_structure: quizState.bone_structure,
                        gender: qGender,
                        height_cm: qHeight,
                    }),
                })
                    .then(function (resp) { return resp.ok ? resp.json() : null; })
                    .then(function (data) {
                        if (!data) return;
                        state.presetId = data.recommended_preset_id;
                        state.genderFilter = qGender;
                        if (qHeight) state.heightCm = qHeight;
                        rootEl.querySelectorAll("[data-vf-gender]").forEach(function (b) {
                            b.classList.toggle("is-active", b.getAttribute("data-vf-gender") === qGender);
                        });
                        renderLineup();
                        updateStageVisual();
                        requestEvaluation();
                        if (quizResult) {
                            quizResult.classList.remove("hidden");
                            quizResult.innerHTML =
                                "<strong>진단 결과: " + escapeHtml(data.skeletal_type) + " 골격 · " + escapeHtml(data.preset.name) + " (신뢰도 " + escapeHtml(data.confidence) + "%)</strong>" +
                                "<p>" + escapeHtml(data.reasoning) + "</p>";
                        }
                    })
                    .catch(function () {})
                    .finally(function () {
                        quizSubmit.disabled = false;
                        quizSubmit.textContent = "내 3D 마네킹 자동 추천";
                    });
            });
        }

        // Stage 2 Pro VTON button
        var proBtn = rootEl.querySelector("#vf-pro-tryon-btn");
        var proCoupon = rootEl.querySelector("#vf-pro-coupon");
        var proStatus = rootEl.querySelector("#vf-pro-status");
        if (proBtn) {
            proBtn.addEventListener("click", function () {
                var coupon = proCoupon ? proCoupon.value.trim() : "";
                proBtn.disabled = true;
                proBtn.textContent = "실사 피팅 준비 중...";
                fetch("/api/fitting/virtual-tryon", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        preset_id: state.presetId,
                        season: state.season,
                        garment_category: state.garmentCategory,
                        garment_color_hex: state.garmentColorHex,
                        fit_style: state.fitStyle,
                        length_style: state.lengthStyle,
                        neckline: state.neckline,
                        coupon_code: coupon,
                        height_cm: state.heightCm,
                        weight_kg: state.weightKg,
                    }),
                })
                    .then(function (resp) {
                        return resp.json().then(function (body) { return { ok: resp.ok, body: body }; });
                    })
                    .then(function (res) {
                        if (!proStatus) return;
                        proStatus.classList.remove("hidden");
                        if (!res.ok) {
                            proStatus.className = "vf-pro-status is-error";
                            proStatus.textContent = (res.body && res.body.detail) || "쿠폰 코드를 다시 확인해 주세요.";
                            return;
                        }
                        var data = res.body;
                        if (data.evaluation) applyEvaluation(data.evaluation);
                        var unlocked = data.upsell && data.upsell.pro_unlocked;
                        proStatus.className = "vf-pro-status " + (unlocked ? "is-unlocked" : "is-info");
                        proStatus.innerHTML =
                            "<strong>" + (unlocked ? "✓ Pro 10회 패스 활성화 완료" : "Stage 1 실시간 3D 프리뷰 활성화") + "</strong>" +
                            "<p>" + escapeHtml(data.message || "") + "</p>";
                    })
                    .catch(function () {
                        if (proStatus) {
                            proStatus.classList.remove("hidden");
                            proStatus.className = "vf-pro-status is-error";
                            proStatus.textContent = "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.";
                        }
                    })
                    .finally(function () {
                        proBtn.disabled = false;
                        proBtn.textContent = "✨ 실사 AI 가상 피팅 (Pro · 10회 ₩2,900)";
                    });
            });
        }

        // Sync fresh presets from backend if available, then initial render & score
        renderLineup();
        updateStageVisual();
        requestEvaluation();

        if (typeof fetch === "function") {
            fetch("/api/fitting/presets")
                .then(function (resp) { return resp.ok ? resp.json() : null; })
                .then(function (data) {
                    if (data && Array.isArray(data.presets) && data.presets.length > 0) {
                        state.presets = data.presets;
                        renderLineup();
                        updateStageVisual();
                    }
                })
                .catch(function () {});
        }
    }

    var BeautyVirtualFitting = {
        DEFAULT_PRESETS: DEFAULT_PRESETS,
        SEASON_SWATCHES: SEASON_SWATCHES,
        renderMannequinSvg: renderMannequinSvg,
        renderScoreRingSvg: renderScoreRingSvg,
        renderVirtualFittingSection: renderVirtualFittingSection,
        initVirtualFitting: initVirtualFitting,
    };

    if (typeof root.window !== "undefined") {
        root.window.BeautyVirtualFitting = BeautyVirtualFitting;
    }
    root.BeautyVirtualFitting = BeautyVirtualFitting;
})(typeof globalThis !== "undefined" ? globalThis : (typeof window !== "undefined" ? window : this));
