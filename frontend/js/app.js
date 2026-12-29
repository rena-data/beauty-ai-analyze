/* Beauty AI Analyze - Main App */

// ─── State ───
let analysisResult = null;
let selectedFile = null;
let uploadedImageDataUrl = null;
let reportImageUrl = null;  // Supabase에 업로드된 리포트 이미지 URL
const productsCache = new Map();  // `${season_type}|${gender}` -> products payload

function escHtml(str) {
    return String(str || "").replace(/[&<>"']/g, (m) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[m]));
}

function escapeHtml(str) {
    return escHtml(str);
}

// ─── DOM ───
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ─── Init ───
document.addEventListener("DOMContentLoaded", () => {
    try { initUpload(); } catch(e) { console.error("initUpload:", e); }
    try { initProfile(); } catch(e) { console.error("initProfile:", e); }
    try { initTabs(); } catch(e) { console.error("initTabs:", e); }
    try { initCookieBanner(); } catch(e) { console.error("initCookieBanner:", e); }
    try { initPrivacyModal(); } catch(e) { console.error("initPrivacyModal:", e); }
    try { initContactModal(); } catch(e) { console.error("initContactModal:", e); }

    const analyzeBtn = $("#analyze-btn");
    const resetBtn = $("#reset-btn");
    const dlBtn = $("#download-report-btn");
    const shareBtn = $("#share-btn");
    const mobileStoryBtn = $("#mobile-cta-story-btn");
    const mobileFashionBtn = $("#mobile-cta-fashion-btn");
    const mobileShareBtn = $("#mobile-cta-share-btn");
    if (analyzeBtn) analyzeBtn.addEventListener("click", runAnalysis);
    if (resetBtn) resetBtn.addEventListener("click", resetAll);
    if (dlBtn) dlBtn.addEventListener("click", downloadReport);
    if (shareBtn) shareBtn.addEventListener("click", openShareModal);
    if (mobileStoryBtn) mobileStoryBtn.addEventListener("click", saveOrShareExecutiveSummary);
    if (mobileFashionBtn) mobileFashionBtn.addEventListener("click", () => {
        switchToTab("fashion-match");
        const tabsEl = $("#tabs");
        if (tabsEl) tabsEl.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    if (mobileShareBtn) mobileShareBtn.addEventListener("click", openShareModal);
    const shareModalClose = $("#share-modal-close");
    const shareModalOverlay = $("#share-modal-overlay");
    if (shareModalClose) shareModalClose.addEventListener("click", closeShareModal);
    if (shareModalOverlay) shareModalOverlay.addEventListener("click", (e) => {
        if (e.target === shareModalOverlay) closeShareModal();
    });
    document.querySelectorAll(".share-btn-item").forEach(btn => {
        btn.addEventListener("click", () => handleShare(btn.dataset.type));
    });

    // Kakao SDK 초기화
    try { initKakao(); } catch(e) { console.error("initKakao:", e); }

    // 공유 URL로 접속한 경우 결과 로드
    checkSharedUrl();
});

// ─── Cookie Consent ───
function initCookieBanner() {
    const banner = $("#cookie-banner");
    const consent = localStorage.getItem("cookie_consent");
    if (consent) { banner.classList.add("hidden"); return; }
    banner.classList.remove("hidden");
    $("#cookie-accept").addEventListener("click", () => {
        localStorage.setItem("cookie_consent", "accepted");
        banner.classList.add("hidden");
        // GA4 즉시 활성화
        var s = document.createElement("script");
        s.src = "https://www.googletagmanager.com/gtag/js?id=G-6ETV4L5LKK";
        document.head.appendChild(s);
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        gtag("js", new Date());
        gtag("config", "G-6ETV4L5LKK");
    });
    $("#cookie-decline").addEventListener("click", () => {
        localStorage.setItem("cookie_consent", "declined");
        banner.classList.add("hidden");
    });
}

// ─── Contact Modal ───
const CONTACT_URL = "/api/contact";

function initContactModal() {
    const modal = $("#contact-modal");
    if (!modal) return;

    const openBtn = $("#open-contact");
    const closeBtn = $("#close-contact");
    const overlay = $("#contact-overlay");
    const submitBtn = $("#contact-submit");

    if (openBtn) openBtn.addEventListener("click", (e) => { e.preventDefault(); modal.classList.remove("hidden"); });
    if (closeBtn) closeBtn.addEventListener("click", () => closeContactModal());
    if (overlay) overlay.addEventListener("click", () => closeContactModal());
    if (submitBtn) submitBtn.addEventListener("click", submitContact);

    const domainSel = $("#contact-email-domain");
    const customInput = $("#contact-email-custom");
    if (domainSel && customInput) {
        domainSel.addEventListener("change", () => {
            if (domainSel.value === "custom") {
                domainSel.style.display = "none";
                customInput.style.display = "block";
                customInput.value = "";
                customInput.focus();
            }
        });
        customInput.addEventListener("blur", () => {
            if (!customInput.value.trim()) {
                customInput.style.display = "none";
                domainSel.style.display = "block";
                domainSel.value = "";
            }
        });
    }
}

function closeContactModal() {
    $("#contact-modal").classList.add("hidden");
    $("#contact-status").classList.add("hidden");
}

async function submitContact() {
    const emailId = ($("#contact-email-id").value || "").trim();
    const domainSel = $("#contact-email-domain").value;
    const customDomain = ($("#contact-email-custom").value || "").trim();
    const domain = domainSel === "custom" ? customDomain : domainSel;
    const email = emailId && domain ? `${emailId}@${domain}` : "";

    const type = $("#contact-type").value;
    const content = $("#contact-content").value.trim();
    const status = $("#contact-status");
    const btn = $("#contact-submit");

    if (!content) {
        status.textContent = "문의 내용을 입력해주세요.";
        status.style.color = "#EF5350";
        status.classList.remove("hidden");
        return;
    }

    btn.disabled = true;
    btn.textContent = "전송 중...";
    status.classList.add("hidden");

    try {
        await fetch(CONTACT_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, type, content }),
        });

        status.textContent = "문의가 정상적으로 접수되었습니다. 빠른 시일 내 답변드리겠습니다.";
        status.style.color = "#4CAF50";
        status.classList.remove("hidden");

        $("#contact-email-id").value = "";
        $("#contact-email-domain").value = "";
        $("#contact-email-domain").style.display = "block";
        $("#contact-email-custom").value = "";
        $("#contact-email-custom").style.display = "none";
        $("#contact-type").value = "";
        $("#contact-content").value = "";

        setTimeout(() => closeContactModal(), 2500);
    } catch (e) {
        status.textContent = "전송에 실패했습니다. 잠시 후 다시 시도해주세요.";
        status.style.color = "#EF5350";
        status.classList.remove("hidden");
    } finally {
        btn.disabled = false;
        btn.textContent = "문의 접수하기";
    }
}

// ─── Privacy Modal ───
function initPrivacyModal() {
    const modal = $("#privacy-modal");
    if (!modal) return;

    const openBtn = $("#open-privacy-policy");
    const closeBtn = $("#close-privacy");
    const overlay = $("#privacy-overlay");
    const termsBtn = $("#open-terms");

    if (openBtn) openBtn.addEventListener("click", (e) => { e.preventDefault(); modal.classList.remove("hidden"); });
    if (closeBtn) closeBtn.addEventListener("click", () => modal.classList.add("hidden"));
    if (overlay) overlay.addEventListener("click", () => modal.classList.add("hidden"));
    if (termsBtn) termsBtn.addEventListener("click", (e) => { e.preventDefault(); modal.classList.remove("hidden"); });
}

// ─── Hex to Color Chip ───
function hexToChip(text) {
    if (!text) return "";
    return text.replace(/#([0-9A-Fa-f]{6})\b/g, (match) =>
        `<span style="display:inline-block;width:14px;height:14px;border-radius:4px;border:1px solid #ddd;background-color:${match};vertical-align:middle;margin:0 2px;"></span>`
    );
}

// ─── Product Click Tracking (Supabase + Affiliate CTR + GA4) ───
function detectStoreFromUrl(url) {
    const raw = String(url || "").toLowerCase();
    if (raw.includes("oliveyoung.co.kr")) return "oliveyoung";
    if (raw.includes("musinsa.com")) return "musinsa";
    if (raw.includes("coupang.com")) return "coupang";
    return "";
}

function trackClick(brand, name, category, price, buyUrl, productId) {
    const r = analysisResult;
    const season = r?.season_type || "";
    const gender = (document.getElementById("prof-gender") || {}).value || "";
    gEvent("product_click", {
        brand, product: name, category,
        price: price || 0,
        season_type: season,
        gender,
    });
    if (!r) return;
    fetch("/api/track-click", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            analysis_id: r?.share_id || r?.id || null,
            season_type: season,
            gender,
            brand, name, category,
        }),
    }).catch(() => {});

    const store = detectStoreFromUrl(buyUrl) || (["lip", "eye", "cheek", "base"].includes(category) ? "oliveyoung" : "musinsa");
    const pid = productId || `${season || "pc"}_${category || "item"}_${brand || "brand"}_${name || "name"}`.slice(0, 120);
    fetch("/api/affiliate/click", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            store,
            product_id: pid,
            season_type: season,
            analysis_id: r?.share_id || r?.id || null,
            brand,
            name,
            category,
            gender,
        }),
    }).catch(() => {});
}

function appendUtm(url, season) {
    if (!url) return "";
    try {
        const u = new URL(url);
        u.searchParams.set("utm_source", "beautyai");
        u.searchParams.set("utm_medium", "referral");
        u.searchParams.set("utm_campaign", season || "general");
        return u.toString();
    } catch { return url; }
}

// ─── Kakao SDK ───
function initKakao() {
    if (window.Kakao && !Kakao.isInitialized()) {
        Kakao.init("6f04a6ce997fd97378cdb1b3fc4508f6");
    }
}

// ─── Share URL ───
function getShareUrl() {
    const shareId = analysisResult?.share_id || analysisResult?.id;
    if (shareId) {
        return `${location.origin}?share=${shareId}`;
    }
    return location.origin;
}

// ─── Report Image Upload (background) ───
async function uploadReportInBackground(dataUrl) {
    try {
        if (!dataUrl) return;
        const resp = await fetch("/api/upload-report-image", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                analysis_id: analysisResult.share_id,
                image_data: dataUrl
            })
        });
        const data = await resp.json();
        if (data.ok && data.image_url) {
            reportImageUrl = data.image_url;
        }
    } catch(e) {
        console.error("report upload:", e);
    }
}

// ─── Share Modal ───
async function openShareModal() {
    const modal = $("#share-modal");
    if (!modal) return;
    modal.classList.remove("hidden");

    const previewImg = $("#share-preview-img");
    if (previewImg && analysisResult) {
        previewImg.src = "";
        previewImg.alt = "리포트 생성 중...";
        try {
            const canvas = await generateReportCanvas();
            if (canvas) {
                const dataUrl = canvas.toDataURL("image/png");
                previewImg.src = dataUrl;

                // 공유 클릭 시에만 Supabase Storage 업로드 (1회만)
                if (analysisResult.share_id && !reportImageUrl) {
                    uploadReportInBackground(dataUrl);
                }
            }
        } catch(e) {
            previewImg.alt = "미리보기를 생성할 수 없습니다.";
        }
    }
}

function closeShareModal() {
    const modal = $("#share-modal");
    if (modal) modal.classList.add("hidden");
}

function handleShare(type) {
    const url = getShareUrl();
    if (!url) { alert("공유 링크를 생성할 수 없습니다."); return; }

    const r = analysisResult;
    const s = SM[r.season_type] || SM.spring_warm;
    const title = `나의 퍼스널컬러는 ${s.emoji} ${r.season_detail || s.ko}!`;
    const text = `${title} AI 퍼스널컬러 무료 진단 받아보세요!`;

    switch (type) {
        case "kakao":
            if (window.Kakao && Kakao.isInitialized()) {
                const desc = r.one_line_conclusion || "AI 퍼스널컬러 무료 진단 받아보세요!";
                const kakaoImg = reportImageUrl || "https://beauty-ai-analyze.onrender.com/static/img/og-kakao.png";
                Kakao.Share.sendDefault({
                    objectType: "feed",
                    content: {
                        title: title,
                        description: desc,
                        imageUrl: kakaoImg,
                        link: { webUrl: url, mobileWebUrl: url }
                    },
                    buttons: [{
                        title: "결과 보기",
                        link: { webUrl: url, mobileWebUrl: url }
                    }]
                });
            } else {
                alert("카카오톡 공유를 준비 중입니다. 잠시 후 다시 시도해주세요.");
            }
            break;
        case "x":
            window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, "_blank");
            break;
        case "facebook":
            window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(text)}`, "_blank");
            break;
        case "threads":
            window.open(`https://www.threads.net/intent/post?text=${encodeURIComponent(text + "\n" + url)}`, "_blank");
            break;
        case "copy":
            navigator.clipboard.writeText(url).then(() => {
                alert("링크가 복사되었습니다!");
            }).catch(() => {
                prompt("아래 링크를 복사하세요:", url);
            });
            break;
    }

    closeShareModal();
    gEvent("share", { type, season_type: r.season_type });
    fetch("/api/track-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            analysis_id: r?.share_id || r?.id || null,
            channel: type,
            season_type: r.season_type || "",
        }),
    }).catch(() => {});
}

// ─── Shared URL Load ───
async function checkSharedUrl() {
    const params = new URLSearchParams(location.search);
    const shareId = params.get("share");
    if (!shareId) return;

    try {
        const resp = await fetch(`/api/share/${shareId}`);
        if (!resp.ok) return;
        analysisResult = await resp.json();
        analysisResult.share_id = analysisResult.share_id || analysisResult.id;
        renderResults();
        // 공유 결과는 업로드 섹션 숨기기
        $("#upload-section").classList.add("hidden");
    } catch { }
}

// ─── GA4 Event Helper ───
function gEvent(name, params) {
    if (typeof gtag === "function") gtag("event", name, params || {});
}

// ─── Upload ───
function initUpload() {
    const zone = $("#drop-zone");
    const input = $("#file-input");
    zone.addEventListener("click", () => input.click());
    input.addEventListener("change", (e) => handleFile(e.target.files[0]));
    zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("dragover"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("dragover"));
    zone.addEventListener("drop", (e) => {
        e.preventDefault();
        zone.classList.remove("dragover");
        handleFile(e.dataTransfer.files[0]);
    });
}

function handleFile(file) {
    if (!file) return;
    const valid = ["image/jpeg", "image/png", "image/webp"];
    if (!valid.includes(file.type)) { showError("지원하지 않는 파일 형식입니다."); return; }
    if (file.size > 10 * 1024 * 1024) { showError("파일 크기가 10MB를 초과합니다."); return; }
    selectedFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
        uploadedImageDataUrl = e.target.result;
        const img = $("#preview-img");
        img.onload = () => evaluateUploadQuality(img);
        img.src = uploadedImageDataUrl;
        img.classList.remove("hidden");
        $("#upload-placeholder").classList.add("hidden");
    };
    reader.readAsDataURL(file);
    $("#analyze-btn").disabled = false;
    hideError();
}

// ─── Real-Time Upload Quality Checklist (client-side, non-blocking) ───
function evaluateUploadQuality(imgEl) {
    const container = $("#upload-quality-checklist");
    if (!container || !imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return;

    const w = imgEl.naturalWidth;
    const h = imgEl.naturalHeight;
    const resOk = Math.min(w, h) >= 256;

    // Sample pixels on a compact offscreen canvas for fast luma & RGB cast calculation
    const maxSample = 128;
    const scale = Math.min(1, maxSample / Math.max(w, h));
    const sw = Math.max(1, Math.round(w * scale));
    const sh = Math.max(1, Math.round(h * scale));

    let meanLuma = 128;
    let rMean = 128;
    let gMean = 128;
    let bMean = 128;
    let maxChannelDiff = 0;

    try {
        const canvas = document.createElement("canvas");
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
            ctx.drawImage(imgEl, 0, 0, sw, sh);
            const { data } = ctx.getImageData(0, 0, sw, sh);
            const pixels = sw * sh;
            let lumaSum = 0, rSum = 0, gSum = 0, bSum = 0;
            for (let i = 0; i < data.length; i += 4) {
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];
                rSum += r;
                gSum += g;
                bSum += b;
                lumaSum += 0.299 * r + 0.587 * g + 0.114 * b;
            }
            if (pixels > 0) {
                rMean = rSum / pixels;
                gMean = gSum / pixels;
                bMean = bSum / pixels;
                meanLuma = lumaSum / pixels;
                maxChannelDiff = Math.max(
                    Math.abs(rMean - gMean),
                    Math.abs(gMean - bMean),
                    Math.abs(rMean - bMean),
                );
            }
        }
    } catch (err) {
        console.warn("evaluateUploadQuality canvas error:", err);
    }

    const lumaRounded = Math.round(meanLuma);
    const lumaOk = meanLuma >= 60 && meanLuma <= 225;
    const lumaLabel = meanLuma < 60
        ? `어두움 (${lumaRounded})`
        : meanLuma > 225
            ? `과노출 (${lumaRounded})`
            : `적정 (${lumaRounded})`;

    const castOk = maxChannelDiff <= 45;
    const rbDiff = rMean - bMean;
    let castLabel = "균형";
    if (!castOk) {
        if (rbDiff > 15) castLabel = "웜(노란빛) 편향";
        else if (rbDiff < -15) castLabel = "쿨(푸른빛) 편향";
        else castLabel = "조명 색편향";
    } else if (rbDiff > 20) {
        castLabel = "균형 · 약간 따뜻함";
    } else if (rbDiff < -20) {
        castLabel = "균형 · 약간 차가움";
    }

    const passCount = [resOk, lumaOk, castOk].filter(Boolean).length;
    const allOk = passCount === 3;

    const tips = [];
    if (!resOk) tips.push("최소 256px 이상 고화질 사진 권장");
    if (!lumaOk) tips.push(meanLuma < 60 ? "더 밝은 자연광에서 촬영 권장" : "직사광선·플래시를 피해 촬영 권장");
    if (!castOk) tips.push("백색 자연광 환경에서 촬영하면 언더톤 정확도가 높아져요");

    const tipText = allOk
        ? "촬영 조건이 좋아요! 바로 AI 퍼스널컬러 분석을 시작해보세요."
        : `${tips.join(" · ")} (현재 사진으로도 분석 가능)`;

    const renderChip = (label, ok, val) => `
        <div class="uqc-chip ${ok ? "is-ok" : "is-warn"}">
            <div class="uqc-chip-top">
                <span>${label}</span>
                <span>${ok ? "✅" : "⚠️"}</span>
            </div>
            <div class="uqc-chip-val" title="${escHtml(val)}">${escHtml(val)}</div>
        </div>`;

    container.innerHTML = `
        <div class="uqc-header">
            <span class="uqc-title">실시간 사진 품질 체크</span>
            <span class="uqc-status ${allOk ? "all-ok" : "has-warn"}">${allOk ? "3/3 양호" : `${passCount}/3 양호 · 참고용`}</span>
        </div>
        <div class="uqc-chips">
            ${renderChip("해상도", resOk, `${w} × ${h}`)}
            ${renderChip("밝기", lumaOk, lumaLabel)}
            ${renderChip("조명 색편향", castOk, castLabel)}
        </div>
        <p class="uqc-tip ${allOk ? "" : "is-warn"}">${escHtml(tipText)}</p>
    `;
    container.classList.remove("hidden");
}

// ─── Profile ───
function initProfile() {
    // 키, 몸무게 모두 HTML에 정적으로 정의됨
}

// ─── Analysis ───
async function runAnalysis() {
    if (!selectedFile) return;
    $("#upload-section").classList.add("hidden");
    $("#loading-section").classList.remove("hidden");
    $("#results-section").classList.add("hidden");
    setMobileStickyCtaVisible(false);
    hideError();

    // 로딩 스텝 애니메이션
    const steps = [$("#step-1"), $("#step-2"), $("#step-3"), $("#step-4")];
    steps.forEach(s => { if(s) { s.className = "loading-step"; } });
    if(steps[0]) steps[0].classList.add("active");
    const stepTimer = setInterval(() => {
        const cur = steps.findIndex(s => s && s.classList.contains("active"));
        if (cur >= 0 && cur < steps.length - 1) {
            steps[cur].classList.remove("active");
            steps[cur].classList.add("done");
            steps[cur + 1].classList.add("active");
        }
    }, 3000);

    // 로딩 중 퀴즈 표시
    showLoadingQuiz();

    const form = new FormData();
    form.append("file", selectedFile);
    const genderVal = (document.getElementById("prof-gender") || {}).value || "";
    if (genderVal) form.append("gender", genderVal);
    try {
        const resp = await fetch("/api/analyze", { method: "POST", body: form });
        if (!resp.ok) { const err = await resp.json(); throw new Error(err.detail || "분석 중 오류가 발생했습니다."); }
        analysisResult = await resp.json();
        gEvent("analysis_complete", { season_type: analysisResult.season_type });
        renderResults();
    } catch (e) {
        showError(e.message);
        $("#upload-section").classList.remove("hidden");
    } finally {
        clearInterval(stepTimer);
        $("#loading-section").classList.add("hidden");
    }
}

// ─── Tabs / 4-Chapter Story Navigation ───
function normalizeChapterTab(tabName) {
    const t = String(tabName || "").trim();
    if (["diagnosis", "draping", "face", "detail"].includes(t)) return "diagnosis";
    if (["palette", "styling"].includes(t)) return "palette";
    if (["shop", "beauty", "fashion"].includes(t)) return "shop";
    if (["match_share", "fashion-match", "share"].includes(t)) return "match_share";
    return "diagnosis";
}

function initTabs() {
    const tabsEl = $("#tabs");
    if (!tabsEl) return;
    tabsEl.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-chapter], .tab[data-tab]");
        if (!btn) return;
        const chapter = normalizeChapterTab(btn.dataset.chapter || btn.dataset.tab);
        switchToTab(chapter);
    });
}

// ─── Reset ───
function resetAll() {
    analysisResult = null; selectedFile = null; uploadedImageDataUrl = null; reportImageUrl = null;
    $("#file-input").value = "";
    $("#preview-img").classList.add("hidden");
    $("#preview-img").src = "";
    $("#upload-placeholder").classList.remove("hidden");
    const qualityEl = $("#upload-quality-checklist");
    if (qualityEl) {
        qualityEl.classList.add("hidden");
        qualityEl.innerHTML = "";
    }
    const execEl = $("#executive-summary-card");
    if (execEl) {
        execEl.classList.add("hidden");
        execEl.innerHTML = "";
    }
    $("#upload-section").classList.remove("hidden");
    $("#results-section").classList.add("hidden");
    setMobileStickyCtaVisible(false);
    $("#analyze-btn").disabled = true;
    hideError();
}

function setMobileStickyCtaVisible(visible) {
    const bar = $("#mobile-sticky-cta");
    if (bar) bar.classList.toggle("hidden", !visible);
    document.body.classList.toggle("has-mobile-cta", Boolean(visible));
}

// ─── Error ───
function showError(msg) { const el = $("#error-msg"); el.textContent = msg; el.classList.remove("hidden"); }
function hideError() { $("#error-msg").classList.add("hidden"); }

// ─── Season helpers ───
const SM = {
    spring_warm: { emoji: "🌸", ko: "봄 웜톤", en: "Spring Warm", cls: "spring", accent: "#FF8FAB", vibe: "화사한 생기와 따뜻한 에너지" },
    summer_cool: { emoji: "🌊", ko: "여름 쿨톤", en: "Summer Cool", cls: "summer", accent: "#C8A2C8", vibe: "부드러운 우아함과 차분한 세련미" },
    autumn_warm: { emoji: "🍂", ko: "가을 웜톤", en: "Autumn Warm", cls: "autumn", accent: "#CD853F", vibe: "깊은 고급스러움과 풍요로운 무드" },
    winter_cool: { emoji: "❄️", ko: "겨울 쿨톤", en: "Winter Cool", cls: "winter", accent: "#DC143C", vibe: "강렬한 카리스마와 시크한 존재감" },
};

// 8서브타입 드레이핑 정의 (리포트용)
const SUBTYPES = [
    { season: "spring_warm", num: "01", name: "밝고 화사한", bg: "#F0A08A", chips: ["#F5EDDA","#E8836B","#F5C396","#E8B44C","#7CB86C"] },
    { season: "spring_warm", num: "02", name: "생기 있는", bg: "#E8B44C", chips: ["#4CB8A8","#D86050","#E89048","#60B860","#D0A030"] },
    { season: "summer_cool", num: "03", name: "부드럽고 청순한", bg: "#B098C0", chips: ["#F0E4E8","#C088A0","#9888B0","#7898B8","#B890A4"] },
    { season: "summer_cool", num: "04", name: "차분하고 우아한", bg: "#7898B8", chips: ["#B85878","#7080B8","#8870A8","#68A8A0","#885088"] },
    { season: "autumn_warm", num: "05", name: "깊이 있는", bg: "#B86848", chips: ["#E0CCA8","#B86848","#A85838","#B89830","#A04030"] },
    { season: "autumn_warm", num: "06", name: "내추럴한", bg: "#787840", chips: ["#287060","#783040","#386828","#C87030","#288078"] },
    { season: "winter_cool", num: "07", name: "선명하고 시크한", bg: "#C01828", chips: ["#FFFFFF","#C01828","#1838A0","#007848","#3C1878"] },
    { season: "winter_cool", num: "08", name: "또렷하고 강렬한", bg: "#1A1A1A", chips: ["#D02868","#0060C0","#A01060","#007080","#008848"] },
];

// ─── Grade helper ───
function getGrade(conf) {
    if (conf >= 80) return { grade: "S", label: "매우 높음", color: "#4CAF50" };
    if (conf >= 65) return { grade: "A", label: "높음", color: "#2196F3" };
    if (conf >= 50) return { grade: "B", label: "보통", color: "#FF9800" };
    return { grade: "C", label: "낮음", color: "#EF5350" };
}
function fmt(n) { return n.toLocaleString("ko-KR"); }

// ─── Render Results ───
function renderResults() {
    const r = analysisResult;
    const s = SM[r.season_type] || SM.spring_warm;
    const conf = Math.round((r.confidence || 0) * 100);
    const confCls = conf >= 75 ? "conf-high" : conf >= 50 ? "conf-mid" : "conf-low";
    const detail = r.season_detail || s.ko;
    const conclusion = r.one_line_conclusion || "";

    // Result header with face photo
    const faceImg = uploadedImageDataUrl
        ? `<img src="${uploadedImageDataUrl}" class="result-face-img" alt="분석 사진">`
        : "";

    const g = getGrade(conf);
    const rates = r.season_rates || {};

    // 4계절 매칭률 차트 (프롬프트에서 반환 시)
    const seasons = [
        { key: "spring_warm", ...SM.spring_warm },
        { key: "summer_cool", ...SM.summer_cool },
        { key: "autumn_warm", ...SM.autumn_warm },
        { key: "winter_cool", ...SM.winter_cool },
    ];
    const hasRates = Object.keys(rates).length > 0;
    const rateChart = hasRates ? `
        <div style="margin-top:1rem;">
            <div style="font-size:0.85rem;font-weight:600;margin-bottom:0.5rem;">4계절 매칭률</div>
            ${seasons.map(ss => {
                const pct = rates[ss.key] || 0;
                const isTop = ss.key === r.season_type;
                return `<div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.4rem;">
                    <span style="font-size:0.75rem;width:60px;color:${isTop ? ss.accent : 'var(--text-sub)'};font-weight:${isTop ? '700' : '400'};">${ss.emoji} ${ss.ko.slice(0,2)}</span>
                    <div style="flex:1;height:8px;background:#F0F0F0;border-radius:4px;overflow:hidden;">
                        <div style="width:${pct}%;height:100%;background:${ss.accent};border-radius:4px;transition:width 0.8s;"></div>
                    </div>
                    <span style="font-size:0.75rem;width:32px;text-align:right;color:${isTop ? ss.accent : 'var(--text-sub)'};font-weight:${isTop ? '700' : '400'};">${pct}%</span>
                </div>`;
            }).join("")}
        </div>` : "";

    const iq = r.image_quality;
    const qualityBanner = (iq && Array.isArray(iq.warnings) && iq.warnings.length > 0) ? `
        <div class="quality-guidance-badge" style="margin-top:0.8rem;padding:0.65rem 0.85rem;border-radius:10px;background:#FFF8E1;border:1px solid #FFE082;font-size:0.78rem;color:#6D4C00;">
            <div style="font-weight:700;margin-bottom:0.25rem;">📷 촬영 환경 가이드 (참고용)</div>
            <ul style="margin:0;padding-left:1.1rem;line-height:1.45;">
                ${iq.warnings.map((w, idx) => `<li>${escHtml(w)}${iq.tips && iq.tips[idx] ? ` <span style="color:#8D6E63;">— ${escHtml(iq.tips[idx])}</span>` : ""}</li>`).join("")}
            </ul>
        </div>` : "";

    const BP = window.BeautyPremium;
    const headerEl = $("#result-header");
    if (BP && typeof BP.renderEditorialHero === "function") {
        headerEl.className = "result-header-editorial";
        headerEl.innerHTML = `
            ${BP.renderEditorialHero(r, uploadedImageDataUrl, s)}
            ${(hasRates || qualityBanner) ? `<div class="card" style="margin-top:1rem;padding:1.25rem 1.5rem;">${rateChart}${qualityBanner}</div>` : ""}
        `;
        // Wire editorial hero copy-hex pills
        headerEl.querySelectorAll("[data-copy-hex]").forEach((pill) => {
            pill.addEventListener("click", () => {
                BP.copyHexColor(pill.dataset.copyHex, pill);
            });
        });
        // Wire editorial hero quick actions
        headerEl.querySelectorAll("[data-editorial-action]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const action = btn.dataset.editorialAction;
                if (action === "draping") {
                    switchToTab("diagnosis");
                    const drapeEl = document.querySelector(".live-draping");
                    if (drapeEl) drapeEl.scrollIntoView({ behavior: "smooth", block: "start" });
                } else if (action === "fitting") {
                    switchToTab("match_share");
                    setTimeout(() => {
                        const fitEl = document.querySelector("#virtual-fitting-section");
                        if (fitEl) fitEl.scrollIntoView({ behavior: "smooth", block: "start" });
                    }, 60);
                } else if (action === "story") {
                    switchToTab("match_share");
                    setTimeout(() => {
                        const storyEl = document.querySelector(".story-picker");
                        if (storyEl) storyEl.scrollIntoView({ behavior: "smooth", block: "start" });
                    }, 60);
                } else if (action === "share") {
                    openShareModal();
                }
            });
        });
        // Keep executive summary hidden when editorial hero is active (avoid visual duplication)
        const execEl = $("#executive-summary-card");
        if (execEl) {
            execEl.classList.add("hidden");
            execEl.innerHTML = "";
        }
    } else {
        headerEl.className = "card";
        headerEl.innerHTML = `
            <div class="result-header-with-face">
                ${faceImg}
                <div class="result-header-info">
                    <div class="result-header-inner">
                        <span class="season-badge season-${s.cls}">${s.emoji} ${detail}</span>
                        <span style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:${g.color};color:white;font-weight:800;font-size:0.8rem;margin-left:0.5rem;" title="분석 등급: ${g.label}">${g.grade}</span>
                        <span style="color:var(--text-sub);font-size:0.85rem;margin-left:0.3rem;">${s.en}</span>
                    </div>
                    <div style="font-size:0.85rem;color:${s.accent};margin-top:0.4rem;font-style:italic;">${s.vibe}</div>
                    <div style="margin-top:0.8rem;">
                        <div style="display:flex;justify-content:space-between;font-size:0.85rem;">
                            <span style="font-weight:600;">분석 확신도</span>
                            <span style="color:var(--text-sub);">${conf}% (${g.label})</span>
                        </div>
                        <div class="conf-bar"><div class="conf-fill ${confCls}" style="width:${conf}%"></div></div>
                    </div>
                    ${rateChart}
                    ${qualityBanner}
                    ${conclusion ? `<div class="conclusion-box"><strong>한 줄 결론</strong> ${conclusion}</div>` : ""}
                </div>
            </div>`;
        renderExecutiveSummaryCard(r, s, conf, g, detail, conclusion);
    }

    $("#results-section").classList.remove("hidden");
    setMobileStickyCtaVisible(true);
    // 공유 버튼 표시
    const shareWrap = $("#share-wrap");
    if (shareWrap) shareWrap.style.display = "inline-block";

    // Render 4-chapter navigation
    const tabsEl = $("#tabs");
    if (tabsEl && BP && typeof BP.renderChapterNav === "function") {
        tabsEl.innerHTML = BP.renderChapterNav("diagnosis");
    } else {
        $$(".tab").forEach((t) => t.classList.remove("active"));
        if ($$(".tab")[0]) $$(".tab")[0].classList.add("active");
    }
    renderTab("diagnosis");
    $("#results-section").scrollIntoView({ behavior: "smooth", block: "start" });
}

// ─── Products Fetch Helper (shared by Executive Summary & Tabs) ───
async function fetchSeasonProducts(seasonType, gender) {
    const key = `${seasonType}|${gender || ""}`;
    if (productsCache.has(key)) return productsCache.get(key);
    const resp = await fetch(`/api/products/${seasonType}?gender=${encodeURIComponent(gender || "")}`);
    if (!resp.ok) throw new Error("제품 정보를 불러올 수 없습니다.");
    const data = await resp.json();
    productsCache.set(key, data);
    return data;
}

function pickFirstProduct(catMap, preferredOrder) {
    if (!catMap || typeof catMap !== "object") return null;
    for (const cat of preferredOrder) {
        const list = catMap[cat];
        if (Array.isArray(list) && list.length > 0) return list[0];
    }
    for (const list of Object.values(catMap)) {
        if (Array.isArray(list) && list.length > 0) return list[0];
    }
    return null;
}

function switchToTab(tabName) {
    const chapter = normalizeChapterTab(tabName);
    const tabsEl = $("#tabs");
    if (tabsEl) {
        const chapterBtns = tabsEl.querySelectorAll("[data-chapter]");
        if (chapterBtns.length > 0) {
            let matchedBtn = null;
            chapterBtns.forEach((btn) => {
                const isTarget = btn.dataset.chapter === chapter;
                btn.classList.toggle("is-active", isTarget);
                btn.classList.toggle("active", isTarget);
                btn.setAttribute("aria-selected", isTarget ? "true" : "false");
                if (isTarget) matchedBtn = btn;
            });
            renderTab(chapter);
            if (matchedBtn) {
                matchedBtn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
            }
            return;
        }
    }
    const targetBtn = document.querySelector(`.tab[data-tab="${tabName}"]`) || document.querySelector(`.tab[data-tab="${chapter}"]`);
    if (!targetBtn) return;
    $$(".tab").forEach((t) => t.classList.remove("active"));
    targetBtn.classList.add("active");
    renderTab(chapter);
    targetBtn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
}

// ─── Executive 1-Card Summary (Story Share Friendly) ───
function renderExecutiveSummaryCard(r, s, conf, g, detail, conclusion) {
    const container = $("#executive-summary-card");
    if (!container) return;

    const rawBest = (Array.isArray(r.best_colors) && r.best_colors.length > 0)
        ? r.best_colors
        : (r.draping_simulation?.good_colors || []);
    const top3Colors = rawBest.slice(0, 3);

    const swatchesHtml = top3Colors.length > 0
        ? top3Colors.map((c) => {
            const hex = (c.hex || s.accent || "#E8A0BF").toUpperCase();
            const name = c.color || c.name || "추천 컬러";
            return `
                <div class="exec-swatch">
                    <div class="exec-swatch-chip" style="background:${escHtml(hex)};"></div>
                    <div class="exec-swatch-name" title="${escHtml(name)}">${escHtml(name)}</div>
                    <div class="exec-swatch-hex">${escHtml(hex)}</div>
                </div>`;
        }).join("")
        : `<div style="font-size:0.78rem;color:var(--text-sub);grid-column:1/-1;">추천 컬러 정보를 불러오는 중입니다.</div>`;

    container.innerHTML = `
        <div class="exec-summary-card" id="exec-summary-capture">
            <div class="exec-summary-accent-bar" style="background:linear-gradient(90deg, ${s.accent}, var(--primary-dark));"></div>
            <div class="exec-summary-inner">
                <div class="exec-summary-top">
                    <div>
                        <div class="exec-summary-eyebrow">1-Card Executive Summary</div>
                        <div class="exec-summary-season-row">
                            <span class="exec-summary-season">${s.emoji} ${escHtml(detail)}</span>
                            <span class="exec-summary-season-en">${escHtml(s.en)}</span>
                        </div>
                    </div>
                    <div class="exec-conf-badge" title="분석 확신도 ${conf}% (${g.label})">
                        <span class="exec-conf-dot" style="background:${g.color};"></span>
                        <span>확신도 ${conf}% · ${g.grade}등급</span>
                    </div>
                </div>

                <div class="exec-conclusion" style="border-left-color:${s.accent};">
                    ${escHtml(conclusion || s.vibe)}
                </div>

                <div class="exec-summary-grid">
                    <div>
                        <div class="exec-block-label">Best 3 컬러</div>
                        <div class="exec-swatches">${swatchesHtml}</div>
                    </div>
                    <div>
                        <div class="exec-block-label">Top 2 추천 아이템</div>
                        <div class="exec-top2-grid" id="exec-summary-top2">
                            <div class="exec-item-card" style="cursor:default;">
                                <div class="exec-item-tag">💄 뷰티 TOP 1</div>
                                <div class="exec-item-brand">불러오는 중...</div>
                            </div>
                            <div class="exec-item-card" style="cursor:default;">
                                <div class="exec-item-tag">👗 패션 TOP 1</div>
                                <div class="exec-item-brand">불러오는 중...</div>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="exec-summary-footer">
                    <span class="exec-summary-brand">Beauty AI Analyze · beauty-ai-analyze.onrender.com</span>
                    <div class="exec-summary-actions" data-html2canvas-ignore="true">
                        <button type="button" id="save-summary-card-btn" class="btn-summary-save">요약 카드 저장 / 공유</button>
                        <button type="button" id="share-summary-modal-btn" class="btn-summary-share">SNS 공유</button>
                    </div>
                </div>
            </div>
        </div>
    `;
    container.classList.remove("hidden");

    const saveBtn = $("#save-summary-card-btn");
    if (saveBtn) saveBtn.addEventListener("click", saveOrShareExecutiveSummary);
    const shareModalBtn = $("#share-summary-modal-btn");
    if (shareModalBtn) shareModalBtn.addEventListener("click", openShareModal);

    // Hydrate Top 2 items (1 beauty + 1 fashion) asynchronously
    hydrateExecutiveTop2(r);
}

async function hydrateExecutiveTop2(r) {
    const top2El = $("#exec-summary-top2");
    if (!top2El || !r?.season_type) return;

    const gender = (document.getElementById("prof-gender") || {}).value || "";
    try {
        const data = await fetchSeasonProducts(r.season_type, gender);
        // Guard against stale async resolution if user reset or ran a new analysis
        if (!analysisResult || analysisResult !== r) return;

        const topBeauty = pickFirstProduct(data.beauty, ["lip", "cheek", "eye", "base"]);
        const topFashion = pickFirstProduct(data.fashion, ["top", "outer", "bottom"]);

        const renderMiniItem = (tag, item, tabTarget) => {
            if (!item) {
                return `<div class="exec-item-card" style="cursor:default;">
                    <div class="exec-item-tag">${tag}</div>
                    <div class="exec-item-name">추천 준비 중</div>
                </div>`;
            }
            const dot = item.color_hex
                ? `<span class="fashion-color" style="background:${escHtml(item.color_hex)};width:11px;height:11px;"></span>`
                : "";
            const priceText = typeof item.price === "number" ? `${fmt(item.price)}원` : "";
            return `<button type="button" class="exec-item-card" data-jump-tab="${tabTarget}">
                <div>
                    <div class="exec-item-tag">${tag}</div>
                    <div class="exec-item-brand">${escHtml(item.brand || "")}</div>
                    <div class="exec-item-name">${dot}${escHtml(item.name || "")}</div>
                </div>
                ${priceText ? `<div class="exec-item-price">${priceText}</div>` : ""}
            </button>`;
        };

        top2El.innerHTML =
            renderMiniItem("💄 뷰티 TOP 1", topBeauty, "beauty") +
            renderMiniItem("👗 패션 TOP 1", topFashion, "fashion");

        top2El.querySelectorAll("[data-jump-tab]").forEach((btn) => {
            btn.addEventListener("click", () => switchToTab(btn.dataset.jumpTab));
        });
    } catch {
        if (!top2El) return;
        top2El.innerHTML = `
            <button type="button" class="exec-item-card" data-jump-tab="beauty">
                <div class="exec-item-tag">💄 뷰티 추천</div>
                <div class="exec-item-name">뷰티 탭에서 확인하기 →</div>
            </button>
            <button type="button" class="exec-item-card" data-jump-tab="fashion">
                <div class="exec-item-tag">👗 패션 추천</div>
                <div class="exec-item-name">패션 탭에서 확인하기 →</div>
            </button>`;
        top2El.querySelectorAll("[data-jump-tab]").forEach((btn) => {
            btn.addEventListener("click", () => switchToTab(btn.dataset.jumpTab));
        });
    }
}

async function saveOrShareExecutiveSummary() {
    const BP = window.BeautyPremium;
    if (BP && typeof BP.downloadStoryTemplate === "function" && analysisResult) {
        const s = SM[analysisResult.season_type] || SM.spring_warm;
        try {
            await BP.downloadStoryTemplate("editorial", analysisResult, uploadedImageDataUrl, s);
            gEvent("summary_card_download", { season_type: analysisResult.season_type, template: "editorial" });
            return;
        } catch (e) {
            console.warn("Story template download fallback:", e);
        }
    }
    const captureEl = $("#exec-summary-capture");
    const btn = $("#save-summary-card-btn");
    if (!captureEl || !btn || !analysisResult) return;

    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = "카드 생성 중...";

    try {
        if (typeof html2canvas !== "function") {
            openShareModal();
            return;
        }
        const canvas = await html2canvas(captureEl, {
            scale: 2,
            useCORS: true,
            allowTaint: true,
            backgroundColor: "#FFFFFF",
        });

        const filename = `personal_color_summary_${analysisResult.season_type || "card"}.png`;
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));

        // Prefer native Web Share with image file when supported (mobile story-share friendly)
        if (blob && navigator.canShare && typeof File === "function") {
            const file = new File([blob], filename, { type: "image/png" });
            if (navigator.canShare({ files: [file] })) {
                try {
                    const s = SM[analysisResult.season_type] || SM.spring_warm;
                    await navigator.share({
                        title: `나의 퍼스널컬러: ${analysisResult.season_detail || s.ko}`,
                        text: analysisResult.one_line_conclusion || "Beauty AI Analyze 퍼스널컬러 요약 카드",
                        files: [file],
                    });
                    gEvent("summary_card_share", { season_type: analysisResult.season_type });
                    return;
                } catch (shareErr) {
                    if (shareErr && shareErr.name === "AbortError") return;
                }
            }
        }

        // Fallback: direct PNG download
        const link = document.createElement("a");
        link.download = filename;
        link.href = canvas.toDataURL("image/png");
        link.click();
        gEvent("summary_card_download", { season_type: analysisResult.season_type });
        btn.textContent = "저장 완료!";
        setTimeout(() => { btn.textContent = originalText; }, 1800);
        return;
    } catch (e) {
        alert("요약 카드 생성 중 오류가 발생했습니다: " + e.message);
    } finally {
        btn.disabled = false;
        if (btn.textContent === "카드 생성 중...") btn.textContent = originalText;
    }
}

// ─── Tab / 4-Chapter Renderer ───
function renderTab(tab) {
    const el = $("#tab-content");
    const r = analysisResult;
    if (!r || !el) return;
    const chapter = normalizeChapterTab(tab);
    const BP = window.BeautyPremium;
    const s = SM[r.season_type] || SM.spring_warm;

    if (!BP) {
        switch (tab) {
            case "draping": el.innerHTML = renderDraping(r); break;
            case "face": el.innerHTML = renderFace(r); break;
            case "palette": renderPalette(el, r); break;
            case "styling": el.innerHTML = renderStyling(r); break;
            case "beauty": renderProducts(el, r, "beauty"); break;
            case "fashion": renderProducts(el, r, "fashion"); break;
            case "detail": el.innerHTML = renderDetail(r); break;
            case "fashion-match": {
                const VF = window.BeautyVirtualFitting;
                const prof = _getVirtualFittingProfile();
                el.innerHTML = `${VF ? VF.renderVirtualFittingSection(r, s, prof) : ""}${renderFashionMatch(r)}`;
                if (VF) VF.initVirtualFitting(el, r, { profile: prof });
                initFashionMatchUpload();
                break;
            }
            default: el.innerHTML = renderDraping(r); break;
        }
        return;
    }

    switch (chapter) {
        case "diagnosis": {
            el.innerHTML = `
                ${BP.renderLivePhotoDraping(r, uploadedImageDataUrl, s)}
                <div style="margin-top:1.25rem;">${renderFace(r)}</div>
                <div style="margin-top:1.25rem;">${BP.renderDetailAccordion(r, s)}</div>
            `;
            BP.initLiveDraping(el, r, uploadedImageDataUrl);
            break;
        }
        case "palette": {
            el.innerHTML = `
                ${BP.renderPantonePaletteSection(r, s)}
                <div style="margin-top:1.25rem;">${renderStyling(r)}</div>
                <div id="api-palette-slot" style="margin-top:1.25rem;"></div>
            `;
            BP.initPantonePalette(el);
            const slot = $("#api-palette-slot");
            if (slot) renderPalette(slot, r);
            break;
        }
        case "shop": {
            renderLookbookChapter(el, r);
            break;
        }
        case "match_share": {
            const BW = window.BeautyWardrobe;
            const VF = window.BeautyVirtualFitting;
            const prof = _getVirtualFittingProfile();
            el.innerHTML = `
                ${VF ? `<div id="virtual-fitting-slot">${VF.renderVirtualFittingSection(r, s, prof)}</div>` : ""}
                <div style="margin-top:1.25rem;">${renderFashionMatch(r)}</div>
                <div style="margin-top:1.25rem;">${BP.renderStoryTemplatePicker(r, uploadedImageDataUrl, s)}</div>
                ${typeof BP.renderPremiumStyleBookCard === "function" ? `<div style="margin-top:1.25rem;">${BP.renderPremiumStyleBookCard(r, s)}</div>` : ""}
                ${BW ? `<div id="wardrobe-slot" style="margin-top:1.25rem;">${BW.renderWardrobePanel(r, s)}</div>` : ""}
            `;
            if (VF) {
                const vfSlot = el.querySelector("#virtual-fitting-slot") || el;
                VF.initVirtualFitting(vfSlot, r, { profile: prof });
            }
            BP.initStoryTemplatePicker(el, r, uploadedImageDataUrl, s);
            if (typeof BP.initPremiumStyleBook === "function") {
                BP.initPremiumStyleBook(el, r, s);
            }
            initFashionMatchUpload();
            if (BW) {
                const wardrobeSlot = el.querySelector("#wardrobe-slot") || el;
                BW.initWardrobePanel(wardrobeSlot, r, {
                    seasonMeta: s,
                    onJumpToShop: (catKey) => {
                        pendingShopCategory = catKey || "all";
                        switchToTab("shop");
                    },
                });
            }
            break;
        }
    }
}

function _getVirtualFittingProfile() {
    const gender = ($("#prof-gender") || {}).value || "";
    const body = ($("#prof-body") || {}).value || "";
    const rawH = ($("#prof-height") || {}).value || "";
    const rawW = ($("#prof-weight") || {}).value || "";
    const parseRangeMid = (val) => {
        const nums = String(val).match(/\d+/g);
        if (!nums || nums.length === 0) return null;
        if (nums.length >= 2) return Math.round((Number(nums[0]) + Number(nums[1])) / 2);
        return Number(nums[0]);
    };
    return {
        gender,
        body,
        heightCm: parseRangeMid(rawH),
        weightKg: parseRangeMid(rawW),
    };
}

let pendingShopCategory = "";

async function renderLookbookChapter(el, r) {
    const BP = window.BeautyPremium;
    el.innerHTML = `<div class="card"><div class="loading-content"><div class="spinner"></div><p style="margin-top:0.6rem;color:var(--text-sub);font-size:0.85rem;">올리브영·무신사 맞춤 룩북을 불러오는 중...</p></div></div>`;
    try {
        const gender = (document.getElementById("prof-gender") || {}).value || "";
        const data = await fetchSeasonProducts(r.season_type, gender);
        if (!analysisResult || analysisResult !== r) return;
        const helpers = {
            appendUtm,
            fmt,
            trackClick,
            getBrandMonogram,
            getCategorySilhouetteSvg,
        };
        el.innerHTML = BP.renderLookbookShop(data, r, helpers);
        BP.initLookbookFilters(el, helpers);
        if (pendingShopCategory) {
            const targetCat = pendingShopCategory;
            pendingShopCategory = "";
            const catBtn = el.querySelector(`[data-filter-category="${CSS.escape ? CSS.escape(targetCat) : targetCat}"]`);
            if (catBtn) catBtn.click();
            if (typeof el.scrollIntoView === "function") {
                el.scrollIntoView({ behavior: "smooth", block: "start" });
            }
        }
    } catch {
        el.innerHTML = `<div class="card"><p>추천 제품 정보를 불러올 수 없습니다.</p></div>`;
    }
}

// ── Draping (1-1a: 4계절 비교 카드 + 드레이핑) ──
function renderDraping(r) {
    const d = r.draping_simulation || {};
    const goodC = d.good_colors || [];
    const badC = d.bad_colors || [];
    const rates = r.season_rates || {};
    const keywords = r.season_keywords || {};
    const faceUrl = uploadedImageDataUrl || "";

    // 4계절 비교 카드
    const seasonCards = [
        { key: "spring_warm", ...SM.spring_warm },
        { key: "summer_cool", ...SM.summer_cool },
        { key: "autumn_warm", ...SM.autumn_warm },
        { key: "winter_cool", ...SM.winter_cool },
    ].map(ss => {
        const pct = rates[ss.key] || 0;
        const isTop = ss.key === r.season_type;
        const stars = Math.round(pct / 20);
        const kw = keywords[ss.key] || ss.vibe;
        const matchLabel = pct >= 80 ? "매우 잘 어울림" : pct >= 60 ? "잘 어울림" : pct >= 40 ? "보통" : "덜 어울림";
        return `<div style="text-align:center;padding:0.6rem;border-radius:12px;border:2px solid ${isTop ? ss.accent : '#E8E8E8'};background:${isTop ? ss.accent+'10' : '#fff'};position:relative;min-width:0;">
            ${isTop ? '<div style="position:absolute;top:-10px;left:50%;transform:translateX(-50%);background:'+ss.accent+';color:white;font-size:0.65rem;font-weight:700;padding:2px 8px;border-radius:10px;">BEST MATCH</div>' : ''}
            <div style="width:100%;height:80px;background:${ss.accent};border-radius:8px;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;margin-top:${isTop?'4px':'0'};">
                ${faceUrl ? `<img src="${faceUrl}" style="width:60px;height:60px;object-fit:cover;border-radius:50%;border:2px solid white;margin-bottom:4px;">` : ''}
            </div>
            <div style="font-size:0.75rem;font-weight:700;color:${ss.accent};margin-top:0.4rem;">${ss.emoji} ${ss.ko}</div>
            <div style="font-size:0.65rem;color:var(--text-sub);margin-top:0.15rem;">${kw}</div>
            <div style="font-size:0.7rem;color:#FFB300;margin-top:0.2rem;">${'★'.repeat(stars)}${'☆'.repeat(5-stars)}</div>
            <div style="font-size:0.62rem;color:var(--text-sub);">어울림: ${matchLabel}</div>
        </div>`;
    }).join("");

    // 드레이핑 Best/Worst with face
    const drapCard = (c, border) => `<div style="text-align:center;flex:1;min-width:0;display:flex;flex-direction:column;">
        <div style="height:70px;background:${c.hex};border-radius:8px;display:flex;align-items:flex-end;justify-content:center;border:2px solid ${border};">
            ${faceUrl ? `<img src="${faceUrl}" style="width:50px;height:50px;object-fit:cover;border-radius:50%;border:2px solid white;margin-bottom:4px;">` : ''}
        </div>
        <div style="font-size:0.72rem;font-weight:700;margin-top:4px;">${c.color}</div>
        <div style="font-size:0.65rem;color:var(--text-sub);line-height:1.3;margin-top:2px;min-height:2.6em;">${c.effect}</div>
    </div>`;

    // Best/Worst 큰 컬러바 (1-2)
    const best = r.best_colors || [], worst = r.worst_colors || [];
    const colorBarItem = (c) => `<div style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.5rem;">
        <div style="width:60px;height:20px;border-radius:6px;background:${c.hex};border:1px solid #e0e0e0;flex-shrink:0;"></div>
        <span style="font-size:0.8rem;font-weight:600;">${c.color}</span>
        <span style="font-size:0.72rem;color:var(--text-sub);">${c.reason || ''}</span>
    </div>`;

    return `
    <!-- 4계절 비교 -->
    <div class="card">
        <h3 class="section-title">4계절 비교</h3>
        <p class="section-sub">가장 잘 어울리는 컬러를 찾아보세요.</p>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:0.6rem;">${seasonCards}</div>
    </div>

    <!-- 컬러 드레이핑 -->
    <div class="card" style="margin-top:1rem;">
        <h3 class="section-title">컬러 드레이핑 시뮬레이션</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;align-items:start;">
            <div>
                <p style="font-weight:700;color:var(--green);margin-bottom:0.8rem;font-size:0.9rem;">잘 어울리는 컬러 (BEST 4)</p>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;grid-auto-rows:1fr;">${goodC.slice(0,4).map(c => drapCard(c,'#4CAF50')).join('')}</div>
            </div>
            <div>
                <p style="font-weight:700;color:var(--red);margin-bottom:0.8rem;font-size:0.9rem;">안 어울리는 컬러 (WORST 4)</p>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;grid-auto-rows:1fr;">${badC.slice(0,4).map(c => drapCard(c,'#EF5350')).join('')}</div>
            </div>
        </div>
    </div>

    <!-- 추천 & 비추천 컬러 바 -->
    ${best.length ? `<div class="card" style="margin-top:1rem;">
        <h3 class="section-title">추천 & 피해야 할 컬러</h3>
        <div class="colors-grid">
            <div>
                <p style="font-weight:700;color:var(--green);margin-bottom:0.6rem;">BEST 5</p>
                ${best.map(colorBarItem).join('')}
            </div>
            <div>
                <p style="font-weight:700;color:var(--red);margin-bottom:0.6rem;">WORST</p>
                ${worst.map(colorBarItem).join('')}
            </div>
        </div>
    </div>` : ''}`;
}

// ── Face (1-1b: 레이더 차트 + 개선) ──
function drawRadarSVG(radar) {
    if (!radar) return "";
    const labels = ["밝기","채도","대비","온기","선명도"];
    const keys = ["brightness","saturation","contrast","warmth","clarity"];
    const vals = keys.map(k => (radar[k] || 3));
    const cx = 90, cy = 90, R = 55;
    const angleStep = (2 * Math.PI) / 5;
    const startAngle = -Math.PI / 2;

    // 배경 오각형 (5단계)
    let bgLines = "";
    for (let lv = 1; lv <= 5; lv++) {
        const r = R * lv / 5;
        const pts = Array.from({length:5}, (_,i) => {
            const a = startAngle + i * angleStep;
            return `${cx + r*Math.cos(a)},${cy + r*Math.sin(a)}`;
        }).join(" ");
        bgLines += `<polygon points="${pts}" fill="none" stroke="#E8E8E8" stroke-width="0.5"/>`;
    }

    // 축 선
    let axisLines = "";
    for (let i = 0; i < 5; i++) {
        const a = startAngle + i * angleStep;
        axisLines += `<line x1="${cx}" y1="${cy}" x2="${cx+R*Math.cos(a)}" y2="${cy+R*Math.sin(a)}" stroke="#E8E8E8" stroke-width="0.5"/>`;
    }

    // 데이터 폴리곤
    const dataPts = vals.map((v, i) => {
        const r = R * v / 5;
        const a = startAngle + i * angleStep;
        return `${cx + r*Math.cos(a)},${cy + r*Math.sin(a)}`;
    }).join(" ");

    // 라벨
    const labelEls = labels.map((lb, i) => {
        const a = startAngle + i * angleStep;
        const lr = R + 18;
        const x = cx + lr * Math.cos(a);
        const y = cy + lr * Math.sin(a);
        return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" font-size="8" fill="#6B6B6B" font-weight="600">${lb}</text>`;
    }).join("");

    return `<svg viewBox="0 0 180 180" style="width:180px;height:180px;">
        ${bgLines}${axisLines}
        <polygon points="${dataPts}" fill="rgba(232,160,191,0.25)" stroke="#E8A0BF" stroke-width="1.5"/>
        ${labelEls}
    </svg>`;
}

function renderFace(r) {
    const f = r.face_analysis || {};
    const radar = r.face_radar || {};
    const faceUrl = uploadedImageDataUrl || "";
    const radarSVG = drawRadarSVG(radar);

    return `<div class="card">
        <h3 class="section-title">얼굴 인상 분석</h3>
        <div style="display:flex;gap:1.5rem;align-items:flex-start;margin-bottom:1.5rem;">
            ${faceUrl ? `<img src="${faceUrl}" style="width:140px;height:140px;object-fit:cover;border-radius:16px;border:3px solid var(--border);flex-shrink:0;">` : ''}
            <div style="flex:1;">
                <div class="face-grid" style="margin-bottom:0;">
                    <div class="analysis-block" style="border-left-color:#FFB6C1"><strong>피부</strong>${hexToChip(f.skin)}</div>
                    <div class="analysis-block" style="border-left-color:#87CEEB"><strong>눈동자</strong>${hexToChip(f.eyes)}</div>
                    <div class="analysis-block" style="border-left-color:#DEB887"><strong>머리카락</strong>${hexToChip(f.hair)}</div>
                    <div class="analysis-block" style="border-left-color:#C0C0C0"><strong>대비감</strong>${hexToChip(f.face_contrast)}</div>
                </div>
            </div>
        </div>
        <div style="display:flex;gap:1.5rem;align-items:flex-start;">
            ${radarSVG ? `<div style="text-align:center;flex-shrink:0;">
                <div style="font-size:0.8rem;font-weight:700;margin-bottom:0.3rem;">얼굴 분석 차트</div>
                ${radarSVG}
            </div>` : ''}
            <div style="flex:1;">
                <div class="strength-box" style="margin-bottom:0.6rem;"><h4>나의 강점</h4><ul>${(f.strengths || []).map(s => `<li>${s}</li>`).join("") || "<li>-</li>"}</ul></div>
                <div class="improve-box"><h4>보완 포인트</h4><ul>${(f.improvements || []).map(s => `<li>${s}</li>`).join("") || "<li>-</li>"}</ul></div>
            </div>
        </div>
    </div>`;
}

// ── Palette ──
async function renderPalette(el, r) {
    el.innerHTML = `<div class="card"><div class="loading-content"><div class="spinner"></div></div></div>`;
    try {
        const resp = await fetch(`/api/palettes/${r.season_type}`);
        const data = await resp.json();
        const s = SM[r.season_type];
        const sw = (arr) => (arr || []).map((c) => `<div class="swatch"><div class="swatch-tooltip">${c.name} (${c.hex})</div><div class="swatch-color" style="background:${c.hex}"></div><div class="swatch-name">${c.name}</div></div>`).join("");
        const swWorst = (arr) => (arr || []).map((c) => `<div class="swatch"><div class="swatch-tooltip">${c.name} (${c.hex})</div><div class="swatch-color" style="background:${c.hex};opacity:0.7;"></div><div class="swatch-name">${c.name}</div></div>`).join("");
        const catRow = (label, arr) => !arr?.length ? "" : `
            <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.6rem;">
                <span style="font-size:0.75rem;font-weight:700;width:55px;flex-shrink:0;color:var(--text-sub);">${label}</span>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${arr.map(c => `<div style="text-align:center;" title="${c.name} (${c.hex})">
                        <div style="width:28px;height:28px;border-radius:50%;background:${c.hex};border:2px solid #e0e0e0;"></div>
                        <div style="font-size:0.6rem;color:var(--text-sub);margin-top:2px;max-width:36px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${c.name}</div>
                    </div>`).join("")}
                </div>
            </div>`;
        const hasCats = data.base || data.main || data.neutral;
        el.innerHTML = `<div class="card">
            <h3 class="section-title">${s.emoji} ${data.name || s.ko} 컬러 팔레트</h3>
            ${hasCats ? `
                <p style="font-weight:700;margin-bottom:0.3rem;">추천 컬러 팔레트</p>
                <p style="font-size:0.75rem;color:var(--text-sub);margin-bottom:0.8rem;line-height:1.6;">※ 아래 컬러는 아이섀도 메이크업에 활용하기 좋은 추천 색상 조합입니다.</p>
                <div style="background:var(--bg);border-radius:12px;padding:1rem;margin-bottom:0.6rem;">
                    ${catRow("섀도 베이스", data.base)}
                    ${catRow("메인", data.main)}
                    ${catRow("포인트", data.point)}
                    ${catRow("뉴트럴", data.neutral)}
                </div>
                <div style="font-size:0.7rem;color:#999;line-height:1.7;padding:0.6rem 0.8rem;background:#F8F8F8;border-radius:8px;margin-bottom:1.2rem;">
                    <b>섀도 베이스</b> · 눈두덩 전체에 넓게 펴 바르는 아이섀도 밑색<br>
                    <b>메인</b> · 메이크업의 중심이 되는 대표 색상<br>
                    <b>포인트</b> · 눈꼬리, 삼각존 등에 강조로 사용하는 색상<br>
                    <b>뉴트럴</b> · 음영·블렌딩에 활용하는 자연스러운 보조 색상
                </div>
            ` : ""}
            <p style="font-weight:700;color:var(--green);margin-bottom:0.8rem;">Best Colors</p>
            <div class="palette-wrap">${sw(data.best)}</div>
            <hr style="border:none;border-top:1px solid var(--border);margin:1.5rem 0;">
            <p style="font-weight:700;color:var(--red);margin-bottom:0.4rem;">Worst Colors</p>
            <p style="font-size:0.78rem;color:var(--text-sub);margin-bottom:0.8rem;">이 컬러들은 얼굴이 칙칙하거나 피곤해 보일 수 있어 피하는 것이 좋습니다.</p>
            <div class="palette-wrap">${swWorst(data.worst)}</div></div>`;
    } catch { el.innerHTML = `<div class="card"><p>팔레트를 불러올 수 없습니다.</p></div>`; }
}

// ── Styling (1-1c: 메이크업 포인트 + 1-1d: 팔레트 3행 + 1-3: 패션 원형칩) ──
function renderStyling(r) {
    const st = r.styling || {}, s = SM[r.season_type] || {};

    // 메이크업 포인트 카드 (아이콘 + 설명)
    const makeupCards = [
        { icon: "💧", label: "베이스", text: st.makeup_base || "" },
        { icon: "👁", label: "아이섀도", text: st.makeup_eyeshadow || "" },
        { icon: "🩷", label: "치크", text: st.makeup_blush || "" },
        { icon: "💋", label: "립", text: st.makeup_lip || "" },
    ].map(m => `<div style="background:var(--bg);border-radius:12px;padding:0.8rem;text-align:center;">
        <div style="font-size:1.5rem;margin-bottom:0.3rem;">${m.icon}</div>
        <div style="font-size:0.8rem;font-weight:700;margin-bottom:0.3rem;">${m.label}</div>
        <div style="font-size:0.75rem;color:var(--text-sub);line-height:1.5;">${hexToChip(m.text)}</div>
    </div>`).join("");

    // 스타일링 활용 가이드
    const guideItems = [
        st.styling_tip ? { icon: "💡", label: "스타일링 팁", text: st.styling_tip } : null,
        st.fashion_combinations ? null : null,
    ].filter(Boolean);


    return `<div class="card">
        <h3 class="section-title">스타일링 제안</h3>

        <p style="font-weight:700;margin-bottom:0.8rem;">메이크업 포인트</p>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:0.6rem;margin-bottom:1.2rem;">
            ${makeupCards}
        </div>

        <p style="font-weight:700;margin-bottom:0.8rem;">헤어컬러</p>
        <div class="hair-grid">
            <div class="hair-good"><p>추천</p><p style="font-size:0.85rem;line-height:1.6">${hexToChip(st.hair_recommended)}</p></div>
            <div class="hair-bad"><p>피하기</p><p style="font-size:0.85rem;line-height:1.6">${hexToChip(st.hair_avoid)}</p></div>
        </div>

        <p style="font-weight:700;margin-bottom:0.8rem;">패션 색 조합</p>
        <div class="analysis-block" style="border-left-color:${s.accent || 'var(--primary)'}">${hexToChip(st.fashion_combinations)}</div>

        ${(st.accessory_metal || st.accessory_colors) ? `
        <p style="font-weight:700;margin-bottom:0.8rem;">악세사리</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.6rem;margin-bottom:1.2rem;">
            ${st.accessory_metal ? `<div style="background:var(--bg);border-radius:12px;padding:0.8rem;">
                <div style="font-size:0.8rem;font-weight:700;margin-bottom:0.3rem;">추천 금속 톤</div>
                <div style="font-size:0.75rem;color:var(--text-sub);line-height:1.5;">${hexToChip(st.accessory_metal)}</div>
            </div>` : ""}
            ${st.accessory_colors ? `<div style="background:var(--bg);border-radius:12px;padding:0.8rem;">
                <div style="font-size:0.8rem;font-weight:700;margin-bottom:0.3rem;">추천 컬러</div>
                <div style="font-size:0.75rem;color:var(--text-sub);line-height:1.5;">${hexToChip(st.accessory_colors)}</div>
            </div>` : ""}
        </div>` : ""}

    </div>`;
}

// ── Products ──
const BEAUTY_CATS = { lip: "Lip — 립 메이크업", eye: "Eye — 아이 메이크업", cheek: "Cheek — 치크 & 블러셔", base: "Base — 베이스 메이크업" };
const FASHION_CATS = { top: "Top — 상의", bottom: "Bottom — 하의", outer: "Outer — 아우터" };
const BC = { "롬앤":"#C96A73","페리페라":"#D88296","클리오":"#8B6914","맥":"#1C1917","에스티 로더":"#1D3557","라네즈":"#4A7C9B","샤넬":"#1C1917","디올":"#2C2A29","웨이크메이크":"#C47D6E","힌스":"#B5836B","퓌":"#D48C9C","홀리카홀리카":"#C98878","크리니크":"#B87D7B","글린트":"#C8A382","무신사 스탠다드":"#2B2927","커버낫":"#3A4A5E","UNIQLO":"#9E2A2B","ZARA":"#1C1917","COS":"#4A4642","H&M":"#9E2A2B","MANGO":"#2B2927" };

function isSafeHttpUrl(url) {
    const raw = String(url || "").trim();
    if (!raw) return false;
    try {
        const parsed = new URL(raw);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
        return false;
    }
}

function isSafeHexColor(hex) {
    const raw = String(hex || "").trim();
    return /^#[0-9A-Fa-f]{3}([0-9A-Fa-f]{3})?$/.test(raw) ? raw : "#B8965A";
}

function normalizeProductCategory(rawCategory, type) {
    const raw = String(rawCategory || "").trim().toLowerCase();
    if (["lip", "eye", "cheek", "base", "top", "bottom", "outer"].includes(raw)) return raw;
    if (raw.includes("립")) return "lip";
    if (raw.includes("아이") || raw.includes("섀도")) return "eye";
    if (raw.includes("치크") || raw.includes("블러셔")) return "cheek";
    if (raw.includes("베이스") || raw.includes("쿠션") || raw.includes("파운데이션")) return "base";
    if (raw.includes("상의")) return "top";
    if (raw.includes("하의") || raw.includes("팬츠") || raw.includes("데님")) return "bottom";
    if (raw.includes("아우터") || raw.includes("코트") || raw.includes("자켓")) return "outer";
    return type === "fashion" ? "top" : "lip";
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

function getCategorySilhouetteSvg(catKey) {
    const common = 'class="product-silhouette-svg" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    switch (catKey) {
        case "lip":
            return `<svg ${common}><rect x="24" y="34" width="16" height="20" rx="2"/><rect x="26" y="24" width="12" height="10"/><path d="M27 24V15c0-3 2.5-6 5-7 2.5 1 5 4 5 7v9"/><line x1="24" y1="40" x2="40" y2="40"/></svg>`;
        case "eye":
            return `<svg ${common}><rect x="12" y="18" width="40" height="28" rx="4"/><rect x="17" y="23" width="12" height="8" rx="1.5"/><rect x="35" y="23" width="12" height="8" rx="1.5"/><rect x="17" y="34" width="12" height="8" rx="1.5"/><rect x="35" y="34" width="12" height="8" rx="1.5"/></svg>`;
        case "cheek":
            return `<svg ${common}><circle cx="32" cy="34" r="16"/><circle cx="32" cy="34" r="10"/><path d="M25 18c2.2-2.8 4.6-4 7-4s4.8 1.2 7 4"/></svg>`;
        case "base":
            return `<svg ${common}><rect x="22" y="22" width="20" height="30" rx="4"/><rect x="26" y="14" width="12" height="8" rx="1.5"/><line x1="29" y1="14" x2="29" y2="10"/><line x1="35" y1="14" x2="35" y2="10"/><line x1="26" y1="10" x2="38" y2="10"/><line x1="22" y1="32" x2="42" y2="32"/></svg>`;
        case "top":
            return `<svg ${common}><path d="M22 14l-10 7 5 9 6-3v24h18V27l6 3 5-9-10-7c-2.5 3.2-6 4.5-10 4.5S24.5 17.2 22 14z"/></svg>`;
        case "bottom":
            return `<svg ${common}><path d="M20 12h24l3 40h-11l-4-24-4 24H17l3-40z"/><line x1="20" y1="18" x2="44" y2="18"/></svg>`;
        case "outer":
            return `<svg ${common}><path d="M23 12l-11 7 4 31h8V30l8 22 8-22v20h8l4-31-11-7-9 10-9-10z"/><line x1="32" y1="22" x2="32" y2="52"/></svg>`;
        default:
            return `<svg ${common}><rect x="18" y="16" width="28" height="32" rx="4"/><circle cx="32" cy="32" r="7"/></svg>`;
    }
}

function renderProductPlaceholder(brand, catKey, safeColorHex, hidden) {
    const monogram = getBrandMonogram(brand);
    const hiddenCls = hidden ? " hidden" : "";
    return `<div class="product-placeholder${hiddenCls}">
        <div class="product-placeholder-aura" style="background:${safeColorHex};"></div>
        ${getCategorySilhouetteSvg(catKey)}
        <div class="product-placeholder-meta">
            <span class="product-placeholder-swatch" style="background:${safeColorHex};"></span>
            <span class="product-placeholder-monogram">${escapeHtml(monogram)}</span>
        </div>
    </div>`;
}

function productCard(item, type, categoryKey) {
    const brand = String(item.brand || "").trim();
    const name = String(item.name || "").trim();
    const reason = String(item.reason || "").trim();
    const rawCategory = String(item.category || categoryKey || "").trim();
    const catKey = normalizeProductCategory(categoryKey || item.category, type);
    const safeColorHex = isSafeHexColor(item.color_hex || BC[brand] || "#B8965A");
    const isFashion = type === "fashion";
    const retailerBadge = isFashion ? "MUSINSA" : "OLIVE YOUNG";
    const ctaLabel = isFashion ? "무신사에서 구매 ↗" : "올리브영에서 구매 ↗";

    const rawImg = String(item.image_url || "").trim();
    const safeImg = isSafeHttpUrl(rawImg) ? rawImg : "";

    const mediaInner = safeImg
        ? `<img src="${escapeHtml(safeImg)}" class="product-photo" referrerpolicy="no-referrer" loading="lazy" alt="${escapeHtml(name)}" onerror="this.hidden=true;this.nextElementSibling.classList.remove('hidden');">${renderProductPlaceholder(brand, catKey, safeColorHex, true)}`
        : renderProductPlaceholder(brand, catKey, safeColorHex, false);

    const dot = isFashion && item.color_hex
        ? `<span class="fashion-color" style="background:${safeColorHex}"></span>`
        : "";

    const season = analysisResult?.season_type || "";
    const rawBuyUrl = String(item.buy_url || "").trim();
    const utmUrl = isSafeHttpUrl(rawBuyUrl) ? appendUtm(rawBuyUrl, season) : "";
    const priceNum = Number(item.price) || 0;
    const buyBtn = utmUrl
        ? `<a href="${escapeHtml(utmUrl)}" target="_blank" rel="noopener noreferrer" class="buy-link ${isFashion ? "buy-link-fashion" : "buy-link-beauty"}" data-brand="${escapeHtml(brand)}" data-name="${escapeHtml(name)}" data-category="${escapeHtml(rawCategory)}" data-price="${priceNum}" onclick="trackClick(this.dataset.brand,this.dataset.name,this.dataset.category,Number(this.dataset.price)||0)">${ctaLabel}</a>`
        : "";

    const trendingBadge = item.is_trending
        ? `<span class="product-trending-badge">🔥 인기 급상승</span>`
        : "";

    return `<div class="product-card">
        <div class="product-img${safeImg ? " has-photo" : " is-editorial"}">
            <span class="product-retailer-badge ${isFashion ? "is-fashion" : "is-beauty"}">${retailerBadge}</span>
            ${trendingBadge}
            ${mediaInner}
        </div>
        <div class="product-body">
            <div class="product-brand">${escapeHtml(brand)}</div>
            <div class="product-name">${dot}${escapeHtml(name)}</div>
            <div class="product-price">${fmt(priceNum)}원</div>
            <div class="product-reason">${escapeHtml(reason)}</div>
            ${buyBtn}
        </div></div>`;
}

async function renderProducts(el, r, type) {
    el.innerHTML = `<div class="card"><div class="loading-content"><div class="spinner"></div></div></div>`;
    try {
        const gender = (document.getElementById("prof-gender") || {}).value || "";
        const data = await fetchSeasonProducts(r.season_type, gender);
        const products = data[type] || {};
        const cats = type === "beauty" ? BEAUTY_CATS : FASHION_CATS;
        let html = `<div class="card">
            <h3 class="section-title">${type === "beauty" ? "추천 뷰티 제품" : "추천 패션 아이템"}</h3>
            <p class="section-sub">당신의 퍼스널컬러에 딱 맞는 ${type === "beauty" ? "제품" : "아이템"}들을 엄선했어요.</p>`;
        for (const [key, label] of Object.entries(cats)) {
            const items = (products[key] || []).slice(0, 3);
            if (!items.length) continue;
            html += `<div class="product-category"><h4>${label}</h4><div class="product-grid">${items.map((it) => productCard(it, type, key)).join("")}</div></div>`;
        }
        el.innerHTML = html + `</div>`;
    } catch { el.innerHTML = `<div class="card"><p>제품 정보를 불러올 수 없습니다.</p></div>`; }
}

// ── Detail ──
function renderDetail(r) {
    const s = SM[r.season_type] || {};
    const ut = r.undertone || "";
    const shortUt = ut.includes("웜톤") ? "웜톤" : ut.includes("쿨톤") ? "쿨톤" : ut.split(/[,(]/)[0].trim();
    const utDetail = ut.length > shortUt.length ? ut : "";
    const isWarm = shortUt.includes("웜");
    const utIcon = isWarm ? "🔥" : "💎";
    const utColor = isWarm ? "#FF8FAB" : "#C8A2C8";
    const contrastLv = r.contrast_level || "중간";
    const contrastIcon = contrastLv.includes("고") ? "◑" : contrastLv.includes("저") ? "◔" : "◐";
    return `<div class="card">
        <h3 class="section-title">퍼스널컬러 상세 분석</h3>
        <div class="detail-hero" style="background:linear-gradient(135deg,${s.accent}18,${s.accent}08);border:1px solid ${s.accent}30;border-radius:16px;padding:1.5rem;margin-bottom:1.5rem;text-align:center">
            <div style="font-size:2.8rem;margin-bottom:0.4rem">${s.emoji}</div>
            <div style="font-size:1.3rem;font-weight:800;color:${s.accent};margin-bottom:0.2rem">${r.season_detail || s.ko}</div>
            <div style="font-size:0.85rem;color:var(--text-sub)">${s.vibe}</div>
        </div>
        <div class="metric-grid">
            <div class="metric-card" style="border-top:3px solid ${utColor}">
                <div class="metric-icon" style="color:${utColor}">${utIcon}</div>
                <div class="metric-label">언더톤</div>
                <div class="metric-value">${shortUt}</div>
            </div>
            <div class="metric-card" style="border-top:3px solid ${s.accent}">
                <div class="metric-icon" style="color:${s.accent}">${contrastIcon}</div>
                <div class="metric-label">대비감</div>
                <div class="metric-value">${contrastLv}</div>
            </div>
            <div class="metric-card" style="border-top:3px solid ${s.accent}">
                <div class="metric-icon" style="color:${s.accent}">${s.emoji}</div>
                <div class="metric-label">시즌</div>
                <div class="metric-value">${s.ko}</div>
            </div>
        </div>
        ${r.undertone_reason || utDetail ? `<div class="analysis-block" style="border-left-color:var(--primary)"><strong>🔬 언더톤 판정 근거</strong>${utDetail ? `<p style="margin-bottom:0.4rem;color:var(--text-sub);font-size:0.85rem">${utDetail}</p>` : ""}${r.undertone_reason || ""}</div>` : ""}
        <div class="analysis-block" style="border-left-color:${s.accent}"><strong>🎨 피부톤 특성</strong>${r.skin_description || ""}</div>
        <div class="analysis-block"><strong>📋 분석 근거</strong>${r.analysis_reasoning || ""}</div>
        ${r.celebrity_reference ? `<div class="analysis-block" style="border-left-color:#FFD700"><strong>⭐ 비슷한 퍼스널컬러의 연예인</strong>${r.celebrity_reference}</div>` : ""}
        ${r.special_notes ? `<div class="analysis-block" style="border-left-color:#C0C0C0"><strong>💡 참고사항</strong>${r.special_notes}</div>` : ""}
    </div>`;
}

// ── Fashion Match (2-1) ──
function renderFashionMatch(r) {
    const s = SM[r.season_type] || SM.spring_warm;
    return `<div class="card">
        <h3 class="section-title">옷 매칭 분석</h3>
        <p class="section-sub">옷 사진을 업로드하면 내 퍼스널컬러(${s.emoji} ${r.season_detail || s.ko})와 얼마나 어울리는지 AI가 분석합니다.</p>

        <div id="fashion-match-upload" style="border:2px dashed var(--border);border-radius:12px;padding:2rem;text-align:center;cursor:pointer;transition:border-color 0.3s;margin-bottom:1rem;">
            <input type="file" id="fashion-file-input" accept="image/jpeg,image/png,image/webp" hidden>
            <div id="fashion-upload-placeholder">
                <div style="font-size:2rem;margin-bottom:0.5rem;">👗</div>
                <p style="color:var(--text-sub);font-size:0.9rem;">옷 사진을 드래그하거나 클릭하여 업로드</p>
                <span style="font-size:0.75rem;color:#aaa;">상의, 하의, 아우터, 원피스 등</span>
            </div>
            <img id="fashion-preview" class="hidden" style="max-height:200px;border-radius:8px;">
        </div>

        <button id="fashion-match-btn" class="btn-primary" disabled style="margin-bottom:1rem;">👗 매칭 분석 시작</button>

        <div id="fashion-match-loading" class="hidden" style="text-align:center;padding:1rem;">
            <div class="spinner"></div>
            <p style="color:var(--text-sub);margin-top:0.5rem;font-size:0.85rem;">옷 색상 분석 중...</p>
        </div>

        <div id="fashion-match-result"></div>
    </div>`;
}

function initFashionMatchUpload() {
    const zone = $("#fashion-match-upload");
    const input = $("#fashion-file-input");
    const btn = $("#fashion-match-btn");
    if (!zone || !input || !btn) return;

    zone.addEventListener("click", () => input.click());
    input.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            const img = $("#fashion-preview");
            img.src = ev.target.result;
            img.classList.remove("hidden");
            $("#fashion-upload-placeholder").classList.add("hidden");
            btn.disabled = false;
        };
        reader.readAsDataURL(file);
    });

    zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.style.borderColor = "var(--primary)"; });
    zone.addEventListener("dragleave", () => { zone.style.borderColor = "var(--border)"; });
    zone.addEventListener("drop", (e) => {
        e.preventDefault();
        zone.style.borderColor = "var(--border)";
        input.files = e.dataTransfer.files;
        input.dispatchEvent(new Event("change"));
    });

    btn.addEventListener("click", runFashionMatch);
}

async function runFashionMatch() {
    const input = $("#fashion-file-input");
    const file = input.files[0];
    if (!file) return;

    const btn = $("#fashion-match-btn");
    const loading = $("#fashion-match-loading");
    const resultEl = $("#fashion-match-result");

    btn.disabled = true;
    btn.textContent = "분석 중...";
    loading.classList.remove("hidden");
    resultEl.innerHTML = "";

    const form = new FormData();
    form.append("file", file);
    form.append("season_type", analysisResult.season_type);

    try {
        const resp = await fetch("/api/fashion-match", { method: "POST", body: form });
        if (!resp.ok) {
            const err = await resp.json();
            throw new Error(err.detail || "매칭 분석 중 오류가 발생했습니다.");
        }
        const result = await resp.json();
        gEvent("fashion_match", { season_type: analysisResult.season_type, grade: result.match_grade });
        resultEl.innerHTML = renderFashionMatchResult(result);
    } catch (e) {
        const errDiv = document.createElement("div");
        errDiv.className = "error-msg";
        errDiv.textContent = e.message;
        resultEl.innerHTML = "";
        resultEl.appendChild(errDiv);
    } finally {
        loading.classList.add("hidden");
        btn.disabled = false;
        btn.textContent = "👗 매칭 분석 시작";
    }
}

function renderFashionMatchResult(result) {
    const score = result.match_score || 0;
    const grade = result.match_grade || "B";
    const gradeColors = { S: "#4CAF50", A: "#2196F3", B: "#FF9800", C: "#EF5350" };
    const gradeLabels = { S: "매우 잘 어울림", A: "잘 어울림", B: "보통", C: "안 어울림" };
    const gc = gradeColors[grade] || "#999";

    const dominantColors = (result.dominant_colors || []).map(c =>
        `<div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.3rem;">
            <div style="width:28px;height:28px;border-radius:6px;background:${c.hex};border:1px solid #ddd;"></div>
            <span style="font-size:0.85rem;font-weight:600;">${c.color}</span>
            <span style="font-size:0.75rem;color:var(--text-sub);">${c.percentage}%</span>
        </div>`).join("");

    const seasonBars = Object.entries(result.season_match || {}).map(([key, pct]) => {
        const ss = SM[key] || {};
        const isTop = key === result.best_season;
        return `<div style="display:flex;align-items:center;gap:0.4rem;margin-bottom:0.3rem;">
            <span style="font-size:0.72rem;width:50px;color:${isTop ? ss.accent : 'var(--text-sub)'};font-weight:${isTop ? '700' : '400'};">${ss.emoji || ''} ${(ss.ko || '').slice(0,2)}</span>
            <div style="flex:1;height:8px;background:#F0F0F0;border-radius:4px;overflow:hidden;">
                <div style="width:${pct}%;height:100%;background:${ss.accent || '#ccc'};border-radius:4px;"></div>
            </div>
            <span style="font-size:0.72rem;width:30px;text-align:right;">${pct}%</span>
        </div>`;
    }).join("");

    return `
    <div style="border:2px solid ${gc};border-radius:12px;overflow:hidden;">
        <!-- Grade Header -->
        <div style="background:${gc};color:white;padding:0.8rem 1.2rem;display:flex;justify-content:space-between;align-items:center;">
            <div>
                <span style="font-size:1.5rem;font-weight:800;">${grade}</span>
                <span style="font-size:0.9rem;margin-left:0.5rem;">${gradeLabels[grade] || ''}</span>
            </div>
            <div style="font-size:1.2rem;font-weight:700;">${score}점</div>
        </div>

        <div style="padding:1.2rem;">
            <!-- Dominant Colors -->
            <div style="margin-bottom:1rem;">
                <p style="font-weight:700;font-size:0.85rem;margin-bottom:0.5rem;">감지된 색상</p>
                ${dominantColors}
            </div>

            <!-- Season Match -->
            <div style="margin-bottom:1rem;">
                <p style="font-weight:700;font-size:0.85rem;margin-bottom:0.5rem;">시즌별 매칭률</p>
                ${seasonBars}
            </div>

            <!-- Effect -->
            <div class="analysis-block" style="border-left-color:${gc};margin-bottom:0.8rem;">
                <strong>착용 시 예상 효과</strong>${result.effect_on_user || ""}
            </div>

            <!-- Styling Tip -->
            <div class="analysis-block" style="border-left-color:var(--primary);">
                <strong>코디 제안</strong>${result.styling_tip || ""}
            </div>

            <!-- Verdict -->
            <div style="margin-top:0.8rem;padding:0.7rem;background:${gc}10;border-radius:8px;text-align:center;font-weight:700;font-size:0.9rem;color:${gc};">
                ${result.verdict || ""}
            </div>
        </div>
    </div>`;
}

// ── Loading Quiz (로딩 중 퀴즈 2~3문제 연속) ──
const LOADING_QUIZ = [
    { celebrity: "수지", hint: "국민 첫사랑 배우 겸 가수", answer: "spring_warm", detail: "봄 웜톤 - 코랄, 피치 계열이 잘 어울려요" },
    { celebrity: "김태희", hint: "대한민국 대표 미인 배우", answer: "summer_cool", detail: "여름 쿨톤 - 라벤더, 로즈 계열이 잘 어울려요" },
    { celebrity: "전지현", hint: "'별에서 온 그대' 주연 배우", answer: "winter_cool", detail: "겨울 쿨톤 - 레드, 블랙, 화이트가 잘 어울려요" },
    { celebrity: "아이유", hint: "국민 여동생, 가수 겸 배우", answer: "spring_warm", detail: "봄 웜톤 - 피치, 코랄 계열이 피부를 밝혀요" },
    { celebrity: "화사", hint: "마마무 멤버, 파격 무대", answer: "autumn_warm", detail: "가을 웜톤 - 테라코타, 브릭 레드가 매력적" },
    { celebrity: "지수", hint: "블랙핑크 멤버 겸 배우", answer: "winter_cool", detail: "겨울 쿨톤 - 비비드 레드, 버건디가 잘 어울려요" },
    { celebrity: "송혜교", hint: "'더 글로리' 주연 배우", answer: "summer_cool", detail: "여름 쿨톤 - 로즈, 파스텔 핑크가 우아해요" },
    { celebrity: "김연아", hint: "피겨 여왕, 국민 영웅", answer: "winter_cool", detail: "겨울 쿨톤 - 화이트, 블랙 대비가 세련돼요" },
    { celebrity: "제니", hint: "블랙핑크 멤버, 솔로 아티스트", answer: "spring_warm", detail: "봄 웜톤 - 화사한 코랄, 오렌지가 잘 어울려요" },
    { celebrity: "윤아", hint: "소녀시대 멤버, CF 퀸", answer: "spring_warm", detail: "봄 웜톤 - 밝은 피치, 살몬 핑크가 생기를 더해요" },
    { celebrity: "아이린", hint: "레드벨벳 리더, 빙의 미모", answer: "summer_cool", detail: "여름 쿨톤 - 소프트 핑크, 라벤더가 청순해요" },
    { celebrity: "이영애", hint: "'대장금' 주연, 한류 원조", answer: "winter_cool", detail: "겨울 쿨톤 - 버건디, 네이비가 기품 있어요" },
];

let _lqQuestions = [];
let _lqIndex = 0;
let _lqScore = 0;

function showLoadingQuiz() {
    const el = $("#loading-quiz-content");
    if (!el) return;

    // 3문제 랜덤 선택 (중복 없이)
    const shuffled = [...LOADING_QUIZ].sort(() => Math.random() - 0.5);
    _lqQuestions = shuffled.slice(0, 3);
    _lqIndex = 0;
    _lqScore = 0;

    renderLoadingQuizQuestion(el);
}

function renderLoadingQuizQuestion(el) {
    if (_lqIndex >= _lqQuestions.length) {
        el.innerHTML = `<div style="text-align:center;padding:0.5rem;">
            <div style="font-size:1.2rem;margin-bottom:0.3rem;">${_lqScore >= 2 ? '🎉' : '💪'}</div>
            <div style="font-size:0.9rem;font-weight:700;">${_lqScore} / ${_lqQuestions.length} 정답!</div>
            <div style="font-size:0.8rem;color:var(--text-sub);margin-top:0.2rem;">${_lqScore >= 2 ? '퍼스널컬러 감각이 있으시네요!' : '분석 결과로 더 알아보세요!'}</div>
        </div>`;
        return;
    }

    const q = _lqQuestions[_lqIndex];
    const options = [
        { key: "spring_warm", ...SM.spring_warm },
        { key: "summer_cool", ...SM.summer_cool },
        { key: "autumn_warm", ...SM.autumn_warm },
        { key: "winter_cool", ...SM.winter_cool },
    ];

    el.innerHTML = `
        <div style="text-align:center;">
            <div style="font-size:0.72rem;color:var(--text-sub);margin-bottom:0.4rem;">${_lqIndex + 1} / ${_lqQuestions.length}</div>
            <p style="font-size:1.1rem;font-weight:700;margin-bottom:0.2rem;">${q.celebrity}</p>
            <p style="font-size:0.78rem;color:var(--text-sub);margin-bottom:0.6rem;">${q.hint}</p>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.4rem;max-width:300px;margin:0 auto;">
                ${options.map(o => `<button class="lq-opt" data-key="${o.key}" style="padding:0.45rem;border:2px solid var(--border);border-radius:10px;background:white;cursor:pointer;font-family:inherit;font-size:0.8rem;font-weight:600;transition:all 0.2s;">${o.emoji} ${o.ko}</button>`).join("")}
            </div>
            <div id="lq-feedback" style="margin-top:0.4rem;min-height:30px;"></div>
        </div>`;

    el.querySelectorAll(".lq-opt").forEach(btn => {
        btn.addEventListener("click", () => {
            const correct = btn.dataset.key === q.answer;
            if (correct) _lqScore++;

            el.querySelectorAll(".lq-opt").forEach(b => {
                b.style.pointerEvents = "none";
                if (b.dataset.key === q.answer) { b.style.borderColor = "#4CAF50"; b.style.background = "#F0FFF0"; }
                else if (b === btn && !correct) { b.style.borderColor = "#EF5350"; b.style.background = "#FFF0F0"; }
            });

            const fb = el.querySelector("#lq-feedback");
            fb.innerHTML = `<div style="font-size:0.78rem;color:${correct ? '#4CAF50' : '#EF5350'};font-weight:600;">${correct ? '정답!' : '아쉽!'} ${q.detail}</div>`;

            setTimeout(() => {
                _lqIndex++;
                renderLoadingQuizQuestion(el);
            }, 1800);
        });
    });
}

// ─── Report Canvas (shared by download & share preview) ───
function makeDiamondChart(radar, accentColor) {
    const c = document.createElement("canvas");
    c.width = 180; c.height = 180;
    const ctx = c.getContext("2d");
    const cx = 90, cy = 90, maxR = 60;
    // grid
    ctx.strokeStyle = "#e0e0e0"; ctx.lineWidth = 0.5;
    for (let i = 1; i <= 5; i++) {
        const r = maxR * i / 5;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy);
        ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy);
        ctx.closePath(); ctx.stroke();
    }
    // axes
    ctx.beginPath();
    ctx.moveTo(cx, cy - maxR - 5); ctx.lineTo(cx, cy + maxR + 5);
    ctx.moveTo(cx - maxR - 5, cy); ctx.lineTo(cx + maxR + 5, cy);
    ctx.stroke();
    // data
    const w = (radar.warmth || 3) / 5 * maxR;
    const b = (radar.brightness || 3) / 5 * maxR;
    const s = (radar.saturation || 3) / 5 * maxR;
    const ct = (radar.contrast || 3) / 5 * maxR;
    ctx.fillStyle = accentColor + "25";
    ctx.strokeStyle = accentColor; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - w); ctx.lineTo(cx + b, cy);
    ctx.lineTo(cx, cy + s); ctx.lineTo(cx - ct, cy);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // dots
    ctx.fillStyle = accentColor;
    [[cx, cy - w], [cx + b, cy], [cx, cy + s], [cx - ct, cy]].forEach(([x, y]) => {
        ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
    });
    // values
    ctx.fillStyle = "#2D2D2D"; ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center";
    ctx.fillText((radar.warmth || 0).toFixed(1), cx, cy - w - 10);
    ctx.fillText((radar.saturation || 0).toFixed(1), cx, cy + s + 16);
    ctx.textAlign = "left";
    ctx.fillText((radar.brightness || 0).toFixed(1), cx + b + 8, cy + 4);
    ctx.textAlign = "right";
    ctx.fillText((radar.contrast || 0).toFixed(1), cx - ct - 8, cy + 4);
    // axis labels
    ctx.fillStyle = "#888"; ctx.font = "9px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("피부 톤", cx, 10);
    ctx.fillText("(웜)", cx, 20);
    ctx.fillText("채도", cx, 176);
    ctx.textAlign = "left"; ctx.fillText("명도", cx + maxR + 8, cy - 10);
    ctx.textAlign = "right"; ctx.fillText("대비", cx - maxR - 8, cy - 10);
    return c.toDataURL();
}

async function generateReportCanvas() {
    const r = analysisResult;
    if (!r) return null;

    const s = SM[r.season_type] || SM.spring_warm;
    const conf = Math.round((r.confidence || 0) * 100);
    const f = r.face_analysis || {};
    const d = r.draping_simulation || {};
    const st = r.styling || {};
    const best = r.best_colors || [];
    const worst = r.worst_colors || [];
    const detail = r.season_detail || s.ko;
    const faceImg = uploadedImageDataUrl || "";
    const goodC = d.good_colors || [];
    const badC = d.bad_colors || [];
    const ut = r.undertone || "";
    const shortUt = ut.includes("(") ? ut.split("(")[0].trim() : ut;

    // diamond chart
    const radar = r.face_radar || {};
    const diamondImg = (radar.warmth || radar.brightness) ? makeDiamondChart(radar, s.accent) : "";

    // palette — 정적 API 데이터 사용
    let cp = r.color_palette || {};
    try {
        const palResp = await fetch(`/api/palettes/${r.season_type}`);
        if (palResp.ok) {
            const palData = await palResp.json();
            cp = { base: palData.base, main: palData.main, point: palData.point, neutral: palData.neutral };
        }
    } catch {}


    const drapeFace = (colors, label, borderColor) => colors.slice(0, 4).map(c => `
        <div style="text-align:center;">
            <div style="width:90px;height:110px;background:${c.hex};border-radius:10px;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;border:2px solid ${borderColor};">
                ${faceImg ? `<img src="${faceImg}" style="width:80px;height:80px;object-fit:cover;border-radius:50%;margin-bottom:6px;border:2px solid white;">` : ""}
            </div>
            <div style="font-size:9px;font-weight:700;margin-top:4px;color:#2D2D2D;">${c.color}</div>
            <div style="font-size:7.5px;color:#6B6B6B;line-height:1.3;max-width:90px;margin-top:2px;">${c.effect}</div>
        </div>`).join("");

    const colorBar = (colors, label, labelColor) => colors.map(c => `
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
            <div style="width:80px;height:22px;border-radius:6px;background:${c.hex};border:1px solid #e0e0e0;flex-shrink:0;"></div>
            <div style="font-size:8px;color:#2D2D2D;line-height:1.4;"><b>${c.color}</b> ${c.reason || ""}</div>
        </div>`).join("");

    const report = $("#full-report");
    report.classList.remove("hidden");
    report.innerHTML = buildReportHTML(r, s, conf, f, d, st, best, worst, detail, faceImg, goodC, badC, ut, shortUt, drapeFace, colorBar, diamondImg, cp);

    try {
        await new Promise(res => setTimeout(res, 300));
        const canvas = await html2canvas(document.getElementById("report-capture"), {
            scale: 2, useCORS: true, allowTaint: true,
            backgroundColor: "#FFFFFF", width: 800, windowWidth: 800,
        });
        return canvas;
    } finally {
        report.classList.add("hidden");
    }
}

function buildReportHTML(r, s, conf, f, d, st, best, worst, detail, faceImg, goodC, badC, ut, shortUt, drapeFace, colorBar, diamondImg, cp) {
    const rates = r.season_rates || {};
    const eyeC = r.eyeshadow_colors || {};
    const lipC = r.lip_colors || {};
    const hasPalette = cp && (cp.base || cp.main || cp.point || cp.neutral);

    // 별점 헬퍼
    const getStars = (rate) => {
        if (rate >= 80) return "★★★★★";
        if (rate >= 65) return "★★★★☆";
        if (rate >= 50) return "★★★☆☆";
        if (rate >= 35) return "★★☆☆☆";
        return "★☆☆☆☆";
    };
    const getMatchLabel = (rate, isBest) => {
        if (isBest) return `<span style="background:${s.accent};color:white;padding:1px 6px;border-radius:3px;font-size:7px;font-weight:800;">BEST MATCH</span>`;
        if (rate >= 65) return "잘 어울림";
        if (rate >= 45) return "보통";
        return "어색함";
    };

    // 8서브타입 드레이핑
    const seasons = ["spring_warm","summer_cool","autumn_warm","winter_cool"];
    const seasonLabels = {"spring_warm":"봄 웜 (Spring Warm)","summer_cool":"여름 쿨 (Summer Cool)","autumn_warm":"가을 웜 (Autumn Warm)","winter_cool":"겨울 쿨 (Winter Cool)"};
    const bestSeason = r.season_type;

    const drapeSection = seasons.map(sk => {
        const subs = SUBTYPES.filter(t => t.season === sk);
        const rate = rates[sk] || 0;
        const isBest = sk === bestSeason;
        const headerBg = isBest ? `${SM[sk].accent}18` : "#F8F8F8";
        const headerBorder = isBest ? `2px solid ${SM[sk].accent}` : "1px solid #e0e0e0";
        return `<div style="flex:1;min-width:0;">
            <div style="text-align:center;font-size:8px;font-weight:700;padding:4px 2px;background:${headerBg};border:${headerBorder};border-radius:6px 6px 0 0;color:#2D2D2D;">${seasonLabels[sk]}</div>
            <div style="display:flex;gap:4px;padding:4px;border:1px solid #e8e8e8;border-top:none;border-radius:0 0 6px 6px;">
                ${subs.map(sub => `<div style="flex:1;text-align:center;">
                    <div style="width:100%;aspect-ratio:3/4;background:${sub.bg};border-radius:6px;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;margin-bottom:3px;">
                        ${faceImg ? `<img src="${faceImg}" style="width:85%;aspect-ratio:1;object-fit:cover;border-radius:50%;margin-bottom:4px;border:2px solid rgba(255,255,255,0.7);">` : ""}
                    </div>
                    <div style="font-size:7px;font-weight:700;color:#2D2D2D;">${sub.num} ${sub.name}</div>
                    <div style="font-size:8px;color:#D4A020;letter-spacing:-1px;">${getStars(rate)}</div>
                    <div style="font-size:7px;color:#666;margin-top:1px;">${getMatchLabel(rate, isBest && sub.num === subs[0].num)}</div>
                    <div style="display:flex;gap:2px;justify-content:center;margin-top:3px;">
                        ${sub.chips.map(c => `<div style="width:12px;height:12px;border-radius:50%;background:${c};border:1px solid #ddd;"></div>`).join("")}
                    </div>
                </div>`).join("")}
            </div>
        </div>`;
    }).join("");

    // 아이섀도 컬러칩
    const eyeChip = (arr) => (arr || []).slice(0, 5).map(c => `<div style="text-align:center;flex:1;min-width:0;">
        <div style="width:36px;height:36px;border-radius:50%;background:${c.hex};border:1.5px solid #e0e0e0;margin:0 auto 3px;"></div>
        <div style="font-size:7px;font-weight:700;color:#2D2D2D;line-height:1.2;">${c.color}</div>
        <div style="font-size:6.5px;color:#888;line-height:1.3;margin-top:1px;">${c.effect || ""}</div>
    </div>`).join("");

    // 립 컬러칩
    const lipChip = (arr) => (arr || []).slice(0, 5).map(c => `<div style="text-align:center;">
        <div style="width:32px;height:32px;border-radius:50%;background:${c.hex};border:1.5px solid #e0e0e0;margin:0 auto 2px;"></div>
        <div style="font-size:6.5px;font-weight:600;color:#2D2D2D;max-width:40px;line-height:1.2;">${c.color}</div>
    </div>`).join("");

    // 팔레트 행
    const palRow = (label, arr) => {
        if (!arr?.length) return "";
        return `<div style="display:flex;align-items:center;margin-bottom:4px;">
            <span style="font-size:7.5px;font-weight:700;width:50px;flex-shrink:0;color:#888;">${label}</span>
            <div style="display:flex;gap:3px;">
                ${arr.map(c => `<div style="width:22px;height:22px;border-radius:50%;background:${c.hex || c.color};border:1.5px solid #e8e8e8;"></div>`).join("")}
            </div>
        </div>`;
    };

    // 메이크업 포인트
    const mkPoints = [
        { num: "01", label: "베이스", text: st.makeup_base || "" },
        { num: "02", label: "아이섀도", text: st.makeup_eyeshadow || "" },
        { num: "03", label: "치크", text: st.makeup_blush || "" },
        { num: "04", label: "립", text: st.makeup_lip || "" },
    ];

    const hasEye = eyeC.good?.length || eyeC.bad?.length;
    const hasLip = lipC.good?.length || lipC.bad?.length;

    return `
    <div class="report-page" id="report-capture">
        <div style="text-align:center;padding:18px 24px 10px;border-bottom:2px solid ${s.accent};">
            <div style="font-size:10px;letter-spacing:4px;color:#999;margin-bottom:3px;">AI PERSONAL COLOR DIAGNOSIS</div>
            <div style="font-size:20px;font-weight:800;color:#2D2D2D;">퍼스널 컬러 진단 리포트</div>
        </div>

        <div style="padding:10px 20px 6px;">
            <div style="font-size:11px;font-weight:700;margin-bottom:6px;color:#2D2D2D;">■ 4계절 퍼스널 컬러 비교</div>
            <div style="display:flex;gap:6px;">${drapeSection}</div>
            <div style="text-align:right;font-size:6.5px;color:#aaa;margin-top:3px;">※ 별점은 AI 분석 기반의 상대적 어울림 평가입니다.</div>
        </div>

        ${hasEye ? `<div style="padding:6px 20px;">
            <div style="font-size:11px;font-weight:700;margin-bottom:6px;color:#2D2D2D;">■ 아이섀도 진단</div>
            <div style="display:flex;gap:8px;">
                <div style="flex:1;border:2px solid ${s.accent};border-radius:8px;padding:8px;background:${s.accent}08;">
                    <div style="text-align:center;font-size:9px;font-weight:700;color:${s.accent};margin-bottom:2px;">✨ 추천 컬러</div>
                    <div style="text-align:center;font-size:7px;color:#888;margin-bottom:6px;">투명감 · 혈색감 · 입체감 강조</div>
                    <div style="display:flex;gap:4px;justify-content:center;">${eyeChip(eyeC.good)}</div>
                </div>
                <div style="flex:1;border:1px solid #e0e0e0;border-radius:8px;padding:8px;">
                    <div style="text-align:center;font-size:9px;font-weight:700;color:#999;margin-bottom:2px;">피해야 할 컬러</div>
                    <div style="text-align:center;font-size:7px;color:#aaa;margin-bottom:6px;">칙칙함 · 부자연스러움 · 과한 대비</div>
                    <div style="display:flex;gap:4px;justify-content:center;">${eyeChip(eyeC.bad)}</div>
                </div>
            </div>
        </div>` : ""}

        <div style="padding:6px 20px;">
            <div style="font-size:11px;font-weight:700;padding-bottom:4px;border-bottom:1px solid #ddd;margin-bottom:6px;">■ 종합 분석 결과</div>
            <div style="display:flex;gap:8px;">
                <div style="width:140px;flex-shrink:0;">
                    <div style="background:#F8F8F8;border-radius:10px;padding:10px;text-align:center;">
                        <div style="font-size:7px;color:#999;">최종 타입</div>
                        <div style="font-size:15px;font-weight:800;color:${s.accent};margin:4px 0;">${detail}</div>
                        <div style="font-size:7px;color:#666;line-height:1.4;">${r.skin_description ? r.skin_description.slice(0, 50) + "..." : ""}</div>
                    </div>
                </div>
                ${diamondImg ? `<div style="flex-shrink:0;text-align:center;">
                    <div style="font-size:8px;font-weight:700;margin-bottom:2px;">■ 얼굴 분석 차트</div>
                    <img src="${diamondImg}" style="width:130px;height:130px;">
                    <div style="font-size:6.5px;color:#999;">※ 5점 만점 기준</div>
                </div>` : ""}
                <div style="flex:1;min-width:0;">
                    <div style="font-size:8px;font-weight:700;margin-bottom:4px;">■ 메이크업 포인트</div>
                    ${mkPoints.map(m => `<div style="display:flex;gap:5px;margin-bottom:4px;">
                        <div style="width:18px;height:18px;border-radius:50%;background:${s.accent};color:white;font-size:7px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${m.num}</div>
                        <div style="font-size:7px;line-height:1.5;"><b>${m.label}</b><br>${m.text}</div>
                    </div>`).join("")}
                </div>
                ${hasLip ? `<div style="width:160px;flex-shrink:0;">
                    <div style="font-size:8px;font-weight:700;color:${s.accent};margin-bottom:4px;">✨ 추천 립 컬러</div>
                    <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px;">${lipChip(lipC.good)}</div>
                    <div style="font-size:8px;font-weight:700;color:#999;margin-bottom:4px;">■ 피해야 할 립 컬러</div>
                    <div style="display:flex;gap:4px;flex-wrap:wrap;">${lipChip(lipC.bad)}</div>
                </div>` : ""}
            </div>
        </div>

        ${hasPalette ? `<div style="padding:6px 20px;">
            <div style="font-size:11px;font-weight:700;margin-bottom:2px;">■ 추천 컬러 팔레트 (${detail})</div>
            <div style="font-size:6.5px;color:#999;margin-bottom:6px;">※ 아이섀도 메이크업에 활용하기 좋은 추천 색상 조합</div>
            <div style="display:flex;gap:8px;">
                <div style="flex:1;background:#F8F8F8;border-radius:8px;padding:6px 8px;">
                    <div style="font-size:7px;font-weight:700;color:#888;margin-bottom:1px;">섀도 베이스</div>
                    <div style="font-size:5.5px;color:#aaa;margin-bottom:3px;">밑색</div>
                    <div style="display:flex;gap:3px;">${(cp.base||[]).map(c=>`<div style="width:24px;height:24px;border-radius:50%;background:${c.hex||c.color};border:1.5px solid #e8e8e8;"></div>`).join("")}</div>
                </div>
                <div style="flex:1;background:#F8F8F8;border-radius:8px;padding:6px 8px;">
                    <div style="font-size:7px;font-weight:700;color:#888;margin-bottom:1px;">메인 컬러</div>
                    <div style="font-size:5.5px;color:#aaa;margin-bottom:3px;">대표색</div>
                    <div style="display:flex;gap:3px;">${(cp.main||[]).map(c=>`<div style="width:24px;height:24px;border-radius:50%;background:${c.hex||c.color};border:1.5px solid #e8e8e8;"></div>`).join("")}</div>
                </div>
                <div style="flex:1;background:#F8F8F8;border-radius:8px;padding:6px 8px;">
                    <div style="font-size:7px;font-weight:700;color:#888;margin-bottom:1px;">포인트 컬러</div>
                    <div style="font-size:5.5px;color:#aaa;margin-bottom:3px;">강조색</div>
                    <div style="display:flex;gap:3px;">${(cp.point||[]).map(c=>`<div style="width:24px;height:24px;border-radius:50%;background:${c.hex||c.color};border:1.5px solid #e8e8e8;"></div>`).join("")}</div>
                </div>
                <div style="flex:1;background:#F8F8F8;border-radius:8px;padding:6px 8px;">
                    <div style="font-size:7px;font-weight:700;color:#888;margin-bottom:1px;">뉴트럴 컬러</div>
                    <div style="font-size:5.5px;color:#aaa;margin-bottom:3px;">블렌딩</div>
                    <div style="display:flex;gap:3px;">${(cp.neutral||[]).map(c=>`<div style="width:24px;height:24px;border-radius:50%;background:${c.hex||c.color};border:1.5px solid #e8e8e8;"></div>`).join("")}</div>
                </div>
            </div>
        </div>` : ""}

        <div style="padding:6px 20px;">
            <div style="font-size:11px;font-weight:700;margin-bottom:6px;">■ 패션 & 악세사리</div>
            <div style="display:flex;gap:8px;">
                <div style="flex:1;background:#F8F8F8;border-radius:8px;padding:8px;">
                    <div style="font-size:8px;font-weight:700;margin-bottom:3px;">패션 색 조합</div>
                    <div style="font-size:7px;color:#444;line-height:1.6;">${st.fashion_combinations || ""}</div>
                </div>
                <div style="flex:1;background:#F8F8F8;border-radius:8px;padding:8px;">
                    <div style="font-size:8px;font-weight:700;margin-bottom:3px;">헤어컬러</div>
                    <div style="font-size:7px;color:#444;line-height:1.6;"><b>추천</b> ${st.hair_recommended || ""}</div>
                    <div style="font-size:7px;color:#888;line-height:1.6;margin-top:2px;"><b>피하기</b> ${st.hair_avoid || ""}</div>
                </div>
                <div style="flex:1;background:#F8F8F8;border-radius:8px;padding:8px;">
                    <div style="font-size:8px;font-weight:700;margin-bottom:3px;">악세사리</div>
                    <div style="font-size:7px;color:#444;line-height:1.6;">${st.accessory_metal || ""}</div>
                    <div style="font-size:7px;color:#444;line-height:1.6;margin-top:2px;">${st.accessory_colors || ""}</div>
                </div>
            </div>
        </div>

        <div style="display:flex;justify-content:space-between;padding:8px 20px;font-size:7px;color:#ccc;border-top:1px solid #eee;margin-top:6px;">
            <span>Beauty AI Analyze</span>
            <span>beauty-ai-analyze.onrender.com</span>
        </div>
    </div>`;
}

// ─── Full Report Download ───
async function downloadReport() {
    const btn = $("#download-report-btn");
    btn.disabled = true;
    btn.textContent = "리포트 생성 중...";

    try {
        const canvas = await generateReportCanvas();
        if (canvas) {
            const link = document.createElement("a");
            link.download = "personal_color_report.png";
            link.href = canvas.toDataURL("image/png");
            link.click();
            gEvent("report_download", { season_type: analysisResult.season_type });
        }
    } catch (e) {
        alert("리포트 생성 중 오류가 발생했습니다: " + e.message);
    } finally {
        btn.disabled = false;
        btn.textContent = "전체 리포트 다운로드 (이미지)";
    }
}
