/**
 * 午夜橱窗 (syoki-window)
 * SillyTavern 原生欢迎首页与开屏美化工坊扩展（内置首发主题 No.01 黑胶唱片墙 · 网易云）
 * Author: Syokino
 * Repository: https://github.com/syokino/syoki-window
 */
(function () {
    'use strict';

    const EXT_VERSION = '1.0.3';
    const INSTANCE_KEY = '__SYOKI_WINDOW_V1__';
    const LEGACY_TH_KEY = '__ST_RECENT_CHAT_GROUP_V1__';
    const BOOT_FLAG_KEY = '__SYOKI_WINDOW_BOOTED__';
    const STYLE_ID = 'st-syoki-window-style';
    const LEGACY_STYLE_ID = 'st-rcg-style';
    const HERO_ID = 'st-rcg-hero';
    const HOME_BG_ID = 'st-rcg-home-bg';
    const VINYL_ID = 'st-rcg-vinyl';
    const MODAL_ID = 'st-rcg-modal';
    const ACCENT_PROBE_ID = 'st-rcg-accent-probe';
    const PRIVACY_TOAST_ID = 'st-rcg-toast';
    const STORAGE_KEY = 'st_rcg_netease_profile_v1';
    const CORRUPT_BAK_KEY = 'st_rcg_netease_profile_corrupt_bak';
    const MEDIA_MIRROR_KEY = 'st_rcg_media_mirror_v1';
    const SPLASH_ID = 'st-syoki-splash';
    const PACK_STYLE_ID = 'st-syoki-pack-css';
    const EXT_DRAWER_ID = 'syoki-window-ext-drawer';
    const SPLASH_CACHE_KEY = 'st_syoki_splash_baked_v3';
    const SPLASH_IDB_KEY = '__syoki_splash_hd_v3__';
    const LEGACY_SPLASH_KEYS = ['st_syoki_splash_baked_v1', 'st_syoki_splash_baked_v2'];
    const HTML_WIN_OFF_CLS = 'syoki-win-off';
    const HTML_SPLASH_OPEN_CLS = 'syoki-splash-open';
    const PREBOOT_START_MARK = '/* [SYOKI-WINDOW-PREBOOT-START] */';
    const PREBOOT_END_MARK = '/* [SYOKI-WINDOW-PREBOOT-END] */';
    const MAX_STYLE_PACKS = 8;
    const CARD_ACTION_WINDOW_MS = 12000;
    const IDB_TIMEOUT_MS = 3500;
    const MAX_MIRROR_CHARS = 1600000;
    const IDB_NAME = 'st_rcg_media_db_v1';
    const IDB_STORE = 'images';
    const NATIVE_HIDE_CLS = 'st-rcg-native-hidden';
    const BODY_IS_HOME_CLS = 'st-rcg-is-home';
    const BODY_HAS_WALLPAPER_CLS = 'st-rcg-has-wallpaper';
    const BODY_HIDE_INPUT_CLS = 'st-rcg-home-hide-input';
    const BODY_HIDE_TOPBAR_CLS = 'st-rcg-home-hide-topbar';
    const BODY_TOPBAR_REVEAL_CLS = 'st-rcg-topbar-revealed';
    const HTML_DRAWER_OPEN_CLS = 'st-rcg-drawer-open';
    const HTML_TOP_DRAWER_CLS = 'st-rcg-top-drawer-open';
    const HTML_MODAL_OPEN_CLS = 'st-rcg-modal-open';
    const MAX_IMG_BYTES = 15 * 1024 * 1024;
    const PRESET_SLOT_COUNT = 5;
    const MAX_PHOTO_WALL = 10;
    const PHOTO_WALL_MAX_SIDE = 240;
    const AVATAR_MAX_SIDE = 320;
    const WALLPAPER_MAX_SIDE = 1440;
    const EMPTY_PREVIEW_TEXT = '预览段为状态栏或无正文内容';

    const hostWin = (() => {
        try {
            if (window.parent && window.parent !== window && window.parent.document) {
                return window.parent;
            }
        } catch (e) { /* ignore */ }
        return window;
    })();
    const pdoc = hostWin.document;

    const isColdPageBoot = !hostWin[BOOT_FLAG_KEY];
    hostWin[BOOT_FLAG_KEY] = true;
    try {
        hostWin[INSTANCE_KEY]?.destroy?.();
    } catch (e) { /* ignore */ }
    try {
        if (!hostWin.__SYOKI_WINDOW_DEV_OVERRIDE__) {
            hostWin[LEGACY_TH_KEY]?.destroy?.();
            pdoc.getElementById(LEGACY_STYLE_ID)?.remove();
        }
    } catch (e) { /* ignore */ }

    let destroyed = false;
    let groupRaf = 0;
    let userScrolledLanding = false;
    let lastWelcomePanelRef = null;
    let observedTarget = null;
    let settingsEventHandler = null;
    let settingsEventName = '';
    let settingsEventSource = null;
    let modalViewportCleanup = null;
    let topbarRevealed = false;
    let modalToastTimer = 0;
    let clearPhotosConfirmTimer = 0;
    let isUpdatingHeroDom = false;
    let formResizeObs = null;
    let observedFormEl = null;
    let bodyOverlayObs = null;
    let drawerStateObs = null;
    let observedDrawerHost = null;
    let rootThemeObs = null;
    let overlayCheckRaf = 0;
    let privacyToastTimer = 0;
    let overlayClickTimer = 0;
    let copyDiagTimer = 0;
    let minHeightReleaseTimer = 0;
    let leaveHomeTimer = 0;
    let vinylSingleTapTimer = 0;
    let vinylPrimeResetTimer = 0;
    let lastHomeScrollEventTs = 0;
    let lastIsHomeState = null;
    let lastVinylLayoutSig = '';
    let lastVpSizeSig = '';
    let lastHeroExtraTopPx = -1;
    let cachedHeroEl = null;
    let cachedSheetBar = null;
    let lastHomeScroller = null;
    let lastHomeScrollTop = 0;
    let lastListHeight = 0;
    let recentCardActionTs = 0;
    let pendingActionScrollTop = -1;
    let cardActionDialogOpen = false;
    let pendingDeleteCardEl = null;
    let pendingDeleteRollbackTimer = 0;
    let flushModalPendingSync = null;
    let isBatchUploading = false;
    let splashPollTimer = 0;
    let splashMaxTimer = 0;
    let splashFadeTimer = 0;
    let splashBakeTimer = 0;
    let extDrawerMountTimer = 0;
    let splashActive = false;
    let splashIsPreview = false;
    let splashMountTs = 0;
    let splashProgressPct = 12;
    let lastBakedSig = '';
    let splashHdMemUrl = '';
    let splashHdMemSig = '';
    let splashBakeSeq = 0;
    let isBakingSplash = false;
    let isSplashActionBusy = false;
    let suppressSelfSettingsTs = 0;
    let warnedLegacyScript = false;
    const activeBakeAborters = new Set();

    let activeTab = 'all'; // 'all' | 'pinned'
    let searchKeyword = '';
    let isSearchComposing = false;
    let latestChatInfo = null; // { charName, chatTitle, avatarSrc, fileName, chatEl }
    let nativeVersionText = '';
    let lastHeroSig = '';
    let lastVinylSig = '';
    let lastWallpaperSig = '';
    let wallpaperVisibleActive = false;
    let activeWpPreImg = null;
    let wallpaperLoadSeq = 0;
    let profileLoadGen = 0;
    let profileLoadCorrupted = false;
    let idbLastStatus = 'init';
    let lsLastStatus = 'ok';
    let delegatedListEl = null;
    let eyeLongPressTimer = 0;
    let eyeLongPressed = false;
    let eyeStartX = 0;
    let eyeStartY = 0;
    let activeEyeBtn = null;
    let lastMirrorCount = 0;
    let undoLookSnapshot = null;
    let rememberedPhotoTitles = [];
    let sharedSampleCanvas = null;
    let sharedSampleCtx = null;
    let origViewportMeta = null;
    let origViewportContent = null;

    const topLockTimers = [];
    const resyncTimers = [];
    const themeSyncTimers = [];
    const vinylSettleTimers = [];
    const cardScrollSettleTimers = [];
    const pinVerifyTimers = [];
    const persistedOpenGroups = new Set();
    const avatarObservers = [];
    const trackedHeaders = []; // { origImg, headerImg, groupImgs, syncingSelf }
    let topLockRaf = 0;
    const miscRafs = [];
    const idbUrlCache = new Map();
    const pendingBlobUrls = new Map();
    const galleryColorCache = new Map(); // shortKey -> { bg, fg } (capped at 96)
    const MAX_GALLERY_COLOR_CACHE = 96;

    const SVG = {
        menu: '<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M4 6.5h16M4 12h16M4 17.5h16"/></svg>',
        plusLg: '<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M12 5v14M5 12h14"/></svg>',
        moreV: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5.5" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="18.5" r="1.5" fill="currentColor"/></svg>',
        grid4: '<svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="5" height="5" rx="1.2" fill="currentColor"/><rect x="9" y="2" width="5" height="5" rx="1.2" fill="currentColor"/><rect x="2" y="9" width="5" height="5" rx="1.2" fill="currentColor"/><rect x="9" y="9" width="5" height="5" rx="1.2" fill="currentColor"/></svg>',
        arrow: '<svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.2 2.4L8.2 6L4.2 9.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        up: '<svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 7.5L6 4L9.5 7.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        down: '<svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8L9.5 4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        spark: '<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2Z"/></svg>',
        users: '<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m14-10a4 4 0 1 0-8 0 4 4 0 0 0 8 0Zm6 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
        user: '<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"/></svg>',
        chat: '<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/></svg>',
        search: '<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m21 21-4.3-4.3M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z"/></svg>',
        pin: '<svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M9.828.722a.5.5 0 0 1 .354.146l4.95 4.95a.5.5 0 0 1 0 .707c-.48.48-1.072.588-1.503.588-.177 0-.335-.018-.46-.039l-3.134 3.134a6 6 0 0 1 .16 1.013c.046.702-.032 1.687-.72 2.375a.5.5 0 0 1-.707 0l-2.829-2.828-3.182 3.182c-.195.195-1.219.902-1.414.707s.512-1.22.707-1.414l3.182-3.182-2.828-2.829a.5.5 0 0 1 0-.707c.688-.688 1.673-.767 2.375-.72a6 6 0 0 1 1.013.16l3.134-3.133a3 3 0 0 1-.04-.461c0-.43.108-1.022.589-1.503a.5.5 0 0 1 .353-.146"/></svg>',
        eye: '<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
        eyeOff: '<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M10.7 5.1A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a16.8 16.8 0 0 1-3.3 4.3M6.6 6.6A16.5 16.5 0 0 0 2 12s3.5 7 10 7a9.9 9.9 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/></svg>',
        pinThin: '<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1Z"/></svg>',
        pinSolid: '<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1Z"/></svg>',
        bubble: '<svg width="10.5" height="10.5" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/></svg>',
        pen: '<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
        trash: '<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>',
        play: '<svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M4.2 2.8v10.4L13 8 4.2 2.8Z"/></svg>',
        list: '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M4 7h16M4 12h16M4 17h12"/></svg>',
        close: '<svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.6 2.6L9.4 9.4M9.4 2.6L2.6 9.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
        plus: '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.2v9.6M3.2 8h9.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    };

    // ========= Profile (Snapshot 5-Slot Look Presets) & IndexedDB Media Store =========
    function defaultLookPreset(idx = 0) {
        return {
            name: `方案 ${idx + 1}`,
            themeMode: 'auto',     // 'auto' | 'light' | 'dark'
            heroTextTone: 'auto',  // 'auto' | 'light' (浅色白字) | 'dark' (深色黑字)
            fontMode: 'system',    // 'system' | 'theme'
            avatarUrl: '',
            wallpaperUrl: '',
            wallpaperPos: 50,      // 0 ~ 100 壁纸焦点百分比
            galleryMode: 'chars',  // 'chars' | 'photos'
            photoWall: [],         // [{ id, title, src }]
            heroBlurPx: 6,         // 0 ~ 20 上半区渐进模糊
            cardBlurPx: 8,         // 0 ~ 20 下半区底板与卡片模糊
            sheetTintPct: 50,      // 0 ~ 100 底板遮罩浓度
        };
    }

    function normalizeLookPreset(raw, idx = 0) {
        const d = defaultLookPreset(idx);
        if (!raw || typeof raw !== 'object') return d;
        const rawHeroBlur = raw.heroBlurPx !== undefined ? Number(raw.heroBlurPx) : d.heroBlurPx;
        const rawCardBlur = raw.cardBlurPx !== undefined ? Number(raw.cardBlurPx) : d.cardBlurPx;
        const rawTintPct = raw.sheetTintPct !== undefined ? Number(raw.sheetTintPct) : d.sheetTintPct;
        const rawWpPos = raw.wallpaperPos !== undefined ? Number(raw.wallpaperPos) : d.wallpaperPos;
        const nameStr = typeof raw.name === 'string' ? raw.name.trim().slice(0, 12) : '';
        return {
            name: nameStr || d.name,
            themeMode: (raw.themeMode === 'light' || raw.themeMode === 'dark') ? raw.themeMode : 'auto',
            heroTextTone: (raw.heroTextTone === 'light' || raw.heroTextTone === 'dark') ? raw.heroTextTone : 'auto',
            fontMode: raw.fontMode === 'theme' ? 'theme' : 'system',
            avatarUrl: typeof raw.avatarUrl === 'string' ? raw.avatarUrl.trim() : '',
            wallpaperUrl: typeof raw.wallpaperUrl === 'string' ? raw.wallpaperUrl.trim() : '',
            wallpaperPos: Number.isFinite(rawWpPos) ? Math.max(0, Math.min(100, Math.round(rawWpPos))) : d.wallpaperPos,
            galleryMode: raw.galleryMode === 'photos' ? 'photos' : 'chars',
            photoWall: Array.isArray(raw.photoWall)
                ? raw.photoWall
                    .filter((p) => p && typeof p.src === 'string' && p.src.trim())
                    .slice(0, MAX_PHOTO_WALL)
                    .map((p) => {
                        const cleanId = String(p.id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
                        return {
                            id: cleanId || `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                            title: String(p.title || '').slice(0, 24),
                            src: p.src.trim(),
                        };
                    })
                : [],
            heroBlurPx: Number.isFinite(rawHeroBlur) ? Math.max(0, Math.min(20, Math.round(rawHeroBlur))) : d.heroBlurPx,
            cardBlurPx: Number.isFinite(rawCardBlur) ? Math.max(0, Math.min(20, Math.round(rawCardBlur))) : d.cardBlurPx,
            sheetTintPct: Number.isFinite(rawTintPct) ? Math.max(0, Math.min(100, Math.round(rawTintPct))) : d.sheetTintPct,
        };
    }

    function isLegacySlotCustomized(slot, idx, activeIdx) {
        if (!slot || typeof slot !== 'object') return false;
        if (idx === activeIdx) return true;
        const nm = typeof slot.name === 'string' ? slot.name.trim() : '';
        if (nm && nm !== `方案 ${idx + 1}`) return true;
        if (typeof slot.avatarUrl === 'string' && slot.avatarUrl.trim()) return true;
        if (typeof slot.wallpaperUrl === 'string' && slot.wallpaperUrl.trim()) return true;
        if (Array.isArray(slot.photoWall) && slot.photoWall.length > 0) return true;
        if (slot.themeMode === 'light' || slot.themeMode === 'dark') return true;
        if (slot.heroTextTone === 'light' || slot.heroTextTone === 'dark') return true;
        if (slot.fontMode === 'theme' || slot.galleryMode === 'photos') return true;
        if (slot.heroBlurPx !== undefined && Number(slot.heroBlurPx) !== 6) return true;
        if (slot.cardBlurPx !== undefined && Number(slot.cardBlurPx) !== 8) return true;
        if (slot.sheetTintPct !== undefined && Number(slot.sheetTintPct) !== 50) return true;
        return false;
    }

    function clonePhotoWall(list) {
        return Array.isArray(list) ? list.map((p) => ({ id: p.id, title: p.title, src: p.src })) : [];
    }

    function defaultProfile() {
        const base = defaultLookPreset(0);
        return {
            activePresetIndex: -1,
            presets: Array.from({ length: PRESET_SLOT_COUNT }, () => null),
            presetModelV2: true,
            phantomSlotsCleanedV33: true,
            lastPhotoTitles: [],
            themeMode: base.themeMode,
            heroTextTone: base.heroTextTone,
            fontMode: base.fontMode,
            statusText: '',
            nickname: '我的酒馆主页',
            badgeText: 'SVIP',
            bio: '点一下「装扮」定制头像、短句与画廊',
            levelText: 'Lv.10',
            joinInfo: '',
            avatarUrl: base.avatarUrl,
            wallpaperUrl: base.wallpaperUrl,
            wallpaperPos: base.wallpaperPos,
            galleryMode: base.galleryMode,
            photoWall: [],
            pinnedGroups: [],
            hideInputOnHome: true,
            hideTopbarOnHome: true,
            blurPreviewByDefault: false,
            blurredChats: [],
            unblurredChats: [],
            heroBlurPx: base.heroBlurPx,
            cardBlurPx: base.cardBlurPx,
            sheetTintPct: base.sheetTintPct,
            windowEnabled: true,
            activeThemeId: 'netease',
            customThemeCss: '',
            customStylePacks: [],
            splashEnabled: true,
            splashMixMode: 'balanced',
            splashTone: 'rose',
            splashDarkroom: true,
            splashLayoutSeed: 0,
            splashTitle: '我的唱片墙',
            splashAuthor: '',
            splashDateText: '',
            splashLine1: '重逢于午夜橱窗',
            splashLine2: 'Come & See Me',
            splashFooterText: '午夜橱窗 · NO.01',
            splashFooterMigratedV103: true,
            splashUseChars: true,
            splashUseUser: true,
            splashUsePhotos: true,
            v22DefaultApplied: true,
        };
    }

    function normalizeSplashMixMode(v) {
        if (v === 'vinyl_only' || v === 'sparse' || v === 'balanced' || v === 'dense' || v === 'full') return v;
        return 'balanced';
    }

    function normalizeSplashTone(v) {
        if (v === 'auto' || v === 'rose' || v === 'obsidian' || v === 'amber' || v === 'mono') return v;
        return 'rose';
    }

    function sanitizeCustomThemeCss(rawCss) {
        if (typeof rawCss !== 'string') return '';
        return rawCss
            .replace(/<\/?style[^>]*>/gi, '')
            .replace(/@import\b[^;]*;?/gi, '')
            .replace(/expression\s*\(/gi, '')
            .replace(/javascript\s*:/gi, '')
            .trim()
            .slice(0, 48000);
    }

    function normalizeStylePackEntry(item, idx = 0) {
        if (!item || typeof item !== 'object') return null;
        const id = String(item.id || `pack_${idx + 1}`).trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `pack_${idx + 1}`;
        if (id === 'netease') return null;
        const name = String(item.name || `自定义样式 ${idx + 1}`).trim().slice(0, 20) || `自定义样式 ${idx + 1}`;
        const author = String(item.author || '').trim().slice(0, 20);
        const customCss = sanitizeCustomThemeCss(item.customCss || '');
        const look = item.look && typeof item.look === 'object' ? normalizeLookPreset(item.look, 0) : null;
        const splash = item.splash && typeof item.splash === 'object' ? {
            splashMixMode: item.splash.splashMixMode ? normalizeSplashMixMode(item.splash.splashMixMode) : '',
            splashTone: item.splash.splashTone ? normalizeSplashTone(item.splash.splashTone) : '',
            splashDarkroom: typeof item.splash.splashDarkroom === 'boolean' ? item.splash.splashDarkroom : undefined,
            splashTitle: typeof item.splash.splashTitle === 'string' ? item.splash.splashTitle.trim().slice(0, 18) : '',
            splashLine1: typeof item.splash.splashLine1 === 'string' ? item.splash.splashLine1.trim().slice(0, 28) : '',
            splashLine2: typeof item.splash.splashLine2 === 'string' ? item.splash.splashLine2.trim().slice(0, 32) : '',
            splashFooterText: typeof item.splash.splashFooterText === 'string' ? item.splash.splashFooterText.trim().slice(0, 32) : undefined,
        } : null;
        return { id, name, author, baseTheme: 'netease', customCss, look, splash };
    }

    function normalizeProfile(raw) {
        const d = defaultProfile();
        if (!raw || typeof raw !== 'object') return d;
        const firstUpgradeTo22 = !raw.v22DefaultApplied;
        const isV2 = Boolean(raw.presetModelV2);
        const hasPresets = Array.isArray(raw.presets) && raw.presets.length > 0;
        const rawIdx = Number(raw.activePresetIndex);

        let presets;
        let activePresetIndex = -1;
        let workingLook;

        if (isV2) {
            const candidateActive = (Number.isFinite(rawIdx) && rawIdx >= 0 && rawIdx < PRESET_SLOT_COUNT)
                ? Math.floor(rawIdx)
                : -1;
            const needCleanPhantom = !raw.phantomSlotsCleanedV33;
            presets = Array.from({ length: PRESET_SLOT_COUNT }, (_, idx) => {
                const slot = hasPresets ? raw.presets[idx] : null;
                if (!slot || typeof slot !== 'object') return null;
                if (needCleanPhantom && !isLegacySlotCustomized(slot, idx, candidateActive)) return null;
                return normalizeLookPreset(slot, idx);
            });
            if (candidateActive >= 0 && presets[candidateActive]) {
                activePresetIndex = candidateActive;
            }
            workingLook = normalizeLookPreset(raw, 0);
        } else if (hasPresets) {
            // 从 v3.2.0 平滑迁移：保留已改名/已配图/当前激活的槽位，未动过的默认空槽还原为空位
            const legacyIdx = Number.isFinite(rawIdx)
                ? Math.max(0, Math.min(PRESET_SLOT_COUNT - 1, Math.floor(rawIdx)))
                : 0;
            presets = Array.from({ length: PRESET_SLOT_COUNT }, (_, idx) => {
                const slot = raw.presets[idx];
                return isLegacySlotCustomized(slot, idx, legacyIdx) ? normalizeLookPreset(slot, idx) : null;
            });
            activePresetIndex = presets[legacyIdx] ? legacyIdx : -1;
            workingLook = presets[legacyIdx] ? normalizeLookPreset(presets[legacyIdx], legacyIdx) : normalizeLookPreset(raw, 0);
        } else {
            // 从 v3.1.5 及更早版本迁移：有自定义外观时存入槽位 1，其余 4 个为空位
            workingLook = normalizeLookPreset(raw, 0);
            const hasCustomLook = isLegacySlotCustomized(raw, 0, -1);
            presets = Array.from({ length: PRESET_SLOT_COUNT }, (_, idx) => (idx === 0 && hasCustomLook ? normalizeLookPreset(workingLook, 0) : null));
            activePresetIndex = hasCustomLook ? 0 : -1;
        }

        const lastPhotoTitles = Array.isArray(raw.lastPhotoTitles)
            ? raw.lastPhotoTitles.map((t) => String(t || '').trim().slice(0, 24)).slice(0, MAX_PHOTO_WALL)
            : [];

        return {
            activePresetIndex,
            presets,
            presetModelV2: true,
            phantomSlotsCleanedV33: true,
            lastPhotoTitles,
            themeMode: workingLook.themeMode,
            heroTextTone: workingLook.heroTextTone,
            fontMode: workingLook.fontMode,
            statusText: typeof raw.statusText === 'string' ? raw.statusText.slice(0, 36) : d.statusText,
            nickname: typeof raw.nickname === 'string' && raw.nickname.trim() ? raw.nickname.trim().slice(0, 32) : d.nickname,
            badgeText: typeof raw.badgeText === 'string' ? raw.badgeText.trim().slice(0, 14) : d.badgeText,
            bio: typeof raw.bio === 'string' ? raw.bio.slice(0, 80) : d.bio,
            levelText: typeof raw.levelText === 'string' ? raw.levelText.trim().slice(0, 14) : d.levelText,
            joinInfo: typeof raw.joinInfo === 'string' ? raw.joinInfo.trim().slice(0, 20) : '',
            avatarUrl: workingLook.avatarUrl,
            wallpaperUrl: workingLook.wallpaperUrl,
            wallpaperPos: workingLook.wallpaperPos,
            galleryMode: workingLook.galleryMode,
            photoWall: clonePhotoWall(workingLook.photoWall),
            pinnedGroups: Array.isArray(raw.pinnedGroups)
                ? Array.from(new Set(raw.pinnedGroups.map((x) => String(x || '').trim()).filter(Boolean))).slice(0, 120)
                : [],
            hideInputOnHome: firstUpgradeTo22 ? true : (typeof raw.hideInputOnHome === 'boolean' ? raw.hideInputOnHome : true),
            hideTopbarOnHome: firstUpgradeTo22 ? true : (typeof raw.hideTopbarOnHome === 'boolean' ? raw.hideTopbarOnHome : true),
            blurPreviewByDefault: typeof raw.blurPreviewByDefault === 'boolean' ? raw.blurPreviewByDefault : false,
            blurredChats: Array.isArray(raw.blurredChats)
                ? Array.from(new Set(raw.blurredChats.map((x) => String(x || '').trim()).filter(Boolean))).slice(0, 200)
                : [],
            unblurredChats: Array.isArray(raw.unblurredChats)
                ? Array.from(new Set(raw.unblurredChats.map((x) => String(x || '').trim()).filter(Boolean))).slice(0, 200)
                : [],
            heroBlurPx: workingLook.heroBlurPx,
            cardBlurPx: workingLook.cardBlurPx,
            sheetTintPct: workingLook.sheetTintPct,
            windowEnabled: typeof raw.windowEnabled === 'boolean' ? raw.windowEnabled : true,
            activeThemeId: typeof raw.activeThemeId === 'string' && raw.activeThemeId.trim() ? raw.activeThemeId.trim().slice(0, 40) : 'netease',
            customThemeCss: sanitizeCustomThemeCss(raw.customThemeCss || ''),
            customStylePacks: Array.isArray(raw.customStylePacks)
                ? raw.customStylePacks.map((it, idx) => normalizeStylePackEntry(it, idx)).filter(Boolean).slice(0, MAX_STYLE_PACKS)
                : [],
            splashEnabled: typeof raw.splashEnabled === 'boolean' ? raw.splashEnabled : true,
            splashMixMode: normalizeSplashMixMode(raw.splashMixMode),
            splashTone: normalizeSplashTone(raw.splashTone),
            splashDarkroom: typeof raw.splashDarkroom === 'boolean' ? raw.splashDarkroom : true,
            splashLayoutSeed: Number.isFinite(Number(raw.splashLayoutSeed)) ? Math.max(0, Math.floor(Number(raw.splashLayoutSeed)) % 10000) : 0,
            splashTitle: typeof raw.splashTitle === 'string' && raw.splashTitle.trim() ? raw.splashTitle.trim().slice(0, 18) : d.splashTitle,
            splashAuthor: typeof raw.splashAuthor === 'string' ? raw.splashAuthor.trim().slice(0, 24) : '',
            splashDateText: typeof raw.splashDateText === 'string' ? raw.splashDateText.trim().slice(0, 24) : '',
            splashLine1: typeof raw.splashLine1 === 'string' ? raw.splashLine1.slice(0, 28) : d.splashLine1,
            splashLine2: typeof raw.splashLine2 === 'string' ? raw.splashLine2.slice(0, 32) : d.splashLine2,
            splashFooterText: typeof raw.splashFooterText === 'string'
                ? ((!raw.splashFooterMigratedV103 && raw.splashFooterText === '你已尊享午夜橱窗黑胶启动特权')
                    ? d.splashFooterText
                    : raw.splashFooterText.trim().slice(0, 32))
                : d.splashFooterText,
            splashFooterMigratedV103: true,
            splashUseChars: typeof raw.splashUseChars === 'boolean' ? raw.splashUseChars : true,
            splashUseUser: typeof raw.splashUseUser === 'boolean' ? raw.splashUseUser : true,
            splashUsePhotos: typeof raw.splashUsePhotos === 'boolean' ? raw.splashUsePhotos : true,
            v22DefaultApplied: true,
        };
    }

    let profile = defaultProfile();

    function captureCurrentLookSnapshot(customName, idx) {
        const cleanName = typeof customName === 'string' ? customName.trim().slice(0, 12) : '';
        const existingName = profile.presets[idx]?.name || '';
        return normalizeLookPreset({
            name: cleanName || existingName || `方案 ${idx + 1}`,
            themeMode: profile.themeMode,
            heroTextTone: profile.heroTextTone,
            fontMode: profile.fontMode,
            avatarUrl: profile.avatarUrl,
            wallpaperUrl: profile.wallpaperUrl,
            wallpaperPos: profile.wallpaperPos,
            galleryMode: profile.galleryMode,
            photoWall: clonePhotoWall(profile.photoWall),
            heroBlurPx: profile.heroBlurPx,
            cardBlurPx: profile.cardBlurPx,
            sheetTintPct: profile.sheetTintPct,
        }, idx);
    }

    function applyLookObjectToWorking(look, nextActiveIdx) {
        profileLoadGen++;
        profile.activePresetIndex = nextActiveIdx;
        profile.themeMode = look.themeMode;
        profile.heroTextTone = look.heroTextTone;
        profile.fontMode = look.fontMode;
        profile.avatarUrl = look.avatarUrl;
        profile.wallpaperUrl = look.wallpaperUrl;
        profile.wallpaperPos = look.wallpaperPos;
        profile.galleryMode = look.galleryMode;
        profile.photoWall = clonePhotoWall(look.photoWall);
        profile.heroBlurPx = look.heroBlurPx;
        profile.cardBlurPx = look.cardBlurPx;
        profile.sheetTintPct = look.sheetTintPct;
        invalidateThemeCache();
        saveProfile({ syncActiveSlot: false });
        syncMediaMirrorToLs();
        refreshHeroAndVinyl(false);
    }

    function hasAnyUnboundCustomLook() {
        if (profile.activePresetIndex >= 0 && profile.presets[profile.activePresetIndex]) return false;
        if (typeof profile.avatarUrl === 'string' && profile.avatarUrl.trim()) return true;
        if (typeof profile.wallpaperUrl === 'string' && profile.wallpaperUrl.trim()) return true;
        if (Array.isArray(profile.photoWall) && profile.photoWall.length > 0) return true;
        if (profile.themeMode !== 'auto' || profile.heroTextTone !== 'auto' || profile.fontMode !== 'system') return true;
        if (profile.heroBlurPx !== 6 || profile.cardBlurPx !== 8 || profile.sheetTintPct !== 50) return true;
        return false;
    }

    function stashFreeLookBeforeSwitch() {
        if (!hasAnyUnboundCustomLook()) {
            undoLookSnapshot = null;
            return false;
        }
        undoLookSnapshot = {
            look: captureCurrentLookSnapshot('未存装扮', 0),
            activeIdx: -1,
            label: '撤销切换',
        };
        return true;
    }

    function restoreStashedLook() {
        if (!undoLookSnapshot || !undoLookSnapshot.look) return false;
        const snap = undoLookSnapshot;
        undoLookSnapshot = null;
        if (typeof snap.hideInputOnHome === 'boolean') profile.hideInputOnHome = snap.hideInputOnHome;
        if (typeof snap.hideTopbarOnHome === 'boolean') profile.hideTopbarOnHome = snap.hideTopbarOnHome;
        const restoreIdx = (Number.isInteger(snap.activeIdx) && snap.activeIdx >= 0 && snap.activeIdx < PRESET_SLOT_COUNT && profile.presets[snap.activeIdx])
            ? snap.activeIdx
            : -1;
        applyLookObjectToWorking(snap.look, restoreIdx);
        return true;
    }

    function mergePhotoTitlesIntoMemory(list, forceEmptyAt = -1) {
        if (!Array.isArray(list) || !list.length) return;
        const base = (rememberedPhotoTitles && rememberedPhotoTitles.length > 0)
            ? rememberedPhotoTitles.slice(0, MAX_PHOTO_WALL)
            : (Array.isArray(profile.lastPhotoTitles) ? profile.lastPhotoTitles.slice(0, MAX_PHOTO_WALL) : []);
        for (let i = 0; i < list.length && i < MAX_PHOTO_WALL; i++) {
            const t = String(list[i]?.title || '').trim().slice(0, 24);
            if (t || i === forceEmptyAt) {
                base[i] = t;
            } else if (base[i] === undefined) {
                base[i] = '';
            }
        }
        if (base.some(Boolean) || forceEmptyAt >= 0) {
            const nextPool = base.slice(0, MAX_PHOTO_WALL);
            rememberedPhotoTitles = nextPool;
            profile.lastPhotoTitles = nextPool.slice();
        }
    }

    function getInheritedPhotoTitle(index, fallbackFileName = '') {
        const pool = (rememberedPhotoTitles && rememberedPhotoTitles.length > 0)
            ? rememberedPhotoTitles
            : (Array.isArray(profile.lastPhotoTitles) ? profile.lastPhotoTitles : []);
        const inherited = pool[index] ? String(pool[index]).trim() : '';
        if (inherited) return inherited.slice(0, 24);
        return String(fallbackFileName || '').replace(/\.[^.]+$/, '').slice(0, 16);
    }

    function loadLookPreset(idx) {
        const i = Math.floor(Number(idx));
        if (!Number.isInteger(i) || i < 0 || i >= PRESET_SLOT_COUNT) return false;
        const slot = profile.presets[i];
        if (!slot) return false;
        stashFreeLookBeforeSwitch();
        applyLookObjectToWorking(slot, i);
        return true;
    }

    function saveCurrentLookToPreset(idx, customName = '') {
        const i = Math.floor(Number(idx));
        if (!Number.isInteger(i) || i < 0 || i >= PRESET_SLOT_COUNT) return false;
        undoLookSnapshot = null;
        profile.presets[i] = captureCurrentLookSnapshot(customName, i);
        profile.activePresetIndex = i;
        saveProfile({ syncActiveSlot: false });
        syncMediaMirrorToLs();
        return true;
    }

    function clearLookPreset(idx) {
        const i = Math.floor(Number(idx));
        if (!Number.isInteger(i) || i < 0 || i >= PRESET_SLOT_COUNT) return false;
        if (!profile.presets[i]) return false;
        profile.presets[i] = null;
        if (profile.activePresetIndex === i) {
            profile.activePresetIndex = -1;
        }
        saveProfile({ syncActiveSlot: false });
        return true;
    }

    function loadProfile() {
        profileLoadCorrupted = false;
        let raw = null;
        try {
            raw = hostWin.localStorage?.getItem(STORAGE_KEY) ?? null;
        } catch (e) {
            profileLoadCorrupted = true;
            lsLastStatus = `err:read_${e?.name || 'access'}`;
            profile = defaultProfile();
            return { profile, shouldPersist: false };
        }
        if (!raw) {
            profile = defaultProfile();
            return { profile, shouldPersist: false };
        }
        try {
            const parsed = JSON.parse(raw);
            profile = normalizeProfile(parsed);
            if (Array.isArray(profile.lastPhotoTitles) && profile.lastPhotoTitles.some(Boolean)) {
                rememberedPhotoTitles = profile.lastPhotoTitles.slice();
            }
            return { profile, shouldPersist: JSON.stringify(profile) !== raw };
        } catch (e) {
            profileLoadCorrupted = true;
            lsLastStatus = `err:parse_${e?.name || 'json'}`;
            try { hostWin.localStorage?.setItem(CORRUPT_BAK_KEY, raw); } catch (e2) { /* ignore */ }
            profile = defaultProfile();
            return { profile, shouldPersist: false };
        }
    }

    function saveProfile(opts = {}) {
        profileLoadCorrupted = false;
        const syncActive = opts?.syncActiveSlot !== false;
        if (syncActive && Number.isInteger(profile.activePresetIndex) && profile.activePresetIndex >= 0 && profile.activePresetIndex < PRESET_SLOT_COUNT && profile.presets[profile.activePresetIndex]) {
            const ai = profile.activePresetIndex;
            profile.presets[ai] = captureCurrentLookSnapshot(profile.presets[ai].name, ai);
        }
        if (Array.isArray(profile.photoWall) && profile.photoWall.length > 0) {
            mergePhotoTitlesIntoMemory(profile.photoWall, typeof opts?.forceTitleIdx === 'number' ? opts.forceTitleIdx : -1);
        }
        profile = normalizeProfile(profile);
        const payload = JSON.stringify(profile);
        try {
            hostWin.localStorage?.setItem(STORAGE_KEY, payload);
            lsLastStatus = 'ok';
            return true;
        } catch (e) {
            // 配额紧张时优先腾退纯缓存性质的开屏速览图，仍不足再让出图片镜像空间，确保用户主配置 100% 落盘
            try {
                hostWin.localStorage?.removeItem(SPLASH_CACHE_KEY);
                LEGACY_SPLASH_KEYS.forEach((lk) => hostWin.localStorage?.removeItem(lk));
                hostWin.localStorage?.setItem(STORAGE_KEY, payload);
                lsLastStatus = 'ok(splash_cache_evicted)';
                return true;
            } catch (eSplash) { /* fall through to mirror eviction */ }
            try {
                hostWin.localStorage?.removeItem(MEDIA_MIRROR_KEY);
                lastMirrorCount = 0;
                hostWin.localStorage?.setItem(STORAGE_KEY, payload);
                lsLastStatus = 'ok(mirror_evicted)';
                return true;
            } catch (e2) {
                lsLastStatus = `err:${e2?.name || 'quota'}`;
                showHomeToast('浏览器本地存储空间已满，刚才的改动未能持久保存');
                return false;
            }
        }
    }

    function formatJoinDisplay(raw) {
        const s = String(raw || '').trim();
        if (!s) return null;
        const m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
        if (m) {
            const y = parseInt(m[1], 10);
            const mo = parseInt(m[2], 10) - 1;
            const d = parseInt(m[3], 10);
            const start = new Date(y, mo, d);
            if (!Number.isNaN(start.getTime())) {
                const now = new Date();
                const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                const diff = Math.max(1, Math.floor((today - start) / 86400000) + 1);
                return { num: String(diff), unit: '天' };
            }
        }
        const numUnit = s.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
        if (numUnit) {
            return { num: numUnit[1], unit: (numUnit[2] || '天').trim() };
        }
        return { num: s, unit: '' };
    }

    function openMediaDb() {
        return new Promise((resolve, reject) => {
            if (!hostWin.indexedDB) {
                idbLastStatus = 'unavailable';
                reject(new Error('IndexedDB unavailable'));
                return;
            }
            let settled = false;
            const tid = hostWin.setTimeout(() => {
                if (settled) return;
                settled = true;
                idbLastStatus = 'err:open_timeout';
                reject(new Error('open_timeout'));
            }, IDB_TIMEOUT_MS);
            const done = (ok, val) => {
                if (settled) return;
                settled = true;
                hostWin.clearTimeout(tid);
                if (ok) resolve(val);
                else reject(val);
            };
            let req;
            try {
                req = hostWin.indexedDB.open(IDB_NAME, 1);
            } catch (err) {
                done(false, err || new Error('open_throw'));
                return;
            }
            req.onupgradeneeded = (ev) => {
                const db = ev.target.result;
                if (!db.objectStoreNames.contains(IDB_STORE)) {
                    db.createObjectStore(IDB_STORE, { keyPath: 'id' });
                }
            };
            req.onsuccess = () => {
                if (settled) {
                    try { req.result?.close?.(); } catch (e) { /* ignore */ }
                    return;
                }
                done(true, req.result);
            };
            req.onerror = () => done(false, req.error || new Error('open_error'));
            req.onblocked = () => done(false, new Error('open_blocked'));
        });
    }

    function collectPrioritizedIdbKeys() {
        const ordered = [];
        const seen = new Set();
        const addRef = (src) => {
            if (typeof src === 'string' && src.startsWith('idb:')) {
                const k = src.slice(4);
                if (k && !seen.has(k)) {
                    seen.add(k);
                    ordered.push(k);
                }
            }
        };
        addRef(profile.avatarUrl);
        addRef(profile.wallpaperUrl);
        if (Array.isArray(profile.photoWall)) {
            profile.photoWall.forEach((p) => addRef(p?.src));
        }
        if (Array.isArray(profile.presets)) {
            profile.presets.forEach((preset) => {
                if (!preset) return;
                addRef(preset.avatarUrl);
                addRef(preset.wallpaperUrl);
                if (Array.isArray(preset.photoWall)) {
                    preset.photoWall.forEach((p) => addRef(p?.src));
                }
            });
        }
        if (undoLookSnapshot?.look) {
            addRef(undoLookSnapshot.look.avatarUrl);
            addRef(undoLookSnapshot.look.wallpaperUrl);
            if (Array.isArray(undoLookSnapshot.look.photoWall)) {
                undoLookSnapshot.look.photoWall.forEach((p) => addRef(p?.src));
            }
        }
        if (Array.isArray(profile.customStylePacks)) {
            profile.customStylePacks.forEach((pack) => {
                if (!pack?.look) return;
                addRef(pack.look.avatarUrl);
                addRef(pack.look.wallpaperUrl);
                if (Array.isArray(pack.look.photoWall)) {
                    pack.look.photoWall.forEach((p) => addRef(p?.src));
                }
            });
        }
        return ordered;
    }

    function collectAllReferencedIdbKeys() {
        const set = new Set(collectPrioritizedIdbKeys());
        if (idbUrlCache.has(SPLASH_IDB_KEY)) {
            set.add(SPLASH_IDB_KEY);
        }
        return set;
    }

    // 同步读取 localStorage 轻量图片镜像：冷启动零延迟出图，并在 IndexedDB 异常或被清时兜底防丢图
    function loadMediaMirrorFromLs() {
        let count = 0;
        try {
            const raw = hostWin.localStorage?.getItem(MEDIA_MIRROR_KEY);
            if (raw) {
                const obj = JSON.parse(raw);
                if (obj && typeof obj === 'object') {
                    for (const [k, v] of Object.entries(obj)) {
                        if (k && typeof v === 'string' && v.startsWith('data:image/')) {
                            idbUrlCache.set(k, v);
                            count++;
                        }
                    }
                }
            }
        } catch (e) { /* ignore */ }
        lastMirrorCount = count;
        return count;
    }

    // 按「当前头像 -> 当前照片墙 -> 其余组合」优先级镜像到 localStorage，超额自动降级裁切绝不撑爆
    function syncMediaMirrorToLs(extraKey = '') {
        if (!hostWin.localStorage) {
            lastMirrorCount = 0;
            return { ok: false, count: 0, hasExtra: false };
        }
        const ordered = [];
        const seen = new Set();
        const pushKey = (k) => {
            if (!k || seen.has(k)) return;
            const val = idbUrlCache.get(k);
            if (typeof val === 'string' && val.startsWith('data:image/')) {
                seen.add(k);
                ordered.push(k);
            }
        };
        if (extraKey) pushKey(extraKey);
        collectPrioritizedIdbKeys().forEach(pushKey);

        const kept = [];
        let totalChars = 2;
        for (let i = 0; i < ordered.length; i++) {
            const k = ordered[i];
            const v = idbUrlCache.get(k);
            const entryCost = k.length + v.length + 8;
            if (totalChars + entryCost > MAX_MIRROR_CHARS) continue;
            kept.push(k);
            totalChars += entryCost;
        }

        if (kept.length === 0) {
            try { hostWin.localStorage.removeItem(MEDIA_MIRROR_KEY); } catch (e) { /* ignore */ }
            lastMirrorCount = 0;
            return { ok: true, count: 0, hasExtra: false };
        }

        while (kept.length > 0) {
            const obj = {};
            for (let i = 0; i < kept.length; i++) {
                obj[kept[i]] = idbUrlCache.get(kept[i]);
            }
            try {
                hostWin.localStorage.setItem(MEDIA_MIRROR_KEY, JSON.stringify(obj));
                lastMirrorCount = kept.length;
                return {
                    ok: true,
                    count: kept.length,
                    hasExtra: Boolean(!extraKey || Object.prototype.hasOwnProperty.call(obj, extraKey)),
                };
            } catch (e) {
                const dropCnt = kept.length > 6 ? Math.max(2, Math.ceil(kept.length * 0.34)) : 1;
                kept.splice(Math.max(0, kept.length - dropCnt), dropCnt);
            }
        }
        lastMirrorCount = 0;
        return { ok: false, count: 0, hasExtra: false };
    }

    function putBatchMediaToIdb(entries) {
        if (!Array.isArray(entries) || entries.length === 0) return Promise.resolve(true);
        return openMediaDb().then((db) => new Promise((resolve) => {
            let settled = false;
            const tid = hostWin.setTimeout(() => finish(false, 'tx_timeout'), IDB_TIMEOUT_MS);
            const finish = (ok, errLabel) => {
                if (settled) return;
                settled = true;
                hostWin.clearTimeout(tid);
                try { db.close(); } catch (e) { /* ignore */ }
                if (ok) {
                    if (!idbLastStatus || idbLastStatus === 'init' || idbLastStatus.startsWith('err:')) {
                        idbLastStatus = 'ok';
                    }
                } else {
                    idbLastStatus = `err:write_${errLabel || 'fail'}`;
                }
                resolve(ok);
            };
            try {
                const tx = db.transaction([IDB_STORE], 'readwrite');
                const store = tx.objectStore(IDB_STORE);
                const now = Date.now();
                for (let i = 0; i < entries.length; i++) {
                    const item = entries[i];
                    if (item && item.id && item.dataUrl) {
                        store.put({ id: item.id, dataUrl: item.dataUrl, ts: now + i });
                    }
                }
                tx.oncomplete = () => finish(true);
                tx.onerror = () => finish(false, tx.error?.name || 'tx');
                tx.onabort = () => finish(false, tx.error?.name || 'abort');
            } catch (e) {
                finish(false, e?.name || 'ex');
            }
        })).catch((err) => {
            idbLastStatus = `err:open_${err?.name || err?.message || 'fail'}`;
            return false;
        });
    }

    async function saveMediaToIdb(id, dataUrl, deferMirror = false) {
        idbUrlCache.set(id, dataUrl);
        const idbOk = await putBatchMediaToIdb([{ id, dataUrl }]);
        if (deferMirror && idbOk) {
            return { ok: true, idbOk: true, mirrorOk: false };
        }
        const mirrorRes = syncMediaMirrorToLs(id);
        const ok = Boolean(idbOk || mirrorRes.hasExtra);
        if (!ok) {
            idbUrlCache.delete(id);
        }
        return { ok, idbOk, mirrorOk: mirrorRes.hasExtra };
    }

    // 扫描全部 5 套装扮组合，只清理不再被任何方案引用的孤儿图片，同步刷新镜像，绝不误删其它槽位素材
    function pruneOrphanIdbMedia() {
        const activeKeys = collectAllReferencedIdbKeys();
        for (const k of Array.from(idbUrlCache.keys())) {
            if (!activeKeys.has(k)) idbUrlCache.delete(k);
        }
        syncMediaMirrorToLs();
        return openMediaDb().then((db) => new Promise((resolve) => {
            let settled = false;
            const tid = hostWin.setTimeout(() => finish(), IDB_TIMEOUT_MS);
            const finish = () => {
                if (settled) return;
                settled = true;
                hostWin.clearTimeout(tid);
                try { db.close(); } catch (e) { /* ignore */ }
                resolve();
            };
            try {
                const tx = db.transaction([IDB_STORE], 'readwrite');
                const store = tx.objectStore(IDB_STORE);
                const req = store.getAllKeys();
                req.onsuccess = () => {
                    const keys = Array.isArray(req.result) ? req.result : [];
                    keys.forEach((k) => {
                        if (!activeKeys.has(String(k))) {
                            try { store.delete(k); } catch (e) { /* ignore */ }
                        }
                    });
                };
                tx.oncomplete = finish;
                tx.onerror = finish;
                tx.onabort = finish;
            } catch (e) {
                finish();
            }
        })).catch(() => {});
    }

    function loadAllMediaFromIdb() {
        return openMediaDb().then((db) => new Promise((resolve) => {
            let settled = false;
            const tid = hostWin.setTimeout(() => finish([], 'tx_timeout'), IDB_TIMEOUT_MS);
            const finish = (rows, errLabel) => {
                if (settled) return;
                settled = true;
                hostWin.clearTimeout(tid);
                try { db.close(); } catch (e) { /* ignore */ }
                if (errLabel) {
                    idbLastStatus = `err:read_${errLabel}`;
                    resolve({ idbKeys: new Set(), loadedFromIdb: 0 });
                    return;
                }
                const idbKeys = new Set();
                let loadedFromIdb = 0;
                if (!destroyed) {
                    rows.forEach((r) => {
                        if (r && r.id && typeof r.dataUrl === 'string' && r.dataUrl) {
                            idbKeys.add(String(r.id));
                            if (!idbUrlCache.has(r.id)) loadedFromIdb++;
                            idbUrlCache.set(r.id, r.dataUrl);
                        }
                    });
                }
                idbLastStatus = `ok(${rows.length})`;
                resolve({ idbKeys, loadedFromIdb });
            };
            try {
                const tx = db.transaction([IDB_STORE], 'readonly');
                const req = tx.objectStore(IDB_STORE).getAll();
                req.onsuccess = () => finish(Array.isArray(req.result) ? req.result : [], '');
                req.onerror = () => finish([], req.error?.name || 'req');
                tx.onabort = () => finish([], tx.error?.name || 'abort');
            } catch (e) {
                finish([], e?.name || 'ex');
            }
        })).then(async ({ idbKeys, loadedFromIdb }) => {
            if (destroyed) return;
            // 若本地镜像有图但 IndexedDB 被清空/遗漏，单事务批量回写自愈
            const refs = collectAllReferencedIdbKeys();
            const healEntries = [];
            refs.forEach((k) => {
                if (!idbKeys.has(k) && idbUrlCache.has(k)) {
                    healEntries.push({ id: k, dataUrl: idbUrlCache.get(k) });
                }
            });
            if (healEntries.length > 0 && !idbLastStatus.startsWith('err:')) {
                const ok = await putBatchMediaToIdb(healEntries);
                if (ok) idbLastStatus = `healed(${healEntries.length})`;
            }
            // 旧版升级或镜像缺图时，自动把 IndexedDB 里现存图片补齐到轻量镜像
            if (loadedFromIdb > 0 || (lastMirrorCount === 0 && idbUrlCache.size > 0)) {
                syncMediaMirrorToLs();
            }
        }).catch((err) => {
            idbLastStatus = `err:open_${err?.name || err?.message || 'fail'}`;
        });
    }

    function resolveMediaSrc(raw) {
        const s = String(raw || '').trim();
        if (!s) return '';
        if (s.startsWith('idb:')) {
            return idbUrlCache.get(s.slice(4)) || '';
        }
        return s;
    }

    function validateImageFile(file) {
        if (!file) return '未选择文件';
        const isImg = /^image\//i.test(file.type || '') || /\.(?:png|jpe?g|jfif|webp|gif|bmp|avif|heic|heif|svg)$/i.test(file.name || '');
        if (!isImg) return '请选择图片格式（PNG / JPG / WebP / GIF）';
        if (file.size > MAX_IMG_BYTES) return '图片体积超过 15MB，请换一张较小的图';
        return '';
    }

    function isPlausibleImageUrl(raw) {
        const s = String(raw || '').trim();
        if (!s || /\s/.test(s)) return false;
        return /^(?:https?:\/\/|data:image\/|blob:|\/|\.\.?\/)/i.test(s) || /\.(?:png|jpe?g|jfif|webp|gif|bmp|avif|svg)(?:[?#].*)?$/i.test(s);
    }

    function compressImageFile(file, maxSide = PHOTO_WALL_MAX_SIDE, quality = 0.82, cropSquare = true) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('读取图片失败'));
            reader.onload = () => {
                if (destroyed) {
                    reject(new Error('aborted'));
                    return;
                }
                const rawUrl = String(reader.result || '');
                if (/image\/gif/i.test(file.type) && file.size <= 3 * 1024 * 1024) {
                    resolve(rawUrl);
                    return;
                }
                const img = new Image();
                img.onload = () => {
                    if (destroyed) {
                        reject(new Error('aborted'));
                        return;
                    }
                    try {
                        const nw = Math.max(1, img.naturalWidth || img.width || maxSide);
                        const nh = Math.max(1, img.naturalHeight || img.height || maxSide);
                        let sx = 0, sy = 0, sw = nw, sh = nh, outW = nw, outH = nh;
                        if (cropSquare) {
                            // 头像与照片墙为 1:1 居中取方；主页壁纸则保留原图比例按长边高清缩放
                            const side = Math.max(1, Math.min(nw, nh));
                            sx = Math.floor((nw - side) / 2);
                            sy = Math.floor((nh - side) / 2);
                            sw = side;
                            sh = side;
                            outW = Math.max(1, Math.min(maxSide, side));
                            outH = outW;
                        } else {
                            const scale = Math.min(1, maxSide / Math.max(nw, nh));
                            outW = Math.max(1, Math.round(nw * scale));
                            outH = Math.max(1, Math.round(nh * scale));
                        }
                        const canvas = pdoc.createElement('canvas');
                        canvas.width = outW;
                        canvas.height = outH;
                        const ctx2d = canvas.getContext('2d');
                        if (!ctx2d) {
                            resolve(rawUrl);
                            return;
                        }
                        ctx2d.imageSmoothingEnabled = true;
                        ctx2d.imageSmoothingQuality = 'high';
                        ctx2d.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
                        let out = '';
                        try {
                            out = canvas.toDataURL('image/webp', quality);
                        } catch (e) { /* fallback */ }
                        if (!out || !out.startsWith('data:image/webp')) {
                            out = canvas.toDataURL('image/jpeg', quality);
                        }
                        resolve(out);
                    } catch (err) {
                        resolve(rawUrl);
                    }
                };
                img.onerror = () => {
                    if (/\.(?:heic|heif)$/i.test(file.name || '') || /^image\/hei[cf]/i.test(file.type || '')) {
                        reject(new Error('当前内核暂不支持直接解码 HEIC，请先转为 JPG 或 PNG'));
                        return;
                    }
                    if (rawUrl.startsWith('data:image/') && file.size <= 3 * 1024 * 1024) {
                        resolve(rawUrl);
                    } else {
                        reject(new Error('图片解码失败，请换一张图片重试'));
                    }
                };
                img.src = rawUrl;
            };
            reader.readAsDataURL(file);
        });
    }

    // ========= Theme & Soft Accent + Subtle Tint Detection (Cached + 3 Modes) =========
    const themeCache = {
        valid: false,
        hostTone: 'dark',
        accent: { raw: '', color: '#c98598', fg: '#ffffff', softened: false, rgb: [201, 133, 152] },
        darkTint: [24, 24, 28],
        lightTint: [252, 251, 252],
    };

    function invalidateThemeCache() {
        themeCache.valid = false;
    }

    function parseAlphaToken(raw) {
        if (raw === undefined || raw === null || raw === '') return 1;
        const s = String(raw).trim();
        if (!s) return 1;
        const n = parseFloat(s);
        if (!Number.isFinite(n)) return 1;
        return s.endsWith('%') ? (n / 100) : n;
    }

    function parseRgbColor(str) {
        const s = String(str || '').trim();
        if (!s || s === 'transparent') return null;
        const m = s.match(/rgba?\(\s*([\d.]+)\s*[,\s]+([\d.]+)\s*[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/i);
        if (m) {
            const a = parseAlphaToken(m[4]);
            if (a <= 0.02) return null;
            return { r: parseFloat(m[1]), g: parseFloat(m[2]), b: parseFloat(m[3]), a };
        }
        const srgb = s.match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/i);
        if (srgb) {
            const a = parseAlphaToken(srgb[4]);
            if (a <= 0.02) return null;
            return {
                r: Math.round(parseFloat(srgb[1]) * 255),
                g: Math.round(parseFloat(srgb[2]) * 255),
                b: Math.round(parseFloat(srgb[3]) * 255),
                a,
            };
        }
        const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
        if (hex) {
            const rawHex = hex[1];
            const full = (rawHex.length === 3 || rawHex.length === 4)
                ? rawHex.split('').map((c) => c + c).join('')
                : rawHex;
            const a = full.length === 8 ? (parseInt(full.slice(6, 8), 16) / 255) : 1;
            if (a <= 0.02) return null;
            return {
                r: parseInt(full.slice(0, 2), 16),
                g: parseInt(full.slice(2, 4), 16),
                b: parseInt(full.slice(4, 6), 16),
                a,
            };
        }
        return null;
    }

    function rgbToHex(r, g, b) {
        const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
        return '#' + [clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
    }

    function rgbToHsl(r, g, b) {
        const rn = r / 255;
        const gn = g / 255;
        const bn = b / 255;
        const mx = Math.max(rn, gn, bn);
        const mn = Math.min(rn, gn, bn);
        const l = (mx + mn) / 2;
        const d = mx - mn;
        if (d === 0) return { h: 0, s: 0, l, chroma: 0 };
        const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
        let h = 0;
        if (mx === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
        else if (mx === gn) h = (bn - rn) / d + 2;
        else h = (rn - gn) / d + 4;
        return { h: h / 6, s, l, chroma: d };
    }

    function hslToRgb(h, s, l) {
        if (s <= 0) {
            const v = Math.round(l * 255);
            return { r: v, g: v, b: v };
        }
        const hue2rgb = (p, q, t) => {
            let nt = t;
            if (nt < 0) nt += 1;
            if (nt > 1) nt -= 1;
            if (nt < 1 / 6) return p + (q - p) * 6 * nt;
            if (nt < 1 / 2) return q;
            if (nt < 2 / 3) return p + (q - p) * (2 / 3 - nt) * 6;
            return p;
        };
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        return {
            r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
            g: Math.round(hue2rgb(p, q, h) * 255),
            b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
        };
    }

    // 收紧彩度阈值至 0.26 柔化高艳度色；同时对黑白极简无彩色主题与跨明暗模式极端明度做可读性保底
    function softenVividAccent(rgb, isDark) {
        if (!rgb) return null;
        const { h, s, l, chroma } = rgbToHsl(rgb.r, rgb.g, rgb.b);
        if (chroma < 0.08) {
            const minL = isDark ? 0.66 : 0.30;
            const maxL = isDark ? 0.82 : 0.46;
            if (l < minL || l > maxL) {
                const clampedL = Math.max(minL, Math.min(maxL, l));
                const out = hslToRgb(h, Math.min(0.06, s), clampedL);
                return { r: out.r, g: out.g, b: out.b, hex: rgbToHex(out.r, out.g, out.b), softened: true };
            }
            return { r: rgb.r, g: rgb.g, b: rgb.b, hex: rgbToHex(rgb.r, rgb.g, rgb.b), softened: false };
        }
        if (chroma <= 0.26) {
            if (isDark && l < 0.46) {
                const out = hslToRgb(h, s, 0.58);
                return { r: out.r, g: out.g, b: out.b, hex: rgbToHex(out.r, out.g, out.b), softened: true };
            }
            if (!isDark && l > 0.68) {
                const out = hslToRgb(h, s, 0.50);
                return { r: out.r, g: out.g, b: out.b, hex: rgbToHex(out.r, out.g, out.b), softened: true };
            }
            return { r: rgb.r, g: rgb.g, b: rgb.b, hex: rgbToHex(rgb.r, rgb.g, rgb.b), softened: false };
        }
        const targetChroma = 0.22 + Math.min(0.05, (chroma - 0.26) * 0.12);
        const lNew = isDark
            ? Math.min(0.7, Math.max(0.56, l + (0.64 - l) * 0.45))
            : Math.min(0.64, Math.max(0.5, l + (0.58 - l) * 0.5));
        const denom = Math.max(0.01, 1 - Math.abs(2 * lNew - 1));
        const sNew = Math.min(0.46, targetChroma / denom);
        const out = hslToRgb(h, sNew, lNew);
        return { r: out.r, g: out.g, b: out.b, hex: rgbToHex(out.r, out.g, out.b), softened: true };
    }

    function probeHostThemeNow() {
        let hostTone = 'dark';
        try {
            const rootCs = hostWin.getComputedStyle(pdoc.documentElement);
            const bodyCs = pdoc.body ? hostWin.getComputedStyle(pdoc.body) : null;
            const rgb = parseRgbColor(rootCs.getPropertyValue('--SmartThemeBodyColor')) || parseRgbColor(bodyCs?.color);
            if (rgb) {
                const luma = 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
                hostTone = luma >= 135 ? 'dark' : 'light';
            }
        } catch (e) { /* ignore */ }

        const effectiveTone = (profile.themeMode === 'light' || profile.themeMode === 'dark') ? profile.themeMode : hostTone;
        const isDark = effectiveTone !== 'light';
        let accent = { raw: 'fallback', color: '#c4899a', fg: '#ffffff', softened: false, rgb: [196, 137, 154] };
        let themeBgRgb = null;
        try {
            let probe = pdoc.getElementById(ACCENT_PROBE_ID);
            if (!probe && pdoc.body) {
                probe = pdoc.createElement('span');
                probe.id = ACCENT_PROBE_ID;
                probe.setAttribute('aria-hidden', 'true');
                probe.style.cssText = 'position:fixed!important;left:-9999px!important;top:-9999px!important;width:0!important;height:0!important;opacity:0!important;pointer-events:none!important;color:var(--theme-color-1, var(--SmartThemeQuoteColor, #c4899a))!important;background-color:var(--SmartThemeBlurTintColor, var(--SmartThemeChatTintColor, transparent))!important;';
                pdoc.body.appendChild(probe);
            }
            if (probe) {
                const pcs = hostWin.getComputedStyle(probe);
                let rgb = parseRgbColor(pcs?.color || '');
                if (!rgb || rgbToHsl(rgb.r, rgb.g, rgb.b).chroma < 0.08) {
                    probe.style.setProperty('color', 'var(--SmartThemeUnderlineColor)', 'important');
                    const ulRgb = parseRgbColor(hostWin.getComputedStyle(probe)?.color || '');
                    probe.style.setProperty('color', 'var(--theme-color-1, var(--SmartThemeQuoteColor, #c4899a))', 'important');
                    if (ulRgb && rgbToHsl(ulRgb.r, ulRgb.g, ulRgb.b).chroma >= 0.08) {
                        rgb = ulRgb;
                    }
                }
                if (rgb) {
                    const res = softenVividAccent(rgb, isDark);
                    if (res) {
                        const luma = 0.299 * res.r + 0.587 * res.g + 0.114 * res.b;
                        accent = {
                            raw: rgbToHex(rgb.r, rgb.g, rgb.b),
                            color: res.hex,
                            fg: luma >= 195 ? '#1f2228' : '#ffffff',
                            softened: res.softened,
                            rgb: [res.r, res.g, res.b],
                        };
                    }
                }
                const bgParsed = parseRgbColor(pcs?.backgroundColor || '');
                if (bgParsed) {
                    themeBgRgb = [bgParsed.r, bgParsed.g, bgParsed.b];
                }
            }
        } catch (e) { /* ignore */ }

        // 色温微对齐：往中性底色温和混入主题底色或 11% 柔化强调色，暖主题偏暖棕、冷主题偏冷灰
        const mixRgb = (a, b, w) => [
            Math.round(a[0] * (1 - w) + b[0] * w),
            Math.round(a[1] * (1 - w) + b[1] * w),
            Math.round(a[2] * (1 - w) + b[2] * w),
        ];
        const darkNeutral = [24, 24, 28];
        const lightNeutral = [253, 252, 253];
        let darkTint = mixRgb(darkNeutral, accent.rgb, 0.11);
        let lightTint = mixRgb(lightNeutral, accent.rgb, 0.06);
        if (themeBgRgb) {
            const bgLuma = 0.299 * themeBgRgb[0] + 0.587 * themeBgRgb[1] + 0.114 * themeBgRgb[2];
            if (bgLuma < 110) {
                darkTint = mixRgb(mixRgb(darkNeutral, themeBgRgb, 0.35), accent.rgb, 0.08);
            } else if (bgLuma > 165) {
                lightTint = mixRgb(mixRgb(lightNeutral, themeBgRgb, 0.28), accent.rgb, 0.05);
            }
        }

        themeCache.valid = true;
        themeCache.hostTone = hostTone;
        themeCache.accent = accent;
        themeCache.darkTint = darkTint;
        themeCache.lightTint = lightTint;
        return { hostTone, effectiveTone, accent };
    }

    function getEffectiveTone(force = false) {
        if (!themeCache.valid || force) probeHostThemeNow();
        return (profile.themeMode === 'light' || profile.themeMode === 'dark') ? profile.themeMode : themeCache.hostTone;
    }

    function syncAccentVars(force = false) {
        if (!themeCache.valid || force) probeHostThemeNow();
        const acc = themeCache.accent;
        const rootStyle = pdoc.documentElement.style;
        rootStyle.setProperty('--st-rcg-accent', acc.color);
        rootStyle.setProperty('--st-rcg-on-accent', acc.fg);
        rootStyle.setProperty('--st-rcg-accent-rgb', `${acc.rgb[0]}, ${acc.rgb[1]}, ${acc.rgb[2]}`);
        return acc;
    }


    // ========= Gallery Image Dominant-Color Caption Sampler =========
    function applySampledCaptionColor(cardEl, palette) {
        if (!cardEl || !palette) return;
        const cap = cardEl.querySelector('.st-rcg-gcard-cap');
        if (!cap) return;
        cap.style.setProperty('background', palette.bg, 'important');
        cap.style.setProperty('background-color', palette.bg, 'important');
        cap.style.setProperty('color', palette.fg, 'important');
    }

    function computeBottomBandPalette(imgEl) {
        try {
            const nw = imgEl.naturalWidth || 0;
            const nh = imgEl.naturalHeight || 0;
            if (nw < 4 || nh < 4) return null;
            if (!sharedSampleCanvas) {
                sharedSampleCanvas = pdoc.createElement('canvas');
                sharedSampleCanvas.width = 16;
                sharedSampleCanvas.height = 16;
                sharedSampleCtx = sharedSampleCanvas.getContext('2d', { willReadFrequently: true });
            }
            const ctx2d = sharedSampleCtx;
            if (!ctx2d) return null;
            ctx2d.clearRect(0, 0, 16, 16);
            ctx2d.drawImage(imgEl, 0, 0, 16, 16);
            // 采样图片下半区像素，贴合网易云画廊底部色块视觉衔接
            const data = ctx2d.getImageData(0, 8, 16, 8).data;
            let rSum = 0, gSum = 0, bSum = 0, cnt = 0;
            for (let i = 0; i < data.length; i += 4) {
                if (data[i + 3] < 32) continue;
                rSum += data[i];
                gSum += data[i + 1];
                bSum += data[i + 2];
                cnt++;
            }
            if (!cnt) return null;
            const r = rSum / cnt;
            const g = gSum / cnt;
            const b = bSum / cnt;
            const { h, s, l } = rgbToHsl(r, g, b);
            // 柔化饱和度，控制明度区间让白字或深字都清晰耐看
            const sNew = Math.min(0.42, s * 0.78);
            let lNew = l;
            if (lNew > 0.76) lNew = 0.72;
            else if (lNew < 0.2) lNew = 0.22;
            const rgb = hslToRgb(h, sNew, lNew);
            const luma = 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
            const fg = luma >= 162 ? '#242126' : '#f7f8fa';
            return {
                bg: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.88)`,
                fg,
            };
        } catch (e) {
            return null;
        }
    }

    function makeShortImgKey(raw) {
        const s = String(raw || '');
        if (s.length <= 96) return s;
        return `${s.length}:${s.slice(0, 48)}:${s.slice(-32)}`;
    }

    function setGalleryColorCached(key, pal) {
        if (galleryColorCache.size >= MAX_GALLERY_COLOR_CACHE) {
            const firstKey = galleryColorCache.keys().next().value;
            if (firstKey !== undefined) galleryColorCache.delete(firstKey);
        }
        galleryColorCache.set(key, pal);
    }

    function hydrateGalleryCaptionColors(heroEl) {
        if (!heroEl || destroyed) return;
        const cards = heroEl.querySelectorAll('.st-rcg-gcard:not(.st-rcg-gcard--add)');
        cards.forEach((card) => {
            const img = card.querySelector('.st-rcg-gcard-imgbox > img');
            if (!img) return;
            const rawKey = img.getAttribute('src') || img.currentSrc || '';
            if (!rawKey) return;
            const key = makeShortImgKey(rawKey);
            if (galleryColorCache.has(key)) {
                const cached = galleryColorCache.get(key);
                if (cached) applySampledCaptionColor(card, cached);
                return;
            }
            const runSample = () => {
                if (destroyed || !card.isConnected) return;
                const k = makeShortImgKey(img.getAttribute('src') || img.currentSrc || rawKey);
                if (galleryColorCache.has(k)) {
                    const cached = galleryColorCache.get(k);
                    if (cached) applySampledCaptionColor(card, cached);
                    return;
                }
                const pal = computeBottomBandPalette(img);
                setGalleryColorCached(k, pal);
                if (pal) applySampledCaptionColor(card, pal);
            };
            if (img.complete && img.naturalWidth > 0) {
                runSample();
            } else if (!img.dataset.rcgColorBound) {
                img.dataset.rcgColorBound = '1';
                img.addEventListener('load', runSample, { once: true });
            }
        });
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // ========= Immersive Home Mode & Dual Blur Vars =========
    function enforceImmersiveDomClasses() {
        const inHome = Boolean(lastIsHomeState);
        const hideInput = Boolean(inHome && profile.hideInputOnHome);
        const hideTopbar = Boolean(inHome && profile.hideTopbarOnHome);
        const hasWp = Boolean(inHome && wallpaperVisibleActive);
        const revealTb = Boolean(inHome && topbarRevealed);
        const syncCls = (el, cls, on) => {
            if (el && el.classList.contains(cls) !== on) {
                el.classList.toggle(cls, on);
            }
        };
        [pdoc.documentElement, pdoc.body].forEach((el) => {
            syncCls(el, BODY_IS_HOME_CLS, inHome);
            syncCls(el, BODY_HIDE_INPUT_CLS, hideInput);
            syncCls(el, BODY_HIDE_TOPBAR_CLS, hideTopbar);
            syncCls(el, BODY_HAS_WALLPAPER_CLS, hasWp);
            syncCls(el, BODY_TOPBAR_REVEAL_CLS, revealTb);
        });
    }

    function setTopbarRevealed(next) {
        topbarRevealed = Boolean(next);
        enforceImmersiveDomClasses();
    }

    function syncBlurVars(heroPxRaw, cardPxRaw, tintPctRaw) {
        if (!themeCache.valid) probeHostThemeNow();
        const hPx = Math.max(0, Math.min(20, Math.round(Number(heroPxRaw) || 0)));
        const cPx = Math.max(0, Math.min(20, Math.round(Number(cardPxRaw) || 0)));
        const tPct = Math.max(0, Math.min(100, Math.round(Number(tintPctRaw ?? profile.sheetTintPct) || 0)));
        const tAlpha = tPct / 100;
        const hAlpha = tPct >= 100 ? 0.86 : Math.min(0.76, tAlpha * 0.64 + (hPx / 20) * 0.14);
        const lightSheetAlpha = tPct >= 100 ? 1 : Math.min(0.98, tAlpha + 0.05);

        const [dr, dg, db] = themeCache.darkTint;
        const [lr, lg, lb] = themeCache.lightTint;
        const rootStyle = pdoc.documentElement.style;

        rootStyle.setProperty('--st-rcg-hero-blur', `${hPx}px`);
        rootStyle.setProperty('--st-rcg-hero-bf', hPx > 0 ? `blur(${hPx}px) saturate(1.1)` : 'none');
        rootStyle.setProperty('--st-rcg-hero-veil-dark', `rgba(${dr}, ${dg}, ${db}, ${hAlpha.toFixed(2)})`);
        rootStyle.setProperty('--st-rcg-hero-veil-light', `rgba(${lr}, ${lg}, ${lb}, ${hAlpha.toFixed(2)})`);

        rootStyle.setProperty('--st-rcg-card-blur', `${cPx}px`);
        rootStyle.setProperty('--st-rcg-card-bf', cPx > 0 ? `blur(${cPx}px) saturate(1.12)` : 'none');
        rootStyle.setProperty('--st-rcg-btn-bf', cPx > 0 ? `blur(${cPx}px)` : 'none');
        rootStyle.setProperty('--st-rcg-sheet-bg-dark', `rgba(${dr}, ${dg}, ${db}, ${tAlpha.toFixed(2)})`);
        rootStyle.setProperty('--st-rcg-sheet-bg-light', `rgba(${lr}, ${lg}, ${lb}, ${lightSheetAlpha.toFixed(2)})`);
        rootStyle.setProperty('--st-rcg-card-bg-dark', `rgba(255, 255, 255, ${(0.045 + tAlpha * 0.065).toFixed(2)})`);
        // 压低日间展开卡片的底色基准防双层叠白；底板接近纯白实底（>85%）时转为很浅的微灰底保轮廓
        const cardLightBg = tPct > 85
            ? `rgba(${Math.max(226, lr - 14)}, ${Math.max(224, lg - 14)}, ${Math.max(226, lb - 14)}, 0.72)`
            : `rgba(255, 255, 255, ${(0.08 + tAlpha * 0.28).toFixed(2)})`;
        rootStyle.setProperty('--st-rcg-card-bg-light', cardLightBg);
        rootStyle.setProperty('--st-rcg-vinyl-bg-dark', `rgba(${dr}, ${dg}, ${db}, ${Math.min(0.98, Math.max(0.78, tAlpha + 0.24)).toFixed(2)})`);
        rootStyle.setProperty('--st-rcg-vinyl-bg-light', `rgba(${lr}, ${lg}, ${lb}, ${Math.min(0.98, Math.max(0.82, tAlpha + 0.22)).toFixed(2)})`);
        rootStyle.setProperty('--st-rcg-modal-bg-dark', `rgba(${dr}, ${dg}, ${db}, 0.9)`);
        rootStyle.setProperty('--st-rcg-modal-bg-light', `rgba(${lr}, ${lg}, ${lb}, 0.92)`);
        rootStyle.setProperty('--st-rcg-pill-bg-dark', `rgba(${dr}, ${dg}, ${db}, ${Math.min(0.72, 0.28 + tAlpha * 0.36).toFixed(2)})`);
        rootStyle.setProperty('--st-rcg-pill-bg-light', `rgba(${lr}, ${lg}, ${lb}, ${Math.min(0.86, 0.44 + tAlpha * 0.36).toFixed(2)})`);
    }

    function syncHostOverlayClasses() {
        const root = pdoc.documentElement;
        if (!root) return;
        const splashOpen = Boolean(pdoc.getElementById(SPLASH_ID));
        root.classList.toggle(HTML_SPLASH_OPEN_CLS, splashOpen);
        const modalOpen = Boolean(pdoc.getElementById(MODAL_ID) || splashOpen);
        if (!lastIsHomeState) {
            root.classList.remove(HTML_TOP_DRAWER_CLS, HTML_DRAWER_OPEN_CLS);
            root.classList.toggle(HTML_MODAL_OPEN_CLS, modalOpen);
            return;
        }
        const topDrawer = Boolean(pdoc.querySelector('#top-settings-holder .drawer-content.openDrawer'));
        const anyDrawer = topDrawer || Boolean(pdoc.querySelector('.openDrawer, dialog[open]'));
        root.classList.toggle(HTML_TOP_DRAWER_CLS, topDrawer);
        root.classList.toggle(HTML_DRAWER_OPEN_CLS, anyDrawer);
        root.classList.toggle(HTML_MODAL_OPEN_CLS, modalOpen);
    }

    // 未隐藏顶栏且主题将 #sheld 强行顶到 top:0 时（如纸书隐形顶栏主题），自动补足顶部避让距离防按钮被遮挡
    function syncTopbarClearance() {
        const rootStyle = pdoc.documentElement?.style;
        if (!rootStyle) return;
        let extraTop = 0;
        if (lastIsHomeState && !profile.hideTopbarOnHome) {
            const tb = pdoc.querySelector('#stm-topbar:not([hidden])') || pdoc.getElementById('top-bar') || pdoc.getElementById('top-settings-holder');
            const chatEl = pdoc.getElementById('chat');
            if (tb && chatEl) {
                const tbRect = tb.getBoundingClientRect();
                if (tbRect.height >= 8 && tbRect.bottom >= 8 && tbRect.top <= 24) {
                    const chatRect = chatEl.getBoundingClientRect();
                    const chatPadTop = parseFloat(hostWin.getComputedStyle(chatEl)?.paddingTop || '0') || 0;
                    const contentTop = chatRect.top + chatPadTop;
                    const overlap = Math.ceil(tbRect.bottom - contentTop);
                    if (overlap > 1) {
                        extraTop = Math.min(84, overlap);
                    }
                }
            }
        }
        if (extraTop !== lastHeroExtraTopPx) {
            lastHeroExtraTopPx = extraTop;
            if (extraTop > 0) {
                rootStyle.setProperty('--st-rcg-hero-extra-top', `${extraTop}px`);
            } else {
                rootStyle.removeProperty('--st-rcg-hero-extra-top');
            }
        }
    }

    function syncIosViewportZoomGuard(active) {
        if (active) {
            if (origViewportMeta) return;
            const ua = hostWin.navigator?.userAgent || '';
            const isIosTouch = /iP(?:hone|ad|od)/i.test(ua) || (hostWin.navigator?.platform === 'MacIntel' && (hostWin.navigator?.maxTouchPoints || 0) > 1);
            if (!isIosTouch) return;
            const vp = pdoc.querySelector('meta[name="viewport"]');
            if (!vp) return;
            const cur = vp.getAttribute('content') || '';
            if (!cur || /maximum-scale\s*=/i.test(cur)) return;
            origViewportMeta = vp;
            origViewportContent = cur;
            vp.setAttribute('content', `${cur}, maximum-scale=1.0`);
        } else if (origViewportMeta) {
            try {
                if (origViewportMeta.isConnected && origViewportContent !== null) {
                    origViewportMeta.setAttribute('content', origViewportContent);
                }
            } catch (e) { /* ignore */ }
            origViewportMeta = null;
            origViewportContent = null;
        }
    }

    function setHomeWallpaperVisibleClass(on) {
        wallpaperVisibleActive = Boolean(on && lastIsHomeState);
        enforceImmersiveDomClasses();
    }

    function syncHomeWallpaperDom() {
        if (destroyed || !pdoc.body) return;
        const resolvedSrc = resolveMediaSrc(profile.wallpaperUrl);
        const rawPos = Number(profile.wallpaperPos);
        const posVal = Number.isFinite(rawPos) ? Math.max(0, Math.min(100, Math.round(rawPos))) : 50;
        const posCss = `${posVal}% ${posVal}%`;

        if (!resolvedSrc) {
            wallpaperLoadSeq++;
            if (activeWpPreImg) {
                activeWpPreImg.onload = null;
                activeWpPreImg.onerror = null;
                activeWpPreImg = null;
            }
            lastWallpaperSig = '';
            setHomeWallpaperVisibleClass(false);
            const existing = pdoc.getElementById(HOME_BG_ID);
            const exImg = existing?.querySelector('img');
            if (exImg && exImg.getAttribute('src')) {
                exImg.onload = null;
                exImg.onerror = null;
                exImg.removeAttribute('src');
            }
            return;
        }

        let bgEl = pdoc.getElementById(HOME_BG_ID);
        let imgEl = bgEl?.querySelector('img');
        if (!bgEl) {
            bgEl = pdoc.createElement('div');
            bgEl.id = HOME_BG_ID;
            bgEl.setAttribute('aria-hidden', 'true');
            imgEl = pdoc.createElement('img');
            imgEl.alt = '';
            imgEl.decoding = 'async';
            bgEl.appendChild(imgEl);
            const bgAnchor = pdoc.getElementById('bg1') || pdoc.getElementById('bg_custom');
            const sheld = pdoc.getElementById('sheld');
            if (bgAnchor && bgAnchor.parentElement === pdoc.body) {
                bgAnchor.after(bgEl);
            } else if (sheld && sheld.parentElement === pdoc.body) {
                pdoc.body.insertBefore(bgEl, sheld);
            } else {
                pdoc.body.insertBefore(bgEl, pdoc.body.firstChild);
            }
        } else if (!imgEl) {
            imgEl = pdoc.createElement('img');
            imgEl.alt = '';
            imgEl.decoding = 'async';
            bgEl.appendChild(imgEl);
        }

        const sheld = pdoc.getElementById('sheld');
        if (sheld) {
            const sheldPos = hostWin.getComputedStyle(sheld)?.position || '';
            const wantZ = sheldPos === 'static' ? '-1' : '0';
            if (bgEl.dataset.rcgZ !== wantZ) {
                bgEl.dataset.rcgZ = wantZ;
                bgEl.style.setProperty('z-index', wantZ, 'important');
            }
        }

        imgEl.style.setProperty('object-position', posCss, 'important');

        const nextSig = makeShortImgKey(resolvedSrc);
        if (nextSig === lastWallpaperSig && imgEl.getAttribute('src') === resolvedSrc) {
            if (resolvedSrc.startsWith('data:image/') || (imgEl.complete && imgEl.naturalWidth > 0)) {
                setHomeWallpaperVisibleClass(true);
            }
            return;
        }
        const hadDisplayedImg = Boolean(wallpaperVisibleActive && imgEl.getAttribute('src'));
        lastWallpaperSig = nextSig;
        const seq = ++wallpaperLoadSeq;
        if (activeWpPreImg) {
            activeWpPreImg.onload = null;
            activeWpPreImg.onerror = null;
            activeWpPreImg = null;
        }

        const commitAtomicSrc = () => {
            if (destroyed || seq !== wallpaperLoadSeq) return;
            activeWpPreImg = null;
            imgEl.onload = null;
            imgEl.onerror = null;
            imgEl.setAttribute('src', resolvedSrc);
            setHomeWallpaperVisibleClass(true);
        };
        const fallbackOnLoadFail = () => {
            if (destroyed || seq !== wallpaperLoadSeq) return;
            activeWpPreImg = null;
            imgEl.onload = null;
            imgEl.onerror = null;
            if (imgEl.getAttribute('src')) imgEl.removeAttribute('src');
            lastWallpaperSig = '';
            setHomeWallpaperVisibleClass(false);
        };

        // 冷启动首次挂载本地缓存壁纸 0ms 同步直出，避免异步解码首帧漏出底层原壁纸
        if (!hadDisplayedImg && resolvedSrc.startsWith('data:image/')) {
            commitAtomicSrc();
            return;
        }

        // 用宿主文档 pdoc 创建预解码 img（共享宿主文档解码缓存，避免子 iframe Image 缓存隔离），就绪后原子换图
        const preImg = pdoc.createElement('img');
        activeWpPreImg = preImg;
        preImg.decoding = 'async';
        preImg.setAttribute('src', resolvedSrc);
        if (typeof preImg.decode === 'function') {
            if (!hadDisplayedImg) setHomeWallpaperVisibleClass(false);
            preImg.decode().then(commitAtomicSrc).catch(() => {
                if (destroyed || seq !== wallpaperLoadSeq) return;
                if (resolvedSrc.startsWith('data:image/') || (preImg.complete && preImg.naturalWidth > 0)) {
                    commitAtomicSrc();
                } else {
                    fallbackOnLoadFail();
                }
            });
            return;
        }

        if (resolvedSrc.startsWith('data:image/') || (preImg.complete && preImg.naturalWidth > 0)) {
            commitAtomicSrc();
            return;
        }
        if (!hadDisplayedImg) setHomeWallpaperVisibleClass(false);
        preImg.onload = commitAtomicSrc;
        preImg.onerror = fallbackOnLoadFail;
    }

    function syncImmersiveBodyClasses(isHome) {
        if (!pdoc.body) return;
        const inHome = Boolean(isHome && profile.windowEnabled);
        pdoc.documentElement?.classList?.toggle(HTML_WIN_OFF_CLS, !profile.windowEnabled);
        const wasHome = lastIsHomeState;
        const needPostReturnThemeCheck = Boolean(inHome && wasHome === false && !themeCache.valid);
        lastIsHomeState = inHome;
        if (!inHome) {
            wallpaperVisibleActive = false;
            topbarRevealed = false;
        }
        enforceImmersiveDomClasses();
        syncIosViewportZoomGuard(inHome);
        syncHostOverlayClasses();
        if (!inHome) {
            lastVinylLayoutSig = '';
            syncTopbarClearance();
            return;
        }
        syncHomeWallpaperDom();
        syncAccentVars(false);
        if (needPostReturnThemeCheck) {
            clearTimerList(themeSyncTimers);
            themeSyncTimers.push(hostWin.setTimeout(applyThemeVisualsOnly, 280));
        }
        syncBlurVars(profile.heroBlurPx, profile.cardBlurPx, profile.sheetTintPct);
        syncTopbarClearance();
        ensureFormResizeObserver();
        ensureBodyOverlayObserver();
        positionVinylBar();
        scheduleOverlayCheck();
    }

    function isElementVisiblyBlocking(el, minW, minH) {
        if (!el || !el.isConnected) return false;
        const cs = hostWin.getComputedStyle(el);
        if (!cs || cs.display === 'none' || cs.visibility === 'hidden') return false;
        if (parseFloat(cs.opacity || '1') < 0.08) return false;
        if (cs.pointerEvents === 'none') return false;
        const r = el.getBoundingClientRect();
        return r.width >= minW && r.height >= minH;
    }

    function findForeignOverlayBlocker() {
        if (!lastIsHomeState) return '';
        try {
            const vw = hostWin.innerWidth || pdoc.documentElement?.clientWidth || 380;
            const vh = hostWin.innerHeight || pdoc.documentElement?.clientHeight || 720;
            // 1. 已知弹窗与底部弹出菜单（含左下角 #options、魔棒 #extensionsMenu、拾页集、字体管理等）
            const knownModals = pdoc.querySelectorAll(
                'dialog[open], .popup:not(.hidden), #options, #extensionsMenu, #extensions_menu, #sf-room:not([hidden]), #hp-gate, #hp-cust, #hp-home, #hp-lightbox, ' +
                '#th-chat-search-panel.th-visible, #th-reading-modal.th-modal-visible, #th-favorite-editor, #th-cast-mini-modal, #th-archive-manager-modal, #th-confirm-mini-modal, ' +
                '[id*="font-manager" i], [id*="fontManager" i], [class*="font-manager" i], [class*="fm-modal" i], [class*="fm-overlay" i]'
            );
            for (let i = 0; i < knownModals.length; i++) {
                const el = knownModals[i];
                if (el.id === MODAL_ID || el.id === SPLASH_ID || el.id === VINYL_ID || el.id === HERO_ID) continue;
                if (isElementVisiblyBlocking(el, 100, 70)) {
                    return `known:${el.tagName.toLowerCase()}#${el.id || ''}.${String(el.className || '').trim().split(/\s+/).slice(0, 2).join('.')}`;
                }
            }
            // 2. 扫描 body / html 直接子元素及 Shadow DOM 宿主（如白白书/工具箱）内的大面积高层级 fixed 浮层
            const minArea = vw * vh * 0.24;
            const ignoreIds = new Set([HERO_ID, HOME_BG_ID, VINYL_ID, MODAL_ID, SPLASH_ID, ACCENT_PROBE_ID, PRIVACY_TOAST_ID, 'sheld', 'bg1', 'bg_custom', 'top-bar', 'stm-topbar', 'top-settings-holder', 'form_sheld', 'shadow_popup', 'bg_menu', 'movingDivs', 'expression-wrapper', 'expression-holder']);
            const matchFixedEl = (node, prefix) => {
                if (!node || node.nodeType !== 1) return '';
                const cs = hostWin.getComputedStyle(node);
                if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden' || cs.pointerEvents === 'none' || parseFloat(cs.opacity || '1') < 0.08) return '';
                const zVal = parseInt(cs.zIndex, 10);
                if (Number.isFinite(zVal) && zVal <= 35) return '';
                const r = node.getBoundingClientRect();
                if (r.width * r.height >= minArea && r.width >= vw * 0.48 && r.height >= vh * 0.28) {
                    return `${prefix}:${node.tagName.toLowerCase()}#${node.id || ''}.${String(node.className || '').trim().split(/\s+/).slice(0, 2).join('.')}(z=${cs.zIndex})`;
                }
                return '';
            };
            const roots = [pdoc.body, pdoc.documentElement].filter(Boolean);
            for (let rIdx = 0; rIdx < roots.length; rIdx++) {
                const children = roots[rIdx].children || [];
                for (let i = 0; i < children.length; i++) {
                    const el = children[i];
                    if (!el || el.tagName === 'HEAD' || el.tagName === 'BODY' || el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'CANVAS' || el.tagName === 'LINK' || ignoreIds.has(el.id)) continue;
                    const hit = matchFixedEl(el, 'fixed');
                    if (hit) return hit;
                    if (el.shadowRoot && el.shadowRoot.children) {
                        const sKids = el.shadowRoot.children;
                        for (let s = 0; s < sKids.length; s++) {
                            const sEl = sKids[s];
                            const sHit = matchFixedEl(sEl, 'shadow');
                            if (sHit) return sHit;
                            if (sEl && sEl.children && sEl.children.length > 0) {
                                for (let k = 0; k < sEl.children.length; k++) {
                                    const subHit = matchFixedEl(sEl.children[k], 'shadow');
                                    if (subHit) return subHit;
                                }
                            }
                        }
                    }
                }
            }
        } catch (e) { /* ignore */ }
        return '';
    }

    function syncVinylOcclusion() {
        if (destroyed) return;
        syncHostOverlayClasses();
        const vinyl = pdoc.getElementById(VINYL_ID);
        if (!vinyl) return;
        const blocked = Boolean(findForeignOverlayBlocker()) || isSoftKeyboardActive();
        vinyl.classList.toggle('is-occluded', blocked);
    }

    function scheduleOverlayCheck() {
        if (destroyed || overlayCheckRaf || lastIsHomeState === false) return;
        overlayCheckRaf = hostWin.requestAnimationFrame(() => {
            overlayCheckRaf = 0;
            syncVinylOcclusion();
        });
    }

    function isCardActionActive() {
        if (recentCardActionTs <= 0) return false;
        if (cardActionDialogOpen && pdoc.querySelector('dialog[open], .popup:not(.hidden)')) {
            recentCardActionTs = Date.now();
            return true;
        }
        return (Date.now() - recentCardActionTs) < CARD_ACTION_WINDOW_MS;
    }

    function clearPendingDeleteVisual() {
        if (pendingDeleteRollbackTimer) {
            hostWin.clearTimeout(pendingDeleteRollbackTimer);
            pendingDeleteRollbackTimer = 0;
        }
        if (pendingDeleteCardEl) {
            pendingDeleteCardEl.classList?.remove('st-rcg-card-deleting');
            pendingDeleteCardEl = null;
        }
    }

    function clearCardActionLock(restoreDeleteCard = false) {
        pendingActionScrollTop = -1;
        cardActionDialogOpen = false;
        recentCardActionTs = 0;
        clearTimerList(cardScrollSettleTimers);
        if (minHeightReleaseTimer) {
            hostWin.clearTimeout(minHeightReleaseTimer);
            minHeightReleaseTimer = 0;
        }
        const wp = pdoc.querySelector('#chat .welcomePanel');
        if (wp) wp.style.removeProperty('min-height');
        const l = pdoc.querySelector('.recentChatList.st-rcg-sheet');
        if (l) l.style.removeProperty('min-height');
        if (restoreDeleteCard) clearPendingDeleteVisual();
    }

    function markPendingDeleteConfirmed() {
        if (!pendingDeleteCardEl || !pendingDeleteCardEl.isConnected) return;
        const targetCard = pendingDeleteCardEl;
        targetCard.classList.add('st-rcg-card-deleting');
        if (pendingDeleteRollbackTimer) hostWin.clearTimeout(pendingDeleteRollbackTimer);
        pendingDeleteRollbackTimer = hostWin.setTimeout(() => {
            pendingDeleteRollbackTimer = 0;
            if (!destroyed && targetCard.isConnected) {
                targetCard.classList.remove('st-rcg-card-deleting');
            }
            if (pendingDeleteCardEl === targetCard) pendingDeleteCardEl = null;
        }, 6000);
    }

    function lockListHeightForCardAction(markDialog = false) {
        const c = pdoc.getElementById('chat');
        const wp = c?.querySelector?.('.welcomePanel');
        if (!c || !wp) return;
        const curTop = Math.max(getHomeMaxScrollTop(), lastHomeScrollTop, pendingActionScrollTop > 0 ? pendingActionScrollTop : 0);
        lastHomeScrollTop = curTop;
        pendingActionScrollTop = curTop;
        if (markDialog) cardActionDialogOpen = true;
        clearTimerList(cardScrollSettleTimers);
        const l = pdoc.querySelector('.recentChatList.st-rcg-sheet');
        if (l && l.offsetHeight > 120) {
            lastListHeight = l.offsetHeight;
            l.style.minHeight = `${lastListHeight}px`;
            if (wp.offsetHeight > 200) {
                wp.style.minHeight = `${wp.offsetHeight}px`;
            }
            if (minHeightReleaseTimer) hostWin.clearTimeout(minHeightReleaseTimer);
            minHeightReleaseTimer = hostWin.setTimeout(() => {
                minHeightReleaseTimer = 0;
                if (!destroyed) {
                    if (l.isConnected) l.style.removeProperty('min-height');
                    if (wp.isConnected) wp.style.removeProperty('min-height');
                }
            }, CARD_ACTION_WINDOW_MS);
        }
        recentCardActionTs = Date.now();
        userScrolledLanding = true;
        if (topLockRaf) { hostWin.cancelAnimationFrame(topLockRaf); topLockRaf = 0; }
        clearTimerList(topLockTimers);
    }

    const onDocClickOverlayCheck = (e) => {
        if (destroyed || !lastIsHomeState) return;
        const t = e?.target;
        const pinBtn = t?.closest?.('.recentChat .pinChat');
        const delChatBtn = t?.closest?.('.recentChat .deleteChat');
        const renChatBtn = t?.closest?.('.recentChat .renameChat');
        const isPopupCancel = Boolean(
            t?.closest?.('.popup .popup-button-cancel, dialog[open] .popup-button-cancel, .popup [data-result="0"], dialog[open] [data-result="0"]')
        );
        if (isPopupCancel) {
            clearCardActionLock(true);
        }
        const isPopupConfirm = !isPopupCancel && Boolean(
            t?.closest?.('.popup .popup-button-ok, dialog[open] .popup-button-ok, .popup .menu_button:not(.popup-button-cancel):not([data-result="0"]), dialog[open] .menu_button:not(.popup-button-cancel):not([data-result="0"]), .popup button:not(.popup-button-cancel):not([data-result="0"]), dialog[open] button:not(.popup-button-cancel):not([data-result="0"])')
        );
        if (delChatBtn) {
            clearPendingDeleteVisual();
            pendingDeleteCardEl = delChatBtn.closest('.recentChat');
        } else if (renChatBtn || pinBtn) {
            clearPendingDeleteVisual();
        }
        if (pinBtn || isPopupConfirm || renChatBtn || delChatBtn) {
            if (isPopupConfirm) cardActionDialogOpen = false;
            lockListHeightForCardAction(Boolean(renChatBtn || delChatBtn));
            if (isPopupConfirm) {
                markPendingDeleteConfirmed();
            }
            // 置顶按钮乐观即时反馈：0ms 切换空心/实心图钉，并加 5s 失败超时对账回滚
            if (pinBtn) {
                const nextPinned = pinBtn.getAttribute('data-rcg-pinned') !== 'true';
                pinBtn.dataset.rcgPinState = nextPinned ? 'true' : 'false';
                pinBtn.innerHTML = `<span class="st-rcg-act-svg">${nextPinned ? SVG.pinSolid : SVG.pinThin}</span>`;
                if (nextPinned) pinBtn.setAttribute('data-rcg-pinned', 'true');
                else pinBtn.removeAttribute('data-rcg-pinned');
                pinVerifyTimers.push(hostWin.setTimeout(() => {
                    if (destroyed || !pinBtn.isConnected) return;
                    const cardEl = pinBtn.closest('.recentChat');
                    if (!cardEl) return;
                    const realPinned = Boolean(
                        cardEl.classList.contains('pinned') ||
                        pinBtn.classList.contains('pinned') ||
                        /(?:unpin|取消置顶)/i.test(`${pinBtn.title || ''} ${pinBtn.getAttribute('aria-label') || ''}`) ||
                        cardEl.querySelector('.recentChatPinned:not(.hidden), .pinnedIcon:not(.hidden), .pinned-icon:not(.hidden)')
                    );
                    const realState = realPinned ? 'true' : 'false';
                    if (pinBtn.dataset.rcgPinState !== realState) {
                        pinBtn.dataset.rcgPinState = realState;
                        pinBtn.innerHTML = `<span class="st-rcg-act-svg">${realPinned ? SVG.pinSolid : SVG.pinThin}</span>`;
                        if (realPinned) pinBtn.setAttribute('data-rcg-pinned', 'true');
                        else pinBtn.removeAttribute('data-rcg-pinned');
                    }
                }, 5000));
            }
        }
        if (t && t.closest?.(`#${HERO_ID}, .recentChatList.st-rcg-sheet`)) {
            const act = t.closest?.('[data-rcg-action]')?.getAttribute('data-rcg-action') || '';
            const opensDialog = Boolean(renChatBtn || delChatBtn);
            if (!opensDialog && act !== 'chars' && act !== 'persona' && act !== 'temp') return;
        }
        if (!lastIsHomeState) return;
        if (overlayClickTimer) hostWin.clearTimeout(overlayClickTimer);
        overlayClickTimer = hostWin.setTimeout(() => {
            overlayClickTimer = 0;
            scheduleOverlayCheck();
        }, 60);
    };
    const onPopupEnterKey = (e) => {
        if (destroyed || !lastIsHomeState) return;
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Escape') {
            if (cardActionDialogOpen) clearCardActionLock(true);
            scheduleOverlayCheck();
            return;
        }
        if (e.key === 'Enter' && e.target?.closest?.('.popup, dialog[open]')) {
            cardActionDialogOpen = false;
            lockListHeightForCardAction(false);
            markPendingDeleteConfirmed();
            scheduleOverlayCheck();
        }
    };
    pdoc.addEventListener('click', onDocClickOverlayCheck, true);
    pdoc.addEventListener('keydown', onPopupEnterKey, true);

    function ensureFormResizeObserver() {
        if (destroyed || typeof hostWin.ResizeObserver !== 'function') return;
        const formEl = pdoc.getElementById('form_sheld') || pdoc.getElementById('send_form');
        if (!formEl || observedFormEl === formEl) return;
        if (formResizeObs) {
            try { formResizeObs.disconnect(); } catch (e) { /* ignore */ }
        }
        observedFormEl = formEl;
        formResizeObs = new hostWin.ResizeObserver(() => {
            if (!destroyed) positionVinylBar();
        });
        formResizeObs.observe(formEl);
    }

    function isSoftKeyboardActive() {
        try {
            const ae = pdoc.activeElement;
            const isEditable = Boolean(
                ae &&
                ((ae.tagName === 'INPUT' && !ae.readOnly && !/^(range|checkbox|radio|button|submit|file)$/i.test(ae.type || '')) ||
                 ae.tagName === 'TEXTAREA' ||
                 ae.isContentEditable),
            );
            const vv = hostWin.visualViewport;
            const ih = hostWin.innerHeight || pdoc.documentElement?.clientHeight || 0;
            const shrunk = Boolean(vv && ih > 0 && vv.height > 0 && vv.height < ih * 0.78);
            return isEditable || shrunk;
        } catch (e) {
            return false;
        }
    }

    function scheduleVinylSettle() {
        if (destroyed || !lastIsHomeState) return;
        clearTimerList(vinylSettleTimers);
        [120, 350, 700].forEach((ms) => {
            vinylSettleTimers.push(hostWin.setTimeout(() => {
                if (!destroyed) positionVinylBar();
            }, ms));
        });
    }

    const onViewportMetricsChanged = () => {
        if (destroyed) return;
        syncActiveSplashViewport();
        if (!lastIsHomeState) return;
        const vv = hostWin.visualViewport;
        const vw = Math.round(vv?.width || hostWin.innerWidth || 0);
        const vh = Math.round(vv?.height || hostWin.innerHeight || 0);
        const vTop = Math.round(vv?.offsetTop || 0);
        const sig = `${vw}x${vh}@${vTop}`;
        if (sig === lastVpSizeSig) return;
        lastVpSizeSig = sig;
        syncTopbarClearance();
        positionVinylBar();
        scheduleVinylSettle();
    };

    const onAnyInputFocusOut = (e) => {
        if (destroyed || !lastIsHomeState) return;
        const t = e?.target;
        if (t && (/^(INPUT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable)) {
            scheduleVinylSettle();
        }
    };
    pdoc.addEventListener('focusout', onAnyInputFocusOut, true);

    // 轻量悬浮提示条（用于长按小眼睛一键切换全局打码等手势反馈）
    function showHomeToast(msg) {
        if (destroyed || !msg) return;
        const mountParent = pdoc.documentElement || pdoc.body;
        if (!mountParent) return;
        let toast = pdoc.getElementById(PRIVACY_TOAST_ID);
        if (!toast) {
            toast = pdoc.createElement('div');
            toast.id = PRIVACY_TOAST_ID;
            mountParent.appendChild(toast);
        }
        toast.setAttribute('data-tone', getEffectiveTone());
        toast.setAttribute('data-font', profile.fontMode);
        toast.textContent = msg;
        toast.classList.add('is-show');
        if (privacyToastTimer) hostWin.clearTimeout(privacyToastTimer);
        privacyToastTimer = hostWin.setTimeout(() => {
            privacyToastTimer = 0;
            toast?.classList?.remove('is-show');
        }, 1600);
    }

    // 用 visualViewport + 底栏实时顶边坐标定位黑胶条；软键盘或装扮弹窗打开期间冻结，防止被顶到半空
    function positionVinylBar() {
        if (destroyed) return;
        const vinyl = pdoc.getElementById(VINYL_ID);
        if (!vinyl) return;
        if (pdoc.getElementById(MODAL_ID) || isSoftKeyboardActive()) {
            syncVinylOcclusion();
            return;
        }
        const vv = hostWin.visualViewport;
        const vh = (vv && vv.height > 0) ? vv.height : (hostWin.innerHeight || pdoc.documentElement?.clientHeight || 0);
        const vTop = (vv && Number.isFinite(vv.offsetTop)) ? vv.offsetTop : 0;
        if (vh <= 0) return;

        let targetTop = Math.round(vTop + vh - 40 - 14);
        if (!profile.hideInputOnHome) {
            const formEl = pdoc.getElementById('form_sheld') || pdoc.getElementById('send_form');
            if (formEl) {
                const fr = formEl.getBoundingClientRect();
                const nearBottom = fr.bottom >= (vTop + vh - 36);
                if (fr.height > 10 && fr.height < vh * 0.45 && fr.top > 80 && fr.top < vTop + vh && nearBottom) {
                    targetTop = Math.min(targetTop, Math.round(fr.top) - 40 - 10);
                } else {
                    const estH = (fr.height > 10 && fr.height < 160) ? Math.round(fr.height) : 64;
                    targetTop = Math.round(vTop + vh - 40 - estH - 10);
                }
            } else {
                targetTop = Math.round(vTop + vh - 40 - 68);
            }
        }
        targetTop = Math.max(8, targetTop);
        const layoutSig = `${targetTop}|${profile.hideInputOnHome ? 1 : 0}`;
        if (layoutSig !== lastVinylLayoutSig) {
            lastVinylLayoutSig = layoutSig;
            vinyl.style.setProperty('top', `${targetTop}px`, 'important');
            vinyl.style.setProperty('bottom', 'auto', 'important');
        }
        syncVinylOcclusion();
    }

    // 仅负责点击正文时自动收起已通过 ≡ 唤出的顶栏（隐藏期间原顶栏关闭 pointer-events，彻底不抢占点击）
    const onAutoDismissTopbar = (e) => {
        if (destroyed || !topbarRevealed) return;
        const target = e.target;
        if (!target) return;
        if (!target.closest?.('#top-bar, #top-settings-holder, #stm-topbar, [data-rcg-action="toggle-topbar"]')) {
            const anyOpenDrawer = Boolean(pdoc.querySelector('#top-settings-holder .drawer-content.openDrawer'));
            if (!anyOpenDrawer) {
                setTopbarRevealed(false);
            }
        }
    };
    pdoc.addEventListener('touchstart', onAutoDismissTopbar, { passive: true, capture: true });
    pdoc.addEventListener('pointerdown', onAutoDismissTopbar, { passive: true, capture: true });

    // ========= Styles =========
    function injectStyles() {
        let styleEl = pdoc.getElementById(STYLE_ID);
        if (!styleEl) {
            styleEl = pdoc.createElement('style');
            styleEl.id = STYLE_ID;
            (pdoc.head || pdoc.body).appendChild(styleEl);
        }
        styleEl.textContent = `
        .${NATIVE_HIDE_CLS} { display: none !important; }
        /* === 主页专属独立壁纸层（留空不挂载，进聊天 0ms 瞬隐，零污染酒馆原聊天壁纸） === */
        #${HOME_BG_ID} { position: fixed !important; inset: 0 !important; top: 0 !important; left: 0 !important; width: 100vw !important; height: 100dvh !important; z-index: 0 !important; pointer-events: none !important; overflow: hidden !important; margin: 0 !important; padding: 0 !important; border: none !important; background: transparent !important; }
        #${HOME_BG_ID} > img { width: 100% !important; height: 100% !important; min-width: 100% !important; min-height: 100% !important; max-width: none !important; max-height: none !important; object-fit: cover !important; display: block !important; margin: 0 !important; padding: 0 !important; border: none !important; border-radius: 0 !important; box-shadow: none !important; pointer-events: none !important; user-select: none !important; -webkit-user-drag: none !important; }
        html:not(.${BODY_IS_HOME_CLS}) #${HOME_BG_ID},
        html:not(.${BODY_HAS_WALLPAPER_CLS}) #${HOME_BG_ID} { display: none !important; }
        html.${BODY_IS_HOME_CLS}.${BODY_HAS_WALLPAPER_CLS} body { background: transparent !important; background-color: transparent !important; background-image: none !important; }
        html.${BODY_IS_HOME_CLS}.${BODY_HAS_WALLPAPER_CLS} body::before { content: none !important; display: none !important; }
        /* 仅用 opacity:0 隐藏底层原壁纸而不设 visibility:hidden，防止移动端 WebView 释放聊天壁纸 GPU 纹理导致进聊天重绘闪白 */
        html.${BODY_IS_HOME_CLS}.${BODY_HAS_WALLPAPER_CLS} body #bg1,
        html.${BODY_IS_HOME_CLS}.${BODY_HAS_WALLPAPER_CLS} body #bg_custom { opacity: 0 !important; }
        html.${BODY_IS_HOME_CLS}.${BODY_HAS_WALLPAPER_CLS} body #sheld,
        html.${BODY_IS_HOME_CLS}.${BODY_HAS_WALLPAPER_CLS} body #chat { background: transparent !important; background-color: transparent !important; background-image: none !important; }
        html.${BODY_IS_HOME_CLS}.${BODY_HAS_WALLPAPER_CLS} body #sheld::before,
        html.${BODY_IS_HOME_CLS}.${BODY_HAS_WALLPAPER_CLS} body #sheld::after { content: none !important; display: none !important; }
        /* === 首页全量隐藏滚动条，消除各主题外露细灰滑条 === */
        html.${BODY_IS_HOME_CLS} body #chat,
        html.${BODY_IS_HOME_CLS} body #chat .welcomePanel,
        html.${BODY_IS_HOME_CLS} body .recentChatList.st-rcg-sheet,
        html.${BODY_IS_HOME_CLS} body .st-rcg-gallery { scrollbar-width: none !important; -ms-overflow-style: none !important; }
        html.${BODY_IS_HOME_CLS} body #chat::-webkit-scrollbar,
        html.${BODY_IS_HOME_CLS} body #chat .welcomePanel::-webkit-scrollbar,
        html.${BODY_IS_HOME_CLS} body .recentChatList.st-rcg-sheet::-webkit-scrollbar,
        html.${BODY_IS_HOME_CLS} body .st-rcg-gallery::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
        /* === 首页隐藏底栏：三 ID 权重压过主题样式，清掉毛玻璃/变换层并钉死在视口最底端（top:100%），全程不可见且兼容原版下拉框美化 4.7 测高 === */
        html.${BODY_HIDE_INPUT_CLS} body #form_sheld#form_sheld#form_sheld,
        html.${BODY_HIDE_INPUT_CLS} body #send_form#send_form#send_form { position: fixed !important; top: 100% !important; bottom: auto !important; left: 0 !important; right: 0 !important; height: 0 !important; min-height: 0 !important; max-height: 0 !important; margin: 0 !important; padding: 0 !important; border: none !important; box-shadow: none !important; transform: none !important; filter: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; contain: none !important; will-change: auto !important; overflow: hidden !important; visibility: hidden !important; opacity: 0 !important; pointer-events: none !important; }
        html.${BODY_HIDE_INPUT_CLS} body #qr--bar#qr--bar#qr--bar { height: 0 !important; min-height: 0 !important; max-height: 0 !important; margin: 0 !important; padding: 0 !important; border: none !important; overflow: hidden !important; visibility: hidden !important; opacity: 0 !important; pointer-events: none !important; }
        html.${BODY_IS_HOME_CLS} body #chat > .mes { display: none !important; }
        html.${BODY_HIDE_INPUT_CLS} body #chat { flex: 1 1 auto !important; max-height: none !important; }
        /* === 首页打通毛玻璃背景采样链 + 清除主题写在 #sheld / #chat 上的硬实线外框与左右缝隙 === */
        html.${BODY_IS_HOME_CLS} body #sheld,
        html.${BODY_IS_HOME_CLS} body #chat,
        html.${BODY_IS_HOME_CLS} body #chat .welcomePanel { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; border: none !important; outline: none !important; box-shadow: none !important; }
        html.${BODY_IS_HOME_CLS} body #sheld,
        html.${BODY_IS_HOME_CLS} body #chat { width: 100% !important; max-width: 100vw !important; left: 0 !important; right: 0 !important; margin-left: 0 !important; margin-right: 0 !important; padding-left: 0 !important; padding-right: 0 !important; padding-bottom: 0 !important; border-radius: 0 !important; }
        html.${BODY_IS_HOME_CLS} body #chat { padding-top: 0 !important; gap: 0 !important; scrollbar-gutter: auto !important; scroll-snap-type: none !important; overflow-anchor: none !important; -webkit-mask-image: none !important; mask-image: none !important; }
        /* 兼容「砚台角色书架 (yantai-bookshelf)」：启用仿网易云主页时收起 #chat 内角色书架并清除 .jd-bookshelf-home 实底覆盖，关闭本脚本即自动还原 */
        html.${BODY_IS_HOME_CLS} body #sheld #chat#chat > .jd-bookshelf,
        html.${BODY_IS_HOME_CLS} body #sheld #chat#chat > section[aria-label="角色书架"] { display: none !important; visibility: hidden !important; pointer-events: none !important; }
        html.${BODY_IS_HOME_CLS} body #sheld #chat#chat.jd-bookshelf-home { display: flex !important; flex-direction: column !important; overflow-x: hidden !important; overflow-y: auto !important; background: transparent !important; background-color: transparent !important; background-image: none !important; }
        /* 通用清除博客/日记类主题挂在 #chat 顶部横幅与底部页脚的伪元素（如 QuietRoom #chat::before / ::after），进聊天自动恢复 */
        html.${BODY_IS_HOME_CLS} body #chat::before,
        html.${BODY_IS_HOME_CLS} body #chat::after { content: none !important; display: none !important; }
        /* 兼容带独立 #sheld 封面/侧栏节点的主题配套脚本（如「初雪」.sf-cover、「QuietRoom」桌面常驻 #hp-side）：仅首页暂隐，进聊天或点 ♡ 唤出时正常显示 */
        html.${BODY_IS_HOME_CLS} body #sheld > .sf-cover,
        html.${BODY_IS_HOME_CLS}:not(.hp-side-open) body:not(.hp-side-open) #sheld > #hp-side { display: none !important; }
        /* === 顶栏全隐藏：仅在开启隐藏顶栏且未唤出时清零 --topBarBlockSize，不隐藏顶栏时完全不干扰原高度 === */
        html.${BODY_HIDE_TOPBAR_CLS}:not(.${BODY_TOPBAR_REVEAL_CLS}):not(.${HTML_TOP_DRAWER_CLS}) { --topBarBlockSize: 0px !important; }
        /* 开启首页全隐藏顶栏时，唤出顶栏或展开抽屉期间也锁定主容器与背景始终贴顶，防止页面先下掉再触发滚动锚定缩上去 */
        html.${BODY_HIDE_TOPBAR_CLS} body #sheld { top: 0 !important; padding-top: 0 !important; margin-top: 0 !important; height: 100dvh !important; max-height: 100dvh !important; }
        html.${BODY_HIDE_TOPBAR_CLS} body #chat { top: 0 !important; padding-top: 0 !important; margin-top: 0 !important; }
        html.${BODY_HIDE_TOPBAR_CLS} body #bg1,
        html.${BODY_HIDE_TOPBAR_CLS} body #bg_custom { top: 0 !important; height: 100dvh !important; }
        html.${BODY_HIDE_TOPBAR_CLS}:not(.${HTML_TOP_DRAWER_CLS}):not(.${BODY_TOPBAR_REVEAL_CLS}) body #top-bar#top-bar,
        html.${BODY_HIDE_TOPBAR_CLS}:not(.${HTML_TOP_DRAWER_CLS}):not(.${BODY_TOPBAR_REVEAL_CLS}) body #top-settings-holder#top-settings-holder { height: 0 !important; min-height: 0 !important; max-height: 0 !important; padding-top: 0 !important; padding-bottom: 0 !important; margin-top: 0 !important; margin-bottom: 0 !important; background: transparent !important; background-color: transparent !important; background-image: none !important; border: none !important; box-shadow: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; overflow: visible !important; pointer-events: none !important; }
        html.${BODY_HIDE_TOPBAR_CLS}:not(.${HTML_TOP_DRAWER_CLS}):not(.${BODY_TOPBAR_REVEAL_CLS}) body #stm-topbar#stm-topbar:not([hidden]) { opacity: 0 !important; visibility: hidden !important; pointer-events: none !important; height: 0 !important; min-height: 0 !important; overflow: hidden !important; }
        html.${BODY_HIDE_TOPBAR_CLS}:not(.${HTML_TOP_DRAWER_CLS}):not(.${BODY_TOPBAR_REVEAL_CLS}) body #top-bar#top-bar::before,
        html.${BODY_HIDE_TOPBAR_CLS}:not(.${HTML_TOP_DRAWER_CLS}):not(.${BODY_TOPBAR_REVEAL_CLS}) body #top-bar#top-bar::after,
        html.${BODY_HIDE_TOPBAR_CLS}:not(.${HTML_TOP_DRAWER_CLS}):not(.${BODY_TOPBAR_REVEAL_CLS}) body #top-settings-holder#top-settings-holder::before,
        html.${BODY_HIDE_TOPBAR_CLS}:not(.${HTML_TOP_DRAWER_CLS}):not(.${BODY_TOPBAR_REVEAL_CLS}) body #top-settings-holder#top-settings-holder::after { display: none !important; opacity: 0 !important; }
        html.${BODY_HIDE_TOPBAR_CLS}:not(.${HTML_TOP_DRAWER_CLS}):not(.${BODY_TOPBAR_REVEAL_CLS}) body #top-settings-holder .drawer-toggle,
        html.${BODY_HIDE_TOPBAR_CLS}:not(.${HTML_TOP_DRAWER_CLS}):not(.${BODY_TOPBAR_REVEAL_CLS}) body #top-settings-holder > #sf-dock,
        html.${BODY_HIDE_TOPBAR_CLS}:not(.${HTML_TOP_DRAWER_CLS}):not(.${BODY_TOPBAR_REVEAL_CLS}) body #top-bar > :not(#top-settings-holder) { opacity: 0 !important; visibility: hidden !important; pointer-events: none !important; height: 0 !important; overflow: hidden !important; }
        /* 经 ≡ 唤出顶栏或展开顶部抽屉时，强显被原主题 opacity:0 / visibility:hidden 隐藏的顶栏与图标 */
        html.${BODY_IS_HOME_CLS}.${BODY_TOPBAR_REVEAL_CLS} body #top-bar#top-bar,
        html.${BODY_IS_HOME_CLS}.${HTML_TOP_DRAWER_CLS} body #top-bar#top-bar,
        html.${BODY_IS_HOME_CLS}.${BODY_TOPBAR_REVEAL_CLS} body #top-settings-holder#top-settings-holder,
        html.${BODY_IS_HOME_CLS}.${HTML_TOP_DRAWER_CLS} body #top-settings-holder#top-settings-holder { opacity: 1 !important; visibility: visible !important; pointer-events: auto !important; }
        html.${BODY_IS_HOME_CLS}.${BODY_TOPBAR_REVEAL_CLS} body #top-settings-holder#top-settings-holder .drawer-toggle,
        html.${BODY_IS_HOME_CLS}.${HTML_TOP_DRAWER_CLS} body #top-settings-holder#top-settings-holder .drawer-toggle,
        html.${BODY_IS_HOME_CLS}.${BODY_TOPBAR_REVEAL_CLS} body #top-settings-holder#top-settings-holder .drawer-icon,
        html.${BODY_IS_HOME_CLS}.${HTML_TOP_DRAWER_CLS} body #top-settings-holder#top-settings-holder .drawer-icon,
        html.${BODY_IS_HOME_CLS}.${BODY_TOPBAR_REVEAL_CLS} body #top-settings-holder#top-settings-holder .drawer-icon::before,
        html.${BODY_IS_HOME_CLS}.${HTML_TOP_DRAWER_CLS} body #top-settings-holder#top-settings-holder .drawer-icon::before { opacity: 1 !important; visibility: visible !important; pointer-events: auto !important; }
        /* 当顶栏含主题自建 #sf-dock 且未展开其菜单(data-sf-menu)时，连同内部图标及伪元素保留隐藏态防与 #sf-dock 重叠 */
        html.${BODY_IS_HOME_CLS}.${BODY_TOPBAR_REVEAL_CLS}:not([data-sf-menu]) body #top-settings-holder#top-settings-holder > #sf-dock ~ .drawer > .drawer-toggle,
        html.${BODY_IS_HOME_CLS}.${BODY_TOPBAR_REVEAL_CLS}:not([data-sf-menu]) body #top-settings-holder#top-settings-holder > #sf-dock ~ .drawer > .drawer-toggle .drawer-icon,
        html.${BODY_IS_HOME_CLS}.${BODY_TOPBAR_REVEAL_CLS}:not([data-sf-menu]) body #top-settings-holder#top-settings-holder > #sf-dock ~ .drawer > .drawer-toggle .drawer-icon::before,
        html.${BODY_IS_HOME_CLS}.${HTML_TOP_DRAWER_CLS}:not([data-sf-menu]) body #top-settings-holder#top-settings-holder > #sf-dock ~ .drawer > .drawer-toggle,
        html.${BODY_IS_HOME_CLS}.${HTML_TOP_DRAWER_CLS}:not([data-sf-menu]) body #top-settings-holder#top-settings-holder > #sf-dock ~ .drawer > .drawer-toggle .drawer-icon,
        html.${BODY_IS_HOME_CLS}.${HTML_TOP_DRAWER_CLS}:not([data-sf-menu]) body #top-settings-holder#top-settings-holder > #sf-dock ~ .drawer > .drawer-toggle .drawer-icon::before { opacity: 0 !important; visibility: hidden !important; pointer-events: none !important; }
        html.${BODY_HIDE_TOPBAR_CLS} body #top-settings-holder .drawer-content.openDrawer { pointer-events: auto !important; }
        /* 让 .welcomePanel 四向清零并撑满高度（三 ID 高权重压过第三方主页插件对 .welcomePanel 的 display:none） */
        html.${BODY_IS_HOME_CLS} body #sheld #chat#chat .welcomePanel,
        html.${BODY_IS_HOME_CLS} body #chat .welcomePanel { position: relative !important; flex: 1 0 auto !important; display: flex !important; flex-direction: column !important; width: 100% !important; height: auto !important; min-height: 100% !important; max-height: none !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; background: transparent !important; background-color: transparent !important; background-image: none !important; }
        html.${BODY_IS_HOME_CLS} body #chat .welcomePanel::before,
        html.${BODY_IS_HOME_CLS} body #chat .welcomePanel::after,
        html.${BODY_IS_HOME_CLS} body #chat .recentChatList.st-rcg-sheet::before,
        html.${BODY_IS_HOME_CLS} body #chat .recentChatList.st-rcg-sheet::after { content: none !important; display: none !important; background: none !important; }
        /* 兼容 TauriTavern 及开启欢迎助手/隐藏最近聊天(.recentHidden)时 .welcomeRecent 被折叠为 0x0 导致全黑屏 */
        html.${BODY_IS_HOME_CLS} body #sheld #chat#chat .welcomePanel .welcomeRecent,
        html.${BODY_IS_HOME_CLS} body #chat .welcomePanel .welcomeRecent,
        html.${BODY_IS_HOME_CLS} body #chat .welcomePanel.recentHidden .welcomeRecent { display: flex !important; flex-direction: column !important; flex: 1 0 auto !important; width: 100% !important; min-height: 100% !important; margin: 0 !important; padding: 0 !important; opacity: 1 !important; visibility: visible !important; overflow: visible !important; background: transparent !important; }
        html.${BODY_IS_HOME_CLS} body #chat .welcomePanel.recentHidden .recentChatList.st-rcg-sheet { display: flex !important; flex-direction: column !important; opacity: 1 !important; visibility: visible !important; }
        /* === 顶部网易云个人名片区（三套配色 + 色温微对齐 + 上半区渐进模糊） === */
        #${HERO_ID} { width: 100%; box-sizing: border-box; padding: calc(max(12px, env(safe-area-inset-top, 12px)) + var(--st-rcg-hero-extra-top, 0px)) 12px 12px; display: flex; flex-direction: column; align-items: center; gap: 8px; position: relative; isolation: isolate; --rcg-fg: #f3f4f8; --rcg-fg-sub: rgba(243, 244, 248, 0.78); --rcg-fill: var(--st-rcg-pill-bg-dark, rgba(28, 26, 30, 0.44)); --rcg-fill-deep: rgba(22, 22, 26, 0.64); --rcg-shadow-text: 0 1px 4px rgba(0, 0, 0, 0.42); --rcg-accent: var(--st-rcg-accent, #c4899a); --rcg-on-accent: var(--st-rcg-on-accent, #ffffff); color: var(--rcg-fg) !important; }
        #${HERO_ID}[data-tone="light"] { --rcg-fg: #262328; --rcg-fg-sub: rgba(38, 35, 40, 0.72); --rcg-fill: var(--st-rcg-pill-bg-light, rgba(255, 255, 255, 0.62)); --rcg-fill-deep: rgba(255, 255, 255, 0.8); --rcg-shadow-text: 0 1px 3px rgba(255, 255, 255, 0.72); }
        /* 上半区独立字色覆盖：浅色主题配深色壁纸时切白字，深色主题配亮壁纸时切黑字 */
        #${HERO_ID}[data-hero-text="light"] { --rcg-fg: #f3f4f8; --rcg-fg-sub: rgba(243, 244, 248, 0.8); --rcg-fill: var(--st-rcg-pill-bg-dark, rgba(28, 26, 30, 0.44)); --rcg-fill-deep: rgba(22, 22, 26, 0.64); --rcg-shadow-text: 0 1px 4px rgba(0, 0, 0, 0.48); }
        #${HERO_ID}[data-hero-text="dark"] { --rcg-fg: #262328; --rcg-fg-sub: rgba(38, 35, 40, 0.74); --rcg-fill: var(--st-rcg-pill-bg-light, rgba(255, 255, 255, 0.62)); --rcg-fill-deep: rgba(255, 255, 255, 0.8); --rcg-shadow-text: 0 1px 3px rgba(255, 255, 255, 0.72); }
        /* 系统默认无衬线字体模式（收窄目标元素减少重排开销，同时高权重压过第三方字体管理插件） */
        html body #${HERO_ID}[data-font="system"],
        html body #${HERO_ID}[data-font="system"] button,
        html body #${HERO_ID}[data-font="system"] span,
        html body #${HERO_ID}[data-font="system"] div,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"],
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .st-rcg-tab,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .st-rcg-search-input,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .st-rcg-name,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .st-rcg-sub,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .st-rcg-empty-hint,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .recentChat .st-rcg-card-title,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .recentChat .st-rcg-card-r2,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .recentChat .chatPreview,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .recentChat .recentChatPreview,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .recentChat .mesPreview,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .recentChat .chatMessage,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .recentChat .recentChatMessage,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .recentChat .chatDate,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .recentChat .recentChatDate,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .recentChat .date,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .recentChat .st-rcg-chat-stats,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .recentChat .st-rcg-chat-stats span,
        html #${VINYL_ID}[data-font="system"],
        html #${VINYL_ID}[data-font="system"] .st-rcg-vinyl-text,
        html #${MODAL_ID}[data-font="system"],
        html #${MODAL_ID}[data-font="system"] button,
        html #${MODAL_ID}[data-font="system"] input,
        html #${MODAL_ID}[data-font="system"] textarea,
        html #${MODAL_ID}[data-font="system"] label,
        html #${MODAL_ID}[data-font="system"] span,
        html #${MODAL_ID}[data-font="system"] div,
        html #${SPLASH_ID}[data-font="system"],
        html #${SPLASH_ID}[data-font="system"] div,
        html #${SPLASH_ID}[data-font="system"] span,
        html #${SPLASH_ID}[data-font="system"] button { font-family: "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Source Han Sans SC", "Noto Sans CJK SC", -apple-system, BlinkMacSystemFont, "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif !important; }
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .fa,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .fas,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .far,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .fa-solid,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .fa-regular { font-family: "Font Awesome 6 Free", "Font Awesome 5 Free" !important; }
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .fab,
        html body #chat .recentChatList.st-rcg-sheet[data-font="system"] .fa-brands { font-family: "Font Awesome 6 Brands", "Font Awesome 5 Brands" !important; }
        html #${MODAL_ID}[data-font="system"] .st-rcg-diag-ta { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important; }
        /* 上半区渐进毛玻璃层：严格收于 bottom:0 零重叠，尾端柔和渐隐，彻底杜绝底板顶边双层暗带 */
        #${HERO_ID}::before { content: ""; position: absolute; top: 0; left: 0; right: 0; bottom: 0; z-index: 0; pointer-events: none; background: linear-gradient(180deg, transparent 0%, var(--st-rcg-hero-veil-dark, rgba(24, 24, 28, 0.28)) 56%, var(--st-rcg-hero-veil-dark, rgba(24, 24, 28, 0.28)) 86%, transparent 100%); backdrop-filter: var(--st-rcg-hero-bf, blur(var(--st-rcg-hero-blur, 6px)) saturate(1.1)); -webkit-backdrop-filter: var(--st-rcg-hero-bf, blur(var(--st-rcg-hero-blur, 6px)) saturate(1.1)); -webkit-mask-image: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.22) 24%, #000 54%, #000 84%, transparent 100%); mask-image: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.22) 24%, #000 54%, #000 84%, transparent 100%); }
        #${HERO_ID}[data-tone="light"]::before,
        #${HERO_ID}[data-hero-text="dark"]::before { background: linear-gradient(180deg, transparent 0%, var(--st-rcg-hero-veil-light, rgba(252, 251, 252, 0.26)) 56%, var(--st-rcg-hero-veil-light, rgba(252, 251, 252, 0.26)) 86%, transparent 100%); }
        #${HERO_ID}[data-hero-text="light"]::before { background: linear-gradient(180deg, transparent 0%, var(--st-rcg-hero-veil-dark, rgba(24, 24, 28, 0.28)) 56%, var(--st-rcg-hero-veil-dark, rgba(24, 24, 28, 0.28)) 86%, transparent 100%); }
        #${HERO_ID} > * { position: relative; z-index: 1; }
        #${HERO_ID}, #${VINYL_ID}, #${MODAL_ID} { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
        #${HERO_ID} *, #${VINYL_ID} *, #${MODAL_ID} * { box-sizing: border-box; }
        .st-rcg-topbar { width: 100%; display: grid; grid-template-columns: 56px 1fr 56px; align-items: center; min-height: 28px; transition: opacity 0.16s ease; }
        /* 唤出酒馆/主题顶栏或展开顶部抽屉时，主页顶栏平滑淡出隐身并让出点击区，收起后原地浮回不跳动 */
        html.${BODY_IS_HOME_CLS}.${BODY_TOPBAR_REVEAL_CLS} body #${HERO_ID} .st-rcg-topbar,
        html.${HTML_TOP_DRAWER_CLS}.${BODY_HIDE_TOPBAR_CLS} body #${HERO_ID} .st-rcg-topbar { opacity: 0 !important; pointer-events: none !important; }
        .st-rcg-top-left { display: flex; align-items: center; justify-content: flex-start; }
        .st-rcg-top-center { display: flex; align-items: center; justify-content: center; min-width: 0; }
        .st-rcg-top-right { display: flex; align-items: center; justify-content: flex-end; gap: 2px; }
        .st-rcg-top-icon { width: 28px; height: 28px; border-radius: 6px; border: none; background: transparent; color: var(--rcg-fg); opacity: 0.86; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.18)); }
        .st-rcg-status-text { max-width: 100%; border: none; background: transparent; color: var(--rcg-fg-sub); font-size: 11px; cursor: pointer; padding: 2px 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-shadow: var(--rcg-shadow-text); }
        /* 高权重 border + 柔光外晕，免疫主题全局 * { box-shadow: none !important; } */
        html body #${HERO_ID} .st-rcg-profile-avatar { width: 68px !important; height: 68px !important; border-radius: 50% !important; overflow: hidden !important; position: relative !important; border: 2px solid rgba(255, 255, 255, 0.78) !important; background: var(--rcg-fill-deep); box-shadow: 0 0 16px rgba(255, 255, 255, 0.34) !important; cursor: pointer; flex-shrink: 0; display: flex; align-items: center; justify-content: center; margin-top: 2px; }
        html body #${HERO_ID}[data-tone="light"]:not([data-hero-text="light"]) .st-rcg-profile-avatar,
        html body #${HERO_ID}[data-hero-text="dark"] .st-rcg-profile-avatar { border: 2px solid rgba(255, 255, 255, 0.94) !important; box-shadow: 0 4px 14px rgba(140, 110, 125, 0.2) !important; }
        .st-rcg-profile-avatar > img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .st-rcg-avatar-empty { font-size: 20px; font-weight: 700; opacity: 0.65; }
        .st-rcg-identity { display: flex; flex-direction: column; align-items: center; gap: 3px; max-width: 92%; text-align: center; text-shadow: var(--rcg-shadow-text); cursor: pointer; }
        .st-rcg-name-row { display: inline-flex; align-items: center; justify-content: center; gap: 5px; max-width: 100%; }
        .st-rcg-nickname { font-size: 16.5px; font-weight: 700; line-height: 1.25; color: var(--rcg-fg); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        /* 无描边精巧小胶囊：12px 整数高贴合原版比例 + 0.5px 视觉重心微调 */
        .st-rcg-badge { flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; height: 12px; padding: 0.5px 4.5px 0; border-radius: 999px; font-size: 7.5px; font-weight: 600; line-height: 1; background: rgba(var(--st-rcg-accent-rgb, 196, 137, 154), 0.32); color: var(--rcg-fg); letter-spacing: 0.2px; text-shadow: none; border: none; box-shadow: none; }
        #${HERO_ID}[data-tone="light"] .st-rcg-badge,
        #${HERO_ID}[data-hero-text="dark"] .st-rcg-badge { background: rgba(var(--st-rcg-accent-rgb, 196, 137, 154), 0.24); color: var(--rcg-fg); }
        #${HERO_ID}[data-hero-text="light"] .st-rcg-badge { background: rgba(var(--st-rcg-accent-rgb, 196, 137, 154), 0.34); color: var(--rcg-fg); }
        .st-rcg-bio { font-size: 10.5px; color: var(--rcg-fg-sub); line-height: 1.35; letter-spacing: 0.25px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .st-rcg-stats { display: inline-flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px 12px; font-size: 11.5px; font-variant-numeric: tabular-nums; margin-top: 2px; }
        .st-rcg-stat { display: inline-flex; align-items: baseline; gap: 3px; }
        .st-rcg-stat-num { font-weight: 600; color: var(--rcg-fg); }
        .st-rcg-stat-unit { font-size: 10.5px; color: var(--rcg-fg-sub); }
        /* === 4 枚主按钮 + 右侧 ⊞ 切换画廊按钮（更实磨砂底，复杂壁纸下依旧清晰） === */
        .st-rcg-shortcuts { width: 100%; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)) 28px; gap: 6px; margin-top: 2px; }
        .st-rcg-shortcut-btn { height: 28px; padding: 0 4px; border-radius: 5px; border: none; background: var(--rcg-fill); backdrop-filter: var(--st-rcg-btn-bf, blur(var(--st-rcg-card-blur, 8px))); -webkit-backdrop-filter: var(--st-rcg-btn-bf, blur(var(--st-rcg-card-blur, 8px))); color: var(--rcg-fg); font-size: 11.5px; font-weight: 500; display: inline-flex; align-items: center; justify-content: center; gap: 4px; cursor: pointer; white-space: nowrap; overflow: hidden; text-shadow: none !important; }
        .st-rcg-shortcut-btn--sq { width: 28px; padding: 0; }
        /* === 横向画廊（6px 圆角，加深磨砂字幕底保证可读性） === */
        .st-rcg-gallery { width: 100%; display: flex; align-items: stretch; gap: 7px; overflow-x: auto; padding: 2px 14px 2px 0; -webkit-mask-image: linear-gradient(to right, #000 0%, #000 calc(100% - 18px), transparent 100%); mask-image: linear-gradient(to right, #000 0%, #000 calc(100% - 18px), transparent 100%); }
        #${HERO_ID}[data-gal-mode="chars"] .st-rcg-gallery[data-gal="photos"],
        #${HERO_ID}[data-gal-mode="photos"] .st-rcg-gallery[data-gal="chars"] { display: none !important; }
        .st-rcg-gcard { flex: 0 0 66px; width: 66px; border-radius: 5px; overflow: hidden; border: none; background: var(--rcg-fill); cursor: pointer; display: flex; flex-direction: column; position: relative; }
        .st-rcg-gcard-imgbox { width: 66px; height: 66px; overflow: hidden; position: relative; background: var(--rcg-fill-deep); }
        .st-rcg-gcard-imgbox > img { width: 100% !important; height: 100% !important; min-width: 100% !important; min-height: 100% !important; max-width: none !important; max-height: none !important; object-fit: cover !important; display: block !important; border-radius: 0 !important; }
        .st-rcg-gcard-cap { height: 20px; padding: 0 4px; font-size: 10px; line-height: 20px; text-align: center; color: var(--rcg-fg); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: var(--rcg-fill-deep); text-shadow: none !important; }
        .st-rcg-gcard--add { align-items: center; justify-content: center; min-height: 86px; gap: 3px; border: none; background: var(--rcg-fill); color: var(--rcg-fg-sub); font-size: 10px; }
        /* === 下方通栏歌单底板（统一无描边，色温微对齐主题，与顶栏无缝融为一体） === */
        html body #chat .recentChatList.st-rcg-sheet { flex: 1 0 auto !important; width: 100% !important; margin: 0 !important; border-radius: 12px 12px 0 0 !important; padding: 12px 12px 76px !important; border: none !important; background: var(--st-rcg-sheet-bg-dark, rgba(24, 24, 28, 0.5)) !important; color: #f0f2f6 !important; backdrop-filter: var(--st-rcg-card-bf, blur(var(--st-rcg-card-blur, 8px)) saturate(1.12)) !important; -webkit-backdrop-filter: var(--st-rcg-card-bf, blur(var(--st-rcg-card-blur, 8px)) saturate(1.12)) !important; box-shadow: none !important; text-shadow: none !important; box-sizing: border-box !important; min-height: 54vh !important; --rcg-accent: var(--st-rcg-accent, #c4899a); --rcg-on-accent: var(--st-rcg-on-accent, #ffffff); }
        html body #chat .recentChatList.st-rcg-sheet *,
        #${VINYL_ID}, #${VINYL_ID} *,
        #${MODAL_ID}, #${MODAL_ID} *,
        #${PRIVACY_TOAST_ID} { text-shadow: none !important; }
        html body #chat .recentChatList.st-rcg-sheet[data-tone="light"] { background: var(--st-rcg-sheet-bg-light, rgba(252, 251, 252, 0.56)) !important; color: #262328 !important; }
        html.${BODY_IS_HOME_CLS}:not(.${BODY_HIDE_INPUT_CLS}) body #chat .recentChatList.st-rcg-sheet { padding-bottom: 128px !important; }
        .st-rcg-sheet-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 2px 10px; margin-bottom: 2px; background: transparent !important; border: none !important; }
        .st-rcg-tabs { display: inline-flex; align-items: center; gap: 16px; flex-shrink: 0; }
        .st-rcg-tab { position: relative; border: none; background: transparent; color: inherit; font-size: 13.5px; font-weight: 500; padding: 2px 0 5px; opacity: 0.62; cursor: pointer; white-space: nowrap; }
        .st-rcg-tab.is-active { opacity: 1; font-weight: 700; }
        .st-rcg-tab.is-active::after { content: ""; position: absolute; left: 50%; bottom: 0; transform: translateX(-50%); width: 16px; height: 2px; border-radius: 999px; background: var(--rcg-accent); opacity: 0.92; }
        .st-rcg-search-box { position: relative; flex: 1 1 auto; max-width: 172px; min-width: 96px; display: flex; align-items: center; }
        .st-rcg-search-icon { position: absolute; left: 9px; opacity: 0.68; pointer-events: none; display: inline-flex; }
        html body #chat .recentChatList.st-rcg-sheet .st-rcg-search-box input.st-rcg-search-input { width: 100% !important; height: 27px !important; padding: 0 22px 0 26px !important; margin: 0 !important; border-radius: 999px !important; border: 0 !important; border-color: transparent !important; background: rgba(255, 255, 255, 0.14) !important; background-color: rgba(255, 255, 255, 0.14) !important; color: inherit !important; font-size: 11.5px !important; outline: 0 !important; box-shadow: none !important; }
        html body #chat .recentChatList.st-rcg-sheet[data-tone="light"] .st-rcg-search-box input.st-rcg-search-input { background: rgba(0, 0, 0, 0.065) !important; background-color: rgba(0, 0, 0, 0.065) !important; }
        .st-rcg-search-input::placeholder { color: currentColor !important; opacity: 0.64 !important; }
        .st-rcg-search-clear { position: absolute; right: 1px; width: 25px; height: 25px; border: none; border-radius: 50%; background: transparent; color: inherit; opacity: 0.68; display: none; align-items: center; justify-content: center; cursor: pointer; padding: 0; }
        .st-rcg-search-clear.is-show { display: inline-flex; }
        /* === 歌单式角色分组头 === */
        .st-rcg-group { margin: 5px 0; background: transparent; }
        .st-rcg-header { display: flex; align-items: center; gap: 11px; padding: 5px 2px; cursor: pointer; user-select: none; border: none; background: transparent; -webkit-tap-highlight-color: transparent; }
        .st-rcg-avatar { width: 42px !important; height: 42px !important; min-width: 42px !important; min-height: 42px !important; max-width: 42px !important; max-height: 42px !important; border-radius: 5px !important; overflow: hidden !important; flex-shrink: 0 !important; display: inline-block !important; position: relative !important; margin: 0 !important; padding: 0 !important; background: rgba(128, 128, 128, 0.16); }
        .st-rcg-avatar > img { width: 100% !important; height: 100% !important; min-width: 100% !important; min-height: 100% !important; max-width: none !important; max-height: none !important; object-fit: cover !important; border-radius: 0 !important; display: block !important; margin: 0 !important; padding: 0 !important; border: none !important; box-shadow: none !important; }
        .st-rcg-meta { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
        .st-rcg-name { font-size: 13.5px; font-weight: 600; line-height: 1.28; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .st-rcg-sub { font-size: 11px; opacity: 0.7; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums; }
        .st-rcg-header-right { display: inline-flex; align-items: center; gap: 2px; flex-shrink: 0; }
        .st-rcg-pin-btn { width: 24px; height: 24px; border: none; border-radius: 6px; background: transparent; color: inherit; opacity: 0.24; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }
        .st-rcg-pin-btn.is-pinned { opacity: 0.92; color: var(--rcg-accent); }
        .st-rcg-arrow { width: 18px; height: 18px; opacity: 0.4; display: inline-flex; align-items: center; justify-content: center; transition: transform 0.16s ease; }
        .st-rcg-group[data-open="true"] > .st-rcg-header .st-rcg-arrow { transform: rotate(90deg); opacity: 0.76; }
        .st-rcg-body { display: none; padding: 3px 0 6px 10px; }
        .st-rcg-group[data-open="true"] > .st-rcg-body { display: block !important; opacity: 1 !important; visibility: visible !important; content-visibility: visible !important; contain: none !important; }
        /* === 展开后的曲目式聊天项：左侧42px方头 + 右侧三层规整排版（纯存档名+细线三键 / 全宽两行正文 / 左日期右气泡） === */
        html body #chat .st-rcg-body-inner > .recentChat { display: flex !important; flex-direction: row !important; align-items: flex-start !important; gap: 10px !important; width: 100% !important; box-sizing: border-box !important; border: none !important; border-radius: 6px !important; background: var(--st-rcg-card-bg-dark, rgba(255, 255, 255, 0.08)) !important; color: inherit !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; margin-top: 6px !important; margin-bottom: 0 !important; padding: 8px 10px !important; box-shadow: none !important; position: relative !important; overflow: visible !important; opacity: 1 !important; visibility: visible !important; content-visibility: visible !important; contain: none !important; animation: none !important; }
        html body #chat .st-rcg-body-inner > .recentChat::before,
        html body #chat .st-rcg-body-inner > .recentChat::after,
        html body #chat .st-rcg-body-inner > .recentChat .avatar::before,
        html body #chat .st-rcg-body-inner > .recentChat .avatar::after { content: none !important; display: none !important; }
        html body #chat .recentChatList.st-rcg-sheet[data-tone="light"] .st-rcg-body-inner > .recentChat { background: var(--st-rcg-card-bg-light, rgba(255, 255, 255, 0.62)) !important; }
        .st-rcg-body-inner > .recentChat:first-child { margin-top: 0 !important; }
        html body #chat .st-rcg-body-inner > .recentChat.st-rcg-search-hidden { display: none !important; }
        html body #chat .st-rcg-body-inner > .recentChat.st-rcg-card-deleting { opacity: 0.38 !important; pointer-events: none !important; transition: opacity 0.14s ease !important; }
        /* 隐藏酒馆原生左侧多余的艳粉置顶图标，改用右侧细线图钉柔化高亮 */
        html body #chat .st-rcg-body-inner > .recentChat .recentChatPinned,
        html body #chat .st-rcg-body-inner > .recentChat .pinnedIcon,
        html body #chat .st-rcg-body-inner > .recentChat .pinned-icon,
        html body #chat .st-rcg-body-inner > .recentChat .pinIndicator,
        html body #chat .st-rcg-body-inner > .recentChat .pin_indicator,
        html body #chat .st-rcg-body-inner > .recentChat > .fa-thumbtack,
        html body #chat .st-rcg-body-inner > .recentChat .avatar .fa-thumbtack { display: none !important; }
        /* 保留左侧 42px 方形头像并严格顶对齐（免疫主题居中外边距，绝不写 overflow:hidden 防坍缩） */
        html body #chat .st-rcg-body-inner > .recentChat .avatar { position: relative !important; z-index: 1 !important; align-self: flex-start !important; flex: 0 0 42px !important; width: 42px !important; height: 42px !important; min-width: 42px !important; min-height: 42px !important; max-width: 42px !important; max-height: 42px !important; border-radius: 5px !important; margin: 2px 0 0 0 !important; padding: 0 !important; }
        html body #chat .st-rcg-body-inner > .recentChat .avatar img { width: 42px !important; height: 42px !important; min-width: 42px !important; min-height: 42px !important; max-width: 42px !important; max-height: 42px !important; border-radius: 5px !important; margin: 0 !important; padding: 0 !important; }
        html body #chat .st-rcg-body-inner > .recentChat .recentChatInfo,
        html body #chat .st-rcg-body-inner > .recentChat .st-rcg-card-info { flex: 1 1 0 !important; min-width: 0 !important; width: auto !important; max-width: none !important; display: flex !important; flex-direction: column !important; align-items: stretch !important; gap: 4px !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; }
        html body #chat .st-rcg-body-inner > .recentChat .st-rcg-card-r1 { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 6px !important; width: 100% !important; min-width: 0 !important; margin: 0 !important; padding: 0 !important; }
        html body #chat .st-rcg-body-inner > .recentChat .st-rcg-card-title { flex: 1 1 0 !important; min-width: 0 !important; font-size: 12.5px !important; font-weight: 600 !important; line-height: 1.3 !important; overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important; color: inherit !important; }
        html body #chat .st-rcg-body-inner > .recentChat .st-rcg-card-r2 { width: 100% !important; min-width: 0 !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; }
        html body #chat .st-rcg-body-inner > .recentChat .st-rcg-card-r3 { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 8px !important; width: 100% !important; min-width: 0 !important; margin: 1px 0 0 !important; padding: 0 !important; }
        html body #chat .st-rcg-body-inner > .recentChat .st-rcg-act-svg { display: inline-flex !important; align-items: center !important; justify-content: center !important; pointer-events: none !important; }
        html body #chat .st-rcg-body-inner > .recentChat .recentChatActions,
        html body #chat .st-rcg-body-inner > .recentChat .recentChatButtons,
        html body #chat .st-rcg-body-inner > .recentChat .chatActions { display: inline-flex !important; align-items: center !important; justify-content: flex-end !important; flex-shrink: 0 !important; gap: 2px !important; margin: -1px -4px -1px 0 !important; padding: 1px 2px !important; }
        html body #chat .st-rcg-body-inner > .recentChat .menu_button,
        html body #chat .st-rcg-body-inner > .recentChat button,
        html body #chat .st-rcg-body-inner > .recentChat .recentChatButton,
        html body #chat .st-rcg-body-inner > .recentChat .pinChat,
        html body #chat .st-rcg-body-inner > .recentChat .renameChat,
        html body #chat .st-rcg-body-inner > .recentChat .deleteChat,
        html body #chat .st-rcg-body-inner > .recentChat [class*="ChatButton"],
        html body #chat .st-rcg-body-inner > .recentChat .interactable { background: transparent !important; background-color: transparent !important; background-image: none !important; border: none !important; box-shadow: none !important; outline: none !important; color: inherit !important; width: 26px !important; height: 26px !important; min-width: 26px !important; min-height: 26px !important; max-width: 26px !important; max-height: 26px !important; padding: 0 !important; margin: 0 !important; font-size: 13px !important; line-height: 1 !important; opacity: 0.56 !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; vertical-align: middle !important; transform: none !important; }
        html body #chat .st-rcg-body-inner > .recentChat .menu_button:active,
        html body #chat .st-rcg-body-inner > .recentChat button:active,
        html body #chat .st-rcg-body-inner > .recentChat .pinChat:active { transform: none !important; }
        /* 置顶后直接以柔化主题强调色高亮右侧细线图钉按钮；打码激活态小眼睛柔化提示 */
        html body #chat .st-rcg-body-inner > .recentChat.pinned .pinChat,
        html body #chat .st-rcg-body-inner > .recentChat .pinChat.pinned,
        html body #chat .st-rcg-body-inner > .recentChat .pinChat[data-rcg-pinned="true"],
        html body #chat .st-rcg-body-inner > .recentChat .st-rcg-eye-btn[data-rcg-blurred="true"] { color: var(--rcg-accent) !important; opacity: 0.96 !important; }
        /* 外层 .recentChatInfo 与 .recentChat 已释放 overflow:visible，blur(4.5px) 光晕四面自由散开无框感 */
        html body #chat .st-rcg-body-inner > .recentChat .st-rcg-card-r2.st-rcg-preview-blurred,
        html body #chat .st-rcg-body-inner > .recentChat .st-rcg-preview-blurred { filter: blur(4.5px) !important; -webkit-filter: blur(4.5px) !important; opacity: 0.72 !important; user-select: none !important; -webkit-user-select: none !important; overflow: visible !important; transition: filter 0.16s ease, opacity 0.16s ease !important; }
        html body #chat .st-rcg-body-inner > .recentChat .st-rcg-bubble-svg { display: inline-flex !important; align-items: center !important; justify-content: center !important; opacity: 0.82 !important; flex-shrink: 0 !important; }
        html body #chat .st-rcg-body-inner > .recentChat .chatDate,
        html body #chat .st-rcg-body-inner > .recentChat .recentChatDate,
        html body #chat .st-rcg-body-inner > .recentChat .date { font-size: 10.5px !important; line-height: 1.2 !important; opacity: 0.58 !important; font-variant-numeric: tabular-nums !important; white-space: nowrap !important; margin: 0 !important; padding: 0 !important; }
        html body #chat .st-rcg-body-inner > .recentChat .st-rcg-chat-stats { display: inline-flex !important; align-items: center !important; justify-content: flex-end !important; gap: 4px !important; margin: 0 0 0 auto !important; padding: 0 !important; border: none !important; font-size: 10.5px !important; line-height: 1.2 !important; opacity: 0.58 !important; font-variant-numeric: tabular-nums !important; white-space: nowrap !important; }
        html body #chat .st-rcg-body-inner > .recentChat .st-rcg-chat-stats > * { border: none !important; }
        html body #chat .st-rcg-body-inner > .recentChat .fa-comment,
        html body #chat .st-rcg-body-inner > .recentChat .fa-comments { font-size: 10px !important; opacity: 0.8 !important; }
        html body #chat .st-rcg-body-inner > .recentChat .chatPreview,
        html body #chat .st-rcg-body-inner > .recentChat .recentChatPreview,
        html body #chat .st-rcg-body-inner > .recentChat .mesPreview,
        html body #chat .st-rcg-body-inner > .recentChat .chatMessage,
        html body #chat .st-rcg-body-inner > .recentChat .recentChatMessage { display: -webkit-box !important; -webkit-line-clamp: 2 !important; -webkit-box-orient: vertical !important; overflow: hidden !important; text-overflow: ellipsis !important; word-break: break-word !important; white-space: normal !important; font-size: 11.5px !important; opacity: 0.78 !important; line-height: 1.42 !important; width: 100% !important; max-width: none !important; min-width: 0 !important; flex: 1 1 auto !important; grid-column: 1 / -1 !important; margin: 0 !important; padding: 0 !important; }
        html body #chat .st-rcg-body-inner > .recentChat .st-rcg-preview-empty { opacity: 0.46 !important; }
        .st-rcg-body-inner > .recentChat .fileSize,
        .st-rcg-body-inner > .recentChat .chatFileSize,
        .st-rcg-body-inner > .recentChat .file_size,
        .st-rcg-body-inner > .recentChat .st-rcg-hide-size { display: none !important; }
        .st-rcg-empty-hint { text-align: center; padding: 18px 8px; font-size: 12px; opacity: 0.6; }
        /* === 底部纤薄黑胶条（无描边色温微对齐 + ResizeObserver 贴底 + 第三方弹窗自动暂隐） === */
        #${VINYL_ID} { position: fixed !important; left: 12px !important; right: 12px !important; z-index: 35 !important; height: 40px !important; padding: 4px 10px 4px 5px !important; border-radius: 999px !important; border: none !important; background: var(--st-rcg-vinyl-bg-dark, rgba(28, 26, 30, 0.84)) !important; color: #f2f3f7 !important; backdrop-filter: var(--st-rcg-card-bf, blur(var(--st-rcg-card-blur, 8px)) saturate(1.12)) !important; -webkit-backdrop-filter: var(--st-rcg-card-bf, blur(var(--st-rcg-card-blur, 8px)) saturate(1.12)) !important; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2) !important; display: flex !important; align-items: center !important; gap: 9px !important; cursor: pointer !important; user-select: none !important; touch-action: manipulation !important; }
        #${VINYL_ID}.is-occluded,
        html.${HTML_MODAL_OPEN_CLS} #${VINYL_ID},
        html:not(.${BODY_IS_HOME_CLS}) #${VINYL_ID},
        html.${HTML_DRAWER_OPEN_CLS} #${VINYL_ID},
        html.hp-side-open #${VINYL_ID},
        body.hp-side-open #${VINYL_ID},
        html.hp-cust-open #${VINYL_ID},
        html.hp-visiting #${VINYL_ID} { display: none !important; }
        #${VINYL_ID}[data-tone="light"] { background: var(--st-rcg-vinyl-bg-light, rgba(252, 251, 252, 0.88)) !important; color: #2c282e !important; box-shadow: 0 4px 16px rgba(80, 60, 72, 0.12) !important; }
        .st-rcg-vinyl-disc { width: 32px; height: 32px; border-radius: 50%; flex-shrink: 0; background: radial-gradient(circle, #17181d 40%, #2a2c35 45%, #16171c 56%, #292b34 66%, #14151a 78%, #22242c 100%); display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3); pointer-events: none !important; }
        .st-rcg-vinyl-core { width: 20px; height: 20px; border-radius: 50%; overflow: hidden; background: rgba(255, 255, 255, 0.14); }
        .st-rcg-vinyl-core > img { width: 100% !important; height: 100% !important; min-width: 100% !important; min-height: 100% !important; max-width: none !important; max-height: none !important; object-fit: cover !important; display: block !important; border-radius: 0 !important; }
        .st-rcg-vinyl-text { flex: 1 1 auto; min-width: 0; font-size: 12.5px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; pointer-events: none !important; }
        .st-rcg-vinyl-actions { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
        .st-rcg-vinyl-btn { touch-action: manipulation; width: 26px; height: 26px; border-radius: 50%; border: 1.2px solid rgba(128, 128, 128, 0.36); background: transparent; color: inherit; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }
        .st-rcg-vinyl-btn--plain { border: none; opacity: 0.78; }
        /* === 轻量全局手势提示条 === */
        #${PRIVACY_TOAST_ID} { position: fixed !important; left: 50% !important; bottom: 66px !important; transform: translateX(-50%) translateY(6px) !important; z-index: 2147483646 !important; padding: 6px 14px !important; border-radius: 999px !important; background: rgba(24, 24, 28, 0.86) !important; color: #f3f4f8 !important; font-size: 11.5px !important; white-space: nowrap !important; pointer-events: none !important; opacity: 0 !important; transition: opacity 0.18s ease, transform 0.18s ease !important; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.2) !important; }
        #${PRIVACY_TOAST_ID}[data-tone="light"] { background: rgba(255, 255, 255, 0.94) !important; color: #262328 !important; box-shadow: 0 4px 14px rgba(80, 60, 72, 0.14) !important; }
        #${PRIVACY_TOAST_ID}.is-show { opacity: 1 !important; transform: translateX(-50%) translateY(0) !important; }
        #${PRIVACY_TOAST_ID}[data-font="system"] { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif !important; }
        /* === 毛玻璃质感装扮弹窗（高度跟随 visualViewport 防软键盘顶出屏幕） === */
        #${MODAL_ID} { position: fixed; inset: 0; z-index: 2147483645; background: rgba(10, 12, 18, 0.42); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: 12px; overflow: hidden; }
        #${MODAL_ID} .st-rcg-mcard { width: min(400px, 100%); max-height: 100%; border-radius: 16px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.32); --m-bg: var(--st-rcg-modal-bg-dark, rgba(28, 26, 30, 0.88)); --m-surf: rgba(255, 255, 255, 0.08); --m-border: rgba(255, 255, 255, 0.1); --m-text: #f0f2f6; --m-muted: rgba(240, 242, 246, 0.65); --m-accent: var(--st-rcg-accent, #c4899a); --m-on-accent: var(--st-rcg-on-accent, #ffffff); background: var(--m-bg); backdrop-filter: blur(18px) saturate(1.18); -webkit-backdrop-filter: blur(18px) saturate(1.18); color: var(--m-text); border: none; }
        #${MODAL_ID}[data-tone="light"] .st-rcg-mcard { --m-bg: var(--st-rcg-modal-bg-light, rgba(252, 251, 252, 0.9)); --m-surf: rgba(38, 32, 36, 0.055); --m-border: rgba(38, 32, 36, 0.09); --m-text: #2a2629; --m-muted: rgba(42, 38, 41, 0.62); box-shadow: 0 18px 44px rgba(80, 58, 72, 0.16); }
        #${MODAL_ID} .st-rcg-mhead { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; border-bottom: 1px solid var(--m-border); flex-shrink: 0; }
        #${MODAL_ID} .st-rcg-mtitle { font-size: 14px; font-weight: 700; }
        #${MODAL_ID} .st-rcg-mclose { width: 28px; height: 28px; border: none; border-radius: 7px; background: transparent; color: var(--m-muted); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
        #${MODAL_ID} .st-rcg-mtabs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 3px; margin: 10px 14px 0; padding: 3px; border-radius: 8px; background: var(--m-surf); flex-shrink: 0; }
        #${MODAL_ID} .st-rcg-mtab { height: 28px; border: none; border-radius: 6px; background: transparent; color: var(--m-muted); font-size: 12px; font-weight: 500; cursor: pointer; }
        #${MODAL_ID} .st-rcg-mtab.is-active { background: var(--m-accent); color: var(--m-on-accent, #ffffff); font-weight: 600; }
        #${MODAL_ID} .st-rcg-mbody { padding: 12px 14px; overflow-y: auto; flex: 1 1 auto; display: flex; flex-direction: column; gap: 10px; scrollbar-width: none; }
        #${MODAL_ID} .st-rcg-mbody::-webkit-scrollbar { display: none; }
        #${MODAL_ID} .st-rcg-field { display: flex; flex-direction: column; gap: 4px; }
        #${MODAL_ID} .st-rcg-field label { font-size: 11.5px; color: var(--m-muted); display: flex; align-items: center; justify-content: space-between; }
        #${MODAL_ID} input[type="text"],
        #${MODAL_ID} input[type="url"] { width: 100% !important; height: 32px !important; padding: 0 9px !important; border-radius: 6px !important; border: 1px solid rgba(128, 128, 128, 0.22) !important; background: var(--m-surf) !important; color: var(--m-text) !important; font-size: 12.5px !important; outline: none !important; }
        /* 纯净单色小球滑块：高权重清零主题的边框、内阴影、外描边与背景图，彻底消除双圈套色 */
        html #${MODAL_ID} input[type="range"],
        html body #${MODAL_ID} input[type="range"] { -webkit-appearance: none !important; appearance: none !important; width: 100% !important; height: 22px !important; margin: 2px 0 !important; padding: 0 !important; background: transparent !important; background-image: none !important; border: 0 !important; outline: 0 !important; box-shadow: none !important; filter: none !important; cursor: pointer !important; }
        html #${MODAL_ID} input[type="range"]::before,
        html #${MODAL_ID} input[type="range"]::after { content: none !important; display: none !important; }
        html #${MODAL_ID} input[type="range"]::-webkit-slider-runnable-track,
        html body #${MODAL_ID} input[type="range"]::-webkit-slider-runnable-track { height: 3px !important; border-radius: 999px !important; background: rgba(128, 128, 128, 0.28) !important; background-image: none !important; border: 0 !important; outline: 0 !important; box-shadow: none !important; }
        html #${MODAL_ID} input[type="range"]::-webkit-slider-thumb,
        html body #${MODAL_ID} input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none !important; appearance: none !important; width: 14px !important; height: 14px !important; padding: 0 !important; border-radius: 50% !important; background: var(--m-accent) !important; background-color: var(--m-accent) !important; background-image: none !important; border: 0 !important; outline: 0 !important; box-shadow: none !important; filter: none !important; margin-top: -5.5px !important; transform: none !important; }
        html #${MODAL_ID} input[type="range"]::-moz-range-track,
        html body #${MODAL_ID} input[type="range"]::-moz-range-track { height: 3px !important; border-radius: 999px !important; background: rgba(128, 128, 128, 0.28) !important; background-image: none !important; border: 0 !important; box-shadow: none !important; }
        html #${MODAL_ID} input[type="range"]::-moz-range-thumb,
        html body #${MODAL_ID} input[type="range"]::-moz-range-thumb { width: 14px !important; height: 14px !important; padding: 0 !important; border-radius: 50% !important; background: var(--m-accent) !important; background-color: var(--m-accent) !important; background-image: none !important; border: 0 !important; outline: 0 !important; box-shadow: none !important; filter: none !important; }
        #${MODAL_ID} .st-rcg-diag-ta { width: 100% !important; height: 240px !important; padding: 8px 10px !important; border-radius: 7px !important; border: 1px solid rgba(128, 128, 128, 0.22) !important; background: var(--m-surf) !important; color: var(--m-text) !important; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important; font-size: 11px !important; line-height: 1.45 !important; resize: none !important; outline: none !important; }
        #${MODAL_ID} .st-rcg-row { display: flex; align-items: center; gap: 6px; }
        #${MODAL_ID} .st-rcg-mbtn { height: 30px; padding: 0 10px; border-radius: 6px; border: 1px solid rgba(128, 128, 128, 0.22); background: var(--m-surf); color: var(--m-text); font-size: 12px; cursor: pointer; white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; }
        #${MODAL_ID} .st-rcg-mbtn--sm { height: 26px; padding: 0 7px; font-size: 11px; }
        #${MODAL_ID} .st-rcg-mbtn--icon { width: 26px; height: 26px; padding: 0; }
        #${MODAL_ID} .st-rcg-mbtn--primary { border-color: transparent; background: var(--m-accent); color: var(--m-on-accent, #ffffff); font-weight: 600; }
        #${MODAL_ID} .st-rcg-mbtn--danger { color: #d9535e; border-color: rgba(217, 83, 94, 0.34); }
        #${MODAL_ID} .st-rcg-seg { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
        #${MODAL_ID} .st-rcg-seg--3 { grid-template-columns: 1fr 1fr 1fr; }
        #${MODAL_ID} .st-rcg-preset-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 5px; }
        #${MODAL_ID} .st-rcg-preset-btn { height: 28px; padding: 0 4px; font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--m-text); font-weight: 500; }
        #${MODAL_ID} .st-rcg-preset-btn--empty { border-color: rgba(128, 128, 128, 0.1); background: rgba(128, 128, 128, 0.045); color: var(--m-muted); font-weight: 400; opacity: 0.66; }
        #${MODAL_ID} .st-rcg-preset-btn.is-on { border-color: var(--m-accent); background: rgba(var(--st-rcg-accent-rgb, 196, 137, 154), 0.15); color: var(--m-accent); font-weight: 600; opacity: 1; }
        #${MODAL_ID} .st-rcg-link-btn { border: none; background: transparent; color: var(--m-accent); font-size: 11.5px; font-weight: 600; padding: 0 2px; cursor: pointer; flex-shrink: 0; }
        #${MODAL_ID} .st-rcg-link-btn--danger { color: #d9535e; }
        #${MODAL_ID} .st-rcg-plist-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11.5px; color: var(--m-muted); padding: 0 1px; }
        #${MODAL_ID} .st-rcg-preset-mgr { display: flex; flex-direction: column; gap: 6px; padding: 8px; margin-top: 2px; border-radius: 8px; background: var(--m-surf); border: 1px solid var(--m-border); }
        #${MODAL_ID} .st-rcg-media-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
        #${MODAL_ID} .st-rcg-media-card { display: flex; flex-direction: column; gap: 7px; padding: 8px; border-radius: 8px; background: var(--m-surf); border: 1px solid var(--m-border); min-width: 0; }
        #${MODAL_ID} .st-rcg-media-top { display: flex; align-items: center; gap: 7px; min-width: 0; }
        #${MODAL_ID} .st-rcg-media-empty { width: 32px; height: 32px; border-radius: 50%; background: rgba(128, 128, 128, 0.13); color: var(--m-muted); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; cursor: pointer; }
        #${MODAL_ID} .st-rcg-media-empty--wp { width: 40px; height: 28px; border-radius: 5px; }
        #${MODAL_ID} .st-rcg-media-meta { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1 1 auto; }
        #${MODAL_ID} .st-rcg-media-name { font-size: 12px; font-weight: 600; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        #${MODAL_ID} .st-rcg-media-sub { font-size: 10.5px; color: var(--m-muted); line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        #${MODAL_ID} .st-rcg-media-acts { display: flex; align-items: center; gap: 4px; }
        #${MODAL_ID} .st-rcg-media-acts .st-rcg-mbtn--xs { height: 24px; padding: 0 6px; font-size: 11px; border-radius: 5px; }
        #${MODAL_ID} .st-rcg-media-acts .st-rcg-mbtn--xs.is-on { border-color: var(--m-accent); color: var(--m-accent); font-weight: 600; }
        #${MODAL_ID} .st-rcg-slider-group { display: flex; flex-direction: column; gap: 5px; padding: 7px 10px; border-radius: 8px; background: var(--m-surf); border: 1px solid var(--m-border); }
        #${MODAL_ID} .st-rcg-srow { display: flex; align-items: center; gap: 8px; min-height: 24px; }
        #${MODAL_ID} .st-rcg-slabel { width: 62px; flex-shrink: 0; font-size: 11.5px; color: var(--m-muted); white-space: nowrap; }
        #${MODAL_ID} .st-rcg-srow input[type="range"] { flex: 1 1 0 !important; min-width: 0 !important; }
        #${MODAL_ID} .st-rcg-sval { width: 32px; flex-shrink: 0; text-align: right; font-size: 11.5px; color: var(--m-muted); font-variant-numeric: tabular-nums; }
        #${MODAL_ID} .st-rcg-seg-btn { height: 30px; border-radius: 6px; border: 1px solid rgba(128, 128, 128, 0.22); background: var(--m-surf); color: var(--m-muted); font-size: 11.5px; cursor: pointer; }
        #${MODAL_ID} .st-rcg-seg-btn.is-on { border-color: var(--m-accent); color: var(--m-accent); font-weight: 600; }
        #${MODAL_ID} .st-rcg-toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 8px; border-radius: 7px; background: var(--m-surf); font-size: 12px; cursor: pointer; }
        #${MODAL_ID} .st-rcg-switch { width: 34px; height: 19px; border-radius: 999px; background: rgba(128, 128, 128, 0.34); position: relative; flex-shrink: 0; transition: background-color 0.16s ease; }
        #${MODAL_ID} .st-rcg-switch::after { content: ""; position: absolute; top: 2.5px; left: 2.5px; width: 14px; height: 14px; border-radius: 50%; background: #ffffff; transition: transform 0.16s ease; }
        #${MODAL_ID} .st-rcg-toggle-row[data-on="true"] .st-rcg-switch { background: var(--m-accent); }
        #${MODAL_ID} .st-rcg-toggle-row[data-on="true"] .st-rcg-switch::after { transform: translateX(15px); }
        #${MODAL_ID} .st-rcg-plist { display: flex; flex-direction: column; gap: 6px; }
        #${MODAL_ID} .st-rcg-pitem-wrap { display: flex; flex-direction: column; gap: 6px; padding: 6px 8px; border-radius: 8px; background: var(--m-surf); border: 1px solid rgba(128, 128, 128, 0.16); }
        #${MODAL_ID} .st-rcg-pitem { display: flex; align-items: center; gap: 7px; }
        #${MODAL_ID} .st-rcg-pthumb { width: 34px; height: 34px; border-radius: 6px; object-fit: cover; flex-shrink: 0; background: rgba(128, 128, 128, 0.16); }
        #${MODAL_ID} .st-rcg-pthumb--pick { cursor: pointer; }
        #${MODAL_ID} .st-rcg-av-thumb { width: 32px; height: 32px; border-radius: 50%; }
        #${MODAL_ID} .st-rcg-wp-thumb { width: 40px; height: 28px; border-radius: 5px; }
        #${MODAL_ID} .st-rcg-ptitle { flex: 1 1 auto; min-width: 0; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        #${MODAL_ID} .st-rcg-pedit { display: flex; flex-direction: column; gap: 6px; padding-top: 6px; border-top: 1px solid var(--m-border); }
        #${MODAL_ID} .st-rcg-plist-acts { display: inline-flex; align-items: center; gap: 10px; flex-shrink: 0; }
        #${MODAL_ID} .st-rcg-mtoast-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-shrink: 0; }
        #${MODAL_ID} .st-rcg-mtoast-bar:empty { display: none; }
        #${MODAL_ID} .st-rcg-mtoast { flex: 1 1 auto; min-width: 0; font-size: 11px; line-height: 1.4; color: var(--m-accent); padding: 2px 2px 0; }
        #${MODAL_ID} .st-rcg-mfoot { padding: 10px 14px; border-top: 1px solid var(--m-border); display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-shrink: 0; }
        #${MODAL_ID} .st-rcg-mfoot-left { display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1 1 auto; }
        #${MODAL_ID} .st-rcg-ver { font-size: 10.5px; color: var(--m-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        @media (max-width: 315px) {
            #${MODAL_ID} .st-rcg-media-grid { grid-template-columns: 1fr; }
        }
        @media (max-height: 440px) {
            #${MODAL_ID} { padding: 6px; }
            #${MODAL_ID} .st-rcg-mhead,
            #${MODAL_ID} .st-rcg-mfoot { padding: 7px 12px; }
            #${MODAL_ID} .st-rcg-mtabs { margin-top: 6px; }
        }

        /* === 开屏展示期间彻底隐藏原生红大脑 #preloader 与插件启动弹条 #toast-container === */
        html.${HTML_SPLASH_OPEN_CLS} #preloader,
        html.${HTML_SPLASH_OPEN_CLS} #loader,
        html.${HTML_SPLASH_OPEN_CLS} #loader .splash-logo,
        html.${HTML_SPLASH_OPEN_CLS} #loader .splash-message,
        html.${HTML_SPLASH_OPEN_CLS} #load-spinner,
        html.${HTML_SPLASH_OPEN_CLS} #toast-container { opacity: 0 !important; visibility: hidden !important; pointer-events: none !important; }

        /* === 午夜橱窗 · 黑胶唱片墙开屏遮罩（全屏物理底边负延展零缝隙 + 下沉聚拢构图 + 水平短进度线跳过） === */
        html #${SPLASH_ID},
        #${SPLASH_ID} { position: fixed !important; inset: 0 !important; top: 0 !important; left: 0 !important; right: 0 !important; bottom: 0 !important; width: 100vw !important; height: 100lvh !important; min-width: 100vw !important; min-height: 100dvh !important; max-width: none !important; max-height: none !important; margin: 0 !important; padding: 0 !important; border: none !important; z-index: 2147483647 !important; background: #000000 !important; background-color: #000000 !important; color: #f5f5f7 !important; display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: flex-start !important; overflow: hidden !important; visibility: visible !important; content-visibility: visible !important; contain: none !important; pointer-events: auto !important; user-select: none !important; -webkit-user-select: none !important; opacity: 1 !important; transform: none !important; filter: none !important; transition: opacity 0.26s ease; text-shadow: none !important; }
        #${SPLASH_ID}::before { content: "" !important; position: fixed !important; inset: -60px !important; background: #000000 !important; z-index: -1 !important; pointer-events: none !important; }
        #${SPLASH_ID} * { box-sizing: border-box !important; text-shadow: none !important; }
        html #${SPLASH_ID}.is-leaving,
        #${SPLASH_ID}.is-leaving { opacity: 0 !important; pointer-events: none !important; }
        #${SPLASH_ID} .syoki-sp-stage { width: 100% !important; max-width: min(440px, calc((100dvh - 178px) * 0.6667)) !important; height: 100dvh !important; max-height: 100lvh !important; display: flex !important; flex-direction: column !important; justify-content: flex-start !important; position: relative !important; background: #000000 !important; visibility: visible !important; opacity: 1 !important; }
        #${SPLASH_ID} .syoki-sp-wall-wrap { position: relative !important; width: 100% !important; aspect-ratio: 4 / 6 !important; height: auto !important; overflow: hidden !important; flex-shrink: 0 !important; background: #000000 !important; visibility: visible !important; opacity: 1 !important; }
        #${SPLASH_ID} .syoki-sp-wall-img { width: 100% !important; height: 100% !important; object-fit: contain !important; object-position: center top !important; display: block !important; visibility: visible !important; content-visibility: visible !important; opacity: 1 !important; border: none !important; border-radius: 0 !important; margin: 0 !important; padding: 0 !important; }
        #${SPLASH_ID} .syoki-sp-wall-fallback { width: 100% !important; height: 100% !important; display: grid !important; grid-template-columns: repeat(4, 1fr) !important; grid-template-rows: repeat(6, 1fr) !important; gap: 0 !important; background: #000000 !important; }
        #${SPLASH_ID} .syoki-sp-fb-cell { background: #141418 !important; }
        #${SPLASH_ID} .syoki-sp-fb-cell--tint { background: rgba(var(--st-rcg-accent-rgb, 190, 134, 159), 0.24) !important; }
        #${SPLASH_ID} .syoki-sp-fb-cell--void { background: #000000 !important; }
        #${SPLASH_ID} .syoki-sp-sheen { position: absolute !important; inset: -20% !important; pointer-events: none !important; z-index: 1 !important; background: linear-gradient(115deg, transparent 38%, rgba(255, 255, 255, 0.048) 50%, transparent 62%) !important; transform: translate3d(-120%, 0, 0); animation: syokiWallSheen 4.2s ease-in-out infinite; }
        @keyframes syokiWallSheen { 0% { transform: translate3d(-110%, 0, 0); } 68%, 100% { transform: translate3d(110%, 0, 0); } }
        /* 下半区下沉聚拢杂志构图（破除中间呆板三等分，大标题视觉左轴 -1.5px 光学对齐，无横贯长线） */
        #${SPLASH_ID} .syoki-sp-lower { flex: 1 1 auto !important; width: 100% !important; min-height: 0 !important; display: flex !important; flex-direction: column !important; justify-content: flex-end !important; padding: 8px 22px max(20px, env(safe-area-inset-bottom, 20px)) !important; background: #000000 !important; }
        #${SPLASH_ID} .syoki-sp-editorial { position: relative !important; z-index: 3 !important; margin: 0 0 28px 0 !important; padding: 0 !important; display: flex !important; align-items: flex-end !important; justify-content: space-between !important; gap: 14px !important; flex: 0 0 auto !important; width: 100% !important; }
        #${SPLASH_ID} .syoki-sp-left { display: flex !important; flex-direction: column !important; align-items: flex-start !important; gap: 8px !important; min-width: 0 !important; max-width: 56% !important; }
        #${SPLASH_ID} .syoki-sp-title { margin-left: -1.5px !important; font-size: 35px !important; font-weight: 700 !important; line-height: 1.13 !important; letter-spacing: -0.01em !important; color: #ffffff !important; white-space: pre-line !important; word-break: break-word !important; }
        #${SPLASH_ID} .syoki-sp-author { font-size: 11.5px !important; font-weight: 400 !important; line-height: 1.25 !important; color: rgba(255, 255, 255, 0.54) !important; letter-spacing: 0.02em !important; overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important; max-width: 100% !important; }
        #${SPLASH_ID} .syoki-sp-right { display: flex !important; flex-direction: column !important; align-items: flex-end !important; gap: 0 !important; text-align: right !important; min-width: 0 !important; max-width: 44% !important; }
        #${SPLASH_ID} .syoki-sp-date { font-size: 15.5px !important; font-weight: 500 !important; line-height: 1.15 !important; letter-spacing: 0.04em !important; color: rgba(255, 255, 255, 0.82) !important; font-variant-numeric: tabular-nums !important; white-space: nowrap !important; margin-bottom: 7px !important; }
        #${SPLASH_ID} .syoki-sp-line { font-size: 11.5px !important; font-weight: 400 !important; line-height: 1.4 !important; color: rgba(255, 255, 255, 0.6) !important; letter-spacing: 0.04em !important; max-width: 100% !important; overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important; }
        #${SPLASH_ID} .syoki-sp-line--sub { margin-top: 2px !important; font-size: 11px !important; line-height: 1.25 !important; color: rgba(255, 255, 255, 0.46) !important; letter-spacing: 0.03em !important; }
        /* 第三落款层：左下单行纯文字落款（无小Logo，支持留空隐藏） + 右下极简水平短进度线跳过（无商业胶囊框） */
        #${SPLASH_ID} .syoki-sp-foot { width: 100% !important; padding: 0 !important; display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 12px !important; min-height: 24px !important; flex-shrink: 0 !important; }
        #${SPLASH_ID} .syoki-sp-imprint { font-size: 10.5px !important; font-weight: 400 !important; line-height: 1.2 !important; color: rgba(255, 255, 255, 0.38) !important; letter-spacing: 0.08em !important; overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important; max-width: 62% !important; }
        #${SPLASH_ID} .syoki-sp-skip { height: 28px !important; padding: 0 2px 0 10px !important; border: none !important; border-radius: 0 !important; background: transparent !important; color: rgba(255, 255, 255, 0.68) !important; font-size: 11px !important; font-weight: 400 !important; line-height: 1 !important; display: inline-flex !important; align-items: center !important; justify-content: flex-end !important; gap: 8px !important; cursor: pointer !important; flex-shrink: 0 !important; touch-action: manipulation !important; }
        #${SPLASH_ID} .syoki-sp-skip-track { width: 28px !important; height: 1px !important; background: rgba(255, 255, 255, 0.18) !important; position: relative !important; overflow: hidden !important; flex-shrink: 0 !important; pointer-events: none !important; }
        #${SPLASH_ID} .syoki-sp-skip-fill { position: absolute !important; top: 0 !important; left: 0 !important; bottom: 0 !important; width: 20%; background: rgba(255, 255, 255, 0.8) !important; transition: width 0.14s linear !important; pointer-events: none !important; }
        #${SPLASH_ID} .syoki-sp-skip-txt { letter-spacing: 0.12em !important; pointer-events: none !important; }
        #${SPLASH_ID} .syoki-sp-skip-arr { font-size: 11.5px !important; color: rgba(255, 255, 255, 0.44) !important; margin-left: -3px !important; pointer-events: none !important; }
        @media (max-height: 700px) {
            #${SPLASH_ID} .syoki-sp-editorial { margin-bottom: 16px !important; }
            #${SPLASH_ID} .syoki-sp-title { font-size: 29px !important; }
            #${SPLASH_ID} .syoki-sp-date { font-size: 14.5px !important; }
        }
        /* === 装扮弹窗「开屏」页浓缩调音组件（5 档混排 + 20px 无勾呼吸色芯圆点 + 暗房柔光胶囊 + 折叠文案抽屉） === */
        #${MODAL_ID} .st-rcg-seg--5 { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; }
        #${MODAL_ID} .syoki-sp-tone-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 10px; border-radius: 8px; background: var(--m-surf); border: 1px solid var(--m-border); }
        #${MODAL_ID} .syoki-sp-dots { display: inline-flex; align-items: center; gap: 10px; flex-wrap: nowrap; }
        #${MODAL_ID} .syoki-tone-dot { width: 20px; height: 20px; padding: 0; border-radius: 50%; border: 1px solid rgba(128, 128, 128, 0.28); cursor: pointer; position: relative; flex-shrink: 0; background: transparent; touch-action: manipulation; }
        #${MODAL_ID} .syoki-tone-dot::before { content: ""; position: absolute; inset: -5px; border-radius: 50%; }
        #${MODAL_ID} .syoki-tone-dot.is-on::after { content: ""; position: absolute; inset: -3.5px; border-radius: 50%; border: 1.35px solid var(--m-text); opacity: 0.84; pointer-events: none; }
        #${MODAL_ID} .syoki-dr-chip { height: 26px; padding: 0 10px; border-radius: 999px; border: 1px solid rgba(128, 128, 128, 0.24); background: transparent; color: var(--m-muted); font-size: 11px; line-height: 1; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; white-space: nowrap; flex-shrink: 0; }
        #${MODAL_ID} .syoki-dr-chip.is-on { border-color: var(--m-accent); background: rgba(var(--st-rcg-accent-rgb, 196, 137, 154), 0.15); color: var(--m-accent); font-weight: 600; }
        #${MODAL_ID} .syoki-fold-btn { width: 100%; height: 32px; padding: 0 10px; border-radius: 7px; border: 1px solid var(--m-border); background: var(--m-surf); color: var(--m-text); font-size: 12px; display: flex; align-items: center; justify-content: space-between; cursor: pointer; }
        #${MODAL_ID} .syoki-fold-arrow { display: inline-flex; align-items: center; color: var(--m-muted); transition: transform 0.16s ease; }
        #${MODAL_ID} .syoki-fold-btn[data-open="true"] .syoki-fold-arrow { transform: rotate(90deg); }
        #${MODAL_ID} .syoki-fold-box { display: flex; flex-direction: column; gap: 8px; padding: 9px 10px; border-radius: 8px; background: var(--m-surf); border: 1px solid var(--m-border); }
        /* === 酒馆扩展菜单内嵌抽屉（全节点发光字影隔离 + 零原生控件） === */
        #${EXT_DRAWER_ID},
        #${EXT_DRAWER_ID} * { text-shadow: none !important; }
        #${EXT_DRAWER_ID} .syoki-ext-box { display: flex; flex-direction: column; gap: 8px; padding: 8px 4px 4px; font-size: 12.5px; }
        #${EXT_DRAWER_ID} .syoki-ext-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 10px; border-radius: 8px; background: rgba(128, 128, 128, 0.1); cursor: pointer; user-select: none; }
        #${EXT_DRAWER_ID} .syoki-ext-sw { width: 34px; height: 19px; border-radius: 999px; background: rgba(128, 128, 128, 0.36); position: relative; flex-shrink: 0; transition: background-color 0.16s ease; }
        #${EXT_DRAWER_ID} .syoki-ext-sw::after { content: ""; position: absolute; top: 2.5px; left: 2.5px; width: 14px; height: 14px; border-radius: 50%; background: #ffffff; transition: transform 0.16s ease; }
        #${EXT_DRAWER_ID} .syoki-ext-row[data-on="true"] .syoki-ext-sw { background: var(--st-rcg-accent, #c4899a); }
        #${EXT_DRAWER_ID} .syoki-ext-row[data-on="true"] .syoki-ext-sw::after { transform: translateX(15px); }
        #${EXT_DRAWER_ID} .syoki-ext-btns { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; }
        #${EXT_DRAWER_ID} .syoki-ext-btn { height: 30px !important; padding: 0 6px !important; border-radius: 6px !important; border: 1px solid rgba(128, 128, 128, 0.24) !important; background: rgba(128, 128, 128, 0.08) !important; color: inherit !important; font-size: 11.5px !important; line-height: 1 !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; cursor: pointer !important; white-space: nowrap !important; }
        #${EXT_DRAWER_ID} .syoki-ext-note { font-size: 11px; opacity: 0.68; line-height: 1.4; padding: 0 2px; }
        /* === 资料页底部折叠式低频主题样式包栏 === */
        #${MODAL_ID} .syoki-theme-shelf { display: flex; flex-direction: column; gap: 5px; margin-top: 2px; }
        #${MODAL_ID} .syoki-theme-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 9px; border-radius: 7px; background: var(--m-surf); border: 1px solid rgba(128, 128, 128, 0.18); cursor: pointer; }
        #${MODAL_ID} .syoki-theme-item.is-on { border-color: var(--m-accent); background: rgba(var(--st-rcg-accent-rgb, 196, 137, 154), 0.14); }
        #${MODAL_ID} .syoki-theme-meta { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1 1 auto; }
        #${MODAL_ID} .syoki-theme-title { font-size: 12px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        #${MODAL_ID} .syoki-theme-sub { font-size: 10.5px; color: var(--m-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        @media (hover: hover) and (pointer: fine) {
            #${SPLASH_ID} .syoki-sp-skip:hover { color: #ffffff !important; }
            .st-rcg-shortcut-btn:hover { background: var(--rcg-fill-deep); }
            .st-rcg-top-icon:hover { opacity: 1; }
            .st-rcg-pin-btn:hover { opacity: 0.85; }
            .st-rcg-body-inner > .recentChat .menu_button:hover,
            .st-rcg-body-inner > .recentChat button:hover { opacity: 0.92 !important; }
        }
    `;
    }

    function clearTimerList(list) {
        while (list.length) {
            hostWin.clearTimeout(list.pop());
        }
    }

    function clearRafList(list) {
        while (list.length) {
            hostWin.cancelAnimationFrame(list.pop());
        }
    }

    function clearAvatarObservers() {
        while (avatarObservers.length) {
            try { avatarObservers.pop().disconnect(); } catch (e) { /* ignore */ }
        }
        trackedHeaders.length = 0;
    }

    // ========= 首页自动置顶控制 =========
    function scheduleLandingScrollTop() {
        if (destroyed || userScrolledLanding) return;
        const chatEl = pdoc.getElementById('chat');
        if (!chatEl || !chatEl.querySelector('.welcomePanel')) return;

        const pinTop = () => {
            if (destroyed || userScrolledLanding) return;
            const c = pdoc.getElementById('chat');
            if (!c || !c.querySelector('.welcomePanel')) return;
            const cands = getHomeScrollCandidates();
            for (let i = 0; i < cands.length; i++) {
                if ((Number(cands[i].scrollTop) || 0) > 0) {
                    cands[i].scrollTop = 0;
                }
            }
        };

        pinTop();
        if (topLockRaf) hostWin.cancelAnimationFrame(topLockRaf);
        topLockRaf = hostWin.requestAnimationFrame(() => {
            topLockRaf = 0;
            pinTop();
        });
        clearTimerList(topLockTimers);
        [80, 220, 480, 900].forEach(ms => {
            topLockTimers.push(hostWin.setTimeout(pinTop, ms));
        });
    }

    const onUserInteractChat = (e) => {
        if (destroyed || !lastIsHomeState) return;
        if (cardScrollSettleTimers.length > 0 && (e.type === 'wheel' || e.type === 'touchstart')) {
            clearTimerList(cardScrollSettleTimers);
        }
        if (userScrolledLanding) return;
        const chatEl = pdoc.getElementById('chat');
        if (!chatEl || !chatEl.contains(e.target)) return;
        if (lastWelcomePanelRef && lastWelcomePanelRef.isConnected) {
            userScrolledLanding = true;
            if (topLockRaf) { hostWin.cancelAnimationFrame(topLockRaf); topLockRaf = 0; }
            clearTimerList(topLockTimers);
        }
    };
    function getHomeScrollCandidates() {
        return [
            pdoc.getElementById('chat'),
            pdoc.getElementById('sheld'),
            pdoc.querySelector('#chat .welcomePanel'),
            pdoc.scrollingElement,
            pdoc.documentElement,
            pdoc.body,
        ].filter(Boolean);
    }

    function getHomeMaxScrollTop() {
        const cands = getHomeScrollCandidates();
        let maxTop = 0;
        for (let i = 0; i < cands.length; i++) {
            const st = Number(cands[i].scrollTop) || 0;
            if (st > maxTop) {
                maxTop = st;
                lastHomeScroller = cands[i];
            }
        }
        return maxTop;
    }

    function getActiveHomeScroller() {
        getHomeMaxScrollTop();
        if (lastHomeScroller && lastHomeScroller.isConnected) return lastHomeScroller;
        return pdoc.getElementById('chat');
    }

    function scrollHomeAllToTop() {
        lastHomeScrollTop = 0;
        const cands = getHomeScrollCandidates();
        for (let i = 0; i < cands.length; i++) {
            const el = cands[i];
            if ((Number(el.scrollTop) || 0) > 0) {
                try {
                    if (typeof el.scrollTo === 'function') {
                        el.scrollTo({ top: 0, behavior: 'smooth' });
                    } else {
                        el.scrollTop = 0;
                    }
                } catch (err) {
                    el.scrollTop = 0;
                }
            }
        }
    }

    const onHomeChatScroll = (e) => {
        if (destroyed || !lastIsHomeState) return;
        const t = e?.target;
        if (!t) return;
        const scroller = (t === pdoc) ? (pdoc.scrollingElement || pdoc.documentElement) : t;
        if (!scroller || scroller.nodeType !== 1) return;
        const isKnownScroller = (
            scroller.id === 'chat' ||
            scroller.id === 'sheld' ||
            scroller === lastWelcomePanelRef ||
            scroller === pdoc.scrollingElement ||
            scroller === pdoc.documentElement ||
            scroller === pdoc.body ||
            Boolean(scroller.classList?.contains('welcomePanel'))
        );
        if (!isKnownScroller) return;
        lastHomeScrollEventTs = Date.now();
        if (!lastWelcomePanelRef || !lastWelcomePanelRef.isConnected) return;
        const st = Number(scroller.scrollTop) || 0;
        if (st > 0) lastHomeScroller = scroller;
        // 慢速后端删档/重命名销毁重建欢迎页瞬间会产生 scrollTop=0 的高度坍缩事件，保护期内绝不覆盖真实滚动快照
        if (st < 4 && (pendingActionScrollTop > 0 || isCardActionActive())) {
            return;
        }
        lastHomeScrollTop = st;
    };
    pdoc.addEventListener('scroll', onHomeChatScroll, { passive: true, capture: true });
    pdoc.addEventListener('touchstart', onUserInteractChat, { passive: true, capture: true });
    pdoc.addEventListener('wheel', onUserInteractChat, { passive: true, capture: true });
    pdoc.addEventListener('pointerdown', onUserInteractChat, { passive: true, capture: true });

    // ========= Avatar Focus 裁剪与缩放读取 =========
    function safeDecode(str) {
        try { return decodeURIComponent(str); } catch (e) { return str; }
    }

    function extractAvatarFileName(rawUrl) {
        if (!rawUrl || typeof rawUrl !== 'string') return '';
        const cleaned = rawUrl.replace(/^url\(["']?|["']?\)$/g, '').trim();
        if (!cleaned || /^(?:blob:|data:)/i.test(cleaned)) return '';
        try {
            const u = new URL(cleaned, hostWin.location?.href || 'http://localhost/');
            const fileParam = u.searchParams.get('file');
            if (fileParam) return safeDecode(fileParam).split('/').pop().trim();
            return safeDecode(u.pathname.split('/').pop() || '').trim();
        } catch (e) {
            const m = cleaned.match(/[?&]file=([^&]+)/i);
            if (m) return safeDecode(m[1]).split('/').pop().trim();
            return safeDecode(cleaned.split('?')[0].split('/').pop() || '').trim();
        }
    }

    function isOffscreenPos(pos) {
        const nums = String(pos || '').match(/-?\d+(?:\.\d+)?(?=px)/gi);
        return Boolean(nums && nums.some((n) => Math.abs(parseFloat(n)) > 400));
    }

    function isNonDefaultPos(pos) {
        const s = String(pos || '').trim().toLowerCase();
        if (!s || isOffscreenPos(s)) return false;
        return s !== '50% 50%' && s !== 'center center' && s !== 'center' && s !== '0% 0%';
    }

    function normalizeScale(raw) {
        const n = Number(raw);
        if (!Number.isFinite(n) || n <= 0) return 1;
        return n > 10 ? n / 100 : n;
    }

    function sanitizeScaleTransform(tf) {
        const s = String(tf || '').trim();
        if (!s || s === 'none') return '';
        const m = s.match(/^scale\(\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
        if (m) {
            const sc = normalizeScale(parseFloat(m[1]));
            if (sc >= 0.5 && sc <= 5 && Math.abs(sc - 1) > 0.01) {
                return `scale(${Number(sc.toFixed(3))})`;
            }
            return '';
        }
        const mm = s.match(/^matrix\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/i);
        if (mm) {
            const a = parseFloat(mm[1]);
            const b = parseFloat(mm[2]);
            const c = parseFloat(mm[3]);
            const d = parseFloat(mm[4]);
            const tx = parseFloat(mm[5]);
            const ty = parseFloat(mm[6]);
            if (Math.abs(b) < 0.01 && Math.abs(c) < 0.01 && Math.abs(tx) <= 12 && Math.abs(ty) <= 12 && Math.abs(a - d) < 0.05) {
                const sc = normalizeScale(a);
                if (sc >= 0.5 && sc <= 5 && Math.abs(sc - 1) > 0.01) {
                    return `scale(${Number(sc.toFixed(3))})`;
                }
            }
        }
        return '';
    }

    function formatCoord(v, fallback = '50%') {
        if (v === undefined || v === null || v === '') return fallback;
        if (typeof v === 'number' && Number.isFinite(v)) {
            return `${Math.max(0, Math.min(100, v))}%`;
        }
        const s = String(v).trim();
        if (!s) return fallback;
        if (/^-?[\d.]+$/.test(s)) {
            return `${Math.max(0, Math.min(100, parseFloat(s)))}%`;
        }
        return s;
    }

    function getAvatarFocusConfig() {
        try {
            const ext = hostWin.SillyTavern?.getContext?.()?.extensionSettings;
            if (!ext || typeof ext !== 'object') return null;
            if (ext['sillytavern-avatar-focus'] && typeof ext['sillytavern-avatar-focus'] === 'object') {
                return ext['sillytavern-avatar-focus'];
            }
            for (const [k, v] of Object.entries(ext)) {
                if (v && typeof v === 'object' && v.positions && typeof v.positions === 'object' &&
                    ('avatarRevisions' in v || 'libraryActive' in v || /avatar.?focus/i.test(k))) {
                    return v;
                }
            }
        } catch (e) { /* ignore */ }
        return null;
    }

    function parseAfEntry(entry) {
        if (entry == null) return null;
        if (typeof entry === 'string') {
            const s = entry.trim();
            return (s && !isOffscreenPos(s)) ? { pos: s, transform: '', origin: '' } : null;
        }
        if (Array.isArray(entry) && entry.length >= 2) {
            const pos = `${formatCoord(entry[0])} ${formatCoord(entry[1])}`;
            const sc = entry.length >= 3 ? normalizeScale(entry[2]) : 1;
            const tf = (sc >= 0.5 && sc <= 5 && Math.abs(sc - 1) > 0.01) ? `scale(${Number(sc.toFixed(3))})` : '';
            return { pos, transform: tf, origin: tf ? pos : '' };
        }
        if (typeof entry === 'object') {
            let pos = '';
            const rawPos = entry.objectPosition ?? entry.position ?? entry.pos;
            if (typeof rawPos === 'string' && rawPos.trim() && !isOffscreenPos(rawPos)) {
                pos = rawPos.trim();
            } else {
                const x = entry.x ?? entry.posX ?? entry.ox ?? entry.left ?? entry.focalX;
                const y = entry.y ?? entry.posY ?? entry.oy ?? entry.top ?? entry.focalY;
                if (x !== undefined || y !== undefined) {
                    pos = `${formatCoord(x)} ${formatCoord(y)}`;
                }
            }
            let tf = sanitizeScaleTransform(entry.transform);
            if (!tf) {
                const sc = normalizeScale(entry.scale ?? entry.zoom ?? entry.s ?? 1);
                if (sc >= 0.5 && sc <= 5 && Math.abs(sc - 1) > 0.01) {
                    tf = `scale(${Number(sc.toFixed(3))})`;
                }
            }
            if (pos || tf) {
                const finalPos = pos || '50% 50%';
                return { pos: finalPos, transform: tf, origin: tf ? finalPos : '' };
            }
        }
        return null;
    }

    function lookupAfCrop(fileName) {
        if (!fileName) return null;
        const cfg = getAvatarFocusConfig();
        if (!cfg || cfg.enabled === false) return null;

        const candidates = [];
        const push = (k) => { if (k && !candidates.includes(k)) candidates.push(k); };
        for (const pfx of ['avatar', 'char', 'character']) {
            const bk = `${pfx}:${fileName}`;
            const lib = cfg.libraryActive?.[bk] || '';
            if (lib) push(`${bk}::library::${lib}`);
            push(bk);
        }
        const bareLib = cfg.libraryActive?.[fileName] || '';
        if (bareLib) push(`${fileName}::library::${bareLib}`);
        push(fileName);
        push(encodeURIComponent(fileName));

        let found = null;
        for (const bucketName of ['positions', 'focus', 'focuses', 'focalPoints', 'crops', 'frames', 'transforms']) {
            const bucket = cfg[bucketName];
            if (!bucket || typeof bucket !== 'object') continue;
            for (const ck of candidates) {
                if (Object.prototype.hasOwnProperty.call(bucket, ck)) {
                    const parsed = parseAfEntry(bucket[ck]);
                    if (parsed) { found = parsed; break; }
                }
            }
            if (found) break;
        }

        if (!found && cfg.positions && typeof cfg.positions === 'object') {
            const low = fileName.toLowerCase();
            for (const [k, v] of Object.entries(cfg.positions)) {
                if (k.includes('::library::')) continue;
                const kn = extractAvatarFileName(k) || safeDecode(k).split(/[:/]/).pop().trim();
                if (kn && kn.toLowerCase() === low) {
                    const parsed = parseAfEntry(v);
                    if (parsed) { found = parsed; break; }
                }
            }
        }

        let filter = '';
        if (cfg.saturations && typeof cfg.saturations === 'object') {
            for (const ck of candidates) {
                if (Number.isFinite(Number(cfg.saturations[ck]))) {
                    const sat = Number(cfg.saturations[ck]);
                    if (sat !== 100) filter = `saturate(${sat}%)`;
                    break;
                }
            }
        }

        let rev = '';
        if (cfg.avatarRevisions && typeof cfg.avatarRevisions === 'object') {
            const r = cfg.avatarRevisions[`avatar:${fileName}`] ?? cfg.avatarRevisions[`char:${fileName}`] ?? cfg.avatarRevisions[fileName];
            if (r !== undefined && r !== null && String(r).trim() !== '') rev = String(r).trim();
        }

        if (!found && !filter && !rev) return null;
        return {
            pos: found?.pos || '',
            transform: found?.transform || '',
            origin: found?.origin || '',
            filter,
            rev,
        };
    }

    function appendRevToUrl(rawUrl, rev) {
        if (!rawUrl || !rev || /^(?:blob:|data:)/i.test(rawUrl) || /[?&](?:v|rev|t)=/i.test(rawUrl)) {
            return rawUrl;
        }
        return `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}v=${encodeURIComponent(rev)}`;
    }

    function readOrigImgFallback(origImg) {
        if (!origImg) return null;
        try {
            const cs = hostWin.getComputedStyle(origImg);
            const rawPos = origImg.style.objectPosition || cs?.objectPosition || '';
            const pos = isNonDefaultPos(rawPos) ? rawPos : '';
            const tf = sanitizeScaleTransform(origImg.style.transform || '');
            const filter = origImg.style.filter || (cs?.filter && cs.filter !== 'none' ? cs.filter : '');
            if (!pos && !tf && !filter) return null;
            return { pos: pos || '50% 20%', transform: tf, origin: tf ? (pos || '50% 50%') : '', filter, rev: '' };
        } catch (e) {
            return null;
        }
    }

    function applyFramingOnly(imgEl, pos, tf, origin, filter, isExpandedImg) {
        if (!imgEl) return;
        imgEl.style.setProperty('object-fit', 'cover', 'important');
        imgEl.style.setProperty('object-position', pos, 'important');
        if (tf) {
            imgEl.style.setProperty('transform', tf, 'important');
            imgEl.style.setProperty('transform-origin', origin, 'important');
            if (isExpandedImg && imgEl.parentElement && imgEl.parentElement.classList.contains('avatar')) {
                const av = imgEl.parentElement;
                const clipVal = 'inset(0 round 5px)';
                av.style.setProperty('-webkit-clip-path', clipVal, 'important');
                av.style.setProperty('clip-path', clipVal, 'important');
            }
        } else {
            if (!isExpandedImg) {
                imgEl.style.setProperty('transform', 'none', 'important');
                imgEl.style.removeProperty('transform-origin');
            } else {
                imgEl.style.removeProperty('transform');
                imgEl.style.removeProperty('transform-origin');
                if (imgEl.parentElement && imgEl.parentElement.classList.contains('avatar')) {
                    imgEl.parentElement.style.removeProperty('-webkit-clip-path');
                    imgEl.parentElement.style.removeProperty('clip-path');
                }
            }
        }
        if (filter) {
            imgEl.style.setProperty('filter', filter, 'important');
        } else {
            imgEl.style.removeProperty('filter');
        }
    }

    function isPlaceholderAvatarSrc(rawUrl) {
        const s = String(rawUrl || '').trim();
        if (!s) return true;
        return /^data:image\/gif;base64,R0lGODlhAQAB/i.test(s);
    }

    function lookupCharAvatarThumbByName(charName) {
        const cn = String(charName || '').trim();
        if (!cn || cn === '?') return '';
        try {
            const ctx = hostWin.SillyTavern?.getContext?.();
            const chars = Array.isArray(ctx?.characters) ? ctx.characters : [];
            const hit = chars.find((c) => c && c.avatar && String(c.name || '').trim() === cn);
            if (hit && hit.avatar) {
                return `/thumbnail?type=avatar&file=${encodeURIComponent(hit.avatar)}`;
            }
        } catch (e) { /* ignore */ }
        return '';
    }

    function resolveRealAvatarSrc(imgEl, charName = '') {
        if (imgEl) {
            const cands = [
                imgEl.getAttribute?.('src'),
                imgEl.currentSrc,
                imgEl.dataset?.src,
                imgEl.getAttribute?.('data-src'),
                imgEl.getAttribute?.('data-lazy-src'),
            ];
            for (let i = 0; i < cands.length; i++) {
                const s = String(cands[i] || '').trim();
                if (s && !isPlaceholderAvatarSrc(s)) return s;
            }
        }
        return lookupCharAvatarThumbByName(charName);
    }

    function syncHeaderAvatar(entry) {
        if (destroyed || !entry || !entry.headerImg?.isConnected) return;
        const { origImg, headerImg, groupImgs, charName } = entry;
        const rawSrc = resolveRealAvatarSrc(origImg, charName) || resolveRealAvatarSrc(headerImg, charName);
        const fileName = extractAvatarFileName(rawSrc);

        const afCrop = lookupAfCrop(fileName);
        const origCrop = readOrigImgFallback(origImg);

        const finalSrc = rawSrc ? appendRevToUrl(rawSrc, afCrop?.rev || '') : '';
        if (finalSrc && headerImg.getAttribute('src') !== finalSrc) {
            headerImg.setAttribute('src', finalSrc);
        }

        const pos = afCrop?.pos || origCrop?.pos || '50% 20%';
        const tf = afCrop?.transform || origCrop?.transform || '';
        const origin = afCrop?.origin || origCrop?.origin || pos || '50% 50%';
        const filter = afCrop?.filter || origCrop?.filter || '';

        applyFramingOnly(headerImg, pos, tf, origin, filter, false);

        if (Array.isArray(groupImgs) && groupImgs.length > 0) {
            entry.syncingSelf = true;
            try {
                for (const subImg of groupImgs) {
                    if (subImg && subImg.isConnected) {
                        if (finalSrc && subImg.getAttribute('src') !== finalSrc) {
                            subImg.setAttribute('src', finalSrc);
                        }
                        applyFramingOnly(subImg, pos, tf, origin, filter, true);
                    }
                }
            } finally {
                entry.syncingSelf = false;
            }
        }
    }

    function resyncAllHeaders(forceHeroRebuild = false) {
        if (destroyed) return;
        trackedHeaders.forEach(syncHeaderAvatar);
        refreshHeroAndVinyl(forceHeroRebuild);
    }

    // ========= Native Welcome Panel Hiding & Shortcut Triggers =========
    function hideNativeWelcomeChrome(welcomePanel, listEl) {
        if (!welcomePanel || !listEl) return;
        if (welcomePanel.hidden) {
            welcomePanel.dataset.rcgRestoreHidden = '1';
            welcomePanel.hidden = false;
        }
        if (welcomePanel.style?.display === 'none' && welcomePanel.style.getPropertyPriority('display') === 'important') {
            welcomePanel.dataset.rcgRestoreDispImp = '1';
            welcomePanel.style.removeProperty('display');
        }
        const protectedSet = new Set();
        let cur = listEl;
        while (cur && cur !== welcomePanel) {
            protectedSet.add(cur);
            cur = cur.parentElement;
        }
        protectedSet.add(welcomePanel);

        if (!nativeVersionText) {
            const rawText = (welcomePanel.textContent || '').match(/(?:SillyTavern|TauriTavern)\s+[^\n\r]{3,40}/i);
            if (rawText) nativeVersionText = rawText[0].trim();
        }

        const walkHide = (parent) => {
            for (const child of Array.from(parent.children)) {
                if (child.id === HERO_ID || child.id === VINYL_ID) continue;
                if (child === listEl) continue;
                if (protectedSet.has(child)) {
                    walkHide(child);
                } else if (!child.classList.contains(NATIVE_HIDE_CLS)) {
                    child.classList.add(NATIVE_HIDE_CLS);
                }
            }
        };
        walkHide(welcomePanel);
    }

    function restoreNativeWelcomeChrome() {
        pdoc.querySelectorAll(`.${NATIVE_HIDE_CLS}`).forEach((el) => {
            el.classList.remove(NATIVE_HIDE_CLS);
        });
        const wp = pdoc.querySelector('#chat .welcomePanel');
        if (wp) {
            wp.style.removeProperty('min-height');
            if (wp.dataset.rcgRestoreHidden === '1') {
                delete wp.dataset.rcgRestoreHidden;
                wp.hidden = true;
            }
            if (wp.dataset.rcgRestoreDispImp === '1') {
                delete wp.dataset.rcgRestoreDispImp;
                wp.style.setProperty('display', 'none', 'important');
            }
        }
    }

    function triggerDrawerBySelectors(selectors) {
        for (const sel of selectors) {
            const el = pdoc.querySelector(sel);
            if (el) {
                el.click();
                return true;
            }
        }
        return false;
    }

    function triggerShortcut(action) {
        if (action === 'toggle-topbar') {
            if (profile.hideTopbarOnHome) {
                setTopbarRevealed(!topbarRevealed);
            } else {
                const tb = pdoc.getElementById('top-bar');
                const tbCs = tb ? hostWin.getComputedStyle(tb) : null;
                const themeHidTopbar = Boolean(
                    topbarRevealed ||
                    (tbCs && (parseFloat(tbCs.opacity || '1') < 0.25 || tbCs.visibility === 'hidden')),
                );
                if (themeHidTopbar) {
                    setTopbarRevealed(!topbarRevealed);
                } else {
                    const firstBtn = pdoc.querySelector('#top-settings-holder .drawer-toggle');
                    if (firstBtn) firstBtn.click();
                }
            }
            return;
        }
        if (action === 'decorate') {
            openDecorateModal('look');
            return;
        }
        if (action === 'decorate-profile') {
            openDecorateModal('profile');
            return;
        }
        if (action === 'decorate-status') {
            openDecorateModal('profile', '', 'statusText');
            return;
        }
        if (action === 'decorate-photos') {
            openDecorateModal('photos');
            return;
        }
        if (action === 'toggle-gallery') {
            profile.galleryMode = profile.galleryMode === 'photos' ? 'chars' : 'photos';
            saveProfile();
            swapGalleryInPlace();
            return;
        }
        if (action === 'chars') {
            triggerDrawerBySelectors([
                '#rightNavDrawerIcon',
                '#right-nav-panel-toggle .drawer-icon',
                '#right-nav-panel-toggle .drawer-toggle',
                '[data-drawer="right-nav-panel"] .drawer-icon',
                '[data-drawer="right-nav-panel"]',
            ]);
            return;
        }
        if (action === 'persona') {
            triggerDrawerBySelectors([
                '#persona-management-button .drawer-icon',
                '#persona-management-button .drawer-toggle',
                '#persona-management-button [data-drawer="PersonaManagement"]',
                '.drawer-toggle[data-drawer="PersonaManagement"]',
                '[data-drawer="PersonaManagement"] .drawer-icon',
                '#persona-management-button',
            ]);
            return;
        }
        if (action === 'temp') {
            const tempBtn =
                pdoc.getElementById('open_temp_chat') ||
                pdoc.querySelector('.welcomePanel .openTemporaryChat, .welcomePanel [id*="temp"], .welcomePanel [data-i18n*="Temporary"]');
            if (tempBtn) {
                tempBtn.click();
                return;
            }
            const btns = pdoc.querySelectorAll('.welcomePanel button, .welcomePanel .menu_button');
            for (const b of btns) {
                if (b.closest(`#${HERO_ID}`) || b.closest(`#${VINYL_ID}`)) continue;
                if (/临时|Temporary/i.test(b.textContent || '')) {
                    b.click();
                    return;
                }
            }
        }
    }

    function openCharacterByNameOrAvatar(charName, charAvatar) {
        const list = pdoc.querySelector('.recentChatList');
        if (list) {
            const groups = list.querySelectorAll(':scope > .st-rcg-group');
            for (const grp of groups) {
                if (grp.dataset.groupName === charName) {
                    const firstChat = grp.querySelector('.recentChat');
                    if (firstChat) {
                        firstChat.click();
                        return;
                    }
                }
            }
        }
        try {
            const ctx = hostWin.SillyTavern?.getContext?.();
            if (ctx && Array.isArray(ctx.characters) && typeof ctx.selectCharacterById === 'function') {
                const idx = ctx.characters.findIndex((c) => c && (c.avatar === charAvatar || c.name === charName));
                if (idx >= 0) {
                    ctx.selectCharacterById(idx);
                    return;
                }
            }
        } catch (e) { /* ignore */ }
        triggerShortcut('chars');
    }

    // ========= Hero & Dual-Persistent Gallery & Vinyl Rendering =========
    function getRealCharacterStats(groupsMap) {
        try {
            const ctx = hostWin.SillyTavern?.getContext?.();
            if (Array.isArray(ctx?.characters) && ctx.characters.length > 0) {
                const totalChars = ctx.characters.length;
                let favCount = 0;
                for (let i = 0; i < totalChars; i++) {
                    const c = ctx.characters[i];
                    if (c && (c.fav === true || c.fav === 'true')) favCount++;
                }
                return { totalChars, favCount };
            }
        } catch (e) { /* ignore */ }
        return { totalChars: groupsMap ? groupsMap.size : 0, favCount: 0 };
    }

    // 收藏角色画廊按「最后聊天时间倒序」排列（最近聊过的排最左，未聊过的按入库时间排后面）
    function getFavoriteGalleryChars(groupsMap) {
        const out = [];
        const seen = new Set();
        const recentOrder = new Map();
        if (groupsMap) {
            let rank = 0;
            for (const [name] of groupsMap) {
                recentOrder.set(name, rank++);
            }
        }
        try {
            const ctx = hostWin.SillyTavern?.getContext?.();
            const chars = Array.isArray(ctx?.characters) ? ctx.characters : [];
            const favs = chars.filter((c) => c && (c.fav === true || c.fav === 'true'));
            const enriched = favs.map((c, idx) => {
                const name = String(c.name || (c.avatar ? c.avatar.replace(/\.[^.]+$/, '') : ''));
                const lastChatTs = Number(c.date_last_chat) || 0;
                const addedTs = Number(c.date_added) || Number(c.create_date) || 0;
                const recRank = recentOrder.has(name) ? recentOrder.get(name) : 999999;
                return { c, name, lastChatTs, addedTs, recRank, idx };
            });
            enriched.sort((a, b) => {
                if (a.lastChatTs !== b.lastChatTs) return b.lastChatTs - a.lastChatTs;
                if (a.recRank !== b.recRank) return a.recRank - b.recRank;
                if (a.addedTs !== b.addedTs) return b.addedTs - a.addedTs;
                return a.idx - b.idx;
            });
            for (const item of enriched) {
                const c = item.c;
                if (!c.avatar || seen.has(c.avatar)) continue;
                seen.add(c.avatar);
                out.push({
                    name: item.name,
                    avatar: String(c.avatar),
                    src: `/thumbnail?type=avatar&file=${encodeURIComponent(c.avatar)}`,
                });
                if (out.length >= 12) break;
            }
        } catch (e) { /* ignore */ }

        if (out.length === 0 && groupsMap) {
            for (const [name, g] of groupsMap) {
                const rawSrc = resolveRealAvatarSrc(g.avatarImg, name);
                const f = extractAvatarFileName(rawSrc);
                if (!rawSrc) continue;
                out.push({ name, avatar: f, src: rawSrc });
                if (out.length >= 10) break;
            }
        }
        return out;
    }

    // tone / fontMode / galleryMode 均由 CSS 属性驱动，不纳入 DOM 重建签名，切换零重绘零闪烁
    function computeHeroSig(resolvedAvatar, favChars) {
        return [
            profile.statusText,
            profile.nickname,
            profile.badgeText,
            profile.bio,
            profile.levelText,
            profile.joinInfo,
            profile.avatarUrl,
            makeShortImgKey(resolvedAvatar),
            profile.photoWall.map((p) => `${p.id}:${p.title}:${p.src}:${makeShortImgKey(resolveMediaSrc(p.src))}`).join('|'),
            favChars.map((c) => {
                const af = lookupAfCrop(c.avatar);
                return `${c.avatar}:${c.name}:${af?.pos || ''}:${af?.transform || ''}:${af?.filter || ''}:${af?.rev || ''}`;
            }).join('|'),
        ].join('||');
    }

    function getInlineCapStyleForSrc(imgSrc) {
        if (!imgSrc) return '';
        const pal = galleryColorCache.get(makeShortImgKey(imgSrc));
        if (!pal) return '';
        return ` style="background:${escapeHtml(pal.bg)} !important;background-color:${escapeHtml(pal.bg)} !important;color:${escapeHtml(pal.fg)} !important;"`;
    }

    function buildDualGalleryHtml(favChars) {
        const photoCards = profile.photoWall.map((p, idx) => {
            const imgSrc = resolveMediaSrc(p.src);
            const capStyle = getInlineCapStyleForSrc(imgSrc);
            const lazyAttr = idx >= 6 ? ' loading="lazy"' : '';
            return `
                <div class="st-rcg-gcard" data-rcg-photo-id="${escapeHtml(p.id)}">
                    <div class="st-rcg-gcard-imgbox">
                        ${imgSrc ? `<img src="${escapeHtml(imgSrc)}" alt=""${lazyAttr} />` : ''}
                    </div>
                    <div class="st-rcg-gcard-cap"${capStyle}>${escapeHtml(p.title || '照片')}</div>
                </div>
            `;
        }).join('');
        const addCard = profile.photoWall.length < MAX_PHOTO_WALL
            ? `<div class="st-rcg-gcard st-rcg-gcard--add" data-rcg-open-photos>${SVG.plus}<span>添加</span></div>`
            : '';
        const photosGal = `<div class="st-rcg-gallery" data-gal="photos">${photoCards}${addCard}</div>`;

        let charsGal = '';
        if (favChars && favChars.length > 0) {
            const charCards = favChars.map((c, idx) => {
                const af = lookupAfCrop(c.avatar);
                const finalSrc = appendRevToUrl(c.src, af?.rev || '');
                const pos = af?.pos || '50% 20%';
                const tf = af?.transform || '';
                const origin = af?.origin || pos || '50% 50%';
                const filter = af?.filter || '';
                const styleParts = [
                    `object-position:${pos} !important`,
                    tf ? `transform:${tf} !important;transform-origin:${origin} !important` : 'transform:none !important',
                    filter ? `filter:${filter} !important` : '',
                ].filter(Boolean).join(';');
                const capStyle = getInlineCapStyleForSrc(finalSrc);
                const lazyAttr = idx >= 6 ? ' loading="lazy"' : '';
                return `
                    <div class="st-rcg-gcard" data-rcg-char-name="${escapeHtml(c.name)}" data-rcg-char-av="${escapeHtml(c.avatar)}">
                        <div class="st-rcg-gcard-imgbox">
                            <img src="${escapeHtml(finalSrc)}" style="${escapeHtml(styleParts)}" alt=""${lazyAttr} />
                        </div>
                        <div class="st-rcg-gcard-cap"${capStyle}>${escapeHtml(c.name)}</div>
                    </div>
                `;
            }).join('');
            charsGal = `<div class="st-rcg-gallery" data-gal="chars">${charCards}</div>`;
        } else {
            charsGal = `<div class="st-rcg-gallery" data-gal="chars"><div class="st-rcg-gcard st-rcg-gcard--add" data-rcg-action="chars" title="打开角色列表收藏或开启对话">${SVG.users}<span>角色</span></div></div>`;
        }
        return `${charsGal}${photosGal}`;
    }

    function collectCurrentGroupsMap(listEl) {
        const groupsMap = new Map();
        let totalChats = 0;
        if (!listEl) return { groupsMap, totalChats };
        listEl.querySelectorAll(':scope > .st-rcg-group').forEach((gEl) => {
            const name = gEl.dataset.groupName || '?';
            const items = Array.from(gEl.querySelectorAll('.recentChat'));
            totalChats += items.length;
            const img = items[0]?.querySelector('.avatar img') || items[0]?.querySelector('img') || null;
            groupsMap.set(name, { avatarImg: img, items });
        });
        return { groupsMap, totalChats };
    }

    // 双画廊 DOM 并存：点 ⊞ 只切 data-gal-mode 属性，零销毁、零解码、零闪烁
    function swapGalleryInPlace() {
        const hero = pdoc.getElementById(HERO_ID);
        if (!hero) {
            refreshHeroAndVinyl(false);
            return;
        }
        const toggleTitle = profile.galleryMode === 'photos' ? '当前：照片墙（点击切换收藏角色）' : '当前：收藏角色（点击切换照片墙）';
        hero.setAttribute('data-gal-mode', profile.galleryMode);
        const toggleBtn = hero.querySelector('[data-rcg-action="toggle-gallery"]');
        if (toggleBtn) toggleBtn.title = toggleTitle;
        hydrateGalleryCaptionColors(hero);
    }

    function renderHeroSection(welcomePanel, listEl, groupsMap, force = false) {
        if (!welcomePanel || !listEl || !listEl.parentElement) return;
        let hero = pdoc.getElementById(HERO_ID) || cachedHeroEl;
        isUpdatingHeroDom = true;
        try {
            if (!hero) {
                hero = pdoc.createElement('div');
                hero.id = HERO_ID;
                listEl.parentElement.insertBefore(hero, listEl);
            } else if (hero.parentElement !== listEl.parentElement || hero.nextElementSibling !== listEl) {
                listEl.parentElement.insertBefore(hero, listEl);
            }
            cachedHeroEl = hero;
        } finally {
            isUpdatingHeroDom = false;
        }

        const tone = getEffectiveTone();
        hero.setAttribute('data-tone', tone);
        hero.setAttribute('data-hero-text', profile.heroTextTone);
        hero.setAttribute('data-font', profile.fontMode);
        hero.setAttribute('data-gal-mode', profile.galleryMode);

        const resolvedAvatar = resolveMediaSrc(profile.avatarUrl);
        const { totalChars, favCount } = getRealCharacterStats(groupsMap);
        const favChars = getFavoriteGalleryChars(groupsMap);

        // 渲染签名校验：仅统计数变动时局部更新数字文本，绝不重画画廊
        const nextSig = computeHeroSig(resolvedAvatar, favChars);
        if (!force && nextSig === lastHeroSig && hero.childElementCount > 0) {
            const cEl = hero.querySelector('[data-rcg-stat-chars]');
            const fEl = hero.querySelector('[data-rcg-stat-favs]');
            if (cEl && cEl.textContent !== String(totalChars)) cEl.textContent = String(totalChars);
            if (fEl && fEl.textContent !== String(favCount)) fEl.textContent = String(favCount);
            const tBtn = hero.querySelector('[data-rcg-action="toggle-gallery"]');
            if (tBtn) {
                tBtn.title = profile.galleryMode === 'photos' ? '当前：照片墙（点击切换收藏角色）' : '当前：收藏角色（点击切换照片墙）';
            }
            return;
        }
        lastHeroSig = nextSig;

        const initialChar = escapeHtml((profile.nickname || 'U').slice(0, 1));
        const avatarInner = resolvedAvatar
            ? `<img src="${escapeHtml(resolvedAvatar)}" alt="" />`
            : `<span class="st-rcg-avatar-empty">${initialChar}</span>`;

        const statusLabel = profile.statusText.trim() || '+ 添加状态';
        const badgeHtml = profile.badgeText ? `<span class="st-rcg-badge">${escapeHtml(profile.badgeText)}</span>` : '';
        const bioHtml = profile.bio ? `<div class="st-rcg-bio">${escapeHtml(profile.bio)}</div>` : '';
        const joinObj = formatJoinDisplay(profile.joinInfo);

        const statsParts = [
            `<span class="st-rcg-stat"><span class="st-rcg-stat-num" data-rcg-stat-chars>${totalChars}</span><span class="st-rcg-stat-unit">角色</span></span>`,
            `<span class="st-rcg-stat"><span class="st-rcg-stat-num" data-rcg-stat-favs>${favCount}</span><span class="st-rcg-stat-unit">收藏</span></span>`,
        ];
        if (profile.levelText) {
            statsParts.push(`<span class="st-rcg-stat"><span class="st-rcg-stat-num">${escapeHtml(profile.levelText)}</span></span>`);
        }
        if (joinObj) {
            statsParts.push(
                `<span class="st-rcg-stat"><span class="st-rcg-stat-num">${escapeHtml(joinObj.num)}</span>${joinObj.unit ? `<span class="st-rcg-stat-unit">${escapeHtml(joinObj.unit)}</span>` : ''}</span>`,
            );
        }

        const galleryHtml = buildDualGalleryHtml(favChars);

        const galleryToggleTitle = profile.galleryMode === 'photos' ? '当前：照片墙（点击切换收藏角色）' : '当前：收藏角色（点击切换照片墙）';

        // 右上角 + 快速加照片，⋮ 打开主页装扮设置（屏蔽 MutationObserver 自我重入）
        isUpdatingHeroDom = true;
        try {
        hero.innerHTML = `
            <div class="st-rcg-topbar">
                <div class="st-rcg-top-left">
                    <button type="button" class="st-rcg-top-icon" data-rcg-action="toggle-topbar" title="唤出 / 收起酒馆顶栏">${SVG.menu}</button>
                </div>
                <div class="st-rcg-top-center">
                    <button type="button" class="st-rcg-status-text" data-rcg-action="decorate-status" title="编辑顶部状态文字">${escapeHtml(statusLabel)}</button>
                </div>
                <div class="st-rcg-top-right">
                    <button type="button" class="st-rcg-top-icon" data-rcg-action="decorate-photos" title="快速添加或编辑照片墙">${SVG.plusLg}</button>
                    <button type="button" class="st-rcg-top-icon" data-rcg-action="decorate" title="主页装扮与设置">${SVG.moreV}</button>
                </div>
            </div>
            <div class="st-rcg-profile-avatar" data-rcg-action="decorate" title="点击更换头像">${avatarInner}</div>
            <div class="st-rcg-identity" data-rcg-action="decorate-profile" title="点击编辑昵称、徽章与个人资料">
                <div class="st-rcg-name-row">
                    <span class="st-rcg-nickname">${escapeHtml(profile.nickname)}</span>
                    ${badgeHtml}
                </div>
                ${bioHtml}
                <div class="st-rcg-stats">${statsParts.join('')}</div>
            </div>
            <div class="st-rcg-shortcuts">
                <button type="button" class="st-rcg-shortcut-btn" data-rcg-action="decorate">${SVG.spark}<span>装扮</span></button>
                <button type="button" class="st-rcg-shortcut-btn" data-rcg-action="chars">${SVG.users}<span>角色</span></button>
                <button type="button" class="st-rcg-shortcut-btn" data-rcg-action="persona">${SVG.user}<span>人设</span></button>
                <button type="button" class="st-rcg-shortcut-btn" data-rcg-action="temp">${SVG.chat}<span>临时</span></button>
                <button type="button" class="st-rcg-shortcut-btn st-rcg-shortcut-btn--sq" data-rcg-action="toggle-gallery" title="${escapeHtml(galleryToggleTitle)}">${SVG.grid4}</button>
            </div>
            ${galleryHtml}
        `;

        } finally {
            isUpdatingHeroDom = false;
        }
        hydrateGalleryCaptionColors(hero);

        if (!hero.dataset.bound) {
            hero.dataset.bound = '1';
            hero.addEventListener('click', (e) => {
                const actBtn = e.target?.closest?.('[data-rcg-action]');
                if (actBtn) {
                    e.stopPropagation();
                    triggerShortcut(actBtn.getAttribute('data-rcg-action'));
                    return;
                }
                if (e.target?.closest?.('[data-rcg-open-photos]')) {
                    e.stopPropagation();
                    openDecorateModal('photos');
                    return;
                }
                const charCard = e.target?.closest?.('[data-rcg-char-name]');
                if (charCard) {
                    e.stopPropagation();
                    openCharacterByNameOrAvatar(
                        charCard.getAttribute('data-rcg-char-name') || '',
                        charCard.getAttribute('data-rcg-char-av') || '',
                    );
                    return;
                }
                const photoCard = e.target?.closest?.('[data-rcg-photo-id]');
                if (photoCard) {
                    e.stopPropagation();
                    openDecorateModal('photos', photoCard.getAttribute('data-rcg-photo-id') || '');
                }
            });
        }
    }

    function cleanVinylTitle(charName, rawTitle) {
        const cn = String(charName || '').replace(/\s+/g, ' ').trim();
        let t = String(rawTitle || '').replace(/\s+/g, ' ').trim();
        if (!t) return cn;
        if (cn) {
            const esc = cn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const prefixRe = new RegExp(`^(?:${esc}\\s*[-–—·:：/]+\\s*)+`, 'i');
            t = t.replace(prefixRe, '').trim();
            if (!t || t === cn) return cn;
            return `${cn} - ${t}`;
        }
        return t;
    }

    function renderVinylBar(listEl, force = false) {
        const mountParent = pdoc.documentElement || pdoc.body;
        if (!listEl || !mountParent) return;
        let vinyl = pdoc.getElementById(VINYL_ID);
        if (!latestChatInfo) {
            if (vinylSingleTapTimer) { hostWin.clearTimeout(vinylSingleTapTimer); vinylSingleTapTimer = 0; }
            if (vinylPrimeResetTimer) { hostWin.clearTimeout(vinylPrimeResetTimer); vinylPrimeResetTimer = 0; }
            if (vinyl) vinyl.remove();
            lastVinylSig = '';
            return;
        }
        if (!vinyl) {
            vinyl = pdoc.createElement('div');
            vinyl.id = VINYL_ID;
            mountParent.appendChild(vinyl);
        } else if (vinyl.parentElement !== mountParent) {
            mountParent.appendChild(vinyl);
        }

        const tone = getEffectiveTone();
        vinyl.setAttribute('data-tone', tone);
        vinyl.setAttribute('data-font', profile.fontMode);
        positionVinylBar();

        const af = lookupAfCrop(latestChatInfo.fileName);
        const finalSrc = appendRevToUrl(latestChatInfo.avatarSrc, af?.rev || '');
        const pos = af?.pos || '50% 20%';
        const tf = af?.transform || '';
        const origin = af?.origin || pos || '50% 50%';
        const filter = af?.filter || '';
        const label = cleanVinylTitle(latestChatInfo.charName, latestChatInfo.chatTitle);

        const nextSig = `${tone}|${profile.fontMode}|${finalSrc}|${pos}|${tf}|${filter}|${label}`;
        if (!force && nextSig === lastVinylSig && vinyl.childElementCount > 0) {
            return;
        }
        lastVinylSig = nextSig;

        const imgStyle = [
            `object-position:${pos} !important`,
            tf ? `transform:${tf} !important;transform-origin:${origin} !important` : 'transform:none !important',
            filter ? `filter:${filter} !important` : '',
        ].filter(Boolean).join(';');

        vinyl.innerHTML = `
            <div class="st-rcg-vinyl-disc">
                <div class="st-rcg-vinyl-core">
                    ${finalSrc ? `<img src="${escapeHtml(finalSrc)}" style="${escapeHtml(imgStyle)}" alt="" />` : ''}
                </div>
            </div>
            <div class="st-rcg-vinyl-text">${escapeHtml(label)}</div>
            <div class="st-rcg-vinyl-actions">
                <button type="button" class="st-rcg-vinyl-btn" data-rcg-vinyl-play title="继续上次聊天">${SVG.play}</button>
                <button type="button" class="st-rcg-vinyl-btn st-rcg-vinyl-btn--plain" data-rcg-vinyl-toggle-all title="全部展开 / 收起">${SVG.list}</button>
            </div>
        `;

        if (!vinyl.dataset.bound) {
            vinyl.dataset.bound = '1';
            let vinylDoubleTapPrimed = false;
            let tapDuringMomentum = false;

            const clearVinylTapState = () => {
                if (vinylSingleTapTimer) { hostWin.clearTimeout(vinylSingleTapTimer); vinylSingleTapTimer = 0; }
                if (vinylPrimeResetTimer) { hostWin.clearTimeout(vinylPrimeResetTimer); vinylPrimeResetTimer = 0; }
                vinylDoubleTapPrimed = false;
            };

            vinyl.addEventListener('pointerdown', (e) => {
                if (e.target?.closest?.('[data-rcg-vinyl-play], [data-rcg-vinyl-toggle-all]')) return;
                // 第 2 下手指刚按下时立刻冻结第 1 下的进聊天定时器，防止按住略久在抬手前误跳进聊天
                if (vinylSingleTapTimer) {
                    hostWin.clearTimeout(vinylSingleTapTimer);
                    vinylSingleTapTimer = 0;
                    vinylDoubleTapPrimed = true;
                    if (vinylPrimeResetTimer) hostWin.clearTimeout(vinylPrimeResetTimer);
                    vinylPrimeResetTimer = hostWin.setTimeout(() => {
                        vinylPrimeResetTimer = 0;
                        vinylDoubleTapPrimed = false;
                    }, 450);
                    return;
                }
                tapDuringMomentum = (Date.now() - lastHomeScrollEventTs) < 180;
            });

            vinyl.addEventListener('click', (e) => {
                e.stopPropagation();
                if (e.target?.closest?.('[data-rcg-vinyl-toggle-all]')) {
                    clearVinylTapState();
                    const grps = Array.from(pdoc.querySelectorAll('.recentChatList > .st-rcg-group'));
                    if (!grps.length) return;
                    const anyClosed = grps.some((g) => g.style.display !== 'none' && g.dataset.open !== 'true');
                    grps.forEach((g) => {
                        if (g.style.display !== 'none') {
                            g.dataset.open = anyClosed ? 'true' : 'false';
                            if (anyClosed) wakeExpandedGroupPaint(g);
                            const gn = g.dataset.groupName;
                            if (gn) {
                                if (anyClosed) persistedOpenGroups.add(gn);
                                else persistedOpenGroups.delete(gn);
                            }
                        }
                    });
                    return;
                }
                if (e.target?.closest?.('[data-rcg-vinyl-play]')) {
                    clearVinylTapState();
                    if (latestChatInfo?.chatEl && latestChatInfo.chatEl.isConnected) {
                        latestChatInfo.chatEl.click();
                    }
                    return;
                }
                if (vinylDoubleTapPrimed || vinylSingleTapTimer) {
                    clearVinylTapState();
                    scrollHomeAllToTop();
                    return;
                }
                const isScrolledDown = getHomeMaxScrollTop() > 8;
                const isMomentumBraking = (Date.now() - lastHomeScrollEventTs) < 180 || tapDuringMomentum;
                if (!isScrolledDown && !isMomentumBraking) {
                    clearVinylTapState();
                    if (latestChatInfo?.chatEl && latestChatInfo.chatEl.isConnected) {
                        latestChatInfo.chatEl.click();
                    }
                    return;
                }
                const blockSingleChatJump = isMomentumBraking;
                tapDuringMomentum = false;
                vinylSingleTapTimer = hostWin.setTimeout(() => {
                    vinylSingleTapTimer = 0;
                    if (blockSingleChatJump || destroyed) return;
                    if (latestChatInfo?.chatEl && latestChatInfo.chatEl.isConnected) {
                        latestChatInfo.chatEl.click();
                    }
                }, 300);
            });
        }
    }

    function refreshHeroAndVinyl(force = false) {
        const welcomePanel = pdoc.querySelector('#chat .welcomePanel');
        const list = welcomePanel?.querySelector('.recentChatList') || pdoc.querySelector('.recentChatList');
        syncImmersiveBodyClasses(Boolean(welcomePanel));
        if (!welcomePanel || !list) return;
        const { groupsMap } = collectCurrentGroupsMap(list);
        list.setAttribute('data-tone', getEffectiveTone());
        list.setAttribute('data-font', profile.fontMode);
        pdoc.getElementById(SPLASH_ID)?.setAttribute('data-font', profile.fontMode === 'theme' ? 'theme' : 'system');
        renderHeroSection(welcomePanel, list, groupsMap, force);
        renderVinylBar(list, force);
    }

    // ========= Filter & Pin Helpers =========
    function applyListFilterAndTab(listEl) {
        if (!listEl) return;
        const kw = searchKeyword.trim().toLowerCase();
        const groups = Array.from(listEl.querySelectorAll(':scope > .st-rcg-group'));
        let visibleCount = 0;

        groups.forEach((grp) => {
            const gName = grp.dataset.groupName || '';
            const isPinned = profile.pinnedGroups.includes(gName);
            let show = true;
            if (activeTab === 'pinned' && !isPinned) show = false;
            let nameHit = false;
            if (show && kw) {
                nameHit = gName.toLowerCase().includes(kw);
                const hay = (grp.dataset.searchHay || gName).toLowerCase();
                if (!nameHit && !hay.includes(kw)) show = false;
            }
            grp.style.display = show ? '' : 'none';
            if (show) {
                visibleCount++;
                const cards = grp.querySelectorAll('.st-rcg-body-inner > .recentChat');
                if (kw) {
                    let anyCardHit = false;
                    cards.forEach((card) => {
                        const hit = nameHit || (card.dataset.rcgSearchText || '').toLowerCase().includes(kw);
                        card.classList.toggle('st-rcg-search-hidden', !hit);
                        if (hit) anyCardHit = true;
                    });
                    const wantOpen = (persistedOpenGroups.has(gName) || !nameHit || cards.length === 1) && anyCardHit;
                    const nextOpenStr = wantOpen ? 'true' : 'false';
                    if (grp.dataset.open !== nextOpenStr) {
                        grp.dataset.open = nextOpenStr;
                        if (wantOpen) wakeExpandedGroupPaint(grp);
                    }
                } else {
                    cards.forEach((card) => card.classList.remove('st-rcg-search-hidden'));
                    const origOpenStr = persistedOpenGroups.has(gName) ? 'true' : 'false';
                    if (grp.dataset.open !== origOpenStr) {
                        grp.dataset.open = origOpenStr;
                        if (origOpenStr === 'true') wakeExpandedGroupPaint(grp);
                    }
                }
            }
        });

        let emptyEl = listEl.querySelector('.st-rcg-empty-hint');
        if (visibleCount === 0) {
            if (!emptyEl) {
                emptyEl = pdoc.createElement('div');
                emptyEl.className = 'st-rcg-empty-hint';
                listEl.appendChild(emptyEl);
            }
            emptyEl.textContent = activeTab === 'pinned' && !kw
                ? '暂无置顶分组，点击角色右侧图钉即可置顶'
                : '没有匹配的角色或聊天记录';
        } else if (emptyEl) {
            emptyEl.remove();
        }

        const clearBtn = listEl.querySelector('.st-rcg-search-clear');
        if (clearBtn) clearBtn.classList.toggle('is-show', Boolean(searchKeyword));

        listEl.querySelectorAll('.st-rcg-tab').forEach((tabBtn) => {
            tabBtn.classList.toggle('is-active', tabBtn.dataset.rcgTab === activeTab);
        });
    }

    function togglePinGroup(groupName, listEl) {
        if (!groupName) return;
        const idx = profile.pinnedGroups.indexOf(groupName);
        if (idx >= 0) {
            profile.pinnedGroups.splice(idx, 1);
        } else {
            profile.pinnedGroups.unshift(groupName);
        }
        saveProfile();

        if (!listEl) return;
        const bar = listEl.querySelector(':scope > .st-rcg-sheet-bar');
        const groups = Array.from(listEl.querySelectorAll(':scope > .st-rcg-group'));
        groups.sort((a, b) => {
            const ia = profile.pinnedGroups.indexOf(a.dataset.groupName || '');
            const ib = profile.pinnedGroups.indexOf(b.dataset.groupName || '');
            const pa = ia >= 0 ? 0 : 1;
            const pb = ib >= 0 ? 0 : 1;
            if (pa !== pb) return pa - pb;
            if (pa === 0) return ia - ib;
            return Number(a.dataset.origIdx || 0) - Number(b.dataset.origIdx || 0);
        });

        const frag = pdoc.createDocumentFragment();
        groups.forEach((g) => {
            const pinned = profile.pinnedGroups.includes(g.dataset.groupName || '');
            const pinBtn = g.querySelector('.st-rcg-pin-btn');
            if (pinBtn) {
                pinBtn.classList.toggle('is-pinned', pinned);
                pinBtn.title = pinned ? '取消置顶' : '置顶该角色';
            }
            frag.appendChild(g);
        });
        if (bar) {
            bar.after(frag);
        } else {
            listEl.insertBefore(frag, listEl.firstChild);
        }

        const pinTab = listEl.querySelector('.st-rcg-tab[data-rcg-tab="pinned"]');
        if (pinTab) {
            const validPinCnt = groups.filter((g) => profile.pinnedGroups.includes(g.dataset.groupName || '')).length;
            pinTab.textContent = validPinCnt > 0 ? `置顶 ${validPinCnt}` : '置顶';
        }
        applyListFilterAndTab(listEl);
    }

    // ========= Built-in Diagnostic Report =========
    function buildHomeDiagnostic() {
        const lines = [];
        const tone = getEffectiveTone(true);
        const acc = syncAccentVars(true);
        const vv = hostWin.visualViewport;
        const rectStr = (el) => {
            if (!el) return 'null';
            const r = el.getBoundingClientRect();
            return `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)} (b=${Math.round(r.bottom)})`;
        };
        const csOf = (el) => (el ? hostWin.getComputedStyle(el) : null);

        lines.push(`=== 午夜橱窗 诊断日志 v${EXT_VERSION} (theme=${profile.activeThemeId}) ===`);
        lines.push(`视口: inner=${hostWin.innerWidth}x${hostWin.innerHeight} | visual=${vv ? `${Math.round(vv.width)}x${Math.round(vv.height)}` : 'n/a'}`);
        lines.push(`主题配色: mode=${profile.themeMode} hostTone=${themeCache.hostTone} effective=${tone} | accent raw=${acc.raw} -> soft=${acc.color} (softened=${acc.softened}, fg=${acc.fg})`);
        const savedPresetCnt = profile.presets.filter(Boolean).length;
        const activePresetName = profile.activePresetIndex >= 0 ? (profile.presets[profile.activePresetIndex]?.name || '') : '未绑定';
        const wpTag = profile.wallpaperUrl ? `${profile.wallpaperUrl.startsWith('idb:') ? 'idb' : 'url'}@${profile.wallpaperPos}%` : 'none';
        lines.push(`配置: preset=${profile.activePresetIndex >= 0 ? `${profile.activePresetIndex + 1}/${PRESET_SLOT_COUNT}` : 'free'}(${activePresetName},已存${savedPresetCnt}) wp=${wpTag} heroText=${profile.heroTextTone} font=${profile.fontMode} heroBlur=${profile.heroBlurPx}px cardBlur=${profile.cardBlurPx}px tint=${profile.sheetTintPct}% | blurDefault=${profile.blurPreviewByDefault} | hideInput=${profile.hideInputOnHome} | hideTopbar=${profile.hideTopbarOnHome} | gallery=${profile.galleryMode} (${profile.photoWall.length}张)`);
        lines.push(`色温底色: darkTint=rgb(${themeCache.darkTint.join(',')}) | lightTint=rgb(${themeCache.lightTint.join(',')})`);

        const vinyl = pdoc.getElementById(VINYL_ID);
        const vcs = csOf(vinyl);
        const blocker = findForeignOverlayBlocker();
        const openDrawers = Array.from(pdoc.querySelectorAll('.drawer-content.openDrawer, #left-nav-panel.openDrawer, #right-nav-panel.openDrawer')).map((el) => `${el.tagName.toLowerCase()}#${el.id || ''}`);
        lines.push(`[黑胶条] exists=${Boolean(vinyl)} parent=${vinyl?.parentElement?.tagName || 'null'} rect=${rectStr(vinyl)} disp=${vcs?.display} z=${vcs?.zIndex} top=${vcs?.top} occluded=${vinyl?.classList.contains('is-occluded')}`);
        lines.push(`[黑胶遮挡源] blocker=${blocker || 'none'} | openDrawers=[${openDrawers.join(', ')}]`);
        lines.push(`[黑胶数据] title="${latestChatInfo ? cleanVinylTitle(latestChatInfo.charName, latestChatInfo.chatTitle) : 'null'}"`);

        const hero = pdoc.getElementById(HERO_ID);
        const sheet = pdoc.querySelector('.recentChatList.st-rcg-sheet');
        const scs = csOf(sheet);
        const chatEl = pdoc.getElementById('chat');
        const ccs = csOf(chatEl);
        lines.push(`[磨砂-hero] rect=${rectStr(hero)} | [sheet] bg=${scs?.backgroundColor} bf=${scs?.backdropFilter || scs?.webkitBackdropFilter || 'none'}`);
        const sheldEl = pdoc.getElementById('sheld');
        lines.push(`[磨砂-chat] bg=${ccs?.backgroundColor} bf=${ccs?.backdropFilter || 'none'} | sheld rect=${rectStr(sheldEl)}`);

        const topBar = pdoc.getElementById('top-bar');
        const topHolder = pdoc.getElementById('top-settings-holder');
        const tbcs = csOf(topBar);
        const thcs = csOf(topHolder);
        lines.push(`[顶栏] top-bar rect=${rectStr(topBar)} pe=${tbcs?.pointerEvents} | holder rect=${rectStr(topHolder)} pe=${thcs?.pointerEvents}`);

        const formSheld = pdoc.getElementById('form_sheld');
        const sendForm = pdoc.getElementById('send_form');
        const sfcs = csOf(sendForm);
        lines.push(`[底栏] form_sheld rect=${rectStr(formSheld)} | send_form rect=${rectStr(sendForm)} disp=${sfcs?.display} vis=${sfcs?.visibility}`);

        const wp = pdoc.querySelector('#chat .welcomePanel');
        const jdShelf = pdoc.querySelector('#chat > .jd-bookshelf');
        const stmTop = pdoc.getElementById('stm-topbar');
        const grpCount = pdoc.querySelectorAll('.recentChatList > .st-rcg-group').length;
        const refMediaCnt = collectAllReferencedIdbKeys().size;
        lines.push(`[首页] wp rect=${rectStr(wp)} | htmlHome=${Boolean(pdoc.documentElement?.classList?.contains(BODY_IS_HOME_CLS))} bodyHome=${Boolean(pdoc.body?.classList?.contains(BODY_IS_HOME_CLS))} | jdShelf=${jdShelf ? csOf(jdShelf)?.display : 'none'} stmTop=${stmTop ? (stmTop.hidden ? 'hidden' : csOf(stmTop)?.display) : 'none'}`);
        lines.push(`[存储] groups=${grpCount} open=${persistedOpenGroups.size} | media cache=${idbUrlCache.size}/refs=${refMediaCnt} mirror=${lastMirrorCount} idb=${idbLastStatus} ls=${lsLastStatus} splash=${profile.splashEnabled ? `${profile.splashMixMode}/${profile.splashTone}` : 'off'}(packs=${profile.customStylePacks.length})`);

        const sampleChats = Array.from(pdoc.querySelectorAll('.recentChatList .recentChat')).slice(0, 2);
        sampleChats.forEach((sc, idx) => {
            const pEl = findPreviewElement(sc);
            const clsList = Array.from(sc.querySelectorAll('*'))
                .map((n) => (typeof n.className === 'string' ? n.className.trim() : ''))
                .filter(Boolean)
                .slice(0, 12);
            const rawSample = (pEl?.dataset?.rcgOrigPreview || pEl?.textContent || '').replace(/\s+/g, ' ').slice(0, 48);
            const nowSample = (pEl?.textContent || '').replace(/\s+/g, ' ').slice(0, 48);
            lines.push(`[展开卡#${idx + 1}] previewCls="${pEl?.className || 'NOT_FOUND'}" | raw="${rawSample}" -> now="${nowSample}"`);
            if (idx === 0) lines.push(`[展开卡DOM] classes=[${Array.from(new Set(clsList)).join(' | ')}]`);
        });

        return lines.join('\n');
    }

    // ========= Customization Modal (Frosted Glass + In-Place Photo Wall Editor) =========
    function closeDecorateModal() {
        flushModalPendingSync = null;
        if (modalToastTimer) {
            hostWin.clearTimeout(modalToastTimer);
            modalToastTimer = 0;
        }
        if (clearPhotosConfirmTimer) {
            hostWin.clearTimeout(clearPhotosConfirmTimer);
            clearPhotosConfirmTimer = 0;
        }
        if (typeof modalViewportCleanup === 'function') {
            try { modalViewportCleanup(); } catch (e) { /* ignore */ }
            modalViewportCleanup = null;
        }
        const hadUndo = Boolean(undoLookSnapshot);
        undoLookSnapshot = null;
        if (hadUndo && !destroyed) {
            pruneOrphanIdbMedia();
        }
        pdoc.getElementById(MODAL_ID)?.remove();
        syncHostOverlayClasses();
        scheduleVinylSettle();
        syncExtDrawerUi();
    }

    function openDecorateModal(initialTab = 'look', initialEditPhotoId = '', initialFocusField = '') {
        closeDecorateModal();
        const profileFields = new Set(['nickname', 'badgeText', 'statusText', 'levelText', 'joinInfo', 'bio']);
        const splashFields = new Set(['splashTitle', 'splashAuthor', 'splashDateText', 'splashLine1', 'splashLine2', 'splashFooterText']);
        const normalizeTabName = (t) => {
            if (t === 'splash' || t === 'profile' || t === 'photos' || t === 'diag') return t;
            return 'look';
        };
        let modalTab = (initialFocusField && profileFields.has(initialFocusField))
            ? 'profile'
            : ((initialFocusField && splashFields.has(initialFocusField)) ? 'splash' : normalizeTabName(initialTab));
        let lastMainTab = modalTab === 'diag' ? 'look' : modalTab;
        let editingPhotoId = initialEditPhotoId || '';
        let modalToastText = '';
        let modalToastUndo = false;
        let presetMgrOpen = false;
        let themeShelfOpen = profile.customStylePacks.length > 0;
        let splashTextFoldOpen = Boolean(initialFocusField && splashFields.has(initialFocusField));
        let confirmDelPackId = '';
        let confirmDelPackTimer = 0;
        const resetDelPackConfirm = () => {
            confirmDelPackId = '';
            if (confirmDelPackTimer) {
                hostWin.clearTimeout(confirmDelPackTimer);
                confirmDelPackTimer = 0;
            }
        };
        let managingPresetIdx = profile.activePresetIndex >= 0 ? profile.activePresetIndex : 0;
        let confirmClearPhotos = false;
        let backdropPointerDown = false;
        let lastModalVvH = 0;
        let showAvatarUrlInput = Boolean(profile.avatarUrl && !profile.avatarUrl.startsWith('idb:'));
        let showWallpaperUrlInput = Boolean(profile.wallpaperUrl && !profile.wallpaperUrl.startsWith('idb:'));

        const syncUrlFoldFlagsWithProfile = () => {
            showAvatarUrlInput = Boolean(profile.avatarUrl && !profile.avatarUrl.startsWith('idb:'));
            showWallpaperUrlInput = Boolean(profile.wallpaperUrl && !profile.wallpaperUrl.startsWith('idb:'));
        };

        const resetClearPhotosConfirm = () => {
            if (clearPhotosConfirmTimer) {
                hostWin.clearTimeout(clearPhotosConfirmTimer);
                clearPhotosConfirmTimer = 0;
            }
            confirmClearPhotos = false;
        };

        const wrap = pdoc.createElement('div');
        wrap.id = MODAL_ID;

        const syncToastDom = () => {
            const bar = wrap.querySelector('.st-rcg-mtoast-bar');
            if (!bar) return;
            if (!modalToastText) {
                bar.innerHTML = '';
                return;
            }
            const undoLabel = escapeHtml(undoLookSnapshot?.label || '撤销切换');
            bar.innerHTML = `<div class="st-rcg-mtoast">${escapeHtml(modalToastText)}</div>${modalToastUndo && undoLookSnapshot ? `<button type="button" class="st-rcg-link-btn" data-rcg-undo-switch>${undoLabel}</button>` : ''}`;
        };

        const showModalToast = (msg, withUndo = false) => {
            modalToastText = msg || '';
            modalToastUndo = Boolean(withUndo && undoLookSnapshot);
            syncToastDom();
            if (modalToastTimer) hostWin.clearTimeout(modalToastTimer);
            if (modalToastText) {
                modalToastTimer = hostWin.setTimeout(() => {
                    modalToastTimer = 0;
                    modalToastText = '';
                    modalToastUndo = false;
                    syncToastDom();
                }, modalToastUndo ? 4500 : 2200);
            }
        };

        const scrollActiveFieldIntoModalBody = () => {
            if (!wrap.isConnected) return;
            const ae = pdoc.activeElement;
            const bodyEl = wrap.querySelector('.st-rcg-mbody');
            if (!ae || !bodyEl || !bodyEl.contains(ae)) return;
            if (!/^(?:INPUT|TEXTAREA)$/.test(ae.tagName)) return;
            try { ae.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
        };

        const syncVv = () => {
            if (!wrap.isConnected) return;
            const vv = hostWin.visualViewport;
            if (vv && vv.width > 0 && vv.height > 0) {
                const nextH = Math.round(vv.height);
                const shrunk = lastModalVvH > 0 && nextH < lastModalVvH - 40;
                lastModalVvH = nextH;
                wrap.style.top = `${Math.max(0, Math.round(vv.offsetTop || 0))}px`;
                wrap.style.left = `${Math.max(0, Math.round(vv.offsetLeft || 0))}px`;
                wrap.style.width = `${Math.round(vv.width)}px`;
                wrap.style.height = `${nextH}px`;
                if (shrunk) {
                    miscRafs.push(hostWin.requestAnimationFrame(scrollActiveFieldIntoModalBody));
                }
            }
        };

        const getAvatarStatusLabel = () => {
            if (!profile.avatarUrl) return '默认首字';
            return profile.avatarUrl.startsWith('idb:') ? '本地图片' : '外链图片';
        };

        const getWallpaperStatusLabel = () => {
            if (!profile.wallpaperUrl) return '沿用原壁纸';
            return profile.wallpaperUrl.startsWith('idb:') ? '本地壁纸' : '外链壁纸';
        };

        const syncAvatarPreviewDom = () => {
            const avImg = wrap.querySelector('[data-rcg-av-preview]');
            const avEmpty = wrap.querySelector('[data-rcg-av-empty]');
            const avSub = wrap.querySelector('[data-rcg-av-sub]');
            const upBtn = wrap.querySelector('[data-rcg-av-upbtn]');
            const clrBtn = wrap.querySelector('[data-rcg-clear-avatar]');
            const urlToggle = wrap.querySelector('[data-rcg-toggle-url="avatar"]');
            const urlBox = wrap.querySelector('[data-rcg-url-box="avatar"]');
            const urlInp = wrap.querySelector('[data-rcg-f="avatarUrl"]');
            const resolved = resolveMediaSrc(profile.avatarUrl);
            const hasExt = Boolean(profile.avatarUrl && !profile.avatarUrl.startsWith('idb:'));
            if (avImg) {
                if (resolved) {
                    avImg.setAttribute('src', resolved);
                    avImg.style.display = '';
                } else {
                    avImg.removeAttribute('src');
                    avImg.style.display = 'none';
                }
            }
            if (avEmpty) avEmpty.style.display = resolved ? 'none' : '';
            if (avSub) avSub.textContent = getAvatarStatusLabel();
            if (upBtn) upBtn.textContent = profile.avatarUrl ? '更换' : '上传';
            if (clrBtn) clrBtn.style.display = profile.avatarUrl ? '' : 'none';
            if (urlToggle) urlToggle.classList.toggle('is-on', Boolean(showAvatarUrlInput || hasExt));
            if (urlBox) urlBox.style.display = showAvatarUrlInput ? '' : 'none';
            if (urlInp) {
                urlInp.placeholder = profile.avatarUrl.startsWith('idb:')
                    ? '当前为本地头像，粘贴图片直链可覆盖'
                    : '粘贴头像图片直链 https://...';
            }
        };

        const syncWallpaperPreviewDom = () => {
            const wpImg = wrap.querySelector('[data-rcg-wp-preview]');
            const wpEmpty = wrap.querySelector('[data-rcg-wp-empty]');
            const wpSub = wrap.querySelector('[data-rcg-wp-sub]');
            const upBtn = wrap.querySelector('[data-rcg-wp-upbtn]');
            const clrBtn = wrap.querySelector('[data-rcg-clear-wallpaper]');
            const urlToggle = wrap.querySelector('[data-rcg-toggle-url="wallpaper"]');
            const urlBox = wrap.querySelector('[data-rcg-url-box="wallpaper"]');
            const urlInp = wrap.querySelector('[data-rcg-f="wallpaperUrl"]');
            const posWrap = wrap.querySelector('[data-rcg-wp-pos-wrap]');
            const resolved = resolveMediaSrc(profile.wallpaperUrl);
            const hasExt = Boolean(profile.wallpaperUrl && !profile.wallpaperUrl.startsWith('idb:'));
            const posCss = `${profile.wallpaperPos}% ${profile.wallpaperPos}%`;
            if (wpImg) {
                wpImg.style.objectPosition = posCss;
                if (resolved) {
                    wpImg.setAttribute('src', resolved);
                    wpImg.style.display = '';
                } else {
                    wpImg.removeAttribute('src');
                    wpImg.style.display = 'none';
                }
            }
            if (wpEmpty) wpEmpty.style.display = resolved ? 'none' : '';
            if (wpSub) wpSub.textContent = getWallpaperStatusLabel();
            if (upBtn) upBtn.textContent = profile.wallpaperUrl ? '更换' : '上传';
            if (clrBtn) clrBtn.style.display = profile.wallpaperUrl ? '' : 'none';
            if (posWrap) posWrap.style.display = profile.wallpaperUrl ? '' : 'none';
            if (urlToggle) urlToggle.classList.toggle('is-on', Boolean(showWallpaperUrlInput || hasExt));
            if (urlBox) urlBox.style.display = showWallpaperUrlInput ? '' : 'none';
            if (urlInp) {
                urlInp.placeholder = profile.wallpaperUrl.startsWith('idb:')
                    ? '当前为本地壁纸，粘贴壁纸直链可覆盖'
                    : '粘贴主页壁纸直链 https://...';
            }
        };

        const renderModalContent = (preserveScroll = true) => {
            const prevBodyScroll = preserveScroll ? (wrap.querySelector('.st-rcg-mbody')?.scrollTop || 0) : 0;
            const prevDraftPTitle = wrap.querySelector('[data-rcg-new-ptitle]')?.value || '';
            const prevDraftPUrl = wrap.querySelector('[data-rcg-new-purl]')?.value || '';
            const tone = getEffectiveTone(false);
            syncAccentVars(false);
            wrap.setAttribute('data-tone', tone);
            wrap.setAttribute('data-font', profile.fontMode);

            const isLook = modalTab === 'look';
            const isSplash = modalTab === 'splash';
            const isProfile = modalTab === 'profile';
            const isPhotos = modalTab === 'photos';
            const isDiag = modalTab === 'diag';
            const avatarPreview = resolveMediaSrc(profile.avatarUrl);
            const wallpaperPreview = resolveMediaSrc(profile.wallpaperUrl);
            const hasExtAv = Boolean(profile.avatarUrl && !profile.avatarUrl.startsWith('idb:'));
            const hasExtWp = Boolean(profile.wallpaperUrl && !profile.wallpaperUrl.startsWith('idb:'));
            const diagText = isDiag ? buildHomeDiagnostic() : '';
            const mgrIdx = Math.max(0, Math.min(PRESET_SLOT_COUNT - 1, managingPresetIdx));
            const mgrSlot = profile.presets[mgrIdx];
            const activeSlotObj = (profile.activePresetIndex >= 0 && profile.presets[profile.activePresetIndex])
                ? profile.presets[profile.activePresetIndex]
                : null;
            const presetLabelTxt = presetMgrOpen
                ? `管理组合 · 点槽位选中（槽位 ${mgrIdx + 1}）`
                : (activeSlotObj ? `装扮组合 · 实时同步「${activeSlotObj.name}」` : '装扮组合（点已存切换，点空位克隆）');
            const presetBarHtml = (isLook || isPhotos) ? `
                <div class="st-rcg-field">
                    <label>
                        <span>${escapeHtml(presetLabelTxt)}</span>
                        <button type="button" class="st-rcg-link-btn" data-rcg-toggle-pmgr>${presetMgrOpen ? '收起' : '管理'}</button>
                    </label>
                    <div class="st-rcg-preset-grid">
                        ${profile.presets.map((pr, idx) => {
                            const isEmpty = !pr;
                            const isSelected = presetMgrOpen ? (idx === mgrIdx) : (idx === profile.activePresetIndex);
                            const label = isEmpty ? `空位 ${idx + 1}` : pr.name;
                            const tip = isEmpty
                                ? (presetMgrOpen ? `选中空位 ${idx + 1}` : `将当前装扮存入空位 ${idx + 1}`)
                                : (presetMgrOpen ? `选中「${pr.name}」进行改名或覆盖` : `切换到「${pr.name}」`);
                            return `<button type="button" class="st-rcg-seg-btn st-rcg-preset-btn ${isEmpty ? 'st-rcg-preset-btn--empty' : ''} ${isSelected ? 'is-on' : ''}" data-rcg-preset="${idx}" title="${escapeHtml(tip)}">${escapeHtml(label)}</button>`;
                        }).join('')}
                    </div>
                    ${presetMgrOpen ? `
                        <div class="st-rcg-preset-mgr">
                            <div class="st-rcg-row">
                                <input type="text" data-rcg-preset-name value="${escapeHtml(mgrSlot ? mgrSlot.name : '')}" maxlength="12" placeholder="${mgrSlot ? '修改方案名称（最多12字）' : `新方案名称（默认 方案 ${mgrIdx + 1}）`}" style="flex:1 1 0;min-width:0;" />
                                ${mgrSlot ? '<button type="button" class="st-rcg-mbtn st-rcg-mbtn--sm" data-rcg-preset-rename>改名</button>' : ''}
                            </div>
                            <div class="st-rcg-row">
                                <button type="button" class="st-rcg-mbtn st-rcg-mbtn--sm st-rcg-mbtn--primary" data-rcg-preset-save style="flex:1;">${mgrSlot ? '用当前装扮覆盖此槽' : '将当前装扮存入此空位'}</button>
                                ${mgrSlot ? '<button type="button" class="st-rcg-mbtn st-rcg-mbtn--sm st-rcg-mbtn--danger" data-rcg-preset-clear>清空</button>' : ''}
                            </div>
                        </div>
                    ` : ''}
                </div>
            ` : '';

            const photoListHtml = profile.photoWall.length > 0
                ? profile.photoWall.map((p, idx) => {
                    const thumb = resolveMediaSrc(p.src);
                    const isEd = editingPhotoId === p.id;
                    const isFirst = idx === 0;
                    const isLast = idx === profile.photoWall.length - 1;
                    return `
                        <div class="st-rcg-pitem-wrap" data-rcg-pwrap="${escapeHtml(p.id)}">
                            <div class="st-rcg-pitem">
                                <img class="st-rcg-pthumb st-rcg-pthumb--pick" src="${escapeHtml(thumb)}" alt="" data-rcg-ep-pick="${escapeHtml(p.id)}" title="点击缩略图直接更换此照片（保留短词）" />
                                <input type="file" accept="image/*" style="display:none;" data-rcg-ep-file="${escapeHtml(p.id)}" />
                                <span class="st-rcg-ptitle">${escapeHtml(p.title || `照片 #${idx + 1}`)}</span>
                                <button type="button" class="st-rcg-mbtn st-rcg-mbtn--icon" data-rcg-pmove="-1" data-rcg-pid="${escapeHtml(p.id)}" ${isFirst ? 'disabled style="opacity:0.3;"' : ''} title="上移">${SVG.up}</button>
                                <button type="button" class="st-rcg-mbtn st-rcg-mbtn--icon" data-rcg-pmove="1" data-rcg-pid="${escapeHtml(p.id)}" ${isLast ? 'disabled style="opacity:0.3;"' : ''} title="下移">${SVG.down}</button>
                                <button type="button" class="st-rcg-mbtn st-rcg-mbtn--sm ${isEd ? 'st-rcg-mbtn--primary' : ''}" data-rcg-pedit-toggle="${escapeHtml(p.id)}">${isEd ? '收起' : '编辑'}</button>
                                <button type="button" class="st-rcg-mbtn st-rcg-mbtn--sm st-rcg-mbtn--danger" data-rcg-del-photo="${escapeHtml(p.id)}">删</button>
                            </div>
                            ${isEd ? `
                                <div class="st-rcg-pedit">
                                    <input type="text" data-rcg-ep-title="${escapeHtml(p.id)}" value="${escapeHtml(p.title)}" placeholder="修改底部短词" />
                                    <div class="st-rcg-row">
                                        <input type="url" data-rcg-ep-url="${escapeHtml(p.id)}" value="${escapeHtml(p.src.startsWith('idb:') ? '' : p.src)}" placeholder="${p.src.startsWith('idb:') ? '当前为本地图（填外链或点右侧换图）' : '粘贴新图链替换'}" style="flex:1 1 0;min-width:0;" />
                                        <button type="button" class="st-rcg-mbtn st-rcg-mbtn--sm" data-rcg-ep-pick="${escapeHtml(p.id)}">换图</button>
                                        <button type="button" class="st-rcg-mbtn st-rcg-mbtn--sm st-rcg-mbtn--primary" data-rcg-ep-save="${escapeHtml(p.id)}">保存</button>
                                    </div>
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('')
                : '<div style="font-size:11.5px;opacity:0.65;text-align:center;padding:8px 0;">暂无自定义照片，在上方上传或粘贴图链添加</div>';

            const undoLabel = escapeHtml(undoLookSnapshot?.label || '撤销切换');

            wrap.innerHTML = `
                <div class="st-rcg-mcard">
                    <div class="st-rcg-mhead">
                        <span class="st-rcg-mtitle">午夜橱窗</span>
                        <button type="button" class="st-rcg-mclose" data-rcg-mclose title="关闭">${SVG.close}</button>
                    </div>
                    <div class="st-rcg-mtabs">
                        <button type="button" class="st-rcg-mtab ${isLook ? 'is-active' : ''}" data-rcg-mtab="look">外观</button>
                        <button type="button" class="st-rcg-mtab ${isSplash ? 'is-active' : ''}" data-rcg-mtab="splash">开屏</button>
                        <button type="button" class="st-rcg-mtab ${isProfile ? 'is-active' : ''}" data-rcg-mtab="profile">资料</button>
                        <button type="button" class="st-rcg-mtab ${isPhotos ? 'is-active' : ''}" data-rcg-mtab="photos">照片墙</button>
                    </div>
                    <div class="st-rcg-mbody">
                        <div class="st-rcg-mtoast-bar">${modalToastText ? `<div class="st-rcg-mtoast">${escapeHtml(modalToastText)}</div>${modalToastUndo && undoLookSnapshot ? `<button type="button" class="st-rcg-link-btn" data-rcg-undo-switch>${undoLabel}</button>` : ''}` : ''}</div>
                        ${presetBarHtml}
                        ${isLook ? `
                            <div class="st-rcg-field">
                                <div class="st-rcg-media-grid">
                                    <div class="st-rcg-media-card">
                                        <div class="st-rcg-media-top">
                                            <img class="st-rcg-pthumb st-rcg-av-thumb st-rcg-pthumb--pick" data-rcg-av-preview data-rcg-pick-avatar style="${avatarPreview ? '' : 'display:none;'}" ${avatarPreview ? `src="${escapeHtml(avatarPreview)}"` : ''} alt="" title="点击更换头像" />
                                            <span class="st-rcg-media-empty" data-rcg-av-empty data-rcg-pick-avatar style="${avatarPreview ? 'display:none;' : ''}" title="点击上传头像">${SVG.plus}</span>
                                            <div class="st-rcg-media-meta">
                                                <span class="st-rcg-media-name">个人头像</span>
                                                <span class="st-rcg-media-sub" data-rcg-av-sub>${escapeHtml(getAvatarStatusLabel())}</span>
                                            </div>
                                        </div>
                                        <div class="st-rcg-media-acts">
                                            <button type="button" class="st-rcg-mbtn st-rcg-mbtn--xs" data-rcg-pick-avatar data-rcg-av-upbtn style="flex:1;">${profile.avatarUrl ? '更换' : '上传'}</button>
                                            <button type="button" class="st-rcg-mbtn st-rcg-mbtn--xs ${(showAvatarUrlInput || hasExtAv) ? 'is-on' : ''}" data-rcg-toggle-url="avatar">外链</button>
                                            <button type="button" class="st-rcg-mbtn st-rcg-mbtn--xs st-rcg-mbtn--danger" data-rcg-clear-avatar style="${profile.avatarUrl ? '' : 'display:none;'}">清除</button>
                                        </div>
                                        <input type="file" accept="image/*" style="display:none;" data-rcg-avatar-file />
                                    </div>
                                    <div class="st-rcg-media-card">
                                        <div class="st-rcg-media-top">
                                            <img class="st-rcg-pthumb st-rcg-wp-thumb st-rcg-pthumb--pick" data-rcg-wp-preview data-rcg-pick-wallpaper style="object-position:${profile.wallpaperPos}% ${profile.wallpaperPos}%;${wallpaperPreview ? '' : 'display:none;'}" ${wallpaperPreview ? `src="${escapeHtml(wallpaperPreview)}"` : ''} alt="" title="点击更换主页壁纸" />
                                            <span class="st-rcg-media-empty st-rcg-media-empty--wp" data-rcg-wp-empty data-rcg-pick-wallpaper style="${wallpaperPreview ? 'display:none;' : ''}" title="点击上传主页壁纸">${SVG.plus}</span>
                                            <div class="st-rcg-media-meta">
                                                <span class="st-rcg-media-name">主页壁纸</span>
                                                <span class="st-rcg-media-sub" data-rcg-wp-sub>${escapeHtml(getWallpaperStatusLabel())}</span>
                                            </div>
                                        </div>
                                        <div class="st-rcg-media-acts">
                                            <button type="button" class="st-rcg-mbtn st-rcg-mbtn--xs" data-rcg-pick-wallpaper data-rcg-wp-upbtn style="flex:1;">${profile.wallpaperUrl ? '更换' : '上传'}</button>
                                            <button type="button" class="st-rcg-mbtn st-rcg-mbtn--xs ${(showWallpaperUrlInput || hasExtWp) ? 'is-on' : ''}" data-rcg-toggle-url="wallpaper">外链</button>
                                            <button type="button" class="st-rcg-mbtn st-rcg-mbtn--xs st-rcg-mbtn--danger" data-rcg-clear-wallpaper style="${profile.wallpaperUrl ? '' : 'display:none;'}">清除</button>
                                        </div>
                                        <input type="file" accept="image/*" style="display:none;" data-rcg-wallpaper-file />
                                    </div>
                                </div>
                                <div data-rcg-url-box="avatar" style="${showAvatarUrlInput ? '' : 'display:none;'}">
                                    <input type="url" data-rcg-f="avatarUrl" value="${escapeHtml(profile.avatarUrl.startsWith('idb:') ? '' : profile.avatarUrl)}" placeholder="${profile.avatarUrl.startsWith('idb:') ? '当前为本地头像，粘贴图片直链可覆盖' : '粘贴头像图片直链 https://...'}" />
                                </div>
                                <div data-rcg-url-box="wallpaper" style="${showWallpaperUrlInput ? '' : 'display:none;'}">
                                    <input type="url" data-rcg-f="wallpaperUrl" value="${escapeHtml(profile.wallpaperUrl.startsWith('idb:') ? '' : profile.wallpaperUrl)}" placeholder="${profile.wallpaperUrl.startsWith('idb:') ? '当前为本地壁纸，粘贴壁纸直链可覆盖' : '粘贴主页壁纸直链 https://...'}" />
                                </div>
                                <div class="st-rcg-slider-group" data-rcg-wp-pos-wrap style="${profile.wallpaperUrl ? '' : 'display:none;'}">
                                    <div class="st-rcg-srow">
                                        <span class="st-rcg-slabel">壁纸焦点</span>
                                        <input type="range" min="0" max="100" step="1" value="${profile.wallpaperPos}" data-rcg-wpos-range />
                                        <span class="st-rcg-sval" data-rcg-wpos-val>${profile.wallpaperPos}%</span>
                                    </div>
                                </div>
                            </div>
                            <div class="st-rcg-field">
                                <label>主页明暗配色</label>
                                <div class="st-rcg-seg st-rcg-seg--3">
                                    <button type="button" class="st-rcg-seg-btn ${profile.themeMode === 'auto' ? 'is-on' : ''}" data-rcg-tmode="auto">跟随主题</button>
                                    <button type="button" class="st-rcg-seg-btn ${profile.themeMode === 'light' ? 'is-on' : ''}" data-rcg-tmode="light">固定日间</button>
                                    <button type="button" class="st-rcg-seg-btn ${profile.themeMode === 'dark' ? 'is-on' : ''}" data-rcg-tmode="dark">固定夜间</button>
                                </div>
                            </div>
                            <div class="st-rcg-field">
                                <label>上半区字色</label>
                                <div class="st-rcg-seg st-rcg-seg--3">
                                    <button type="button" class="st-rcg-seg-btn ${profile.heroTextTone === 'auto' ? 'is-on' : ''}" data-rcg-htext="auto">跟随配色</button>
                                    <button type="button" class="st-rcg-seg-btn ${profile.heroTextTone === 'light' ? 'is-on' : ''}" data-rcg-htext="light">浅色白字</button>
                                    <button type="button" class="st-rcg-seg-btn ${profile.heroTextTone === 'dark' ? 'is-on' : ''}" data-rcg-htext="dark">深色黑字</button>
                                </div>
                            </div>
                            <div class="st-rcg-field">
                                <label>毛玻璃与底板遮罩</label>
                                <div class="st-rcg-slider-group">
                                    <div class="st-rcg-srow">
                                        <span class="st-rcg-slabel">上半区模糊</span>
                                        <input type="range" min="0" max="20" step="1" value="${profile.heroBlurPx}" data-rcg-hblur-range />
                                        <span class="st-rcg-sval" data-rcg-hblur-val>${profile.heroBlurPx}px</span>
                                    </div>
                                    <div class="st-rcg-srow">
                                        <span class="st-rcg-slabel">下半区模糊</span>
                                        <input type="range" min="0" max="20" step="1" value="${profile.cardBlurPx}" data-rcg-cblur-range />
                                        <span class="st-rcg-sval" data-rcg-cblur-val>${profile.cardBlurPx}px</span>
                                    </div>
                                    <div class="st-rcg-srow">
                                        <span class="st-rcg-slabel">底板遮罩度</span>
                                        <input type="range" min="0" max="100" step="5" value="${profile.sheetTintPct}" data-rcg-tint-range />
                                        <span class="st-rcg-sval" data-rcg-tint-val>${profile.sheetTintPct}%</span>
                                    </div>
                                </div>
                            </div>
                            <div class="st-rcg-field">
                                <label>横向画廊展示</label>
                                <div class="st-rcg-seg">
                                    <button type="button" class="st-rcg-seg-btn ${profile.galleryMode === 'chars' ? 'is-on' : ''}" data-rcg-gmode="chars">收藏角色</button>
                                    <button type="button" class="st-rcg-seg-btn ${profile.galleryMode === 'photos' ? 'is-on' : ''}" data-rcg-gmode="photos">自定义照片墙</button>
                                </div>
                            </div>
                            <div class="st-rcg-field">
                                <label>主页与开屏字体</label>
                                <div class="st-rcg-seg">
                                    <button type="button" class="st-rcg-seg-btn ${profile.fontMode === 'system' ? 'is-on' : ''}" data-rcg-font="system">系统默认</button>
                                    <button type="button" class="st-rcg-seg-btn ${profile.fontMode === 'theme' ? 'is-on' : ''}" data-rcg-font="theme">跟随主题</button>
                                </div>
                            </div>
                        ` : isSplash ? `
                            <div class="st-rcg-field" style="gap:6px;">
                                <label>黑胶唱片墙启动开屏</label>
                                <div class="st-rcg-toggle-row" data-rcg-toggle="splashEnabled" data-on="${profile.splashEnabled ? 'true' : 'false'}">
                                    <span>启动或刷新酒馆时展示唱片墙开屏</span>
                                    <span class="st-rcg-switch"></span>
                                </div>
                                <div class="st-rcg-row" style="margin-top:2px;">
                                    <button type="button" class="st-rcg-mbtn st-rcg-mbtn--primary" data-rcg-preview-splash style="flex:1.25;">预览开屏效果</button>
                                    <button type="button" class="st-rcg-mbtn" data-rcg-shuffle-splash style="flex:0.85;">换一批构图</button>
                                </div>
                            </div>
                            <div class="st-rcg-field">
                                <label>
                                    <span>盘面混排密度（有图伴奏收暗 · 无图聚光升亮）</span>
                                    <span>${profile.splashMixMode === 'vinyl_only' ? '纯黑胶 · 0图' : profile.splashMixMode === 'sparse' ? '疏朗 · 7图' : profile.splashMixMode === 'dense' ? '致密 · 14图' : profile.splashMixMode === 'full' ? '满铺 · 21图' : '均衡 · 9图'}</span>
                                </label>
                                <div class="st-rcg-seg st-rcg-seg--5">
                                    <button type="button" class="st-rcg-seg-btn ${profile.splashMixMode === 'vinyl_only' ? 'is-on' : ''}" data-rcg-sp-mix="vinyl_only">纯黑胶</button>
                                    <button type="button" class="st-rcg-seg-btn ${profile.splashMixMode === 'sparse' ? 'is-on' : ''}" data-rcg-sp-mix="sparse">7图</button>
                                    <button type="button" class="st-rcg-seg-btn ${profile.splashMixMode === 'balanced' ? 'is-on' : ''}" data-rcg-sp-mix="balanced">9图</button>
                                    <button type="button" class="st-rcg-seg-btn ${profile.splashMixMode === 'dense' ? 'is-on' : ''}" data-rcg-sp-mix="dense">14图</button>
                                    <button type="button" class="st-rcg-seg-btn ${profile.splashMixMode === 'full' ? 'is-on' : ''}" data-rcg-sp-mix="full">满铺</button>
                                </div>
                            </div>
                            <div class="st-rcg-field">
                                <label>
                                    <span>黑胶封套与盘芯色系</span>
                                    <span>${profile.splashTone === 'auto' ? '随图色温' : profile.splashTone === 'obsidian' ? '曜石冷银' : profile.splashTone === 'amber' ? '暖金琥珀' : profile.splashTone === 'mono' ? '银灰极简' : '玫瑰暗棕'}</span>
                                </label>
                                <div class="syoki-sp-tone-bar">
                                    <div class="syoki-sp-dots">
                                        <button type="button" class="syoki-tone-dot ${profile.splashTone === 'auto' ? 'is-on' : ''}" data-rcg-sp-tone="auto" style="background:conic-gradient(from 45deg, #c2889e, #ba936a, #94a1b8, #c2889e);" title="随图色温"></button>
                                        <button type="button" class="syoki-tone-dot ${profile.splashTone === 'rose' ? 'is-on' : ''}" data-rcg-sp-tone="rose" style="background:#c2889e;" title="玫瑰暗棕"></button>
                                        <button type="button" class="syoki-tone-dot ${profile.splashTone === 'obsidian' ? 'is-on' : ''}" data-rcg-sp-tone="obsidian" style="background:#94a1b8;" title="曜石冷银"></button>
                                        <button type="button" class="syoki-tone-dot ${profile.splashTone === 'amber' ? 'is-on' : ''}" data-rcg-sp-tone="amber" style="background:#ba936a;" title="暖金琥珀"></button>
                                        <button type="button" class="syoki-tone-dot ${profile.splashTone === 'mono' ? 'is-on' : ''}" data-rcg-sp-tone="mono" style="background:#7a7a85;" title="银灰极简"></button>
                                    </div>
                                    <button type="button" class="syoki-dr-chip ${profile.splashDarkroom ? 'is-on' : ''}" data-rcg-sp-darkroom title="柔压刺眼白底贴纸并统合胶片颗粒质感">暗房柔光 · ${profile.splashDarkroom ? '开' : '关'}</button>
                                </div>
                            </div>
                            <div class="st-rcg-field">
                                <label>自动取图来源（高清原图直取 · 自动去重）</label>
                                <div class="st-rcg-seg st-rcg-seg--3">
                                    <button type="button" class="st-rcg-seg-btn ${profile.splashUseChars ? 'is-on' : ''}" data-rcg-sp-src="splashUseChars">角色原图</button>
                                    <button type="button" class="st-rcg-seg-btn ${profile.splashUseUser ? 'is-on' : ''}" data-rcg-sp-src="splashUseUser">User 头像</button>
                                    <button type="button" class="st-rcg-seg-btn ${profile.splashUsePhotos ? 'is-on' : ''}" data-rcg-sp-src="splashUsePhotos">主页照片墙</button>
                                </div>
                            </div>
                            <div class="st-rcg-field">
                                <button type="button" class="syoki-fold-btn" data-rcg-toggle-spfold data-open="${splashTextFoldOpen ? 'true' : 'false'}">
                                    <span>开屏文字与底部落款（支持自定义 / 留空隐藏）</span>
                                    <span class="syoki-fold-arrow">${SVG.arrow}</span>
                                </button>
                                ${splashTextFoldOpen ? `
                                    <div class="syoki-fold-box">
                                        <div class="st-rcg-row">
                                            <div class="st-rcg-field" style="flex:1.15;">
                                                <label>左下大标题</label>
                                                <input type="text" data-rcg-f="splashTitle" value="${escapeHtml(profile.splashTitle)}" maxlength="18" placeholder="我的唱片墙" />
                                            </div>
                                            <div class="st-rcg-field" style="flex:1;">
                                                <label>@署名（空则随昵称）</label>
                                                <input type="text" data-rcg-f="splashAuthor" value="${escapeHtml(profile.splashAuthor)}" maxlength="24" placeholder="@${escapeHtml(profile.nickname)}" />
                                            </div>
                                        </div>
                                        <div class="st-rcg-field">
                                            <label>右侧日期（留空自动显示最近 7 天跨度）</label>
                                            <input type="text" data-rcg-f="splashDateText" value="${escapeHtml(profile.splashDateText)}" maxlength="24" placeholder="${escapeHtml(formatDefaultSplashDateSpan())}" />
                                        </div>
                                        <div class="st-rcg-row">
                                            <div class="st-rcg-field" style="flex:1;">
                                                <label>右侧短句 · 第 1 行</label>
                                                <input type="text" data-rcg-f="splashLine1" value="${escapeHtml(profile.splashLine1)}" maxlength="28" placeholder="重逢于午夜橱窗" />
                                            </div>
                                            <div class="st-rcg-field" style="flex:1;">
                                                <label>右侧短句 · 第 2 行</label>
                                                <input type="text" data-rcg-f="splashLine2" value="${escapeHtml(profile.splashLine2)}" maxlength="32" placeholder="Come & See Me" />
                                            </div>
                                        </div>
                                        <div class="st-rcg-field">
                                            <label>左下角单行落款（留空则完全隐藏不显示）</label>
                                            <input type="text" data-rcg-f="splashFooterText" value="${escapeHtml(profile.splashFooterText)}" maxlength="32" placeholder="留空隐藏，如：午夜橱窗 · NO.01" />
                                        </div>
                                    </div>
                                ` : ''}
                            </div>
                        ` : isProfile ? `
                            <div class="st-rcg-row">
                                <div class="st-rcg-field" style="flex:1 1 0;min-width:0;">
                                    <label>主页昵称</label>
                                    <input type="text" data-rcg-f="nickname" value="${escapeHtml(profile.nickname)}" placeholder="你的主页昵称" />
                                </div>
                                <div class="st-rcg-field" style="width:92px;flex-shrink:0;">
                                    <label>徽章文字</label>
                                    <input type="text" data-rcg-f="badgeText" value="${escapeHtml(profile.badgeText)}" placeholder="留空隐藏" />
                                </div>
                            </div>
                            <div class="st-rcg-field">
                                <label>顶部状态文字</label>
                                <input type="text" data-rcg-f="statusText" value="${escapeHtml(profile.statusText)}" placeholder="如：听雨中（留空显示 + 添加状态）" />
                            </div>
                            <div class="st-rcg-row">
                                <div class="st-rcg-field" style="width:92px;flex-shrink:0;">
                                    <label>等级文字</label>
                                    <input type="text" data-rcg-f="levelText" value="${escapeHtml(profile.levelText)}" placeholder="Lv.10" />
                                </div>
                                <div class="st-rcg-field" style="flex:1 1 0;min-width:0;">
                                    <label>入坑日期或天数</label>
                                    <input type="text" data-rcg-f="joinInfo" value="${escapeHtml(profile.joinInfo)}" placeholder="如 2025-10-10 或 438 天" />
                                </div>
                            </div>
                            <div class="st-rcg-field">
                                <label>个性短句</label>
                                <input type="text" data-rcg-f="bio" value="${escapeHtml(profile.bio)}" placeholder="一句喜欢的台词或签名" />
                            </div>
                            <div class="st-rcg-field" style="gap:6px;">
                                <label>首页沉浸与隐私</label>
                                <div class="st-rcg-toggle-row" data-rcg-toggle="hideInputOnHome" data-on="${profile.hideInputOnHome ? 'true' : 'false'}">
                                    <span>首页隐藏底部输入框</span>
                                    <span class="st-rcg-switch"></span>
                                </div>
                                <div class="st-rcg-toggle-row" data-rcg-toggle="hideTopbarOnHome" data-on="${profile.hideTopbarOnHome ? 'true' : 'false'}">
                                    <span>首页全隐藏顶栏（点左上 ≡ 唤出）</span>
                                    <span class="st-rcg-switch"></span>
                                </div>
                                <div class="st-rcg-toggle-row" data-rcg-toggle="blurPreviewByDefault" data-on="${profile.blurPreviewByDefault ? 'true' : 'false'}">
                                    <span>预览正文默认打码（长按小眼睛切换）</span>
                                    <span class="st-rcg-switch"></span>
                                </div>
                            </div>
                            <div class="st-rcg-field" style="margin-top:2px;padding-top:10px;border-top:1px solid var(--m-border);">
                                <label>装扮数据备份（含 5 套组合、头像、壁纸与照片墙）</label>
                                <div class="st-rcg-row">
                                    <button type="button" class="st-rcg-mbtn" data-rcg-export style="flex:1;">导出装扮配置</button>
                                    <button type="button" class="st-rcg-mbtn" data-rcg-import style="flex:1;">导入装扮配置</button>
                                    <input type="file" accept=".json,application/json,text/plain,*/*" style="display:none;" data-rcg-import-file />
                                </div>
                            </div>
                            <div class="st-rcg-field" style="margin-top:2px;padding-top:10px;border-top:1px solid var(--m-border);">
                                <label>
                                    <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">橱窗主题 · ${escapeHtml(getActiveThemeDisplayName())}</span>
                                    <span style="display:inline-flex;gap:8px;flex-shrink:0;">
                                        <button type="button" class="st-rcg-link-btn" data-rcg-toggle-tshelf>${themeShelfOpen ? '收起' : `切换(${1 + profile.customStylePacks.length})`}</button>
                                        <button type="button" class="st-rcg-link-btn" data-rcg-import-pack>导入样式</button>
                                        <button type="button" class="st-rcg-link-btn" data-rcg-export-pack>导出样式</button>
                                    </span>
                                </label>
                                <input type="file" accept=".json,application/json,text/plain,*/*" style="display:none;" data-rcg-pack-file />
                                ${themeShelfOpen ? `
                                    <div class="syoki-theme-shelf">
                                        <div class="syoki-theme-item ${profile.activeThemeId === 'netease' ? 'is-on' : ''}" data-rcg-select-theme="netease">
                                            <div class="syoki-theme-meta">
                                                <span class="syoki-theme-title">No.01 黑胶唱片墙 · 网易云</span>
                                                <span class="syoki-theme-sub">内置首发主题 · 个人名片 + 歌单分组 + 唱片墙开屏</span>
                                            </div>
                                            <span style="font-size:11px;opacity:0.75;flex-shrink:0;">${profile.activeThemeId === 'netease' ? '使用中' : '切换'}</span>
                                        </div>
                                        ${profile.customStylePacks.map((pk) => {
                                            const on = profile.activeThemeId === pk.id;
                                            const confirming = confirmDelPackId === pk.id;
                                            return `
                                                <div class="syoki-theme-item ${on ? 'is-on' : ''}" data-rcg-select-theme="${escapeHtml(pk.id)}">
                                                    <div class="syoki-theme-meta">
                                                        <span class="syoki-theme-title">${escapeHtml(pk.name)}</span>
                                                        <span class="syoki-theme-sub">${escapeHtml(pk.author ? `作者 ${pk.author} · 自定义样式包` : '已导入自定义样式包')}</span>
                                                    </div>
                                                    <button type="button" class="st-rcg-mbtn st-rcg-mbtn--sm st-rcg-mbtn--danger" data-rcg-del-pack="${escapeHtml(pk.id)}">${confirming ? '确认？' : '移除'}</button>
                                                </div>
                                            `;
                                        }).join('')}
                                    </div>
                                ` : ''}
                            </div>
                        ` : isPhotos ? `
                            <div class="st-rcg-field">
                                <label>新增照片（最多 ${MAX_PHOTO_WALL} 张，支持相册多选）</label>
                                <input type="text" data-rcg-new-ptitle placeholder="${profile.photoWall.length === 0 && ((rememberedPhotoTitles && rememberedPhotoTitles.some(Boolean)) || (profile.lastPhotoTitles && profile.lastPhotoTitles.some(Boolean))) ? '底部短词（留空自动继承上次短词）' : '底部短词（留空默认用文件名）'}" />
                                <div class="st-rcg-row">
                                    <input type="url" data-rcg-new-purl placeholder="粘贴图链，或点右侧上传本地图" style="flex:1 1 0;min-width:0;" />
                                    <button type="button" class="st-rcg-mbtn st-rcg-mbtn--primary" data-rcg-add-purl>添加</button>
                                    <button type="button" class="st-rcg-mbtn" data-rcg-pick-pfile>上传</button>
                                    <input type="file" accept="image/*" multiple style="display:none;" data-rcg-photo-file />
                                </div>
                            </div>
                            ${profile.photoWall.length > 0 ? `
                                <div class="st-rcg-plist-head">
                                    <span>当前照片（${profile.photoWall.length} / ${MAX_PHOTO_WALL}）· 点缩略图单换</span>
                                    <div class="st-rcg-plist-acts">
                                        <button type="button" class="st-rcg-link-btn" data-rcg-batch-replace title="多选新图片按顺序替换现有照片，完整保留全部底部短词">批量换图</button>
                                        <input type="file" accept="image/*" multiple style="display:none;" data-rcg-replace-file />
                                        ${profile.photoWall.length >= 2 ? `<button type="button" class="st-rcg-link-btn st-rcg-link-btn--danger" data-rcg-clear-photos>${confirmClearPhotos ? '确认清空？' : '清空照片墙'}</button>` : ''}
                                    </div>
                                </div>
                            ` : ''}
                            <div class="st-rcg-plist">${photoListHtml}</div>
                        ` : `
                            <div class="st-rcg-field">
                                <label><span>当前页面实时诊断状态（异常反馈可直接复制）</span></label>
                                <textarea class="st-rcg-diag-ta" readonly spellcheck="false">${escapeHtml(diagText)}</textarea>
                            </div>
                            <div class="st-rcg-row" style="justify-content:flex-end;">
                                <button type="button" class="st-rcg-mbtn" data-rcg-diag-refresh>刷新检测</button>
                                <button type="button" class="st-rcg-mbtn st-rcg-mbtn--primary" data-rcg-diag-copy>复制诊断日志</button>
                            </div>
                        `}
                    </div>
                    <div class="st-rcg-mfoot">
                        <div class="st-rcg-mfoot-left">
                            <span class="st-rcg-ver">${escapeHtml(`午夜橱窗 v${EXT_VERSION}`)}</span>
                            <button type="button" class="st-rcg-link-btn" data-rcg-mtab="${isDiag ? lastMainTab : 'diag'}">${isDiag ? '返回设置' : '诊断'}</button>
                        </div>
                        <div class="st-rcg-row">
                            ${isLook ? '<button type="button" class="st-rcg-mbtn" data-rcg-reset-look title="仅复位当前外观的配色、字色、字体、模糊与顶底栏设置，保留头像、壁纸、照片墙及已存组合">重置外观</button>' : ''}
                            <button type="button" class="st-rcg-mbtn st-rcg-mbtn--primary" data-rcg-msave>完成</button>
                        </div>
                    </div>
                </div>
            `;
            if (isPhotos) {
                const nextTitleInp = wrap.querySelector('[data-rcg-new-ptitle]');
                const nextUrlInp = wrap.querySelector('[data-rcg-new-purl]');
                if (nextTitleInp && prevDraftPTitle) nextTitleInp.value = prevDraftPTitle;
                if (nextUrlInp && prevDraftPUrl) nextUrlInp.value = prevDraftPUrl;
            }
            if (prevBodyScroll > 0) {
                const bodyEl = wrap.querySelector('.st-rcg-mbody');
                if (bodyEl) bodyEl.scrollTop = prevBodyScroll;
            }
        };

        const collectActiveTextAndUrlFields = () => {
            const getV = (k) => wrap.querySelector(`[data-rcg-f="${k}"]`)?.value;
            const nick = getV('nickname');
            if (nick !== undefined) profile.nickname = nick.trim() || '我的酒馆主页';
            const badge = getV('badgeText');
            if (badge !== undefined) profile.badgeText = badge.trim();
            const st = getV('statusText');
            if (st !== undefined) profile.statusText = st.trim();
            const lv = getV('levelText');
            if (lv !== undefined) profile.levelText = lv.trim();
            const join = getV('joinInfo');
            if (join !== undefined) profile.joinInfo = join.trim();
            const bio = getV('bio');
            if (bio !== undefined) profile.bio = bio.trim();
            const spTitle = getV('splashTitle');
            if (spTitle !== undefined) profile.splashTitle = spTitle.trim().slice(0, 18) || '我的唱片墙';
            const spAuthor = getV('splashAuthor');
            if (spAuthor !== undefined) profile.splashAuthor = spAuthor.trim().slice(0, 24);
            const spDate = getV('splashDateText');
            if (spDate !== undefined) profile.splashDateText = spDate.trim().slice(0, 24);
            const spL1 = getV('splashLine1');
            if (spL1 !== undefined) profile.splashLine1 = spL1.trim().slice(0, 28);
            const spL2 = getV('splashLine2');
            if (spL2 !== undefined) profile.splashLine2 = spL2.trim().slice(0, 32);
            const spFoot = getV('splashFooterText');
            if (spFoot !== undefined) profile.splashFooterText = spFoot.trim().slice(0, 32);
            const avUrl = getV('avatarUrl');
            if (avUrl !== undefined) {
                const trimmedAv = avUrl.trim();
                if (trimmedAv) {
                    if (isPlausibleImageUrl(trimmedAv)) profile.avatarUrl = trimmedAv;
                } else if (!profile.avatarUrl.startsWith('idb:')) {
                    profile.avatarUrl = '';
                }
            }
            const wpUrl = getV('wallpaperUrl');
            if (wpUrl !== undefined) {
                const trimmedWp = wpUrl.trim();
                if (trimmedWp) {
                    if (isPlausibleImageUrl(trimmedWp)) profile.wallpaperUrl = trimmedWp;
                } else if (!profile.wallpaperUrl.startsWith('idb:')) {
                    profile.wallpaperUrl = '';
                }
            }
        };

        const commitEditingPhotoOnly = (targetPid = editingPhotoId) => {
            if (!targetPid) return false;
            const hit = profile.photoWall.find((p) => p.id === targetPid);
            if (!hit) return false;
            let changed = false;
            const titleEl = wrap.querySelector(`[data-rcg-ep-title="${targetPid}"]`);
            const urlEl = wrap.querySelector(`[data-rcg-ep-url="${targetPid}"]`);
            if (titleEl !== null && titleEl !== undefined) {
                const nextTitle = titleEl.value.trim().slice(0, 24);
                if (hit.title !== nextTitle) {
                    hit.title = nextTitle;
                    changed = true;
                }
            }
            const newUrl = (urlEl?.value || '').trim();
            if (newUrl && isPlausibleImageUrl(newUrl) && hit.src !== newUrl) {
                galleryColorCache.delete(makeShortImgKey(resolveMediaSrc(hit.src)));
                hit.src = newUrl;
                changed = true;
            }
            return changed;
        };

        const commitPendingPhotoFields = () => {
            let changed = commitEditingPhotoOnly(editingPhotoId);
            const pendingNewUrl = (wrap.querySelector('[data-rcg-new-purl]')?.value || '').trim();
            if (pendingNewUrl && isPlausibleImageUrl(pendingNewUrl) && profile.photoWall.length < MAX_PHOTO_WALL) {
                const rawNewTitle = (wrap.querySelector('[data-rcg-new-ptitle]')?.value || '').trim().slice(0, 24);
                const inheritedTitle = rawNewTitle || getInheritedPhotoTitle(profile.photoWall.length, '');
                const id = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                profile.photoWall.push({ id, title: inheritedTitle, src: pendingNewUrl });
                profile.galleryMode = 'photos';
                const uInp = wrap.querySelector('[data-rcg-new-purl]');
                const tInp = wrap.querySelector('[data-rcg-new-ptitle]');
                if (uInp) uInp.value = '';
                if (tInp) tInp.value = '';
                changed = true;
            }
            return changed;
        };

        const commitManagedPresetRename = () => {
            if (!presetMgrOpen) return false;
            const idx = Math.max(0, Math.min(PRESET_SLOT_COUNT - 1, managingPresetIdx));
            const slot = profile.presets[idx];
            if (!slot) return false;
            const nameInp = wrap.querySelector('[data-rcg-preset-name]');
            if (!nameInp) return false;
            const nextName = nameInp.value.trim().slice(0, 12) || `方案 ${idx + 1}`;
            if (slot.name !== nextName) {
                slot.name = nextName;
                saveProfile();
                return true;
            }
            return false;
        };

        const flushModalFieldsToStorageSync = () => {
            if (destroyed || !wrap.isConnected) return;
            commitManagedPresetRename();
            if (modalTab === 'look' || modalTab === 'profile' || modalTab === 'splash') {
                collectActiveTextAndUrlFields();
                saveProfile();
            } else if (modalTab === 'photos' && commitPendingPhotoFields()) {
                saveProfile();
            }
        };
        flushModalPendingSync = flushModalFieldsToStorageSync;

        const commitAllCurrentTabPending = () => {
            commitManagedPresetRename();
            if (modalTab === 'look' || modalTab === 'profile' || modalTab === 'splash') {
                const prevWp = profile.wallpaperUrl;
                collectActiveTextAndUrlFields();
                saveProfile();
                pruneOrphanIdbMedia();
                if (profile.wallpaperUrl !== prevWp) syncHomeWallpaperDom();
                refreshHeroAndVinyl(false);
            } else if (modalTab === 'photos' && commitPendingPhotoFields()) {
                saveProfile();
                pruneOrphanIdbMedia();
                refreshHeroAndVinyl(false);
            }
        };

        wrap.addEventListener('input', (e) => {
            if (e.target?.matches?.('[data-rcg-preset-name]')) {
                const idx = Math.max(0, Math.min(PRESET_SLOT_COUNT - 1, managingPresetIdx));
                const slot = profile.presets[idx];
                if (slot) {
                    const display = e.target.value.trim().slice(0, 12) || `方案 ${idx + 1}`;
                    const btn = wrap.querySelector(`[data-rcg-preset="${idx}"]`);
                    if (btn) {
                        btn.textContent = display;
                        btn.title = `选中「${display}」进行改名或覆盖`;
                    }
                }
            } else if (e.target?.matches?.('[data-rcg-hblur-range]')) {
                const v = Math.max(0, Math.min(20, parseInt(e.target.value, 10) || 0));
                profile.heroBlurPx = v;
                const valEl = wrap.querySelector('[data-rcg-hblur-val]');
                if (valEl) valEl.textContent = `${v}px`;
                syncBlurVars(profile.heroBlurPx, profile.cardBlurPx, profile.sheetTintPct);
            } else if (e.target?.matches?.('[data-rcg-cblur-range]')) {
                const v = Math.max(0, Math.min(20, parseInt(e.target.value, 10) || 0));
                profile.cardBlurPx = v;
                const valEl = wrap.querySelector('[data-rcg-cblur-val]');
                if (valEl) valEl.textContent = `${v}px`;
                syncBlurVars(profile.heroBlurPx, profile.cardBlurPx, profile.sheetTintPct);
            } else if (e.target?.matches?.('[data-rcg-tint-range]')) {
                const v = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
                profile.sheetTintPct = v;
                const valEl = wrap.querySelector('[data-rcg-tint-val]');
                if (valEl) valEl.textContent = `${v}%`;
                syncBlurVars(profile.heroBlurPx, profile.cardBlurPx, profile.sheetTintPct);
            } else if (e.target?.matches?.('[data-rcg-wpos-range]')) {
                const rawV = parseInt(e.target.value, 10);
                const v = Number.isFinite(rawV) ? Math.max(0, Math.min(100, rawV)) : 50;
                profile.wallpaperPos = v;
                const valEl = wrap.querySelector('[data-rcg-wpos-val]');
                if (valEl) valEl.textContent = `${v}%`;
                const wpThumb = wrap.querySelector('[data-rcg-wp-preview]');
                if (wpThumb) wpThumb.style.objectPosition = `${v}% ${v}%`;
                syncHomeWallpaperDom();
            }
        });

        wrap.addEventListener('pointerdown', (e) => {
            backdropPointerDown = (e.target === wrap);
        });

        let modalFocusScrollT1 = 0;
        let modalFocusScrollT2 = 0;
        wrap.addEventListener('focusin', (e) => {
            const t = e.target;
            if (!t || !/^(?:INPUT|TEXTAREA)$/.test(t.tagName)) return;
            if (!wrap.querySelector('.st-rcg-mbody')?.contains(t)) return;
            if (modalFocusScrollT1) hostWin.clearTimeout(modalFocusScrollT1);
            if (modalFocusScrollT2) hostWin.clearTimeout(modalFocusScrollT2);
            modalFocusScrollT1 = hostWin.setTimeout(scrollActiveFieldIntoModalBody, 90);
            modalFocusScrollT2 = hostWin.setTimeout(scrollActiveFieldIntoModalBody, 280);
        });

        wrap.addEventListener('keydown', (e) => {
            if (e.isComposing || e.keyCode === 229) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                commitAllCurrentTabPending();
                closeDecorateModal();
                return;
            }
            if (e.key !== 'Enter') return;
            const t = e.target;
            if (!t || t.tagName !== 'INPUT') return;
            if (t.matches('[data-rcg-new-purl], [data-rcg-new-ptitle]')) {
                const u = (wrap.querySelector('[data-rcg-new-purl]')?.value || '').trim();
                if (u) {
                    e.preventDefault();
                    wrap.querySelector('[data-rcg-add-purl]')?.click();
                } else {
                    e.preventDefault();
                    t.blur();
                }
                return;
            }
            if (t.matches('[data-rcg-ep-title], [data-rcg-ep-url]')) {
                e.preventDefault();
                const pid = t.getAttribute('data-rcg-ep-title') || t.getAttribute('data-rcg-ep-url');
                if (pid) wrap.querySelector(`[data-rcg-ep-save="${pid}"]`)?.click();
                return;
            }
            if (t.matches('[data-rcg-preset-name]')) {
                e.preventDefault();
                const renBtn = wrap.querySelector('[data-rcg-preset-rename]');
                if (renBtn) renBtn.click();
                else wrap.querySelector('[data-rcg-preset-save]')?.click();
                return;
            }
            if (t.matches('[data-rcg-f]')) {
                e.preventDefault();
                t.blur();
            }
        });

        // 方案名、个人资料与外链失焦自动保存（就地更新预览态不销毁按钮，防止吞点击）
        wrap.addEventListener('focusout', (e) => {
            if (e.target?.matches?.('[data-rcg-preset-name]')) {
                const idx = Math.max(0, Math.min(PRESET_SLOT_COUNT - 1, managingPresetIdx));
                if (profile.presets[idx]) {
                    commitManagedPresetRename();
                    const finalName = profile.presets[idx].name;
                    if (e.target.value.trim() !== finalName) e.target.value = finalName;
                    const btn = wrap.querySelector(`[data-rcg-preset="${idx}"]`);
                    if (btn) btn.textContent = finalName;
                }
            } else if ((modalTab === 'look' || modalTab === 'profile' || modalTab === 'splash') && e.target?.matches?.('[data-rcg-f]')) {
                const prevAv = profile.avatarUrl;
                const prevWp = profile.wallpaperUrl;
                collectActiveTextAndUrlFields();
                saveProfile();
                if (profile.avatarUrl !== prevAv || profile.wallpaperUrl !== prevWp) {
                    pruneOrphanIdbMedia();
                    if (profile.avatarUrl !== prevAv) syncAvatarPreviewDom();
                    if (profile.wallpaperUrl !== prevWp) {
                        syncWallpaperPreviewDom();
                        syncHomeWallpaperDom();
                    }
                }
                refreshHeroAndVinyl(false);
            } else if (modalTab === 'photos' && e.target?.matches?.('[data-rcg-ep-title]')) {
                const pid = e.target.getAttribute('data-rcg-ep-title');
                const pIdx = profile.photoWall.findIndex((p) => p.id === pid);
                const hit = pIdx >= 0 ? profile.photoWall[pIdx] : null;
                if (hit) {
                    const nextTitle = e.target.value.trim().slice(0, 24);
                    if (hit.title !== nextTitle) {
                        hit.title = nextTitle;
                        saveProfile({ forceTitleIdx: nextTitle ? -1 : pIdx });
                        const rowTitle = wrap.querySelector(`[data-rcg-pwrap="${pid}"] .st-rcg-ptitle`);
                        if (rowTitle) rowTitle.textContent = hit.title || `照片 #${pIdx + 1}`;
                        refreshHeroAndVinyl(false);
                    }
                }
            }
        });

        wrap.addEventListener('click', async (e) => {
            e.stopPropagation();
            const clickedBackdrop = (e.target === wrap && backdropPointerDown);
            backdropPointerDown = false;
            if (confirmClearPhotos && !e.target.closest('[data-rcg-clear-photos]')) {
                resetClearPhotosConfirm();
                const clrBtn = wrap.querySelector('[data-rcg-clear-photos]');
                if (clrBtn) clrBtn.textContent = '清空照片墙';
            }
            if (confirmDelPackId && !e.target.closest('[data-rcg-del-pack]')) {
                const prevId = confirmDelPackId;
                resetDelPackConfirm();
                const prevBtn = wrap.querySelector(`[data-rcg-del-pack="${prevId}"]`);
                if (prevBtn) prevBtn.textContent = '移除';
            }
            if (e.target.closest('[data-rcg-undo-switch]')) {
                if (restoreStashedLook()) {
                    editingPhotoId = '';
                    managingPresetIdx = profile.activePresetIndex >= 0 ? profile.activePresetIndex : 0;
                    syncUrlFoldFlagsWithProfile();
                    renderModalContent(true);
                    showModalToast('已撤销操作，恢复刚才的装扮');
                }
                return;
            }
            if (clickedBackdrop || e.target.closest('[data-rcg-mclose]')) {
                commitAllCurrentTabPending();
                closeDecorateModal();
                return;
            }
            const tabBtn = e.target.closest('[data-rcg-mtab]');
            if (tabBtn) {
                commitAllCurrentTabPending();
                if (modalTab === 'photos') editingPhotoId = '';
                const nextTab = normalizeTabName(tabBtn.getAttribute('data-rcg-mtab'));
                if (nextTab !== 'diag') lastMainTab = nextTab;
                modalTab = nextTab;
                renderModalContent(false);
                return;
            }
            const urlToggleBtn = e.target.closest('[data-rcg-toggle-url]');
            if (urlToggleBtn) {
                const kind = urlToggleBtn.getAttribute('data-rcg-toggle-url');
                if (kind === 'avatar') {
                    showAvatarUrlInput = !showAvatarUrlInput;
                    syncAvatarPreviewDom();
                    if (showAvatarUrlInput) {
                        const inp = wrap.querySelector('[data-rcg-f="avatarUrl"]');
                        try { inp?.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
                    }
                } else if (kind === 'wallpaper') {
                    showWallpaperUrlInput = !showWallpaperUrlInput;
                    syncWallpaperPreviewDom();
                    if (showWallpaperUrlInput) {
                        const inp = wrap.querySelector('[data-rcg-f="wallpaperUrl"]');
                        try { inp?.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
                    }
                }
                return;
            }
            if (e.target.closest('[data-rcg-toggle-pmgr]')) {
                commitManagedPresetRename();
                presetMgrOpen = !presetMgrOpen;
                if (presetMgrOpen) {
                    managingPresetIdx = profile.activePresetIndex >= 0 ? profile.activePresetIndex : 0;
                }
                renderModalContent(true);
                return;
            }
            const presetBtn = e.target.closest('[data-rcg-preset]');
            if (presetBtn) {
                if (isBatchUploading) {
                    showModalToast('正在上传图片中，请稍候');
                    return;
                }
                const nextIdx = parseInt(presetBtn.getAttribute('data-rcg-preset') || '0', 10);
                if (presetMgrOpen) {
                    commitManagedPresetRename();
                    managingPresetIdx = Math.max(0, Math.min(PRESET_SLOT_COUNT - 1, nextIdx));
                    renderModalContent(true);
                    return;
                }
                if (modalTab === 'look' || modalTab === 'profile' || modalTab === 'splash') collectActiveTextAndUrlFields();
                else if (modalTab === 'photos') commitPendingPhotoFields();
                saveProfile();
                if (profile.presets[nextIdx]) {
                    if (nextIdx === profile.activePresetIndex) {
                        showModalToast(`当前正在使用「${profile.presets[nextIdx].name}」，所有改动已实时同步`);
                        return;
                    }
                    const hadUnbound = hasAnyUnboundCustomLook();
                    if (loadLookPreset(nextIdx)) {
                        editingPhotoId = '';
                        managingPresetIdx = nextIdx;
                        syncUrlFoldFlagsWithProfile();
                        renderModalContent(true);
                        showModalToast(`已切换到「${profile.presets[nextIdx].name}」`, hadUnbound);
                    }
                } else {
                    if (saveCurrentLookToPreset(nextIdx)) {
                        editingPhotoId = '';
                        managingPresetIdx = nextIdx;
                        renderModalContent(true);
                        showModalToast(`已将当前装扮克隆存入「${profile.presets[nextIdx].name}」（点管理可改名）`);
                    }
                }
                return;
            }
            if (e.target.closest('[data-rcg-preset-rename]')) {
                const idx = Math.max(0, Math.min(PRESET_SLOT_COUNT - 1, managingPresetIdx));
                if (profile.presets[idx]) {
                    commitManagedPresetRename();
                    renderModalContent(true);
                    showModalToast(`已重命名为「${profile.presets[idx].name}」`);
                }
                return;
            }
            if (e.target.closest('[data-rcg-preset-save]')) {
                if (isBatchUploading) {
                    showModalToast('正在上传图片中，请稍候');
                    return;
                }
                const idx = Math.max(0, Math.min(PRESET_SLOT_COUNT - 1, managingPresetIdx));
                if (modalTab === 'look' || modalTab === 'profile' || modalTab === 'splash') collectActiveTextAndUrlFields();
                else if (modalTab === 'photos') commitPendingPhotoFields();
                const nameVal = wrap.querySelector('[data-rcg-preset-name]')?.value || '';
                const wasOccupied = Boolean(profile.presets[idx]);
                if (saveCurrentLookToPreset(idx, nameVal)) {
                    await pruneOrphanIdbMedia();
                    if (destroyed) return;
                    renderModalContent(true);
                    showModalToast(wasOccupied ? `已用当前装扮覆盖「${profile.presets[idx].name}」` : `已存入「${profile.presets[idx].name}」`);
                }
                return;
            }
            if (e.target.closest('[data-rcg-preset-clear]')) {
                if (isBatchUploading) {
                    showModalToast('正在上传图片中，请稍候');
                    return;
                }
                const idx = Math.max(0, Math.min(PRESET_SLOT_COUNT - 1, managingPresetIdx));
                const oldName = profile.presets[idx]?.name || `方案 ${idx + 1}`;
                if (clearLookPreset(idx)) {
                    await pruneOrphanIdbMedia();
                    if (destroyed) return;
                    renderModalContent(true);
                    showModalToast(`已清空「${oldName}」`);
                }
                return;
            }
            const tmodeBtn = e.target.closest('[data-rcg-tmode]');
            if (tmodeBtn) {
                collectActiveTextAndUrlFields();
                const nextMode = tmodeBtn.getAttribute('data-rcg-tmode');
                if (nextMode === 'auto' || nextMode === 'light' || nextMode === 'dark') {
                    profile.themeMode = nextMode;
                    invalidateThemeCache();
                    saveProfile();
                    refreshHeroAndVinyl(false);
                    renderModalContent();
                }
                return;
            }
            const htextBtn = e.target.closest('[data-rcg-htext]');
            if (htextBtn) {
                collectActiveTextAndUrlFields();
                const nextText = htextBtn.getAttribute('data-rcg-htext');
                if (nextText === 'auto' || nextText === 'light' || nextText === 'dark') {
                    profile.heroTextTone = nextText;
                    saveProfile();
                    refreshHeroAndVinyl(false);
                    renderModalContent();
                }
                return;
            }
            const gmodeBtn = e.target.closest('[data-rcg-gmode]');
            if (gmodeBtn) {
                collectActiveTextAndUrlFields();
                profile.galleryMode = gmodeBtn.getAttribute('data-rcg-gmode') === 'photos' ? 'photos' : 'chars';
                saveProfile();
                swapGalleryInPlace();
                renderModalContent();
                return;
            }
            const fontBtn = e.target.closest('[data-rcg-font]');
            if (fontBtn) {
                collectActiveTextAndUrlFields();
                profile.fontMode = fontBtn.getAttribute('data-rcg-font') === 'theme' ? 'theme' : 'system';
                saveProfile();
                refreshHeroAndVinyl(false);
                renderModalContent();
                return;
            }
            const toggleRow = e.target.closest('[data-rcg-toggle]');
            if (toggleRow) {
                collectActiveTextAndUrlFields();
                const key = toggleRow.getAttribute('data-rcg-toggle');
                if (key === 'hideInputOnHome' || key === 'hideTopbarOnHome') {
                    profile[key] = !profile[key];
                    if (key === 'hideTopbarOnHome') setTopbarRevealed(false);
                    saveProfile();
                    refreshHeroAndVinyl(false);
                    toggleRow.setAttribute('data-on', profile[key] ? 'true' : 'false');
                    scheduleVinylSettle();
                } else if (key === 'blurPreviewByDefault') {
                    profile.blurPreviewByDefault = !profile.blurPreviewByDefault;
                    profile.blurredChats = [];
                    profile.unblurredChats = [];
                    saveProfile();
                    syncAllCardPrivacyStates();
                    toggleRow.setAttribute('data-on', profile.blurPreviewByDefault ? 'true' : 'false');
                } else if (key === 'splashEnabled') {
                    profile.splashEnabled = !profile.splashEnabled;
                    saveProfile();
                    toggleRow.setAttribute('data-on', profile.splashEnabled ? 'true' : 'false');
                    if (profile.splashEnabled) {
                        scheduleIdleSplashBake(true);
                    }
                }
                return;
            }
            if (e.target.closest('[data-rcg-toggle-tshelf]')) {
                collectActiveTextAndUrlFields();
                themeShelfOpen = !themeShelfOpen;
                renderModalContent(true);
                return;
            }
            if (e.target.closest('[data-rcg-toggle-spfold]')) {
                collectActiveTextAndUrlFields();
                splashTextFoldOpen = !splashTextFoldOpen;
                renderModalContent(true);
                return;
            }
            const spMixBtn = e.target.closest('[data-rcg-sp-mix]');
            if (spMixBtn) {
                collectActiveTextAndUrlFields();
                const nextMix = normalizeSplashMixMode(spMixBtn.getAttribute('data-rcg-sp-mix'));
                if (profile.splashMixMode !== nextMix) {
                    profile.splashMixMode = nextMix;
                    saveProfile();
                    renderModalContent(true);
                    scheduleIdleSplashBake(true);
                }
                return;
            }
            const spToneBtn = e.target.closest('[data-rcg-sp-tone]');
            if (spToneBtn) {
                collectActiveTextAndUrlFields();
                const nextTone = normalizeSplashTone(spToneBtn.getAttribute('data-rcg-sp-tone'));
                if (profile.splashTone !== nextTone) {
                    profile.splashTone = nextTone;
                    saveProfile();
                    renderModalContent(true);
                    scheduleIdleSplashBake(true);
                }
                return;
            }
            if (e.target.closest('[data-rcg-sp-darkroom]')) {
                collectActiveTextAndUrlFields();
                profile.splashDarkroom = !profile.splashDarkroom;
                saveProfile();
                renderModalContent(true);
                scheduleIdleSplashBake(true);
                return;
            }
            const spSrcBtn = e.target.closest('[data-rcg-sp-src]');
            if (spSrcBtn) {
                collectActiveTextAndUrlFields();
                const sk = spSrcBtn.getAttribute('data-rcg-sp-src');
                if (sk === 'splashUseChars' || sk === 'splashUseUser' || sk === 'splashUsePhotos') {
                    profile[sk] = !profile[sk];
                    saveProfile();
                    renderModalContent(true);
                    scheduleIdleSplashBake(true);
                }
                return;
            }
            if (e.target.closest('[data-rcg-preview-splash]')) {
                if (isSplashActionBusy) return;
                isSplashActionBusy = true;
                try {
                    commitAllCurrentTabPending();
                    const curSig = computeCurrentSplashSignature();
                    if (curSig !== lastBakedSig) {
                        showModalToast('正在按当前设定生成唱片墙…');
                        await bakeSplashCollageNow(true);
                    }
                    if (!destroyed) {
                        // 预览直接浮在装扮弹窗之上，揭幕或点跳过后稳稳回到原设置页不关弹窗！
                        openSplashScreen(true);
                    }
                } finally {
                    isSplashActionBusy = false;
                }
                return;
            }
            if (e.target.closest('[data-rcg-shuffle-splash]')) {
                if (isSplashActionBusy) return;
                isSplashActionBusy = true;
                try {
                    commitAllCurrentTabPending();
                    profile.splashLayoutSeed = (profile.splashLayoutSeed + 1) % 10000;
                    saveProfile();
                    showModalToast('正在切换排布构图与登场封面…');
                    await bakeSplashCollageNow(true);
                    if (!destroyed) {
                        openSplashScreen(true);
                    }
                } finally {
                    isSplashActionBusy = false;
                }
                return;
            }
            const delPackBtn = e.target.closest('[data-rcg-del-pack]');
            if (delPackBtn) {
                const pid = delPackBtn.getAttribute('data-rcg-del-pack');
                if (!pid) return;
                if (confirmDelPackId !== pid) {
                    resetDelPackConfirm();
                    confirmDelPackId = pid;
                    delPackBtn.textContent = '确认？';
                    showModalToast('再次点击「确认？」移除该样式包');
                    confirmDelPackTimer = hostWin.setTimeout(() => {
                        confirmDelPackTimer = 0;
                        confirmDelPackId = '';
                        const b = wrap.querySelector(`[data-rcg-del-pack="${pid}"]`);
                        if (b && b.isConnected) b.textContent = '移除';
                    }, 3000);
                    return;
                }
                resetDelPackConfirm();
                profile.customStylePacks = profile.customStylePacks.filter((p) => p.id !== pid);
                if (profile.activeThemeId === pid) {
                    profile.activeThemeId = 'netease';
                    profile.customThemeCss = '';
                    applyCustomThemePackCss();
                }
                saveProfile();
                await pruneOrphanIdbMedia();
                if (destroyed) return;
                syncExtDrawerUi();
                if (wrap.isConnected) {
                    renderModalContent(true);
                    showModalToast('已移除该自定义样式包');
                }
                return;
            }
            const selThemeEl = e.target.closest('[data-rcg-select-theme]');
            if (selThemeEl) {
                const tid = selThemeEl.getAttribute('data-rcg-select-theme') || 'netease';
                if (activateStylePackById(tid)) {
                    syncUrlFoldFlagsWithProfile();
                    scheduleIdleSplashBake(true);
                    renderModalContent(true);
                    const curName = getActiveThemeDisplayName();
                    showModalToast(`已切换橱窗主题为「${curName}」`);
                }
                return;
            }
            if (e.target.closest('[data-rcg-import-pack]')) {
                if (isBatchUploading) {
                    showModalToast('正在处理图片中，请稍候');
                    return;
                }
                wrap.querySelector('[data-rcg-pack-file]')?.click();
                return;
            }
            if (e.target.closest('[data-rcg-export-pack]')) {
                commitAllCurrentTabPending();
                exportCurrentAsStylePack();
                showModalToast('已导出当前橱窗样式包 (.json)');
                return;
            }
            if (e.target.closest('[data-rcg-pick-avatar]')) {
                wrap.querySelector('[data-rcg-avatar-file]')?.click();
                return;
            }
            if (e.target.closest('[data-rcg-clear-avatar]')) {
                if (isBatchUploading) {
                    showModalToast('正在处理图片中，请稍候');
                    return;
                }
                collectActiveTextAndUrlFields();
                profile.avatarUrl = '';
                showAvatarUrlInput = false;
                const avInp = wrap.querySelector('[data-rcg-f="avatarUrl"]');
                if (avInp) avInp.value = '';
                saveProfile();
                await pruneOrphanIdbMedia();
                if (destroyed) return;
                refreshHeroAndVinyl(false);
                renderModalContent();
                showModalToast('当前头像已清除');
                return;
            }
            if (e.target.closest('[data-rcg-pick-wallpaper]')) {
                wrap.querySelector('[data-rcg-wallpaper-file]')?.click();
                return;
            }
            if (e.target.closest('[data-rcg-clear-wallpaper]')) {
                if (isBatchUploading) {
                    showModalToast('正在处理图片中，请稍候');
                    return;
                }
                collectActiveTextAndUrlFields();
                profile.wallpaperUrl = '';
                profile.wallpaperPos = 50;
                showWallpaperUrlInput = false;
                const wpInp = wrap.querySelector('[data-rcg-f="wallpaperUrl"]');
                if (wpInp) wpInp.value = '';
                saveProfile();
                await pruneOrphanIdbMedia();
                if (destroyed) return;
                syncHomeWallpaperDom();
                refreshHeroAndVinyl(false);
                renderModalContent();
                showModalToast('主页专属壁纸已清除，已恢复原壁纸');
                return;
            }
            if (e.target.closest('[data-rcg-reset-look]')) {
                collectActiveTextAndUrlFields();
                undoLookSnapshot = {
                    look: captureCurrentLookSnapshot('重置前装扮', Math.max(0, profile.activePresetIndex)),
                    activeIdx: profile.activePresetIndex,
                    hideInputOnHome: profile.hideInputOnHome,
                    hideTopbarOnHome: profile.hideTopbarOnHome,
                    label: '撤销重置',
                };
                const d = defaultProfile();
                profile.activePresetIndex = -1;
                profile.themeMode = d.themeMode;
                profile.heroTextTone = d.heroTextTone;
                profile.fontMode = d.fontMode;
                profile.heroBlurPx = d.heroBlurPx;
                profile.cardBlurPx = d.cardBlurPx;
                profile.sheetTintPct = d.sheetTintPct;
                profile.hideInputOnHome = d.hideInputOnHome;
                profile.hideTopbarOnHome = d.hideTopbarOnHome;
                invalidateThemeCache();
                saveProfile({ syncActiveSlot: false });
                refreshHeroAndVinyl(false);
                renderModalContent();
                showModalToast('当前外观参数已恢复默认（未改动已存组合）', true);
                return;
            }
            if (e.target.closest('[data-rcg-msave]')) {
                commitAllCurrentTabPending();
                closeDecorateModal();
                return;
            }
            if (e.target.closest('[data-rcg-batch-replace]')) {
                if (isBatchUploading) {
                    showModalToast('正在上传中，请稍候');
                    return;
                }
                wrap.querySelector('[data-rcg-replace-file]')?.click();
                return;
            }
            if (e.target.closest('[data-rcg-clear-photos]')) {
                if (isBatchUploading) {
                    showModalToast('正在上传中，请稍候');
                    return;
                }
                if (profile.photoWall.length < 2) return;
                if (!confirmClearPhotos) {
                    confirmClearPhotos = true;
                    const clrBtn = wrap.querySelector('[data-rcg-clear-photos]');
                    if (clrBtn) clrBtn.textContent = '确认清空？';
                    showModalToast('再次点击「确认清空？」清空照片（原底部短词会自动记住供新图继承）');
                    if (clearPhotosConfirmTimer) hostWin.clearTimeout(clearPhotosConfirmTimer);
                    clearPhotosConfirmTimer = hostWin.setTimeout(() => {
                        clearPhotosConfirmTimer = 0;
                        confirmClearPhotos = false;
                        const btn = wrap.querySelector('[data-rcg-clear-photos]');
                        if (btn && btn.isConnected) btn.textContent = '清空照片墙';
                    }, 3200);
                    return;
                }
                resetClearPhotosConfirm();
                mergePhotoTitlesIntoMemory(profile.photoWall);
                profile.photoWall = [];
                editingPhotoId = '';
                saveProfile();
                await pruneOrphanIdbMedia();
                if (destroyed) return;
                refreshHeroAndVinyl(false);
                if (wrap.isConnected) {
                    renderModalContent();
                    showModalToast('已清空照片墙（新传图片留空短词将自动继承原名称）');
                }
                return;
            }
            if (e.target.closest('[data-rcg-pick-pfile]')) {
                if (isBatchUploading) {
                    showModalToast('正在批量上传中，请稍候');
                    return;
                }
                if (profile.photoWall.length >= MAX_PHOTO_WALL) {
                    showModalToast(`照片墙最多支持 ${MAX_PHOTO_WALL} 张`);
                    return;
                }
                wrap.querySelector('[data-rcg-photo-file]')?.click();
                return;
            }
            if (e.target.closest('[data-rcg-add-purl]')) {
                const urlInp = wrap.querySelector('[data-rcg-new-purl]');
                const titleInp = wrap.querySelector('[data-rcg-new-ptitle]');
                const u = (urlInp?.value || '').trim();
                if (!u) {
                    showModalToast('请先粘贴图片链接或点右侧上传');
                    return;
                }
                if (!isPlausibleImageUrl(u)) {
                    showModalToast('请输入有效的图片直链（如 https://...）');
                    return;
                }
                if (profile.photoWall.length >= MAX_PHOTO_WALL) {
                    showModalToast(`照片墙最多支持 ${MAX_PHOTO_WALL} 张`);
                    return;
                }
                const rawTitle = (titleInp?.value || '').trim().slice(0, 24);
                const finalTitle = rawTitle || getInheritedPhotoTitle(profile.photoWall.length, '');
                const id = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                profile.photoWall.push({ id, title: finalTitle, src: u });
                profile.galleryMode = 'photos';
                if (urlInp) urlInp.value = '';
                if (titleInp) titleInp.value = '';
                saveProfile();
                refreshHeroAndVinyl(false);
                renderModalContent();
                showModalToast('已添加到照片墙');
                return;
            }
            const moveBtn = e.target.closest('[data-rcg-pmove]');
            if (moveBtn) {
                if (isBatchUploading) {
                    showModalToast('正在处理图片中，请稍候');
                    return;
                }
                commitEditingPhotoOnly(editingPhotoId);
                const pid = moveBtn.getAttribute('data-rcg-pid');
                const delta = parseInt(moveBtn.getAttribute('data-rcg-pmove') || '0', 10);
                const idx = profile.photoWall.findIndex((p) => p.id === pid);
                const nextIdx = idx + delta;
                if (idx >= 0 && nextIdx >= 0 && nextIdx < profile.photoWall.length) {
                    const tmp = profile.photoWall[idx];
                    profile.photoWall[idx] = profile.photoWall[nextIdx];
                    profile.photoWall[nextIdx] = tmp;
                    saveProfile();
                    pruneOrphanIdbMedia();
                    refreshHeroAndVinyl(false);
                    renderModalContent();
                }
                return;
            }
            const peditBtn = e.target.closest('[data-rcg-pedit-toggle]');
            if (peditBtn) {
                if (editingPhotoId && commitEditingPhotoOnly(editingPhotoId)) {
                    saveProfile();
                    pruneOrphanIdbMedia();
                    refreshHeroAndVinyl(false);
                }
                const pid = peditBtn.getAttribute('data-rcg-pedit-toggle');
                editingPhotoId = editingPhotoId === pid ? '' : pid;
                renderModalContent();
                return;
            }
            const epPickBtn = e.target.closest('[data-rcg-ep-pick]');
            if (epPickBtn) {
                const pid = epPickBtn.getAttribute('data-rcg-ep-pick');
                wrap.querySelector(`[data-rcg-ep-file="${pid}"]`)?.click();
                return;
            }
            const epSaveBtn = e.target.closest('[data-rcg-ep-save]');
            if (epSaveBtn) {
                const pid = epSaveBtn.getAttribute('data-rcg-ep-save');
                const pIdx = profile.photoWall.findIndex((p) => p.id === pid);
                const hit = pIdx >= 0 ? profile.photoWall[pIdx] : null;
                if (!hit) return;
                const titleEl = wrap.querySelector(`[data-rcg-ep-title="${pid}"]`);
                const urlEl = wrap.querySelector(`[data-rcg-ep-url="${pid}"]`);
                if (titleEl) hit.title = titleEl.value.trim().slice(0, 24);
                const newUrl = (urlEl?.value || '').trim();
                if (newUrl && !isPlausibleImageUrl(newUrl)) {
                    showModalToast('请输入有效的图片直链（如 https://...）');
                    return;
                }
                if (newUrl && hit.src !== newUrl) {
                    galleryColorCache.delete(makeShortImgKey(resolveMediaSrc(hit.src)));
                    hit.src = newUrl;
                }
                editingPhotoId = '';
                saveProfile({ forceTitleIdx: hit.title ? -1 : pIdx });
                pruneOrphanIdbMedia();
                refreshHeroAndVinyl(false);
                renderModalContent();
                showModalToast('照片已更新');
                return;
            }
            const delBtn = e.target.closest('[data-rcg-del-photo]');
            if (delBtn) {
                if (isBatchUploading) {
                    showModalToast('正在处理图片中，请稍候');
                    return;
                }
                const pid = delBtn.getAttribute('data-rcg-del-photo');
                if (editingPhotoId && editingPhotoId !== pid) {
                    commitEditingPhotoOnly(editingPhotoId);
                }
                if (profile.photoWall.length === 1) {
                    mergePhotoTitlesIntoMemory(profile.photoWall);
                }
                profile.photoWall = profile.photoWall.filter((p) => p.id !== pid);
                if (editingPhotoId === pid) editingPhotoId = '';
                saveProfile();
                await pruneOrphanIdbMedia();
                if (destroyed) return;
                refreshHeroAndVinyl(false);
                renderModalContent();
                showModalToast('已删除照片');
                return;
            }
            if (e.target.closest('[data-rcg-export]')) {
                commitAllCurrentTabPending();
                const media = {};
                collectAllReferencedIdbKeys().forEach((key) => {
                    if (idbUrlCache.has(key)) media[key] = idbUrlCache.get(key);
                });
                const payload = { version: EXT_VERSION, profile, media };
                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = pdoc.createElement('a');
                a.href = url;
                a.download = `st-netease-home-${new Date().toISOString().slice(0, 10)}.json`;
                a.rel = 'noopener';
                (pdoc.body || pdoc.documentElement).appendChild(a);
                a.click();
                a.remove();
                const revokeTid = hostWin.setTimeout(() => {
                    pendingBlobUrls.delete(url);
                    try { URL.revokeObjectURL(url); } catch (err) { /* ignore */ }
                }, 15000);
                pendingBlobUrls.set(url, revokeTid);
                showModalToast('装扮配置已导出');
                return;
            }
            if (e.target.closest('[data-rcg-import]')) {
                if (isBatchUploading) {
                    showModalToast('正在上传图片中，请稍候');
                    return;
                }
                wrap.querySelector('[data-rcg-import-file]')?.click();
                return;
            }
            if (e.target.closest('[data-rcg-diag-refresh]')) {
                renderModalContent();
                showModalToast('已刷新诊断数据');
                return;
            }
            const copyDiagBtn = e.target.closest('[data-rcg-diag-copy]');
            if (copyDiagBtn) {
                const ta = wrap.querySelector('.st-rcg-diag-ta');
                const txt = ta ? ta.value : buildHomeDiagnostic();
                let ok = false;
                try {
                    if (hostWin.navigator?.clipboard?.writeText) {
                        await hostWin.navigator.clipboard.writeText(txt);
                        ok = true;
                    }
                } catch (err) { ok = false; }
                if (!ok && ta) {
                    try {
                        ta.focus();
                        ta.select();
                        ok = Boolean(pdoc.execCommand && pdoc.execCommand('copy'));
                    } catch (err) { ok = false; }
                }
                copyDiagBtn.textContent = ok ? '已复制诊断日志' : '请手动全选复制';
                if (copyDiagTimer) hostWin.clearTimeout(copyDiagTimer);
                copyDiagTimer = hostWin.setTimeout(() => {
                    copyDiagTimer = 0;
                    if (!destroyed && copyDiagBtn.isConnected) copyDiagBtn.textContent = '复制诊断日志';
                }, 1800);
            }
        });

        const storeCompressedModalImage = async (file, keyPrefix, maxSide, quality, cropSquare, gen, deferMirror = false) => {
            const dataUrl = await compressImageFile(file, maxSide, quality, cropSquare);
            if (destroyed || gen !== profileLoadGen || !wrap.isConnected) return { aborted: true };
            const key = `${keyPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            const saveRes = await saveMediaToIdb(key, dataUrl, deferMirror);
            if (!saveRes.ok) return { ok: false, key: '' };
            if (destroyed || gen !== profileLoadGen || !wrap.isConnected) {
                await pruneOrphanIdbMedia();
                return { aborted: true };
            }
            return { ok: true, key };
        };

        const runSingleImageSlotUpload = async (file, opts) => {
            const errMsg = validateImageFile(file);
            if (errMsg) { showModalToast(errMsg); return; }
            if (isBatchUploading) { showModalToast('正在处理图片中，请稍候'); return; }
            const gen = profileLoadGen;
            if (opts.progressMsg) showModalToast(opts.progressMsg);
            isBatchUploading = true;
            try {
                const res = await storeCompressedModalImage(file, opts.prefix, opts.maxSide, opts.quality, opts.cropSquare, gen, false);
                if (res.aborted) return;
                if (!res.ok) {
                    if (!destroyed && wrap.isConnected) showModalToast(opts.quotaMsg);
                    return;
                }
                if (opts.applyKey(res.key) === false) {
                    await pruneOrphanIdbMedia();
                    return;
                }
                saveProfile();
                await pruneOrphanIdbMedia();
                if (destroyed) return;
                if (opts.isWallpaper) syncHomeWallpaperDom();
                refreshHeroAndVinyl(false);
                if (wrap.isConnected) {
                    renderModalContent();
                    showModalToast(opts.doneMsg);
                }
            } catch (err) {
                if (!destroyed && wrap.isConnected) showModalToast(err?.message || opts.errFallback);
            } finally {
                isBatchUploading = false;
            }
        };

        const runBatchPhotoWallUpload = async (files, isReplaceMode) => {
            if (!files.length) return;
            if (isBatchUploading) { showModalToast('正在处理图片中，请稍候'); return; }
            const cap = isReplaceMode ? MAX_PHOTO_WALL : Math.max(0, MAX_PHOTO_WALL - profile.photoWall.length);
            if (cap <= 0) { showModalToast(`照片墙最多支持 ${MAX_PHOTO_WALL} 张`); return; }
            const gen = profileLoadGen;
            const rawTitle = isReplaceMode ? '' : (wrap.querySelector('[data-rcg-new-ptitle]')?.value || '').trim().slice(0, 24);
            const toProcess = files.slice(0, cap);
            const skippedCap = Math.max(0, files.length - toProcess.length);
            let replacedCount = 0, addedCount = 0, invalidCount = 0, failCount = 0, writeIdx = 0;
            let firstErrMsg = '';
            isBatchUploading = true;
            try {
                for (let i = 0; i < toProcess.length; i++) {
                    if (destroyed || gen !== profileLoadGen || !wrap.isConnected) break;
                    const file = toProcess[i];
                    const errMsg = validateImageFile(file);
                    if (errMsg) {
                        invalidCount++;
                        if (!firstErrMsg) firstErrMsg = errMsg;
                        continue;
                    }
                    if (toProcess.length > 1) {
                        showModalToast(`正在${isReplaceMode ? '替换' : '上传'} ${i + 1} / ${toProcess.length}…`);
                    }
                    try {
                        const res = await storeCompressedModalImage(file, `p_${i}`, PHOTO_WALL_MAX_SIDE, 0.82, true, gen, toProcess.length > 1);
                        if (res.aborted) break;
                        if (!res.ok) {
                            failCount++;
                            if (!firstErrMsg) firstErrMsg = '本地存储空间不足或被拦截，图片未能保存';
                            continue;
                        }
                        if (isReplaceMode && writeIdx < profile.photoWall.length) {
                            const curItem = profile.photoWall[writeIdx++];
                            galleryColorCache.delete(makeShortImgKey(resolveMediaSrc(curItem.src)));
                            curItem.src = `idb:${res.key}`;
                            replacedCount++;
                        } else if (profile.photoWall.length < MAX_PHOTO_WALL) {
                            const slotIdx = profile.photoWall.length;
                            profile.photoWall.push({
                                id: res.key,
                                title: rawTitle || getInheritedPhotoTitle(slotIdx, file.name),
                                src: `idb:${res.key}`,
                            });
                            addedCount++;
                            writeIdx++;
                        }
                    } catch (err) {
                        failCount++;
                        if (!firstErrMsg && err?.message) firstErrMsg = err.message;
                    }
                }
                if (destroyed) return;
                if (gen !== profileLoadGen) {
                    await pruneOrphanIdbMedia();
                    return;
                }
                if (replacedCount + addedCount > 0) {
                    profile.galleryMode = 'photos';
                    if (isReplaceMode) editingPhotoId = '';
                    saveProfile();
                    await pruneOrphanIdbMedia();
                    if (destroyed) return;
                    refreshHeroAndVinyl(false);
                    if (wrap.isConnected) {
                        if (!isReplaceMode) {
                            const tInp = wrap.querySelector('[data-rcg-new-ptitle]');
                            const uInp = wrap.querySelector('[data-rcg-new-purl]');
                            if (tInp) tInp.value = '';
                            if (uInp) uInp.value = '';
                        }
                        renderModalContent();
                        if (!isReplaceMode && files.length === 1 && addedCount === 1) {
                            showModalToast('已上传至照片墙');
                        } else {
                            const parts = [];
                            if (replacedCount > 0) parts.push(`已替换 ${replacedCount} 张（原短词保留）`);
                            if (addedCount > 0) parts.push(`${isReplaceMode ? '新增' : '已上传'} ${addedCount} 张`);
                            if (skippedCap > 0) parts.push(`超上限跳过 ${skippedCap} 张`);
                            if (invalidCount + failCount > 0) parts.push(`${invalidCount + failCount} 张跳过`);
                            showModalToast(parts.join('，'));
                        }
                    }
                } else if (wrap.isConnected) {
                    showModalToast(firstErrMsg || (isReplaceMode ? '批量换图失败，请重试' : '图片上传失败，请重试'));
                }
            } finally {
                isBatchUploading = false;
            }
        };

        wrap.addEventListener('change', async (e) => {
            const target = e.target;
            if (!target) return;
            if (target.matches('[data-rcg-hblur-range]') || target.matches('[data-rcg-cblur-range]') || target.matches('[data-rcg-tint-range]') || target.matches('[data-rcg-wpos-range]')) {
                saveProfile();
                return;
            }
            if (target.matches('[data-rcg-wallpaper-file]')) {
                const file = target.files?.[0];
                target.value = '';
                await runSingleImageSlotUpload(file, {
                    prefix: 'wp', maxSide: WALLPAPER_MAX_SIDE, quality: 0.84, cropSquare: false, isWallpaper: true,
                    progressMsg: '正在处理壁纸…',
                    quotaMsg: '壁纸保存失败：本地存储空间不足或被拦截',
                    doneMsg: '主页专属壁纸已更新',
                    errFallback: '壁纸处理失败，请重试',
                    applyKey: (wpKey) => {
                        collectActiveTextAndUrlFields();
                        profile.wallpaperUrl = `idb:${wpKey}`;
                        showWallpaperUrlInput = false;
                        const wpUrlInp = wrap.querySelector('[data-rcg-f="wallpaperUrl"]');
                        if (wpUrlInp) wpUrlInp.value = '';
                    },
                });
                return;
            }
            if (target.matches('[data-rcg-avatar-file]')) {
                const file = target.files?.[0];
                target.value = '';
                await runSingleImageSlotUpload(file, {
                    prefix: 'av', maxSide: AVATAR_MAX_SIDE, quality: 0.85, cropSquare: true, isWallpaper: false,
                    progressMsg: '',
                    quotaMsg: '头像保存失败：本地存储空间不足或被拦截',
                    doneMsg: '头像已更新',
                    errFallback: '头像处理失败，请重试',
                    applyKey: (avKey) => {
                        collectActiveTextAndUrlFields();
                        profile.avatarUrl = `idb:${avKey}`;
                        showAvatarUrlInput = false;
                        const avUrlInp = wrap.querySelector('[data-rcg-f="avatarUrl"]');
                        if (avUrlInp) avUrlInp.value = '';
                    },
                });
                return;
            }
            if (target.matches('[data-rcg-photo-file]')) {
                const files = Array.from(target.files || []);
                target.value = '';
                await runBatchPhotoWallUpload(files, false);
                return;
            }
            if (target.matches('[data-rcg-replace-file]')) {
                const files = Array.from(target.files || []);
                target.value = '';
                await runBatchPhotoWallUpload(files, true);
                return;
            }
            if (target.matches('[data-rcg-ep-file]')) {
                const pid = target.getAttribute('data-rcg-ep-file');
                const file = target.files?.[0];
                target.value = '';
                if (!profile.photoWall.some((p) => p.id === pid)) return;
                const editedTitle = wrap.querySelector(`[data-rcg-ep-title="${pid}"]`)?.value;
                await runSingleImageSlotUpload(file, {
                    prefix: 'p', maxSide: PHOTO_WALL_MAX_SIDE, quality: 0.82, cropSquare: true, isWallpaper: false,
                    progressMsg: '',
                    quotaMsg: '图片保存失败：本地存储空间不足或被拦截',
                    doneMsg: '已更换图片',
                    errFallback: '更换图片失败',
                    applyKey: (newKey) => {
                        const targetPhoto = profile.photoWall.find((p) => p.id === pid);
                        if (!targetPhoto) return false;
                        if (editedTitle !== undefined) targetPhoto.title = editedTitle.trim().slice(0, 24);
                        galleryColorCache.delete(makeShortImgKey(resolveMediaSrc(targetPhoto.src)));
                        targetPhoto.src = `idb:${newKey}`;
                        const epUrlInp = wrap.querySelector(`[data-rcg-ep-url="${pid}"]`);
                        if (epUrlInp) epUrlInp.value = '';
                        return true;
                    },
                });
                return;
            }
            if (target.matches('[data-rcg-pack-file]')) {
                const pFile = target.files?.[0];
                target.value = '';
                if (!pFile) return;
                if (isBatchUploading) { showModalToast('正在处理图片中，请稍候'); return; }
                if (pFile.size > 45 * 1024 * 1024) { showModalToast('样式包体积过大'); return; }
                const gen = profileLoadGen;
                isBatchUploading = true;
                const reader = new FileReader();
                reader.onerror = () => {
                    isBatchUploading = false;
                    if (!destroyed && wrap.isConnected) showModalToast('读取样式包失败');
                };
                reader.onload = async () => {
                    try {
                        if (destroyed || gen !== profileLoadGen) return;
                        const data = JSON.parse(String(reader.result || '{}'));
                        const res = await importStylePackPayload(data, pFile.name);
                        if (destroyed) return;
                        if (!res.ok) {
                            if (wrap.isConnected) showModalToast(res.msg || '样式包格式不正确');
                            return;
                        }
                        themeShelfOpen = true;
                        syncUrlFoldFlagsWithProfile();
                        syncHomeWallpaperDom();
                        refreshHeroAndVinyl(false);
                        scheduleIdleSplashBake(true);
                        if (wrap.isConnected) {
                            renderModalContent(true);
                            showModalToast(`已载入并启用样式「${res.name}」`);
                        }
                    } catch (err) {
                        if (!destroyed && wrap.isConnected) showModalToast('JSON 解析失败，请检查样式包文件');
                    } finally {
                        isBatchUploading = false;
                    }
                };
                reader.readAsText(pFile);
                return;
            }
            if (target.matches('[data-rcg-import-file]')) {
                const file = target.files?.[0];
                target.value = '';
                if (!file) return;
                if (isBatchUploading) {
                    showModalToast('正在处理图片中，请稍候');
                    return;
                }
                if (file.size > 45 * 1024 * 1024) {
                    showModalToast('备份文件过大，请检查是否为正确的装扮备份');
                    return;
                }
                const isObviousMedia = /^(?:image|video|audio)\//i.test(file.type || '');
                const isJsonLike = !isObviousMedia && (
                    !file.type ||
                    file.type === 'application/json' ||
                    file.type === 'text/plain' ||
                    file.type === 'application/octet-stream' ||
                    /\.json(?:\.txt)?$/i.test(file.name || '')
                );
                if (!isJsonLike) {
                    showModalToast('请选择 .json 格式的装扮备份文件');
                    return;
                }
                const gen = profileLoadGen;
                isBatchUploading = true;
                const reader = new FileReader();
                reader.onerror = () => {
                    isBatchUploading = false;
                    if (!destroyed && wrap.isConnected) showModalToast('读取备份文件失败，请重试');
                };
                reader.onload = async () => {
                    try {
                        if (destroyed || gen !== profileLoadGen) return;
                        const data = JSON.parse(String(reader.result || '{}'));
                        if (data && data.type === 'script' && typeof data.content === 'string') {
                            if (wrap.isConnected) showModalToast('这是酒馆助手脚本文件，请在酒馆助手面板导入');
                            return;
                        }
                        if (!data || !data.profile || typeof data.profile !== 'object' || Array.isArray(data.profile)) {
                            if (wrap.isConnected) showModalToast('备份文件格式不正确');
                            return;
                        }
                        const nextProfile = normalizeProfile(data.profile);
                        const validMediaEntries = [];
                        if (data.media && typeof data.media === 'object') {
                            const maxMedia = (PRESET_SLOT_COUNT + 1) * 20;
                            for (const [k, v] of Object.entries(data.media)) {
                                if (validMediaEntries.length >= maxMedia) break;
                                if (k && typeof v === 'string' && v.startsWith('data:image/') && v.length <= 6000000) {
                                    validMediaEntries.push({ id: k, dataUrl: v });
                                }
                            }
                        }
                        if (validMediaEntries.length > 0) {
                            validMediaEntries.forEach(({ id, dataUrl }) => idbUrlCache.set(id, dataUrl));
                            await putBatchMediaToIdb(validMediaEntries);
                        }
                        if (destroyed || gen !== profileLoadGen) {
                            await pruneOrphanIdbMedia();
                            return;
                        }
                        profileLoadGen++;
                        profile = nextProfile;
                        persistedOpenGroups.clear();
                        galleryColorCache.clear();
                        editingPhotoId = '';
                        presetMgrOpen = false;
                        managingPresetIdx = profile.activePresetIndex >= 0 ? profile.activePresetIndex : 0;
                        const stripMissingMedia = (obj) => {
                            if (!obj) return;
                            if (obj.avatarUrl.startsWith('idb:') && !idbUrlCache.has(obj.avatarUrl.slice(4))) obj.avatarUrl = '';
                            if (obj.wallpaperUrl.startsWith('idb:') && !idbUrlCache.has(obj.wallpaperUrl.slice(4))) obj.wallpaperUrl = '';
                            obj.photoWall = obj.photoWall.filter((p) => !p.src.startsWith('idb:') || idbUrlCache.has(p.src.slice(4)));
                        };
                        stripMissingMedia(profile);
                        profile.presets.forEach(stripMissingMedia);
                        syncUrlFoldFlagsWithProfile();
                        invalidateThemeCache();
                        saveProfile();
                        await pruneOrphanIdbMedia();
                        if (destroyed) return;
                        syncHomeWallpaperDom();
                        refreshHeroAndVinyl(false);
                        if (wrap.isConnected) {
                            renderModalContent(false);
                            showModalToast('装扮配置导入成功');
                        }
                    } catch (err) {
                        if (!destroyed && wrap.isConnected) showModalToast('JSON 解析失败，请检查文件');
                    } finally {
                        isBatchUploading = false;
                    }
                };
                reader.readAsText(file);
            }
        });

        renderModalContent(false);
        (pdoc.documentElement || pdoc.body).appendChild(wrap);
        syncHostOverlayClasses();
        syncVv();
        if (modalTab === 'photos' && editingPhotoId) {
            miscRafs.push(hostWin.requestAnimationFrame(() => {
                if (!wrap.isConnected) return;
                const rowEl = wrap.querySelector(`[data-rcg-pwrap="${editingPhotoId}"]`);
                const bodyEl = wrap.querySelector('.st-rcg-mbody');
                if (rowEl && bodyEl) {
                    const topOffset = rowEl.offsetTop - bodyEl.offsetTop - Math.max(12, Math.floor((bodyEl.clientHeight - rowEl.offsetHeight) / 2));
                    bodyEl.scrollTop = Math.max(0, topOffset);
                }
            }));
        } else if ((modalTab === 'look' || modalTab === 'profile' || modalTab === 'splash') && initialFocusField) {
            miscRafs.push(hostWin.requestAnimationFrame(() => {
                if (!wrap.isConnected) return;
                const targetInp = wrap.querySelector(`[data-rcg-f="${initialFocusField}"]`);
                const bodyEl = wrap.querySelector('.st-rcg-mbody');
                if (targetInp && bodyEl) {
                    const topOffset = targetInp.offsetTop - bodyEl.offsetTop - Math.max(16, Math.floor((bodyEl.clientHeight - targetInp.offsetHeight) / 2));
                    bodyEl.scrollTop = Math.max(0, topOffset);
                    try {
                        targetInp.focus({ preventScroll: true });
                        const len = targetInp.value.length;
                        targetInp.setSelectionRange(len, len);
                    } catch (err) { /* ignore */ }
                }
            }));
        }

        const vv = hostWin.visualViewport;
        hostWin.addEventListener('resize', syncVv);
        if (vv) {
            vv.addEventListener('resize', syncVv);
            vv.addEventListener('scroll', syncVv);
        }
        modalViewportCleanup = () => {
            resetDelPackConfirm();
            if (modalFocusScrollT1) { hostWin.clearTimeout(modalFocusScrollT1); modalFocusScrollT1 = 0; }
            if (modalFocusScrollT2) { hostWin.clearTimeout(modalFocusScrollT2); modalFocusScrollT2 = 0; }
            hostWin.removeEventListener('resize', syncVv);
            if (vv) {
                vv.removeEventListener('resize', syncVv);
                vv.removeEventListener('scroll', syncVv);
            }
        };
    }

    // ========= Unwrap & Main Grouping =========
    function cancelEyeLongPress() {
        if (eyeLongPressTimer) {
            hostWin.clearTimeout(eyeLongPressTimer);
            eyeLongPressTimer = 0;
        }
    }

    const onListEyePointerDown = (e) => {
        const btn = e.target?.closest?.('.st-rcg-eye-btn');
        if (!btn) return;
        e.stopPropagation();
        eyeLongPressed = false;
        activeEyeBtn = btn;
        eyeStartX = e.clientX || 0;
        eyeStartY = e.clientY || 0;
        cancelEyeLongPress();
        eyeLongPressTimer = hostWin.setTimeout(() => {
            eyeLongPressTimer = 0;
            if (destroyed) return;
            eyeLongPressed = true;
            toggleGlobalChatPrivacy();
        }, 480);
    };

    const onListEyePointerMove = (e) => {
        if (!eyeLongPressTimer) return;
        if (Math.abs((e.clientX || 0) - eyeStartX) > 10 || Math.abs((e.clientY || 0) - eyeStartY) > 10) {
            cancelEyeLongPress();
        }
    };

    const onListEyePointerUp = (e) => {
        if (e.target?.closest?.('.st-rcg-eye-btn')) e.stopPropagation();
        cancelEyeLongPress();
    };

    const onListEyeContextMenu = (e) => {
        if (!e.target?.closest?.('.st-rcg-eye-btn')) return;
        e.preventDefault();
        e.stopPropagation();
    };

    const onListDelegatedClick = (e) => {
        const eyeBtn = e.target?.closest?.('.st-rcg-eye-btn');
        if (eyeBtn) {
            e.preventDefault();
            e.stopPropagation();
            if (eyeLongPressed && activeEyeBtn === eyeBtn) {
                eyeLongPressed = false;
                activeEyeBtn = null;
                return;
            }
            eyeLongPressed = false;
            activeEyeBtn = null;
            const key = eyeBtn.closest?.('.recentChat')?.dataset?.rcgPrivacyKey || '';
            toggleSingleChatPrivacy(key);
            return;
        }
        if (e.target?.matches?.('.chatActions, .recentChatActions, .recentChatButtons')) {
            e.stopPropagation();
        }
    };

    function unbindListDelegation(targetList) {
        cancelEyeLongPress();
        eyeLongPressed = false;
        activeEyeBtn = null;
        const el = targetList || delegatedListEl;
        if (el) {
            el.removeEventListener('pointerdown', onListEyePointerDown, true);
            el.removeEventListener('pointermove', onListEyePointerMove, true);
            el.removeEventListener('pointerup', onListEyePointerUp, true);
            el.removeEventListener('pointercancel', cancelEyeLongPress, true);
            el.removeEventListener('contextmenu', onListEyeContextMenu, true);
            el.removeEventListener('click', onListDelegatedClick, true);
        }
        if (!targetList || targetList === delegatedListEl) {
            delegatedListEl = null;
        }
    }

    function ensureListDelegation(listEl) {
        if (!listEl || delegatedListEl === listEl) return;
        if (delegatedListEl) unbindListDelegation(delegatedListEl);
        delegatedListEl = listEl;
        listEl.addEventListener('pointerdown', onListEyePointerDown, true);
        listEl.addEventListener('pointermove', onListEyePointerMove, true);
        listEl.addEventListener('pointerup', onListEyePointerUp, true);
        listEl.addEventListener('pointercancel', cancelEyeLongPress, true);
        listEl.addEventListener('contextmenu', onListEyeContextMenu, true);
        listEl.addEventListener('click', onListDelegatedClick, true);
    }

    function unwrapGroupedList(listEl) {
        if (!listEl) return;
        unbindListDelegation(listEl);
        listEl.style.removeProperty('min-height');
        listEl.classList.remove('st-rcg-sheet');
        listEl.removeAttribute('data-tone');
        listEl.removeAttribute('data-font');
        listEl.querySelector(':scope > .st-rcg-sheet-bar')?.remove();
        listEl.querySelector(':scope > .st-rcg-empty-hint')?.remove();
        const existingGroups = Array.from(listEl.querySelectorAll(':scope > .st-rcg-group'));
        if (!existingGroups.length) {
            delete listEl.dataset.grouped;
            return;
        }
        const frag = pdoc.createDocumentFragment();
        for (const grp of existingGroups) {
            const items = grp.querySelectorAll('.recentChat');
            items.forEach((el) => {
                const infoHost = el.querySelector('.recentChatInfo') || el;
                const nameContainer = el.querySelector('.chatNameContainer');
                const actionsEl = el.querySelector('.chatActions, .recentChatActions, .recentChatButtons');
                const dateEl = el.querySelector('.chatDate, .recentChatDate, .date');
                const previewEl = findPreviewElement(el);
                const statsEl = el.querySelector('.st-rcg-chat-stats');
                if (nameContainer) {
                    if (dateEl && dateEl.parentElement !== nameContainer) nameContainer.appendChild(dateEl);
                    if (actionsEl && actionsEl.parentElement !== nameContainer) nameContainer.appendChild(actionsEl);
                }
                if (previewEl && previewEl.parentElement?.classList?.contains('st-rcg-card-r2')) {
                    infoHost.appendChild(previewEl);
                }
                if (statsEl && statsEl.parentElement?.classList?.contains('st-rcg-card-r3')) {
                    infoHost.appendChild(statsEl);
                }
                el.querySelectorAll('.st-rcg-card-r1, .st-rcg-card-r2, .st-rcg-card-r3').forEach((n) => n.remove());
                el.querySelectorAll('.st-rcg-card-info').forEach((n) => {
                    while (n.firstChild) el.appendChild(n.firstChild);
                    n.remove();
                });

                el.classList.remove('st-rcg-search-hidden', 'st-rcg-card-deleting');
                el.querySelectorAll('.st-rcg-eye-btn, .st-rcg-bubble-svg').forEach((n) => n.remove());
                el.querySelectorAll('.st-rcg-preview-blurred').forEach((n) => n.classList.remove('st-rcg-preview-blurred'));
                el.querySelectorAll('.st-rcg-preview-empty').forEach((n) => n.classList.remove('st-rcg-preview-empty'));
                el.querySelectorAll('.st-rcg-chat-stats').forEach((n) => n.classList.remove('st-rcg-chat-stats'));
                el.querySelectorAll('.st-rcg-hide-size').forEach((n) => n.classList.remove('st-rcg-hide-size'));
                delete el.dataset.rcgPrivacyKey;
                delete el.dataset.rcgSearchText;
                delete el.dataset.rcgCharName;
                el.querySelectorAll('[data-rcg-pinned]').forEach((n) => n.removeAttribute('data-rcg-pinned'));
                el.querySelectorAll('[data-rcg-pin-state]').forEach((n) => delete n.dataset.rcgPinState);
                el.querySelectorAll('[data-rcg-orig-preview]').forEach((n) => {
                    n.textContent = n.dataset.rcgOrigPreview;
                    delete n.dataset.rcgOrigPreview;
                });
                el.querySelectorAll('[data-rcg-orig-icon]').forEach((n) => {
                    n.innerHTML = n.dataset.rcgOrigIcon;
                    delete n.dataset.rcgOrigIcon;
                });
                delete el.dataset.rcgLayoutDone;
                const av = el.querySelector('.avatar');
                if (av) {
                    av.style.removeProperty('-webkit-clip-path');
                    av.style.removeProperty('clip-path');
                }
                const img = av?.querySelector('img') || el.querySelector('img');
                if (img) {
                    img.style.removeProperty('object-fit');
                    img.style.removeProperty('object-position');
                    img.style.removeProperty('transform');
                    img.style.removeProperty('transform-origin');
                    img.style.removeProperty('filter');
                }
                frag.appendChild(el);
            });
            grp.remove();
        }
        listEl.insertBefore(frag, listEl.firstChild);
        delete listEl.dataset.grouped;
    }

    // 剥离开头重复的「角色名 - 」前缀，仅保留纯存档名
    function cleanArchiveTitle(charName, rawTitle) {
        const cn = String(charName || '').replace(/\s+/g, ' ').trim();
        let t = String(rawTitle || '').replace(/\s+/g, ' ').trim();
        if (!t) return cn || '未命名存档';
        if (cn) {
            const esc = cn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const prefixRe = new RegExp(`^(?:${esc}\\s*[-–—·:：/]+\\s*)+`, 'i');
            const stripped = t.replace(prefixRe, '').trim();
            if (stripped) t = stripped;
        }
        return t || cn || '未命名存档';
    }

    // 四层纯正则零DOM正文预览清洗：常见正文标签锚点 -> 成对/截断杂项块剥离 -> 元数据块过滤 -> JSON 碎片温和去噪
    function cleanChatPreviewText(rawText) {
        const orig = String(rawText || '').trim();
        if (!orig) return '';
        let s = orig;
        const anchorRe = /<(?:content|text|story|body|正文|game|narrative|output|main|prose|chapter|scene)\b[^>]*>/i;
        const anchorEndRe = /<\/(?:content|text|story|body|正文|game|narrative|output|main|prose|chapter|scene)>/i;
        const noisePairRe = /<(?:thinking|think|thoughts|reasoning|status|details|summary|style|script|code|pre|options|option|branches|branch|UpdateVariable|Analysis|JSONPatch|StatusPlaceHolderImpl|StatusPlaceHolder|variables|memory|tableEdit|table_edit)\b[^>]*>[\s\S]*?<\/(?:thinking|think|thoughts|reasoning|status|details|summary|style|script|code|pre|options|option|branches|branch|UpdateVariable|Analysis|JSONPatch|StatusPlaceHolderImpl|StatusPlaceHolder|variables|memory|tableEdit|table_edit)>/gi;
        const noiseOpenTrailRe = /<(?:thinking|think|thoughts|reasoning|status|details|summary|style|script|code|pre|options|option|branches|branch|UpdateVariable|Analysis|JSONPatch|StatusPlaceHolderImpl|StatusPlaceHolder|variables|memory|tableEdit|table_edit)\b[^>]*>[\s\S]*$/i;
        const noiseCloseRe = /<\/(?:thinking|think|thoughts|reasoning|status|details|summary|style|script|code|pre|options|option|branches|branch|UpdateVariable|Analysis|JSONPatch|StatusPlaceHolderImpl|StatusPlaceHolder|variables|memory|tableEdit|table_edit)>/i;

        // 第0层：<content> / <game> / <story> / <正文> 等正文锚点优先提取
        const anchorM = s.match(anchorRe);
        if (anchorM && anchorM.index !== undefined) {
            const after = s.slice(anchorM.index + anchorM[0].length);
            const endM = after.match(anchorEndRe);
            s = (endM && endM.index !== undefined) ? after.slice(0, endM.index) : after;
        }

        // 第1层：注释、成对杂项块、左右截断的半截杂项块与残余标签剥离
        s = s
            .replace(/<!--[\s\S]*?-->/g, ' ')
            .replace(/<!--[\s\S]*$/g, ' ')
            .replace(noisePairRe, ' ')
            .replace(noiseOpenTrailRe, ' ');
        let prevNoise = '';
        while (s !== prevNoise) {
            prevNoise = s;
            const closeM = s.match(noiseCloseRe);
            if (closeM && closeM.index !== undefined) {
                const beforeClose = s.slice(0, closeM.index);
                if (!anchorRe.test(beforeClose)) {
                    s = s.slice(closeM.index + closeM[0].length);
                }
            }
        }
        s = s
            .replace(/<\/?[a-zA-Z_][\w:-]*(?:\s+[^>]*)?\/?>/g, ' ')
            .replace(/^(?:显示前端代码块|隐藏前端代码块)\s*/g, '')
            .replace(/\s+/g, ' ')
            .trim();

        // 第2层：优先解包 [Content|正文...] 或剥离开头连续方括号/书名号元数据块
        const contentM = s.match(/\[(?:Content|正文|Text|Body|Story)\s*[|｜:：]\s*([^\]]+)/i);
        if (contentM && contentM[1].trim().length >= 4) {
            s = contentM[1].trim();
        } else {
            let prev = '';
            while (s !== prev) {
                prev = s;
                s = s
                    .replace(/^(?:\[[^\[\]]{1,48}\]|【[^【】]{1,36}】)\s*/g, '')
                    .trim();
            }
        }

        // 第3层：对 TT/酒馆截断在 JSON 或 JSONPatch 里的片段做温和去噪，尽量保留可读文字
        const jsonDialogLeadRe = /^\.{0,3}\s*["']?(?:text|content|dialogue|speech|message|story|body|value|desc|description|reply|正文|对话|内容)["']?\s*:\s*["']/i;
        const jsonPatchHintRe = /(?:["']\s*:\s*["'](?:delta|replace|add|remove|set|merge)["']|["']path["']\s*:\s*["']\/|\[\s*\{\s*["']op["']\s*:)/i;
        if (jsonDialogLeadRe.test(s)) {
            const hadTailDots = /(?:\.\.\.|…)\s*$/.test(s);
            s = s
                .replace(jsonDialogLeadRe, '')
                .replace(/["'][\s\}\],;]*(?:\.\.\.|…)?\s*$/, hadTailDots ? '…' : '')
                .replace(/[\}\],;]+\s*(?:\.\.\.|…)\s*$/, '…')
                .replace(/\\"/g, '"')
                .trim();
        } else if (jsonPatchHintRe.test(s)) {
            let jp = s
                .replace(/^\.{0,3}\s*[\[\{\s,]*["']?(?:op)?["']?\s*:\s*["']?(?:delta|replace|add|remove|set|merge)["']?\s*,?/i, ' ')
                .replace(/["']?(?:op|path|value|from)["']?\s*:\s*/gi, ' ')
                .replace(/["'](?:delta|replace|add|remove|set|merge)["']/gi, ' ')
                .replace(/,\s*["'][a-zA-Z_]{1,12}$/, '')
                .replace(/\s*\/\s*/g, ' · ')
                .replace(/[\{\}\[\]"',]+/g, ' ')
                .replace(/(?:\s*·\s*)+/g, ' · ')
                .replace(/^[\s·:：\-]+|[\s·:：\-]+$/g, '')
                .replace(/\s+/g, ' ')
                .trim();
            if (/[\u4e00-\u9fff]/.test(jp) || jp.replace(/[^A-Za-z0-9]/g, '').length >= 4) {
                s = jp;
            } else {
                s = '';
            }
        }

        s = s.replace(/^[\s|｜·—\-:：]+/, '').trim();
        if (!s || !/[\u4e00-\u9fffA-Za-z0-9]/.test(s)) return '';
        return s;
    }

    function findPreviewElement(chatEl) {
        if (!chatEl) return null;
        const direct = chatEl.querySelector('.chatPreview, .recentChatPreview, .mesPreview, .chatMessage, .recentChatMessage, .chat_preview');
        if (direct) return direct;
        const skipSel = '.avatar, .characterName, .chatName, .recentChatName, .chatDate, .recentChatDate, .date, .st-rcg-card-r1, .st-rcg-card-r3, .st-rcg-card-title, .st-rcg-chat-stats, .recentChatActions, .recentChatButtons, .chatActions, button, .menu_button, .interactable';
        let bestEl = null;
        let bestLen = 0;
        const candidates = chatEl.querySelectorAll('div, span, p');
        for (let i = 0; i < candidates.length; i++) {
            const el = candidates[i];
            if (el.matches(skipSel) || el.closest(skipSel)) continue;
            if (el.querySelector('.avatar, .characterName, .fa-comment, .fa-comments, button, .menu_button')) continue;
            const t = (el.textContent || '').trim();
            if (t.length > bestLen && t.length >= 6 && !/^\d{4}[\/-]\d{1,2}[\/-]\d{1,2}$/.test(t)) {
                bestLen = t.length;
                bestEl = el;
            }
        }
        return bestEl;
    }

    // ========= Per-Card & Global Preview Privacy Blur =========
    function getChatPrivacyKey(charName, archiveName, chatEl) {
        const fileAttr = chatEl?.dataset?.file || chatEl?.dataset?.chat || chatEl?.getAttribute?.('file_name') || chatEl?.getAttribute?.('chat_file') || chatEl?.getAttribute?.('data-file') || '';
        if (fileAttr) return `${charName}::${fileAttr}`;
        return `${charName}::${archiveName}`;
    }

    function isChatPreviewBlurred(chatKey) {
        if (!chatKey) return Boolean(profile.blurPreviewByDefault);
        if (profile.blurPreviewByDefault) {
            return !profile.unblurredChats.includes(chatKey);
        }
        return profile.blurredChats.includes(chatKey);
    }

    function applyCardPrivacyVisual(chatEl) {
        if (!chatEl) return;
        const key = chatEl.dataset.rcgPrivacyKey || '';
        const previewEl = findPreviewElement(chatEl);
        const isPlaceholder = Boolean(previewEl?.classList?.contains('st-rcg-preview-empty'));
        const blurred = !isPlaceholder && isChatPreviewBlurred(key);
        const r2El = chatEl.querySelector('.st-rcg-card-r2');
        if (r2El) {
            r2El.classList.toggle('st-rcg-preview-blurred', blurred);
            if (previewEl) previewEl.classList.remove('st-rcg-preview-blurred');
        } else if (previewEl) {
            previewEl.classList.toggle('st-rcg-preview-blurred', blurred);
        }
        const eyeBtn = chatEl.querySelector('.st-rcg-eye-btn');
        if (eyeBtn) {
            eyeBtn.innerHTML = `<span class="st-rcg-act-svg">${blurred ? SVG.eyeOff : SVG.eye}</span>`;
            if (blurred) eyeBtn.setAttribute('data-rcg-blurred', 'true');
            else eyeBtn.removeAttribute('data-rcg-blurred');
            eyeBtn.title = blurred ? '点击显示正文（长按切换全局打码）' : '点击打码隐藏正文（长按切换全局打码）';
        }
    }

    function syncAllCardPrivacyStates() {
        pdoc.querySelectorAll('.recentChatList .recentChat').forEach((el) => {
            applyCardPrivacyVisual(el);
        });
    }

    function toggleSingleChatPrivacy(chatKey) {
        if (!chatKey) return;
        if (profile.blurPreviewByDefault) {
            const idx = profile.unblurredChats.indexOf(chatKey);
            if (idx >= 0) profile.unblurredChats.splice(idx, 1);
            else profile.unblurredChats.push(chatKey);
        } else {
            const idx = profile.blurredChats.indexOf(chatKey);
            if (idx >= 0) profile.blurredChats.splice(idx, 1);
            else profile.blurredChats.push(chatKey);
        }
        saveProfile();
        syncAllCardPrivacyStates();
    }

    function toggleGlobalChatPrivacy() {
        profile.blurPreviewByDefault = !profile.blurPreviewByDefault;
        profile.blurredChats = [];
        profile.unblurredChats = [];
        saveProfile();
        syncAllCardPrivacyStates();
        showHomeToast(profile.blurPreviewByDefault ? '已开启全局正文打码' : '已关闭全局正文打码');
    }

    function createPrivacyEyeButton() {
        const btn = pdoc.createElement('button');
        btn.type = 'button';
        btn.className = 'menu_button st-rcg-eye-btn';
        return btn;
    }

    function refineExpandedChatCard(chatEl, groupCharName = '') {
        if (!chatEl) return;

        const charName = groupCharName || chatEl.querySelector('.characterName')?.textContent?.trim() || chatEl.dataset.rcgCharName || '';
        if (charName) chatEl.dataset.rcgCharName = charName;

        // 1. 检测并隐藏卡片左侧多余的原生艳粉置顶图标，同步记录置顶态
        const strayPins = Array.from(chatEl.querySelectorAll('.recentChatPinned, .fa-thumbtack, .pinnedIcon, .pinned-icon, .pinIndicator, .pin_indicator'))
            .filter((el) => !el.closest('.chatActions, .recentChatActions, .recentChatButtons, .pinChat'));
        strayPins.forEach((el) => el.classList.add('st-rcg-hide-size'));

        const pinBtnEl = chatEl.querySelector('.pinChat');
        const isChatPinned = Boolean(
            chatEl.classList.contains('pinned') ||
            chatEl.dataset.pinned === 'true' ||
            strayPins.length > 0 ||
            pinBtnEl?.classList.contains('pinned') ||
            pinBtnEl?.classList.contains('active') ||
            pinBtnEl?.getAttribute('aria-pressed') === 'true',
        );

        // 2. 清洗预览正文（兼容 .chatMessage 等多版本酒馆类名 + 结构兜底 + 纯空/纯状态栏淡字提示）
        const previewEl = findPreviewElement(chatEl);
        if (previewEl) {
            const rawTxt = previewEl.dataset.rcgOrigPreview ?? (previewEl.textContent || '');
            if (previewEl.dataset.rcgOrigPreview === undefined) {
                previewEl.dataset.rcgOrigPreview = rawTxt;
            }
            const cleaned = cleanChatPreviewText(rawTxt);
            if (cleaned) {
                previewEl.classList.remove('st-rcg-preview-empty');
                if (previewEl.textContent !== cleaned) {
                    previewEl.textContent = cleaned;
                }
            } else {
                previewEl.classList.add('st-rcg-preview-empty');
                if (previewEl.textContent !== EMPTY_PREVIEW_TEXT) {
                    previewEl.textContent = EMPTY_PREVIEW_TEXT;
                }
            }
        }

        // 3. 替换展开卡的置顶 / 编辑 / 删除粗重图标为统一细线条 SVG（置顶态切为实心图钉，保留原生按钮与点击事件）
        const actionBtns = chatEl.querySelectorAll('.menu_button, button, .interactable, .pinChat, .renameChat, .deleteChat');
        actionBtns.forEach((btn) => {
            const cls = btn.className || '';
            const isPinBtn = /\bpinChat\b/i.test(cls) || Boolean(btn.querySelector('.fa-thumbtack'));
            if (isPinBtn) {
                if (btn.dataset.rcgOrigIcon === undefined) {
                    btn.dataset.rcgOrigIcon = btn.innerHTML;
                }
                const wantSvg = isChatPinned ? SVG.pinSolid : SVG.pinThin;
                const wantState = isChatPinned ? 'true' : 'false';
                if (btn.dataset.rcgPinState !== wantState) {
                    btn.dataset.rcgPinState = wantState;
                    btn.innerHTML = `<span class="st-rcg-act-svg">${wantSvg}</span>`;
                }
                if (isChatPinned) btn.setAttribute('data-rcg-pinned', 'true');
                else btn.removeAttribute('data-rcg-pinned');
                return;
            }
            if (btn.dataset.rcgOrigIcon === undefined) {
                let svgMarkup = '';
                if (/\brenameChat\b/i.test(cls) || btn.querySelector('.fa-pen-to-square, .fa-pen, .fa-edit')) {
                    svgMarkup = SVG.pen;
                } else if (/\bdeleteChat\b/i.test(cls) || btn.querySelector('.fa-trash-can, .fa-trash')) {
                    svgMarkup = SVG.trash;
                }
                if (svgMarkup) {
                    btn.dataset.rcgOrigIcon = btn.innerHTML;
                    btn.innerHTML = `<span class="st-rcg-act-svg">${svgMarkup}</span>`;
                }
            }
        });

        // 4. 整理底部消息气泡统计区：清掉文件体积与竖线，并将气泡图标换成内联 SVG 免疫字体覆盖
        let statsEl = chatEl.querySelector('.st-rcg-chat-stats');
        const commentIcon = chatEl.querySelector('.fa-comment, .fa-comments, .st-rcg-bubble-svg');
        if (commentIcon) {
            if (!statsEl) {
                statsEl = commentIcon.parentElement;
                while (statsEl && statsEl.parentElement && statsEl.parentElement !== chatEl) {
                    const p = statsEl.parentElement;
                    if (p.classList.contains('recentChatInfo') || p.classList.contains('st-rcg-card-r3')) break;
                    const txt = (p.textContent || '').trim();
                    if (txt.length <= 28 && !p.querySelector('.chatPreview, .recentChatPreview, .mesPreview, .chatMessage')) {
                        statsEl = p;
                    } else {
                        break;
                    }
                }
            }
            if (statsEl && statsEl !== chatEl) {
                statsEl.classList.add('st-rcg-chat-stats');
                if (!commentIcon.classList.contains('st-rcg-bubble-svg')) {
                    const svgSpan = pdoc.createElement('span');
                    svgSpan.className = 'st-rcg-bubble-svg';
                    svgSpan.innerHTML = SVG.bubble;
                    commentIcon.classList.add('st-rcg-hide-size');
                    commentIcon.parentNode?.insertBefore(svgSpan, commentIcon);
                }
                Array.from(statsEl.children).forEach((ch) => {
                    if (ch.contains(commentIcon) || ch.classList.contains('st-rcg-bubble-svg')) return;
                    const t = (ch.textContent || '').trim();
                    if (/^\d+(?:\.\d+)?\s*(?:KB|MB|GB|B)$/i.test(t) || t === '|' || t === '·') {
                        ch.classList.add('st-rcg-hide-size');
                    }
                });
                Array.from(statsEl.childNodes).forEach((node) => {
                    if (node.nodeType === 3) {
                        const cleaned = (node.nodeValue || '').replace(/[|｜·]/g, '').trim();
                        if (cleaned !== (node.nodeValue || '').trim()) {
                            node.nodeValue = cleaned ? ` ${cleaned} ` : '';
                        }
                    }
                });
            }
        }

        // 5. 重排右侧 .recentChatInfo 为规整三层结构（保留左侧 42px 头像与全部原生点击事件）
        const rawTitleEl = chatEl.querySelector('.chatName, .recentChatName');
        const rawTitle = (rawTitleEl?.textContent || charName || '').replace(/\s+/g, ' ').trim();
        const archiveName = cleanArchiveTitle(charName, rawTitle);
        const cleanPrevForIdx = (previewEl && !previewEl.classList.contains('st-rcg-preview-empty')) ? (previewEl.textContent || '') : '';
        chatEl.dataset.rcgSearchText = `${archiveName} ${cleanPrevForIdx}`.replace(/\s+/g, ' ').trim();
        chatEl.dataset.rcgPrivacyKey = getChatPrivacyKey(charName, archiveName, chatEl);

        if (chatEl.dataset.rcgLayoutDone === '1') {
            const curTitleEl = chatEl.querySelector('.st-rcg-card-title');
            if (curTitleEl && curTitleEl.textContent !== archiveName) {
                curTitleEl.textContent = archiveName;
            }
            applyCardPrivacyVisual(chatEl);
            return;
        }
        let infoHost = chatEl.querySelector('.recentChatInfo');
        if (!infoHost) {
            infoHost = pdoc.createElement('div');
            infoHost.className = 'st-rcg-card-info';
            const avEl = chatEl.querySelector('.avatar');
            Array.from(chatEl.children).forEach((ch) => {
                if (ch !== avEl && !ch.classList.contains('st-rcg-hide-size')) {
                    infoHost.appendChild(ch);
                }
            });
            chatEl.appendChild(infoHost);
        }

        const nameContainer = infoHost.querySelector('.chatNameContainer');
        let actionsEl = chatEl.querySelector('.chatActions, .recentChatActions, .recentChatButtons');
        const dateEl = chatEl.querySelector('.chatDate, .recentChatDate, .date');

        const r1 = pdoc.createElement('div');
        r1.className = 'st-rcg-card-r1';
        const titleSpan = pdoc.createElement('span');
        titleSpan.className = 'st-rcg-card-title';
        titleSpan.textContent = archiveName;
        r1.appendChild(titleSpan);
        if (!actionsEl) {
            actionsEl = pdoc.createElement('div');
            actionsEl.className = 'chatActions';
        }
        if (previewEl && !actionsEl.querySelector('.st-rcg-eye-btn')) {
            actionsEl.insertBefore(createPrivacyEyeButton(), actionsEl.firstChild);
        }
        r1.appendChild(actionsEl);

        const r2 = pdoc.createElement('div');
        r2.className = 'st-rcg-card-r2';
        if (previewEl) r2.appendChild(previewEl);

        const r3 = pdoc.createElement('div');
        r3.className = 'st-rcg-card-r3';
        if (dateEl) r3.appendChild(dateEl);
        if (statsEl) r3.appendChild(statsEl);

        // 隐藏原 .chatNameContainer（保留其内 .characterName 供二次分组读取）及剩余空壳
        if (nameContainer) {
            nameContainer.classList.add('st-rcg-hide-size');
        } else {
            chatEl.querySelectorAll('.chatName, .recentChatName, .characterName').forEach((n) => n.classList.add('st-rcg-hide-size'));
        }
        Array.from(infoHost.children).forEach((ch) => {
            if (ch !== nameContainer && !ch.classList.contains('st-rcg-hide-size')) {
                ch.classList.add('st-rcg-hide-size');
            }
        });

        infoHost.appendChild(r1);
        if (r2.childElementCount > 0) infoHost.appendChild(r2);
        if (r3.childElementCount > 0) infoHost.appendChild(r3);
        chatEl.dataset.rcgLayoutDone = '1';
        applyCardPrivacyVisual(chatEl);
    }

    function wakeExpandedGroupPaint(groupEl) {
        if (!groupEl || destroyed) return;
        const bodyEl = groupEl.querySelector(':scope > .st-rcg-body');
        if (!bodyEl) return;
        bodyEl.querySelectorAll('.recentChat').forEach((el) => {
            el.classList.remove('hidden');
        });
        // 同步触发一次轻量化合成层唤醒，绕过安卓 WebView / TT酒馆在毛玻璃容器下展开偶发空白漏绘
        void bodyEl.offsetHeight;
        bodyEl.style.transform = 'translateZ(0)';
        miscRafs.push(hostWin.requestAnimationFrame(() => {
            if (!destroyed && bodyEl.isConnected) {
                bodyEl.style.removeProperty('transform');
            }
        }));
    }

    function extractChatMetaText(chatEl) {
        if (!chatEl) return { dateStr: '', titleStr: '' };
        const raw = (chatEl.textContent || '').replace(/\s+/g, ' ').trim();
        const dateM = raw.match(/\d{4}[\/-]\d{1,2}[\/-]\d{1,2}/);
        const nameEl = chatEl.querySelector('.characterName');
        const titleEl = chatEl.querySelector('.chatName, .recentChatName');
        const titleStr = (titleEl?.textContent || nameEl?.textContent || '').replace(/\s+/g, ' ').trim();
        return { dateStr: dateM ? dateM[0] : '', titleStr };
    }

    function groupChats() {
        if (destroyed) return;
        if (!profile.windowEnabled) {
            if (lastIsHomeState) {
                syncImmersiveBodyClasses(false);
                pdoc.getElementById(HERO_ID)?.remove();
                pdoc.getElementById(VINYL_ID)?.remove();
                pdoc.getElementById(HOME_BG_ID)?.remove();
                restoreNativeWelcomeChrome();
                const curList = pdoc.querySelector('.recentChatList');
                if (curList) unwrapGroupedList(curList);
                lastWelcomePanelRef = null;
            }
            return;
        }

        const welcomePanel = pdoc.querySelector('#chat .welcomePanel');
        if (!welcomePanel) {
            // 非主页静默短路：聊天流式输出期间零 DOM/CSS 变量开销
            if (lastIsHomeState === false && !lastWelcomePanelRef) {
                return;
            }
            const hasChatMes = Boolean(pdoc.querySelector('#chat > .mes'));
            const isRecentAction = isCardActionActive();
            if (hasChatMes || !isRecentAction) {
                if (leaveHomeTimer) { hostWin.clearTimeout(leaveHomeTimer); leaveHomeTimer = 0; }
                syncImmersiveBodyClasses(false);
                clearPendingDeleteVisual();
                clearTimerList(cardScrollSettleTimers);
                pendingActionScrollTop = -1;
                cardActionDialogOpen = false;
                if (lastWelcomePanelRef) {
                    lastWelcomePanelRef = null;
                    lastHomeScroller = null;
                    lastHomeScrollTop = 0;
                    lastListHeight = 0;
                    recentCardActionTs = 0;
                    clearTimerList(topLockTimers);
                    if (minHeightReleaseTimer) { hostWin.clearTimeout(minHeightReleaseTimer); minHeightReleaseTimer = 0; }
                }
            } else if (!leaveHomeTimer) {
                // 慢速后端删档/重命名期间 .welcomePanel 可能暂空数秒：若未进入聊天(.mes)且仍在保护期内，绝不提前清空滚动快照
                leaveHomeTimer = hostWin.setTimeout(() => {
                    leaveHomeTimer = 0;
                    if (destroyed) return;
                    if (!pdoc.querySelector('#chat .welcomePanel')) {
                        if (!pdoc.querySelector('#chat > .mes') && isCardActionActive()) {
                            return;
                        }
                        syncImmersiveBodyClasses(false);
                        clearPendingDeleteVisual();
                        clearTimerList(cardScrollSettleTimers);
                        pendingActionScrollTop = -1;
                        cardActionDialogOpen = false;
                        lastWelcomePanelRef = null;
                        lastHomeScroller = null;
                        lastHomeScrollTop = 0;
                        lastListHeight = 0;
                        recentCardActionTs = 0;
                        clearTimerList(topLockTimers);
                        if (minHeightReleaseTimer) { hostWin.clearTimeout(minHeightReleaseTimer); minHeightReleaseTimer = 0; }
                    }
                }, 2600);
            }
            return;
        }
        if (leaveHomeTimer) {
            hostWin.clearTimeout(leaveHomeTimer);
            leaveHomeTimer = 0;
        }
        syncImmersiveBodyClasses(true);
        const activeScroller = getActiveHomeScroller();
        const isRecentCardAction = isCardActionActive();
        const preserveScrollTop = pendingActionScrollTop > 0
            ? Math.max(pendingActionScrollTop, getHomeMaxScrollTop(), lastHomeScrollTop)
            : ((userScrolledLanding || isRecentCardAction)
                ? Math.max(getHomeMaxScrollTop(), lastHomeScrollTop)
                : 0);

        if (welcomePanel !== lastWelcomePanelRef) {
            lastWelcomePanelRef = welcomePanel;
            if (!isRecentCardAction) {
                userScrolledLanding = false;
                lastHomeScrollTop = 0;
                scheduleLandingScrollTop();
            }
        }

        const list = welcomePanel.querySelector('.recentChatList') || pdoc.querySelector('.recentChatList');
        if (!list) return;

        // 每次轻扫一次，确保后加载的第三方横幅也能收起
        hideNativeWelcomeChrome(welcomePanel, list);
        ensureListDelegation(list);
        list.classList.add('st-rcg-sheet');
        list.setAttribute('data-tone', getEffectiveTone());
        list.setAttribute('data-font', profile.fontMode);

        const directChats = Array.from(list.children).filter(el => el.classList.contains('recentChat'));
        if (list.dataset.grouped === '1' && directChats.length === 0) {
            if (!pdoc.getElementById(HERO_ID)) refreshHeroAndVinyl(false);
            return;
        }

        const openGroupNames = new Set(persistedOpenGroups);
        const existingGroupedChats = [];
        Array.from(list.children).forEach((child) => {
            if (child.classList.contains('st-rcg-group')) {
                if (child.dataset.open === 'true' && child.dataset.groupName) {
                    openGroupNames.add(child.dataset.groupName);
                    persistedOpenGroups.add(child.dataset.groupName);
                }
                child.querySelectorAll('.recentChat').forEach((c) => existingGroupedChats.push(c));
            }
        });

        const allChats = [...existingGroupedChats, ...directChats];
        if (allChats.length === 0) {
            // 酒馆删档/置顶/重命名清空列表的瞬间：同步托住欢迎面板与列表高度，绝不触发回顶或重建名片
            if (lastListHeight > 120) {
                list.style.minHeight = `${lastListHeight}px`;
                if (preserveScrollTop > 0) {
                    welcomePanel.style.minHeight = `${lastListHeight + 340}px`;
                }
            }
            if (cachedHeroEl || pdoc.getElementById(HERO_ID)) {
                const hero = pdoc.getElementById(HERO_ID) || cachedHeroEl;
                if (hero && list.parentElement && (hero.parentElement !== list.parentElement || hero.nextElementSibling !== list)) {
                    isUpdatingHeroDom = true;
                    try { list.parentElement.insertBefore(hero, list); } finally { isUpdatingHeroDom = false; }
                }
                if (preserveScrollTop > 0 && activeScroller) activeScroller.scrollTop = preserveScrollTop;
                return;
            }
            renderHeroSection(welcomePanel, list, new Map(), false);
            return;
        }

        const firstChatEl = allChats[0];
        const firstCharName = firstChatEl.querySelector('.characterName')?.textContent?.trim() || firstChatEl.dataset.rcgCharName || '?';
        const firstAvImg = firstChatEl.querySelector('.avatar img') || firstChatEl.querySelector('img');
        const firstAvSrc = resolveRealAvatarSrc(firstAvImg, firstCharName);
        const firstMeta = extractChatMetaText(firstChatEl);
        latestChatInfo = {
            charName: firstCharName,
            chatTitle: firstMeta.titleStr || firstCharName,
            avatarSrc: firstAvSrc,
            fileName: extractAvatarFileName(firstAvSrc),
            chatEl: firstChatEl,
        };

        const groups = new Map();
        for (const el of allChats) {
            const name = el.querySelector('.characterName')?.textContent?.trim() || el.dataset.rcgCharName || '?';
            if (!groups.has(name)) {
                groups.set(name, {
                    avatarImg: el.querySelector('.avatar img') || el.querySelector('img') || null,
                    items: [],
                });
            }
            groups.get(name).items.push(el);
        }

        clearAvatarObservers();
        clearTimerList(resyncTimers);

        if (list.offsetHeight > 120) {
            lastListHeight = list.offsetHeight;
        }
        if (lastListHeight > 120 && (preserveScrollTop > 0 || isRecentCardAction)) {
            list.style.minHeight = `${lastListHeight}px`;
        }

        const extras = Array.from(list.children).filter(
            el => !el.classList.contains('recentChat') &&
                  !el.classList.contains('st-rcg-group') &&
                  !el.classList.contains('st-rcg-sheet-bar') &&
                  !el.classList.contains('st-rcg-empty-hint'),
        );

        // 复用既有 sheetBar 节点（搜索框绝不离树，手机输入法不失焦），只移出旧分组与聊天项
        let sheetBar = list.querySelector(':scope > .st-rcg-sheet-bar') || cachedSheetBar;
        if (!sheetBar) {
            sheetBar = pdoc.createElement('div');
            sheetBar.className = 'st-rcg-sheet-bar';
            sheetBar.innerHTML = `
                <div class="st-rcg-tabs">
                    <button type="button" class="st-rcg-tab" data-rcg-tab="all"></button>
                    <button type="button" class="st-rcg-tab" data-rcg-tab="pinned"></button>
                </div>
                <div class="st-rcg-search-box">
                    <span class="st-rcg-search-icon">${SVG.search}</span>
                    <input type="text" class="st-rcg-search-input" enterkeyhint="search" value="${escapeHtml(searchKeyword)}" placeholder="搜索角色或聊天…" />
                    <button type="button" class="st-rcg-search-clear ${searchKeyword ? 'is-show' : ''}" title="清空">${SVG.close}</button>
                </div>
            `;
            sheetBar.addEventListener('click', (e) => {
                const curList = sheetBar.closest('.recentChatList');
                const tabBtn = e.target?.closest?.('[data-rcg-tab]');
                if (tabBtn) {
                    e.stopPropagation();
                    activeTab = tabBtn.getAttribute('data-rcg-tab') === 'pinned' ? 'pinned' : 'all';
                    applyListFilterAndTab(curList);
                    return;
                }
                if (e.target?.closest?.('.st-rcg-search-clear')) {
                    e.stopPropagation();
                    searchKeyword = '';
                    const inp = sheetBar.querySelector('.st-rcg-search-input');
                    if (inp) {
                        inp.value = '';
                        try { inp.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
                    }
                    applyListFilterAndTab(curList);
                }
            });
            const searchInp = sheetBar.querySelector('.st-rcg-search-input');
            if (searchInp) {
                searchInp.addEventListener('compositionstart', () => { isSearchComposing = true; });
                searchInp.addEventListener('compositionend', () => {
                    isSearchComposing = false;
                    searchKeyword = searchInp.value || '';
                    applyListFilterAndTab(sheetBar.closest('.recentChatList'));
                });
                searchInp.addEventListener('blur', () => {
                    if (isSearchComposing) {
                        isSearchComposing = false;
                        if (searchKeyword !== (searchInp.value || '')) {
                            searchKeyword = searchInp.value || '';
                            applyListFilterAndTab(sheetBar.closest('.recentChatList'));
                        }
                    }
                });
                searchInp.addEventListener('keydown', (e) => {
                    if (e.isComposing || e.keyCode === 229) return;
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        searchKeyword = searchInp.value || '';
                        applyListFilterAndTab(sheetBar.closest('.recentChatList'));
                        try { searchInp.blur(); } catch (err) { /* ignore */ }
                    }
                });
                searchInp.addEventListener('input', (e) => {
                    if (isSearchComposing || e?.isComposing) return;
                    searchKeyword = searchInp.value || '';
                    applyListFilterAndTab(sheetBar.closest('.recentChatList'));
                });
            }
            cachedSheetBar = sheetBar;
        }

        const pinCnt = profile.pinnedGroups.filter((n) => groups.has(n)).length;
        const allTabBtn = sheetBar.querySelector('[data-rcg-tab="all"]');
        const pinTabBtn = sheetBar.querySelector('[data-rcg-tab="pinned"]');
        if (allTabBtn) {
            allTabBtn.textContent = `全部 ${groups.size}`;
            allTabBtn.classList.toggle('is-active', activeTab === 'all');
        }
        if (pinTabBtn) {
            pinTabBtn.textContent = pinCnt > 0 ? `置顶 ${pinCnt}` : '置顶';
            pinTabBtn.classList.toggle('is-active', activeTab === 'pinned');
        }
        const existingInp = sheetBar.querySelector('.st-rcg-search-input');
        if (existingInp && pdoc.activeElement !== existingInp && existingInp.value !== searchKeyword) {
            existingInp.value = searchKeyword;
        }

        Array.from(list.children).forEach((ch) => {
            if (ch !== sheetBar) ch.remove();
        });
        if (sheetBar.parentElement !== list) {
            list.insertBefore(sheetBar, list.firstChild);
        }
        list.dataset.grouped = '1';

        const entriesArr = Array.from(groups.entries()).map(([name, g], origIdx) => ({ name, g, origIdx }));
        entriesArr.sort((a, b) => {
            const ia = profile.pinnedGroups.indexOf(a.name);
            const ib = profile.pinnedGroups.indexOf(b.name);
            const pa = ia >= 0 ? 0 : 1;
            const pb = ib >= 0 ? 0 : 1;
            if (pa !== pb) return pa - pb;
            if (pa === 0) return ia - ib;
            return a.origIdx - b.origIdx;
        });

        const Obs = hostWin.MutationObserver || MutationObserver;

        for (const { name, g, origIdx } of entriesArr) {
            const isOpenInit = openGroupNames.has(name);
            const isPinned = profile.pinnedGroups.includes(name);
            const groupEl = pdoc.createElement('div');
            groupEl.className = 'st-rcg-group';
            groupEl.dataset.open = isOpenInit ? 'true' : 'false';
            groupEl.dataset.groupName = name;
            groupEl.dataset.origIdx = String(origIdx);

            const header = pdoc.createElement('div');
            header.className = 'st-rcg-header';

            const avatarBox = pdoc.createElement('span');
            avatarBox.className = 'st-rcg-avatar';
            const headerImg = pdoc.createElement('img');
            headerImg.alt = '';
            const initAvSrc = resolveRealAvatarSrc(g.avatarImg, name);
            if (initAvSrc) headerImg.src = initAvSrc;
            avatarBox.appendChild(headerImg);

            const metaBox = pdoc.createElement('div');
            metaBox.className = 'st-rcg-meta';
            const nameEl = pdoc.createElement('span');
            nameEl.className = 'st-rcg-name';
            nameEl.textContent = name;
            const subEl = pdoc.createElement('span');
            subEl.className = 'st-rcg-sub';
            const latestDate = extractChatMetaText(g.items[0]).dateStr;
            subEl.textContent = latestDate
                ? `${g.items.length} 段对话 · 最近 ${latestDate}`
                : `${g.items.length} 段对话`;
            metaBox.appendChild(nameEl);
            metaBox.appendChild(subEl);

            const rightBox = pdoc.createElement('div');
            rightBox.className = 'st-rcg-header-right';
            const pinBtn = pdoc.createElement('button');
            pinBtn.type = 'button';
            pinBtn.className = `st-rcg-pin-btn ${isPinned ? 'is-pinned' : ''}`;
            pinBtn.title = isPinned ? '取消置顶' : '置顶该角色';
            pinBtn.innerHTML = SVG.pin;
            pinBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                togglePinGroup(name, list);
            });

            const arrowEl = pdoc.createElement('span');
            arrowEl.className = 'st-rcg-arrow';
            arrowEl.innerHTML = SVG.arrow;

            rightBox.appendChild(pinBtn);
            rightBox.appendChild(arrowEl);

            header.appendChild(avatarBox);
            header.appendChild(metaBox);
            header.appendChild(rightBox);

            const body = pdoc.createElement('div');
            body.className = 'st-rcg-body';
            const bodyInner = pdoc.createElement('div');
            bodyInner.className = 'st-rcg-body-inner';

            g.items.forEach(el => {
                el.classList.remove('hidden');
                refineExpandedChatCard(el, name);
                bodyInner.appendChild(el);
            });
            groupEl.dataset.searchHay = `${name} ${g.items.map((el) => el.dataset.rcgSearchText || '').join(' ')}`;
            body.appendChild(bodyInner);

            const groupImgs = g.items
                .map(el => el.querySelector('.avatar img') || el.querySelector('img'))
                .filter(Boolean);
            const entry = { origImg: g.avatarImg, headerImg, groupImgs, charName: name, syncingSelf: false };

            header.addEventListener('click', () => {
                const nextOpen = groupEl.dataset.open !== 'true';
                groupEl.dataset.open = nextOpen ? 'true' : 'false';
                if (nextOpen) {
                    persistedOpenGroups.add(name);
                    wakeExpandedGroupPaint(groupEl);
                } else {
                    persistedOpenGroups.delete(name);
                }
            });

            groupEl.appendChild(header);
            groupEl.appendChild(body);
            list.appendChild(groupEl);

            trackedHeaders.push(entry);
            syncHeaderAvatar(entry);

            if (g.avatarImg) {
                const imgObs = new Obs(() => {
                    if (entry.syncingSelf || destroyed) return;
                    syncHeaderAvatar(entry);
                });
                imgObs.observe(g.avatarImg, { attributes: true, attributeFilter: ['style', 'src'] });
                avatarObservers.push(imgObs);
            }
        }

        extras.forEach(el => list.appendChild(el));

        applyListFilterAndTab(list);
        renderHeroSection(welcomePanel, list, groups, false);
        renderVinylBar(list, false);
        clearPendingDeleteVisual();
        welcomePanel.style.removeProperty('min-height');
        if (minHeightReleaseTimer) { hostWin.clearTimeout(minHeightReleaseTimer); minHeightReleaseTimer = 0; }
        clearTimerList(cardScrollSettleTimers);
        if (preserveScrollTop > 0 && activeScroller) {
            const clampAndApplyScroll = (sc, desiredTop) => {
                if (!sc || !sc.isConnected) return desiredTop;
                const maxScroll = Math.max(0, (Number(sc.scrollHeight) || 0) - (Number(sc.clientHeight) || 0));
                const nextTop = maxScroll > 0 ? Math.min(desiredTop, maxScroll) : desiredTop;
                sc.scrollTop = nextTop;
                lastHomeScroller = sc;
                lastHomeScrollTop = nextTop;
                return nextTop;
            };
            clampAndApplyScroll(activeScroller, preserveScrollTop);
            const wasActionRestore = pendingActionScrollTop > 0 || isRecentCardAction;
            miscRafs.push(hostWin.requestAnimationFrame(() => {
                if (destroyed) return;
                if (list.isConnected) {
                    list.style.removeProperty('min-height');
                    if (list.offsetHeight > 120) lastListHeight = list.offsetHeight;
                }
                const targetScroller = (activeScroller && activeScroller.isConnected) ? activeScroller : getActiveHomeScroller();
                const settledTop = clampAndApplyScroll(targetScroller, preserveScrollTop);
                if (wasActionRestore) {
                    [75, 190].forEach((ms, idx) => {
                        cardScrollSettleTimers.push(hostWin.setTimeout(() => {
                            if (destroyed || !lastIsHomeState) return;
                            const curSc = (targetScroller && targetScroller.isConnected) ? targetScroller : getActiveHomeScroller();
                            if (curSc && curSc.isConnected && (Number(curSc.scrollTop) || 0) < 8 && settledTop >= 12) {
                                clampAndApplyScroll(curSc, settledTop);
                            }
                            if (idx === 1 && !cardActionDialogOpen) {
                                pendingActionScrollTop = -1;
                                recentCardActionTs = 0;
                            }
                        }, ms));
                    });
                }
            }));
        } else {
            pendingActionScrollTop = -1;
            list.style.removeProperty('min-height');
            if (list.offsetHeight > 120) lastListHeight = list.offsetHeight;
            if (!isRecentCardAction) {
                scheduleLandingScrollTop();
            }
        }

        // 置顶/重命名/删除期间头像已就绪，跳过多余的延迟复扫；仅首次载入时补扫兼容 Avatar Focus 并空闲烘焙下次高清开屏拼图
        if (!isRecentCardAction) {
            [350, 1100].forEach(ms => {
                resyncTimers.push(hostWin.setTimeout(() => resyncAllHeaders(false), ms));
            });
            scheduleIdleSplashBake(false);
        }
    }

    function scheduleGroupChats(mutations) {
        if (destroyed || isUpdatingHeroDom || groupRaf) return;
        // 聊天流式输出期间前置短路：非主页且变动未往 #chat 注入 .welcomePanel 时直接跳过排队
        if (lastIsHomeState === false && !lastWelcomePanelRef && observedTarget && observedTarget.id === 'chat' && Array.isArray(mutations) && mutations.length > 0) {
            let maybeHome = false;
            for (let i = 0; i < mutations.length; i++) {
                const m = mutations[i];
                if (m.target === observedTarget && m.addedNodes && m.addedNodes.length > 0) {
                    for (let j = 0; j < m.addedNodes.length; j++) {
                        const n = m.addedNodes[j];
                        if (n && n.nodeType === 1 && !n.classList?.contains('mes') && (n.classList?.contains('welcomePanel') || n.querySelector?.('.welcomePanel'))) {
                            maybeHome = true;
                            break;
                        }
                    }
                    if (maybeHome) break;
                }
            }
            if (!maybeHome) return;
        }
        groupRaf = hostWin.requestAnimationFrame(() => {
            groupRaf = 0;
            ensureObserverScope();
            groupChats();
        });
    }

    const Obs = hostWin.MutationObserver || MutationObserver;
    const obs = new Obs(scheduleGroupChats);

    function ensureObserverScope() {
        if (destroyed) return;
        const chatEl = pdoc.getElementById('chat');
        const nextTarget = chatEl || pdoc.body;
        if (!nextTarget || observedTarget === nextTarget) return;
        obs.disconnect();
        observedTarget = nextTarget;
        obs.observe(nextTarget, { childList: true, subtree: true });
    }

    // 仅在主题明暗/强调色/底色实际变化时就地刷新 CSS 变量与 data-tone，绝不强拆 #st-rcg-hero 引发画廊闪烁
    function applyThemeVisualsOnly() {
        if (destroyed) return;
        const prevValid = themeCache.valid;
        const prevTone = prevValid ? getEffectiveTone(false) : '';
        const prevAcc = prevValid ? themeCache.accent.color : '';
        const prevDark = prevValid ? themeCache.darkTint.join(',') : '';
        const prevLight = prevValid ? themeCache.lightTint.join(',') : '';

        invalidateThemeCache();
        probeHostThemeNow();

        const nextTone = getEffectiveTone(false);
        const nextAcc = themeCache.accent.color;
        const nextDark = themeCache.darkTint.join(',');
        const nextLight = themeCache.lightTint.join(',');

        syncTopbarClearance();
        if (prevValid && prevTone === nextTone && prevAcc === nextAcc && prevDark === nextDark && prevLight === nextLight) {
            return;
        }
        syncAccentVars(false);
        syncBlurVars(profile.heroBlurPx, profile.cardBlurPx, profile.sheetTintPct);
        [
            pdoc.getElementById(HERO_ID),
            pdoc.querySelector('.recentChatList.st-rcg-sheet'),
            pdoc.getElementById(VINYL_ID),
            pdoc.getElementById(MODAL_ID),
            pdoc.getElementById(PRIVACY_TOAST_ID),
        ].forEach((el) => {
            if (el) el.setAttribute('data-tone', nextTone);
        });
    }

    function scheduleThemeResync(isExplicitThemeSwitch = false) {
        if (destroyed) return;
        clearTimerList(themeSyncTimers);
        if (!lastIsHomeState && !pdoc.getElementById(MODAL_ID)) {
            invalidateThemeCache();
            return;
        }
        if (isExplicitThemeSwitch) {
            applyThemeVisualsOnly();
            themeSyncTimers.push(hostWin.setTimeout(applyThemeVisualsOnly, 250));
        } else {
            // SETTINGS_UPDATED 会在置顶/重命名等非主题操作中高频触发，合并为单次轻检且不触碰 DOM
            themeSyncTimers.push(hostWin.setTimeout(applyThemeVisualsOnly, 120));
        }
    }

    const onThemeSelectChange = (e) => {
        if (destroyed) return;
        if (e?.target?.id === 'themes') {
            scheduleThemeResync(true);
        }
    };

    function bindSettingsUpdatedEvent() {
        pdoc.addEventListener('change', onThemeSelectChange, true);
        try {
            const ctx = hostWin.SillyTavern?.getContext?.();
            const es = ctx?.eventSource;
            const evName = ctx?.eventTypes?.SETTINGS_UPDATED;
            if (es && evName && typeof es.on === 'function') {
                settingsEventHandler = () => {
                    if (Date.now() - suppressSelfSettingsTs < 450) return;
                    scheduleThemeResync(false);
                };
                es.on(evName, settingsEventHandler);
                settingsEventSource = es;
                settingsEventName = evName;
            }
        } catch (e) { /* ignore */ }
    }

    function ensureBodyOverlayObserver() {
        if (destroyed || !pdoc.body) return;
        if (!bodyOverlayObs) {
            bodyOverlayObs = new Obs((mutations) => {
                if (destroyed) return;
                let needOverlay = false;
                for (let i = 0; i < mutations.length; i++) {
                    if (mutations[i].type === 'attributes') {
                        if (lastIsHomeState !== null) enforceImmersiveDomClasses();
                    } else {
                        needOverlay = true;
                        const added = mutations[i].addedNodes;
                        if (added && added.length > 0 && !hostWin.__SYOKI_WINDOW_DEV_OVERRIDE__) {
                            for (let k = 0; k < added.length; k++) {
                                const nd = added[k];
                                if (nd && nd.nodeType === 1 && nd.tagName === 'IFRAME' && typeof nd.id === 'string' && nd.id.includes('仿网易云主页')) {
                                    [150, 750, 1800, 3200].forEach((ms) => {
                                        resyncTimers.push(hostWin.setTimeout(neutralizeLegacyTavernHelperScript, ms));
                                    });
                                    break;
                                }
                            }
                        }
                    }
                }
                if (needOverlay) scheduleOverlayCheck();
            });
            bodyOverlayObs.observe(pdoc.body, { childList: true, attributes: true, attributeFilter: ['class'] });
        }
        if (!rootThemeObs && pdoc.documentElement) {
            let lastRootModeSig = `${pdoc.documentElement.classList.contains('hp-night') ? 1 : 0}|${pdoc.documentElement.getAttribute('data-sf-mode') || ''}`;
            rootThemeObs = new Obs(() => {
                if (destroyed) return;
                if (lastIsHomeState !== null) enforceImmersiveDomClasses();
                const nextSig = `${pdoc.documentElement.classList.contains('hp-night') ? 1 : 0}|${pdoc.documentElement.getAttribute('data-sf-mode') || ''}`;
                if (nextSig !== lastRootModeSig) {
                    lastRootModeSig = nextSig;
                    scheduleThemeResync(true);
                }
            });
            rootThemeObs.observe(pdoc.documentElement, { attributes: true, attributeFilter: ['class', 'data-sf-mode'] });
        }
        const topHolder = pdoc.getElementById('top-settings-holder');
        if (topHolder && observedDrawerHost !== topHolder) {
            if (drawerStateObs) {
                try { drawerStateObs.disconnect(); } catch (e) { /* ignore */ }
            }
            observedDrawerHost = topHolder;
            drawerStateObs = new Obs((mutations) => {
                if (destroyed || lastIsHomeState === false) return;
                for (let i = 0; i < mutations.length; i++) {
                    const t = mutations[i].target;
                    if (t && t.nodeType === 1 && (t.classList?.contains('drawer-content') || t.id === 'left-nav-panel' || t.id === 'right-nav-panel')) {
                        scheduleOverlayCheck();
                        break;
                    }
                }
            });
            drawerStateObs.observe(topHolder, { subtree: true, attributes: true, attributeFilter: ['class'] });
            ['left-nav-panel', 'right-nav-panel'].forEach((navId) => {
                const navEl = pdoc.getElementById(navId);
                if (navEl && !topHolder.contains(navEl)) {
                    drawerStateObs.observe(navEl, { attributes: true, attributeFilter: ['class'] });
                }
            });
        } else if (!topHolder && !drawerStateObs) {
            const navEls = ['left-nav-panel', 'right-nav-panel'].map((id) => pdoc.getElementById(id)).filter(Boolean);
            if (navEls.length > 0) {
                drawerStateObs = new Obs(scheduleOverlayCheck);
                navEls.forEach((el) => drawerStateObs.observe(el, { attributes: true, attributeFilter: ['class'] }));
            }
        }
    }


    // ========= 午夜橱窗 · 主题样式包引擎 + 双档自适应暗房黑胶唱片墙引擎 (v1.0.3) =========
    const SPLASH_MIX_TEMPLATES = {
        vinyl_only: [
            [1, 2, 3, 1,  2, 3, 1, 2,  3, 1, 2, 3,  1, 2, 3, 1,  2, 3, 1,  2, 3],
            [2, 1, 2, 3,  3, 2, 1, 2,  1, 3, 2, 1,  2, 1, 3, 2,  1, 2, 3,  2, 1],
        ],
        sparse: [
            [1, 0, 2, 1,  2, 3, 0, 2,  0, 1, 2, 0,  3, 2, 0, 1,  0, 1, 2,  2, 0],
            [2, 1, 0, 3,  0, 2, 3, 1,  2, 0, 1, 2,  1, 3, 2, 0,  0, 2, 1,  2, 0],
            [0, 2, 1, 3,  2, 1, 2, 0,  1, 3, 0, 2,  0, 2, 1, 2,  2, 0, 1,  0, 2],
        ],
        balanced: [
            // 定稿默认 9/21 黄金疏密阶梯混排（上半舒展交错，下半向阶梯自然收束，零大头照扎堆）
            [1, 0, 2, 0,  0, 2, 0, 1,  2, 0, 1, 0,  1, 3, 0, 2,  0, 1, 2,  2, 0],
            [0, 2, 0, 1,  2, 0, 1, 0,  1, 0, 2, 0,  0, 1, 3, 2,  2, 0, 1,  0, 2],
            [2, 0, 1, 0,  0, 1, 2, 0,  3, 0, 1, 0,  0, 2, 1, 2,  1, 0, 2,  2, 0],
        ],
        dense: [
            [1, 0, 0, 2,  0, 2, 0, 0,  0, 1, 0, 0,  2, 0, 0, 1,  0, 0, 2,  1, 0],
            [0, 2, 0, 0,  1, 0, 0, 2,  0, 0, 1, 0,  2, 0, 0, 1,  0, 2, 0,  0, 1],
        ],
        full: [
            new Array(21).fill(0),
        ],
    };

    const SPLASH_CENTER_WORDS = [
        'NOCTURNE', 'ARCHIVE', '33 1/3 RPM', 'TRACK 07', 'SIDE B',
        'SIDE A', 'REVERIE', 'EDITION 01', 'MIDNIGHT',
    ];

    const SPLASH_TONE_PALETTES = {
        rose: {
            vinylBg: '#101014',
            velvetHi: [82, 59, 71],
            velvetMid: [54, 39, 48],
            velvetLo: [28, 22, 27],
            darkSleeveBg: '#141419',
            darkFrameStroke: 'rgba(196, 137, 159, 0.22)',
            darkDot: 'rgba(214, 164, 184, 0.52)',
            coreRgb: [194, 136, 158],
            coreRing: 'rgba(246, 214, 226, 0.36)',
            wordInk: 'rgba(245, 232, 238, 0.54)',
            tintRgb: [192, 142, 162],
        },
        obsidian: {
            vinylBg: '#0f1015',
            velvetHi: [61, 69, 87],
            velvetMid: [40, 46, 59],
            velvetLo: [22, 25, 33],
            darkSleeveBg: '#13151b',
            darkFrameStroke: 'rgba(168, 184, 212, 0.22)',
            darkDot: 'rgba(192, 206, 230, 0.5)',
            coreRgb: [148, 161, 184],
            coreRing: 'rgba(228, 236, 250, 0.34)',
            wordInk: 'rgba(232, 238, 248, 0.52)',
            tintRgb: [154, 168, 194],
        },
        amber: {
            vinylBg: '#110f0d',
            velvetHi: [84, 65, 48],
            velvetMid: [56, 43, 32],
            velvetLo: [28, 22, 18],
            darkSleeveBg: '#161411',
            darkFrameStroke: 'rgba(208, 172, 132, 0.22)',
            darkDot: 'rgba(224, 192, 156, 0.5)',
            coreRgb: [186, 147, 106],
            coreRing: 'rgba(246, 224, 196, 0.34)',
            wordInk: 'rgba(244, 232, 216, 0.52)',
            tintRgb: [188, 154, 120],
        },
        mono: {
            vinylBg: '#0f0f12',
            velvetHi: [61, 61, 69],
            velvetMid: [41, 41, 47],
            velvetLo: [23, 23, 27],
            darkSleeveBg: '#131316',
            darkFrameStroke: 'rgba(255, 255, 255, 0.17)',
            darkDot: 'rgba(255, 255, 255, 0.44)',
            coreRgb: [133, 133, 144],
            coreRing: 'rgba(255, 255, 255, 0.3)',
            wordInk: 'rgba(245, 245, 248, 0.48)',
            tintRgb: [166, 166, 172],
        },
    };

    let splashNoiseLut = null;
    function getSplashNoiseLut() {
        if (splashNoiseLut) return splashNoiseLut;
        splashNoiseLut = new Float32Array(4096);
        let s = 1337;
        for (let i = 0; i < 4096; i++) {
            s = (s * 16807) % 2147483647;
            splashNoiseLut[i] = ((s / 2147483647) - 0.5) * 2.0;
        }
        return splashNoiseLut;
    }

    function lerpRgbTuple(a, b, t) {
        return [
            Math.round(a[0] + (b[0] - a[0]) * t),
            Math.round(a[1] + (b[1] - a[1]) * t),
            Math.round(a[2] + (b[2] - a[2]) * t),
        ];
    }

    function rgbTupleToCss(rgb) {
        return `rgb(${Math.max(0, Math.min(255, rgb[0]))}, ${Math.max(0, Math.min(255, rgb[1]))}, ${Math.max(0, Math.min(255, rgb[2]))})`;
    }

    function resolveAdaptiveSplashPalette(toneKey, sampledRgb, hasAvatarsOnWall) {
        let base;
        if (toneKey === 'auto' && Array.isArray(sampledRgb) && sampledRgb.length === 3) {
            const [sr, sg, sb] = sampledRgb;
            const lum = 0.299 * sr + 0.587 * sg + 0.114 * sb || 1;
            const nr = Math.min(210, Math.max(108, Math.round(145 + (sr - lum) * 0.95)));
            const ng = Math.min(198, Math.max(104, Math.round(138 + (sg - lum) * 0.95)));
            const nb = Math.min(212, Math.max(106, Math.round(142 + (sb - lum) * 0.95)));
            base = {
                vinylBg: '#0f0f13',
                velvetHi: [Math.round(nr * 0.43), Math.round(ng * 0.41), Math.round(nb * 0.43)],
                velvetMid: [Math.round(nr * 0.29), Math.round(ng * 0.28), Math.round(nb * 0.3)],
                velvetLo: [23, 21, 26],
                darkSleeveBg: '#131317',
                darkFrameStroke: `rgba(${nr}, ${ng}, ${nb}, 0.2)`,
                darkDot: `rgba(${nr}, ${ng}, ${nb}, 0.48)`,
                coreRgb: [Math.round(nr * 0.92), Math.round(ng * 0.88), Math.round(nb * 0.9)],
                coreRing: 'rgba(255, 255, 255, 0.3)',
                wordInk: 'rgba(240, 236, 240, 0.5)',
                tintRgb: [nr, ng, nb],
            };
        } else {
            const preset = SPLASH_TONE_PALETTES[toneKey] || SPLASH_TONE_PALETTES.rose;
            base = {
                vinylBg: preset.vinylBg,
                velvetHi: preset.velvetHi.slice(),
                velvetMid: preset.velvetMid.slice(),
                velvetLo: preset.velvetLo.slice(),
                darkSleeveBg: preset.darkSleeveBg,
                darkFrameStroke: preset.darkFrameStroke,
                darkDot: preset.darkDot,
                coreRgb: preset.coreRgb.slice(),
                coreRing: preset.coreRing,
                wordInk: preset.wordInk,
                tintRgb: preset.tintRgb.slice(),
            };
        }

        // 无头像纯黑胶（或尚未载入角色兜底）：开启「主角聚光档」，完整释放丝绒明暗棋盘层次
        if (!hasAvatarsOnWall) {
            return Object.assign(base, {
                isAccompaniment: false,
                secondaryCoreRgb: base.coreRgb.slice(),
            });
        }

        // 有头像混排：自动切「幕后伴奏档」，压低封套彩度与明度退居幕后托住立绘，保留端正居中字标与微折光
        const neutralDark = [21, 20, 25];
        return Object.assign(base, {
            isAccompaniment: true,
            vinylBg: '#0c0c10',
            velvetHi: lerpRgbTuple(base.velvetHi, neutralDark, 0.48),
            velvetMid: lerpRgbTuple(base.velvetMid, neutralDark, 0.45),
            velvetLo: lerpRgbTuple(base.velvetLo, [15, 14, 18], 0.4),
            darkSleeveBg: '#111115',
            darkFrameStroke: 'rgba(255, 255, 255, 0.085)',
            darkDot: 'rgba(255, 255, 255, 0.26)',
            coreRgb: lerpRgbTuple(base.coreRgb, [46, 43, 50], 0.26),
            secondaryCoreRgb: lerpRgbTuple(base.coreRgb, [34, 33, 39], 0.68),
            coreRing: 'rgba(255, 255, 255, 0.22)',
            wordInk: 'rgba(240, 234, 238, 0.34)',
        });
    }

    function getActiveThemeDisplayName() {
        if (profile.activeThemeId === 'netease') return 'No.01 黑胶唱片墙 · 网易云';
        const hit = profile.customStylePacks.find((p) => p.id === profile.activeThemeId);
        return hit ? hit.name : 'No.01 黑胶唱片墙 · 网易云';
    }

    function applyCustomThemePackCss() {
        let el = pdoc.getElementById(PACK_STYLE_ID);
        const cssText = profile.windowEnabled ? sanitizeCustomThemeCss(profile.customThemeCss || '') : '';
        if (!cssText) {
            if (el) el.remove();
            return;
        }
        if (!el) {
            el = pdoc.createElement('style');
            el.id = PACK_STYLE_ID;
            (pdoc.head || pdoc.body || pdoc.documentElement).appendChild(el);
        }
        if (el.textContent !== cssText) {
            el.textContent = cssText;
        }
    }

    function activateStylePackById(themeId) {
        if (themeId === 'netease') {
            profile.activeThemeId = 'netease';
            profile.customThemeCss = '';
            applyCustomThemePackCss();
            saveProfile();
            syncExtDrawerUi();
            refreshHeroAndVinyl(false);
            return true;
        }
        const pack = profile.customStylePacks.find((p) => p.id === themeId);
        if (!pack) return false;
        profile.activeThemeId = pack.id;
        profile.customThemeCss = sanitizeCustomThemeCss(pack.customCss || '');
        applyCustomThemePackCss();
        if (pack.splash) {
            if (pack.splash.splashMixMode) profile.splashMixMode = normalizeSplashMixMode(pack.splash.splashMixMode);
            if (pack.splash.splashTone) profile.splashTone = normalizeSplashTone(pack.splash.splashTone);
            if (typeof pack.splash.splashDarkroom === 'boolean') profile.splashDarkroom = pack.splash.splashDarkroom;
            if (pack.splash.splashTitle) profile.splashTitle = pack.splash.splashTitle;
            if (pack.splash.splashLine1) profile.splashLine1 = pack.splash.splashLine1;
            if (pack.splash.splashLine2) profile.splashLine2 = pack.splash.splashLine2;
            if (pack.splash.splashFooterText !== undefined) profile.splashFooterText = pack.splash.splashFooterText;
        }
        if (pack.look) {
            applyLookObjectToWorking(pack.look, -1);
        } else {
            saveProfile();
            refreshHeroAndVinyl(false);
        }
        syncExtDrawerUi();
        return true;
    }

    function exportCurrentAsStylePack() {
        const activePack = profile.customStylePacks.find((p) => p.id === profile.activeThemeId);
        const packName = activePack ? activePack.name : `${profile.nickname || '午夜橱窗'} · 样式包`;
        const look = captureCurrentLookSnapshot(packName.slice(0, 12), 0);
        const media = {};
        const addMediaRef = (ref) => {
            if (typeof ref === 'string' && ref.startsWith('idb:')) {
                const k = ref.slice(4);
                if (idbUrlCache.has(k)) media[k] = idbUrlCache.get(k);
            }
        };
        addMediaRef(look.avatarUrl);
        addMediaRef(look.wallpaperUrl);
        look.photoWall.forEach((p) => addMediaRef(p.src));
        const payload = {
            syokiStylePackVersion: 1,
            extVersion: EXT_VERSION,
            id: activePack ? activePack.id : `pack_${Date.now().toString(36)}`,
            name: packName.slice(0, 20),
            author: profile.nickname || '午夜橱窗',
            baseTheme: 'netease',
            customCss: profile.customThemeCss || '',
            look,
            splash: {
                splashMixMode: profile.splashMixMode,
                splashTone: profile.splashTone,
                splashDarkroom: profile.splashDarkroom,
                splashTitle: profile.splashTitle,
                splashLine1: profile.splashLine1,
                splashLine2: profile.splashLine2,
                splashFooterText: profile.splashFooterText,
            },
            media,
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = pdoc.createElement('a');
        a.href = url;
        a.download = `syoki-window-style-${new Date().toISOString().slice(0, 10)}.json`;
        a.rel = 'noopener';
        (pdoc.body || pdoc.documentElement).appendChild(a);
        a.click();
        a.remove();
        const revokeTid = hostWin.setTimeout(() => {
            pendingBlobUrls.delete(url);
            try { URL.revokeObjectURL(url); } catch (err) { /* ignore */ }
        }, 15000);
        pendingBlobUrls.set(url, revokeTid);
    }

    async function importStylePackPayload(data, fallbackFileName = '') {
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
            return { ok: false, msg: '样式包文件格式不正确' };
        }
        if (data.type === 'script' && typeof data.content === 'string') {
            return { ok: false, msg: '这是酒馆助手脚本文件，非橱窗样式包' };
        }
        const mediaEntries = [];
        if (data.media && typeof data.media === 'object') {
            for (const [k, v] of Object.entries(data.media)) {
                if (mediaEntries.length >= 24) break;
                if (k && typeof v === 'string' && v.startsWith('data:image/') && v.length <= 6000000) {
                    mediaEntries.push({ id: k, dataUrl: v });
                }
            }
        }
        if (mediaEntries.length > 0) {
            mediaEntries.forEach(({ id, dataUrl }) => idbUrlCache.set(id, dataUrl));
            await putBatchMediaToIdb(mediaEntries);
            syncMediaMirrorToLs();
        }
        const rawLook = data.look || data.profile || (typeof data.themeMode === 'string' || typeof data.customCss === 'string' ? data : null);
        if (!rawLook && typeof data.customCss !== 'string') {
            return { ok: false, msg: '未识别到有效的橱窗样式字段' };
        }
        const cleanFileStem = String(fallbackFileName || '').replace(/\.json$/i, '').replace(/^syoki-window-style-?/i, '').trim();
        const packEntry = normalizeStylePackEntry({
            id: data.id || `pack_${Date.now().toString(36)}`,
            name: data.name || cleanFileStem || '导入样式包',
            author: data.author || (data.profile?.nickname || ''),
            customCss: data.customCss || data.profile?.customThemeCss || '',
            look: rawLook || defaultLookPreset(0),
            splash: data.splash || (data.profile ? {
                splashMixMode: data.profile.splashMixMode || '',
                splashTone: data.profile.splashTone || '',
                splashDarkroom: data.profile.splashDarkroom,
                splashTitle: data.profile.splashTitle || '',
                splashLine1: data.profile.splashLine1 || '',
                splashLine2: data.profile.splashLine2 || '',
                splashFooterText: data.profile.splashFooterText,
            } : null),
        }, profile.customStylePacks.length);
        if (!packEntry) {
            return { ok: false, msg: '样式包解析失败' };
        }
        const existIdx = profile.customStylePacks.findIndex((p) => p.id === packEntry.id || p.name === packEntry.name);
        if (existIdx >= 0) {
            profile.customStylePacks[existIdx] = packEntry;
        } else {
            if (profile.customStylePacks.length >= MAX_STYLE_PACKS) {
                profile.customStylePacks.pop();
            }
            profile.customStylePacks.unshift(packEntry);
        }
        activateStylePackById(packEntry.id);
        return { ok: true, name: packEntry.name };
    }

    function stripPrebootBlock(cssStr) {
        if (typeof cssStr !== 'string') return '';
        let out = cssStr;
        while (out.includes(PREBOOT_START_MARK)) {
            const sIdx = out.indexOf(PREBOOT_START_MARK);
            const eIdx = out.indexOf(PREBOOT_END_MARK, sIdx);
            if (sIdx < 0 || eIdx < 0) break;
            const head = out.slice(0, sIdx).trimEnd();
            const tail = out.slice(eIdx + PREBOOT_END_MARK.length).trimStart();
            out = head && tail ? `${head}\n\n${tail}` : (head || tail);
        }
        return out.trim();
    }

    function cleanupLegacyPrebootCustomCss() {
        try {
            LEGACY_SPLASH_KEYS.forEach((lk) => hostWin.localStorage?.removeItem(lk));
        } catch (e) { /* ignore */ }
        try {
            const ctx = hostWin.SillyTavern?.getContext?.();
            const pu = ctx?.powerUserSettings || hostWin.power_user;
            if (!pu || typeof pu !== 'object') return;
            const curCss = typeof pu.custom_css === 'string' ? pu.custom_css : '';
            if (!curCss.includes(PREBOOT_START_MARK)) return;
            const cleaned = stripPrebootBlock(curCss);
            if (cleaned === curCss) return;
            pu.custom_css = cleaned;
            const styleNode = pdoc.getElementById('customCSS');
            if (styleNode && styleNode.tagName === 'STYLE') {
                styleNode.textContent = cleaned;
            }
            const taNode = pdoc.querySelector('textarea#customCSS');
            if (taNode && pdoc.activeElement !== taNode) {
                taNode.value = cleaned;
            }
            suppressSelfSettingsTs = Date.now();
            ctx?.saveSettingsDebounced?.();
        } catch (e) { /* ignore */ }
    }

    function formatDefaultSplashDateSpan() {
        const now = new Date();
        const past = new Date(now.getTime() - 6 * 86400000);
        const pad2 = (n) => String(n).padStart(2, '0');
        return `${pad2(past.getMonth() + 1)}.${pad2(past.getDate())}-${pad2(now.getMonth() + 1)}.${pad2(now.getDate())}`;
    }

    function formatSplashDisplayTitle(rawTitle) {
        const s = String(rawTitle || '我的唱片墙').trim();
        if (!s) return '我的\n唱片墙';
        if (s.includes('/')) return s.split('/').map((x) => x.trim()).filter(Boolean).slice(0, 2).join('\n');
        if (s.length >= 4 && s.length <= 7 && s.indexOf('的') === 1) {
            return `${s.slice(0, 2)}\n${s.slice(2)}`;
        }
        return s;
    }

    function readSplashBakeCache() {
        try {
            const raw = hostWin.localStorage?.getItem(SPLASH_CACHE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed.sig === 'string') {
                const hdFromIdb = idbUrlCache.get(SPLASH_IDB_KEY);
                if (splashHdMemUrl && splashHdMemSig === parsed.sig) {
                    return Object.assign({}, parsed, { dataUrl: splashHdMemUrl });
                }
                if (parsed.hasIdbHd && typeof hdFromIdb === 'string' && hdFromIdb.startsWith('data:image/')) {
                    return Object.assign({}, parsed, { dataUrl: hdFromIdb });
                }
                if (typeof parsed.dataUrl === 'string' && parsed.dataUrl.startsWith('data:image/')) {
                    return parsed;
                }
            }
        } catch (e) { /* ignore */ }
        return null;
    }

    function buildFallbackRecordWallHtml() {
        const cells = [];
        for (let r = 0; r < 6; r++) {
            for (let c = 0; c < 4; c++) {
                let cls = 'syoki-sp-fb-cell';
                if ((r === 4 && c === 0) || (r === 5 && (c === 0 || c === 1))) cls += ' syoki-sp-fb-cell--void';
                else if ((r + c) % 3 === 1) cls += ' syoki-sp-fb-cell--tint';
                cells.push(`<span class="${cls}"></span>`);
            }
        }
        return `<div class="syoki-sp-wall-fallback" aria-hidden="true">${cells.join('')}</div>`;
    }

    // 单瓦片级暗房柔光曲线处理（定稿黄金配方：柔压高光 68% · 饱和度 88% · 色温微染 12% · 银盐微颗粒 14%）
    // 仅在单张 256x256 独立封面瓦片上运行（单张 < 2.5ms，零全屏百万像素卡顿，跨域污染图片自动无损回退原图）
    function drawCoverTileWithDarkroom(destCtx, img, x, y, size, useDarkroom, tintRgb, cellIdx, tileScratchCanvas, tileScratchCtx) {
        try {
            const iw = img.naturalWidth || img.width || size;
            const ih = img.naturalHeight || img.height || size;
            if (!iw || !ih) return;
            const scale = Math.max(size / iw, size / ih);
            const sw = size / scale;
            const sh = size / scale;
            const sx = Math.max(0, Math.min(iw - sw, (iw - sw) * 0.5));
            const sy = Math.max(0, Math.min(ih - sh, (ih - sh) * 0.22));

            if (!useDarkroom || !tileScratchCanvas || !tileScratchCtx) {
                destCtx.save();
                destCtx.beginPath();
                destCtx.rect(x, y, size, size);
                destCtx.clip();
                destCtx.drawImage(img, sx, sy, sw, sh, x, y, size, size);
                destCtx.restore();
                return;
            }

            tileScratchCtx.clearRect(0, 0, size, size);
            tileScratchCtx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
            let imgData;
            try {
                imgData = tileScratchCtx.getImageData(0, 0, size, size);
            } catch (secErr) {
                // 若外链无 CORS 头导致 getImageData 受限，无缝降级直接原图绘制不报错
                destCtx.drawImage(img, sx, sy, sw, sh, x, y, size, size);
                return;
            }

            const d = imgData.data;
            const pxCount = size * size;
            let lumSum = 0;
            for (let i = 0; i < d.length; i += 16) {
                lumSum += (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
            }
            const meanLum = lumSum / Math.max(1, pxCount / 4);

            // 定稿暗房参数：pull=0.68, sat=0.88, warm=0.12, grain=0.14*22
            const pull = 0.68;
            const sat = 0.88;
            const warm = 0.12;
            const grainAmt = 0.14 * 22;
            const brightTileFactor = meanLum > 0.62
                ? (1 - Math.min(0.32, (meanLum - 0.56) * 0.76 * pull))
                : 1;
            const maxWhite = 1.0 - pull * 0.24; // 0.8368
            const knee = 0.48;
            const denom = Math.max(0.08, maxWhite - knee);
            const tr = (tintRgb[0] || 192) / 255;
            const tg = (tintRgb[1] || 142) / 255;
            const tb = (tintRgb[2] || 162) / 255;
            const noise = getSplashNoiseLut();

            for (let i = 0, p = 0; i < d.length; i += 4, p++) {
                let r = (d[i] / 255) * brightTileFactor;
                let g = (d[i + 1] / 255) * brightTileFactor;
                let b = (d[i + 2] / 255) * brightTileFactor;

                if (r > knee) r = knee + (maxWhite - knee) * Math.tanh((r - knee) / denom);
                if (g > knee) g = knee + (maxWhite - knee) * Math.tanh((g - knee) / denom);
                if (b > knee) b = knee + (maxWhite - knee) * Math.tanh((b - knee) / denom);

                const lum = 0.299 * r + 0.587 * g + 0.114 * b;
                r = lum + (r - lum) * sat;
                g = lum + (g - lum) * sat;
                b = lum + (b - lum) * sat;

                const w = warm * (0.22 + 0.5 * lum);
                r = r * (1 - w) + tr * w;
                g = g * (1 - w) + tg * w;
                b = b * (1 - w) + tb * w;

                const n = noise[(p + cellIdx * 197) & 4095] * grainAmt;
                d[i] = Math.max(0, Math.min(255, r * 255 + n));
                d[i + 1] = Math.max(0, Math.min(255, g * 255 + n));
                d[i + 2] = Math.max(0, Math.min(255, b * 255 + n));
            }
            tileScratchCtx.putImageData(imgData, 0, 0);
            destCtx.drawImage(tileScratchCanvas, x, y, size, size);
        } catch (e) { /* ignore single tile draw failure */ }
    }

    // 4x6 阶梯唱片墙双档自适应绘制器（支持 tileSize=256 Retina 高清烘焙 & tileSize=128 首帧速绘兜底）
    function drawStaircaseRecordWallToCanvas(loadedImgs, sampledRgb, opts = {}) {
        try {
            const cols = 4;
            const rows = 6;
            const tile = opts.tileSize || 256;
            const quality = opts.quality || 0.88;
            const mixMode = normalizeSplashMixMode(opts.mixMode ?? profile.splashMixMode);
            const toneKey = normalizeSplashTone(opts.tone ?? profile.splashTone);
            const useDarkroom = opts.darkroom !== undefined ? Boolean(opts.darkroom) : Boolean(profile.splashDarkroom);
            const seedVal = Number.isFinite(Number(opts.seed)) ? Math.max(0, Math.floor(Number(opts.seed))) : (profile.splashLayoutSeed || 0);

            const cw = cols * tile;
            const ch = rows * tile;
            const canvas = pdoc.createElement('canvas');
            canvas.width = cw;
            canvas.height = ch;
            const ctx = canvas.getContext('2d');
            if (!ctx) return '';

            ctx.imageSmoothingEnabled = true;
            try { ctx.imageSmoothingQuality = 'high'; } catch (e) { /* ignore */ }

            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, cw, ch);

            const safeImgs = Array.isArray(loadedImgs) ? loadedImgs.filter(Boolean) : [];
            const templates = SPLASH_MIX_TEMPLATES[mixMode] || SPLASH_MIX_TEMPLATES.balanced;
            const basePattern = templates[seedVal % templates.length].slice();

            // 轮换种子同时偏移登场角色起点，每张真实去重封面最多只上墙 1 次，绝不重复克隆
            const rotatedImgs = safeImgs.length > 1
                ? safeImgs.map((_, i) => safeImgs[(i + seedVal * 3) % safeImgs.length])
                : safeImgs;

            // 构建最终 21 格槽位分配：0 = 真实封面, 1 = 丝绒黑胶圆盘, 2 = 居中字标丝绒渐变封套, 3 = 内嵌细框圆点暗格
            const finalSlots = new Array(21);
            let imgCursor = 0;
            let fallbackConceptSeq = 0;
            for (let i = 0; i < 21; i++) {
                const desired = basePattern[i] ?? 0;
                if (desired === 0) {
                    if (imgCursor < rotatedImgs.length) {
                        finalSlots[i] = { kind: 0, img: rotatedImgs[imgCursor++] };
                    } else {
                        // 用户角色图不足所选档位时，自动用黑胶/丝绒封套优雅补位，绝不留空或重复塞同一张脸
                        const fillKind = (fallbackConceptSeq % 3) + 1;
                        fallbackConceptSeq++;
                        finalSlots[i] = { kind: fillKind };
                    }
                } else {
                    finalSlots[i] = { kind: desired };
                }
            }

            const hasAvatarsOnWall = imgCursor > 0;
            const pal = resolveAdaptiveSplashPalette(toneKey, sampledRgb, hasAvatarsOnWall);

            let tileScratchCanvas = null;
            let tileScratchCtx = null;
            if (hasAvatarsOnWall && useDarkroom) {
                try {
                    tileScratchCanvas = pdoc.createElement('canvas');
                    tileScratchCanvas.width = tile;
                    tileScratchCanvas.height = tile;
                    tileScratchCtx = tileScratchCanvas.getContext('2d', { willReadFrequently: true });
                } catch (e) {
                    tileScratchCanvas = null;
                    tileScratchCtx = null;
                }
            }

            const drawVinylDisc = (x, y, size, vSeq) => {
                ctx.save();
                ctx.fillStyle = pal.vinylBg;
                ctx.fillRect(x, y, size, size);
                const cx = x + size * 0.5;
                const cy = y + size * 0.5;
                const outerR = size * 0.405;

                ctx.beginPath();
                ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
                ctx.fillStyle = '#070709';
                ctx.fill();

                const sheen = ctx.createLinearGradient(x + size * 0.14, y + size * 0.14, x + size * 0.86, y + size * 0.86);
                sheen.addColorStop(0, 'rgba(255,255,255,0)');
                sheen.addColorStop(0.45, 'rgba(255,255,255,0.04)');
                sheen.addColorStop(0.5, 'rgba(255,255,255,0.082)');
                sheen.addColorStop(0.55, 'rgba(255,255,255,0.04)');
                sheen.addColorStop(1, 'rgba(255,255,255,0)');
                ctx.save();
                ctx.beginPath();
                ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
                ctx.clip();
                ctx.fillStyle = sheen;
                ctx.fillRect(x, y, size, size);
                ctx.restore();

                const step = Math.max(3, size * 0.028);
                for (let r = outerR * 0.42; r < outerR * 0.96; r += step) {
                    ctx.beginPath();
                    ctx.arc(cx, cy, r, 0, Math.PI * 2);
                    ctx.strokeStyle = 'rgba(255, 255, 255, 0.042)';
                    ctx.lineWidth = Math.max(0.8, size / 190);
                    ctx.stroke();
                }

                const labelR = size * 0.118;
                const useQuietCore = pal.isAccompaniment && (vSeq % 2 === 0);
                ctx.beginPath();
                ctx.arc(cx, cy, labelR, 0, Math.PI * 2);
                ctx.fillStyle = rgbTupleToCss(useQuietCore ? pal.secondaryCoreRgb : pal.coreRgb);
                ctx.fill();

                ctx.beginPath();
                ctx.arc(cx, cy, labelR * 0.72, 0, Math.PI * 2);
                ctx.strokeStyle = pal.coreRing;
                ctx.lineWidth = Math.max(0.8, size / 200);
                ctx.stroke();

                ctx.beginPath();
                ctx.arc(cx, cy, Math.max(2, size * 0.02), 0, Math.PI * 2);
                ctx.fillStyle = '#0b0b0e';
                ctx.fill();
                ctx.restore();
            };

            const drawVelvetCenterWordSleeve = (x, y, size, wSeq) => {
                ctx.save();
                const grad = ctx.createLinearGradient(x, y, x + size, y + size);
                grad.addColorStop(0, rgbTupleToCss(pal.velvetHi));
                grad.addColorStop(0.48, rgbTupleToCss(pal.velvetMid));
                grad.addColorStop(1, rgbTupleToCss(pal.velvetLo));
                ctx.fillStyle = grad;
                ctx.fillRect(x, y, size, size);

                const word = SPLASH_CENTER_WORDS[(wSeq + seedVal) % SPLASH_CENTER_WORDS.length];
                const fontPx = Math.max(8, Math.round(size * 0.058));
                ctx.fillStyle = pal.wordInk;
                ctx.font = `600 ${fontPx}px "PingFang SC", -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(word, x + size * 0.5, y + size * 0.5);
                ctx.restore();
            };

            const drawRecessedFrameSleeve = (x, y, size) => {
                ctx.save();
                ctx.fillStyle = pal.darkSleeveBg;
                ctx.fillRect(x, y, size, size);
                const pad = Math.round(size * 0.115);
                ctx.strokeStyle = pal.darkFrameStroke;
                ctx.lineWidth = Math.max(1, size / 165);
                ctx.strokeRect(x + pad, y + pad, size - pad * 2, size - pad * 2);
                ctx.beginPath();
                ctx.arc(x + size * 0.5, y + size * 0.5, Math.max(1.8, size * 0.013), 0, Math.PI * 2);
                ctx.fillStyle = pal.darkDot;
                ctx.fill();
                ctx.restore();
            };

            const drawMicroPaperBevel = (x, y, size) => {
                ctx.save();
                const b = Math.max(1, size / 180);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.052)';
                ctx.fillRect(x, y, size, b);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
                ctx.fillRect(x, y, b, size);
                ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
                ctx.fillRect(x, y + size - b, size, b);
                ctx.restore();
            };

            let cellCursor = 0;
            let vinylSeq = 0;
            let wordSeq = 0;
            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    if ((r === 4 && c === 0) || (r === 5 && (c === 0 || c === 1))) {
                        continue;
                    }
                    const x = c * tile;
                    const y = r * tile;
                    const idx = cellCursor++;
                    const slot = finalSlots[idx] || { kind: 1 };

                    if (slot.kind === 0 && slot.img) {
                        drawCoverTileWithDarkroom(ctx, slot.img, x, y, tile, useDarkroom, pal.tintRgb, idx, tileScratchCanvas, tileScratchCtx);
                    } else if (slot.kind === 1) {
                        drawVinylDisc(x, y, tile, vinylSeq++);
                    } else if (slot.kind === 2) {
                        drawVelvetCenterWordSleeve(x, y, tile, wordSeq++);
                    } else {
                        drawRecessedFrameSleeve(x, y, tile);
                    }
                    drawMicroPaperBevel(x, y, tile);
                }
            }

            try {
                const webp = canvas.toDataURL('image/webp', quality);
                if (webp && webp.startsWith('data:image/webp')) return webp;
                return canvas.toDataURL('image/jpeg', quality);
            } catch (err) {
                if (safeImgs.length > 0) {
                    return drawStaircaseRecordWallToCanvas([], sampledRgb, Object.assign({}, opts, { mixMode: 'vinyl_only' }));
                }
                return '';
            }
        } catch (outerErr) {
            return '';
        }
    }

    // 解析角色/User 缩略图链接为酒馆高清原图地址（附带缩略图兜底），并生成归一化唯一身份键彻底杜绝同图重复入列
    function parseSplashMediaCandidate(raw) {
        if (!raw || typeof raw !== 'string') return null;
        const u = raw.trim();
        if (!u || /(?:default_|user-default|ai4\.png|blank\.png|none\.png)/i.test(u)) return null;

        if (u.startsWith('data:')) {
            return { key: `data:${makeShortImgKey(u)}`, primary: u, fallback: '' };
        }

        const thumbCharMatch = u.match(/[?&]type=avatar(?:&|$)/i) && u.match(/[?&]file=([^&#]+)/i);
        if (thumbCharMatch) {
            try {
                const fileName = decodeURIComponent(thumbCharMatch[1]).trim();
                if (fileName) {
                    const enc = encodeURIComponent(fileName);
                    return {
                        key: `char:${fileName.toLowerCase()}`,
                        primary: `/characters/${enc}`,
                        fallback: `/thumbnail?type=avatar&file=${enc}`,
                    };
                }
            } catch (e) { /* ignore */ }
        }
        const directCharMatch = u.match(/(?:^|\/)characters\/([^?#]+)/i);
        if (directCharMatch) {
            try {
                const fileName = decodeURIComponent(directCharMatch[1]).trim();
                if (fileName) {
                    const enc = encodeURIComponent(fileName);
                    return {
                        key: `char:${fileName.toLowerCase()}`,
                        primary: `/characters/${enc}`,
                        fallback: `/thumbnail?type=avatar&file=${enc}`,
                    };
                }
            } catch (e) { /* ignore */ }
        }

        const thumbPersonaMatch = u.match(/[?&]type=persona(?:&|$)/i) && u.match(/[?&]file=([^&#]+)/i);
        if (thumbPersonaMatch) {
            try {
                const pFile = decodeURIComponent(thumbPersonaMatch[1]).trim();
                if (pFile) {
                    const enc = encodeURIComponent(pFile);
                    return {
                        key: `persona:${pFile.toLowerCase()}`,
                        primary: `/User%20Avatars/${enc}`,
                        fallback: `/thumbnail?type=persona&file=${enc}`,
                    };
                }
            } catch (e) { /* ignore */ }
        }
        const directPersonaMatch = u.match(/(?:^|\/)User(?:%20|\s)Avatars\/([^?#]+)/i);
        if (directPersonaMatch) {
            try {
                const pFile = decodeURIComponent(directPersonaMatch[1]).trim();
                if (pFile) {
                    const enc = encodeURIComponent(pFile);
                    return {
                        key: `persona:${pFile.toLowerCase()}`,
                        primary: `/User%20Avatars/${enc}`,
                        fallback: `/thumbnail?type=persona&file=${enc}`,
                    };
                }
            } catch (e) { /* ignore */ }
        }

        const normPath = u.replace(/^https?:\/\/[^/]+/i, '').split('#')[0];
        return { key: `url:${normPath}`, primary: u, fallback: '' };
    }

    function collectSplashCandidateSpecs() {
        if (profile.splashMixMode === 'vinyl_only') return [];
        const seenKeys = new Set();
        const charPool = [];
        const photoPool = [];
        const userPool = [];

        const pushTo = (pool, raw) => {
            const spec = parseSplashMediaCandidate(raw);
            if (!spec || seenKeys.has(spec.key)) return;
            seenKeys.add(spec.key);
            pool.push(spec);
        };

        if (profile.splashUseUser) {
            pushTo(userPool, resolveMediaSrc(profile.avatarUrl));
            const selPersonaImg = pdoc.querySelector('#user_avatar_block .avatar.selected img, #user_avatar_block .avatar_selected img');
            if (selPersonaImg) {
                pushTo(userPool, selPersonaImg.getAttribute('src') || selPersonaImg.src || '');
            }
        }
        if (profile.splashUsePhotos && Array.isArray(profile.photoWall)) {
            profile.photoWall.forEach((p) => pushTo(photoPool, resolveMediaSrc(p.src)));
        }
        if (profile.splashUseChars) {
            trackedHeaders.forEach((th) => {
                const s = th?.headerImg?.getAttribute('src') || th?.headerImg?.src || '';
                pushTo(charPool, s);
            });
            pdoc.querySelectorAll('.recentChatList .recentChat .avatar img').forEach((img) => {
                pushTo(charPool, img.getAttribute('src') || img.src || '');
            });
            try {
                const chars = hostWin.SillyTavern?.getContext?.()?.characters;
                if (Array.isArray(chars)) {
                    for (let i = 0; i < chars.length && charPool.length < 32; i++) {
                        const av = chars[i]?.avatar;
                        if (av && typeof av === 'string') {
                            pushTo(charPool, `/characters/${encodeURIComponent(av)}`);
                        }
                    }
                }
            } catch (e) { /* ignore */ }
        }

        const merged = [];
        let ci = 0, pi = 0, ui = 0;
        if (ui < userPool.length) merged.push(userPool[ui++]);
        while ((ci < charPool.length || pi < photoPool.length || ui < userPool.length) && merged.length < 30) {
            if (ci < charPool.length) merged.push(charPool[ci++]);
            if (ci < charPool.length && merged.length < 30) merged.push(charPool[ci++]);
            if (pi < photoPool.length && merged.length < 30) merged.push(photoPool[pi++]);
            if (ui < userPool.length && merged.length < 30) merged.push(userPool[ui++]);
        }
        return merged;
    }

    function computeCurrentSplashSignature(preSpecs = null) {
        const specs = preSpecs || collectSplashCandidateSpecs();
        const acc = syncAccentVars(false);
        return `v3|${profile.splashMixMode}|${profile.splashTone}|${profile.splashDarkroom ? 1 : 0}|${profile.splashLayoutSeed}|${acc.color}|${profile.splashUseChars ? 1 : 0}${profile.splashUseUser ? 1 : 0}${profile.splashUsePhotos ? 1 : 0}|${specs.map((s) => s.key).join(',')}`;
    }

    function loadSingleImageForBake(spec, timeoutMs = 2800) {
        return new Promise((resolve) => {
            const primary = typeof spec === 'string' ? spec : spec?.primary;
            const fallback = typeof spec === 'object' && spec ? spec.fallback : '';
            if (!primary || destroyed) { resolve(null); return; }
            const img = pdoc.createElement('img');
            let done = false;
            let triedFallback = false;
            let tid = 0;
            const finish = (res) => {
                if (done) return;
                done = true;
                if (tid) { hostWin.clearTimeout(tid); tid = 0; }
                activeBakeAborters.delete(abortNow);
                img.onload = null;
                img.onerror = null;
                resolve(res);
            };
            const abortNow = () => finish(null);
            activeBakeAborters.add(abortNow);
            tid = hostWin.setTimeout(abortNow, timeoutMs);
            const startLoad = (url) => {
                if (/^https?:/i.test(url)) {
                    img.crossOrigin = 'anonymous';
                }
                img.src = url;
            };
            img.onload = () => finish((img.naturalWidth || img.width) > 4 ? img : null);
            img.onerror = () => {
                if (!triedFallback && fallback && fallback !== primary && !destroyed) {
                    triedFallback = true;
                    startLoad(fallback);
                    return;
                }
                abortNow();
            };
            startLoad(primary);
        });
    }

    function deduplicateLoadedImagesVisually(imgs) {
        if (!Array.isArray(imgs) || imgs.length <= 1) return imgs || [];
        try {
            if (!sharedSampleCanvas) {
                sharedSampleCanvas = pdoc.createElement('canvas');
                sharedSampleCanvas.width = 16;
                sharedSampleCanvas.height = 16;
                sharedSampleCtx = sharedSampleCanvas.getContext('2d', { willReadFrequently: true });
            }
            if (!sharedSampleCtx) return imgs;
        } catch (e) {
            return imgs;
        }
        const unique = [];
        const hashes = [];
        for (let idx = 0; idx < imgs.length; idx++) {
            const img = imgs[idx];
            if (!img) continue;
            try {
                sharedSampleCtx.clearRect(0, 0, 16, 16);
                sharedSampleCtx.drawImage(img, 0, 0, 8, 8);
                const data = sharedSampleCtx.getImageData(0, 0, 8, 8).data;
                const vec = new Int16Array(64 * 3);
                let nonEmpty = false;
                for (let p = 0; p < 64; p++) {
                    const r = data[p * 4];
                    const g = data[p * 4 + 1];
                    const b = data[p * 4 + 2];
                    const a = data[p * 4 + 3];
                    if (a > 16 && (r > 0 || g > 0 || b > 0)) nonEmpty = true;
                    vec[p * 3] = r;
                    vec[p * 3 + 1] = g;
                    vec[p * 3 + 2] = b;
                }
                if (!nonEmpty) {
                    unique.push(img);
                    continue;
                }
                let isDup = false;
                for (let h = 0; h < hashes.length; h++) {
                    const prev = hashes[h];
                    let diffSum = 0;
                    for (let k = 0; k < vec.length; k++) {
                        diffSum += Math.abs(vec[k] - prev[k]);
                    }
                    if (diffSum / vec.length < 5.5) {
                        isDup = true;
                        break;
                    }
                }
                if (!isDup) {
                    hashes.push(vec);
                    unique.push(img);
                }
            } catch (e) {
                unique.push(img);
            }
        }
        return unique;
    }

    function sampleAverageRgbFromImgs(imgs) {
        if (!Array.isArray(imgs) || imgs.length === 0) return null;
        try {
            if (!sharedSampleCanvas) {
                sharedSampleCanvas = pdoc.createElement('canvas');
                sharedSampleCanvas.width = 16;
                sharedSampleCanvas.height = 16;
                sharedSampleCtx = sharedSampleCanvas.getContext('2d', { willReadFrequently: true });
            }
            if (!sharedSampleCtx) return null;
            let tr = 0, tg = 0, tb = 0, validCnt = 0;
            const limit = Math.min(6, imgs.length);
            for (let k = 0; k < limit; k++) {
                try {
                    sharedSampleCtx.clearRect(0, 0, 16, 16);
                    sharedSampleCtx.drawImage(imgs[k], 0, 0, 16, 16);
                    const data = sharedSampleCtx.getImageData(0, 0, 16, 16).data;
                    let r = 0, g = 0, b = 0, cnt = 0;
                    for (let i = 0; i < data.length; i += 4) {
                        if (data[i + 3] < 128) continue;
                        r += data[i]; g += data[i + 1]; b += data[i + 2];
                        cnt++;
                    }
                    if (cnt > 0) {
                        tr += r / cnt; tg += g / cnt; tb += b / cnt;
                        validCnt++;
                    }
                } catch (eImg) { /* skip tainted external img */ }
            }
            if (!validCnt) return null;
            return [Math.round(tr / validCnt), Math.round(tg / validCnt), Math.round(tb / validCnt)];
        } catch (e) {
            return null;
        }
    }

    // [P1 FIX] force=true 时主动中止在途旧烘焙并立即重绘，彻底解决改完配置点预览仍出旧图的竞态！
    // [P0 FIX] 1024x1536 高清拼图主存 IndexedDB，localStorage 仅存 512x768 (~38KB) 冷启动零延迟速览层，永不挤爆 5MB 配额！
    async function bakeSplashCollageNow(force = false) {
        if (destroyed) return '';
        if (isBakingSplash) {
            if (!force) return readSplashBakeCache()?.dataUrl || '';
            activeBakeAborters.forEach((fn) => fn());
            activeBakeAborters.clear();
        }
        const specs = collectSplashCandidateSpecs();
        const acc = syncAccentVars(false);
        const parsedAcc = parseRgbColor(acc.color) || { r: 194, g: 136, b: 158 };
        const sig = computeCurrentSplashSignature(specs);

        if (!force && sig === lastBakedSig) {
            return readSplashBakeCache()?.dataUrl || '';
        }
        const cached = readSplashBakeCache();
        if (!force && cached && cached.sig === sig && (cached.count > 0 || specs.length === 0)) {
            lastBakedSig = sig;
            return cached.dataUrl;
        }

        const mySeq = ++splashBakeSeq;
        isBakingSplash = true;
        try {
            const rawLoaded = specs.length > 0
                ? (await Promise.all(specs.map((sp) => loadSingleImageForBake(sp)))).filter(Boolean)
                : [];
            if (destroyed || mySeq !== splashBakeSeq) return '';
            const loaded = deduplicateLoadedImagesVisually(rawLoaded).slice(0, 21);

            let toneRgb = [parsedAcc.r, parsedAcc.g, parsedAcc.b];
            const sampled = sampleAverageRgbFromImgs(loaded);
            if (sampled) {
                toneRgb = [
                    Math.round(sampled[0] * 0.72 + parsedAcc.r * 0.28),
                    Math.round(sampled[1] * 0.72 + parsedAcc.g * 0.28),
                    Math.round(sampled[2] * 0.72 + parsedAcc.b * 0.28),
                ];
            }

            // 1) 1024x1536 Retina 高清主画布 -> 存入内存与 IndexedDB
            const hdUrl = drawStaircaseRecordWallToCanvas(loaded, toneRgb, { tileSize: 256, quality: 0.89 });
            // 2) 512x768 轻量速览层 (~35-50KB) -> 存入 localStorage 供下次冷启动 0ms 同步首帧出图
            const fastLsUrl = drawStaircaseRecordWallToCanvas(loaded, toneRgb, { tileSize: 128, quality: 0.76 }) || hdUrl;

            const bestUrl = hdUrl || fastLsUrl;
            if (bestUrl && mySeq === splashBakeSeq && !destroyed) {
                lastBakedSig = sig;
                splashHdMemUrl = bestUrl;
                splashHdMemSig = sig;

                let idbSaved = false;
                if (hdUrl) {
                    idbUrlCache.set(SPLASH_IDB_KEY, hdUrl);
                    idbSaved = await putBatchMediaToIdb([{ id: SPLASH_IDB_KEY, dataUrl: hdUrl }]);
                }

                if (!destroyed && mySeq === splashBakeSeq) {
                    try {
                        LEGACY_SPLASH_KEYS.forEach((lk) => hostWin.localStorage?.removeItem(lk));
                        hostWin.localStorage?.setItem(SPLASH_CACHE_KEY, JSON.stringify({
                            sig,
                            ts: Date.now(),
                            count: loaded.length,
                            hasIdbHd: Boolean(idbSaved),
                            dataUrl: fastLsUrl,
                        }));
                    } catch (quotaErr) {
                        // 极端配额满时仅记录轻量元数据依赖 IndexedDB，绝不阻塞
                        try {
                            hostWin.localStorage?.removeItem(SPLASH_CACHE_KEY);
                        } catch (e2) { /* ignore */ }
                    }
                }
            }
            return bestUrl;
        } finally {
            if (mySeq === splashBakeSeq) {
                isBakingSplash = false;
            }
        }
    }

    function scheduleIdleSplashBake(force = false) {
        if (destroyed || !profile.windowEnabled || !profile.splashEnabled) return;
        if (splashBakeTimer) hostWin.clearTimeout(splashBakeTimer);
        splashBakeTimer = hostWin.setTimeout(() => {
            splashBakeTimer = 0;
            if (destroyed) return;
            bakeSplashCollageNow(force);
        }, force ? 140 : 2800);
    }

    // [P0 FIX #3] 彻底移除 visualViewport.height 动态裁断！用 inset:0 + 100lvh/100dvh 焊死物理全屏底边，消除安卓手势条下方漏缝！
    function syncActiveSplashViewport() {
        const el = pdoc.getElementById(SPLASH_ID);
        if (!el || !el.isConnected) return;
        const s = el.style;
        if (typeof s.setProperty === 'function') {
            s.setProperty('position', 'fixed', 'important');
            s.setProperty('inset', '0px', 'important');
            s.setProperty('top', '0px', 'important');
            s.setProperty('left', '0px', 'important');
            s.setProperty('right', '0px', 'important');
            s.setProperty('bottom', '0px', 'important');
            s.setProperty('width', '100vw', 'important');
            s.setProperty('height', '100lvh', 'important');
            s.setProperty('min-width', '100vw', 'important');
            s.setProperty('min-height', '100dvh', 'important');
            s.setProperty('max-width', 'none', 'important');
            s.setProperty('max-height', 'none', 'important');
            s.setProperty('z-index', '2147483647', 'important');
            s.setProperty('display', 'flex', 'important');
            s.setProperty('visibility', 'visible', 'important');
            s.setProperty('content-visibility', 'visible', 'important');
            s.setProperty('contain', 'none', 'important');
            s.setProperty('background', '#000000', 'important');
            s.setProperty('background-color', '#000000', 'important');
            if (!el.classList.contains('is-leaving')) {
                s.setProperty('opacity', '1', 'important');
                s.setProperty('transform', 'none', 'important');
                s.setProperty('pointer-events', 'auto', 'important');
            }
        }
    }

    function clearSplashTimers() {
        if (splashPollTimer) { hostWin.clearInterval(splashPollTimer); splashPollTimer = 0; }
        if (splashMaxTimer) { hostWin.clearTimeout(splashMaxTimer); splashMaxTimer = 0; }
        if (splashFadeTimer) { hostWin.clearTimeout(splashFadeTimer); splashFadeTimer = 0; }
    }

    function finishSplashRemoval() {
        pdoc.getElementById(SPLASH_ID)?.remove();
        pdoc.documentElement?.classList?.remove(HTML_SPLASH_OPEN_CLS);
        if (!destroyed) {
            syncHostOverlayClasses();
            positionVinylBar();
            scheduleVinylSettle();
        }
    }

    function dismissSplashScreen(immediate = false) {
        clearSplashTimers();
        splashActive = false;
        const el = pdoc.getElementById(SPLASH_ID);
        if (!el) {
            pdoc.documentElement?.classList?.remove(HTML_SPLASH_OPEN_CLS);
            return;
        }
        const noAnim = Boolean(
            pdoc.body?.classList?.contains('no_animation') ||
            pdoc.body?.classList?.contains('reduced-motion')
        );
        if (immediate || noAnim) {
            finishSplashRemoval();
            return;
        }
        el.classList.add('is-leaving');
        if (typeof el.style?.setProperty === 'function') {
            el.style.setProperty('opacity', '0', 'important');
            el.style.setProperty('pointer-events', 'none', 'important');
        }
        splashFadeTimer = hostWin.setTimeout(() => {
            splashFadeTimer = 0;
            finishSplashRemoval();
        }, 260);
    }

    function evaluateHostBootProgress() {
        const hasSheld = Boolean(pdoc.getElementById('sheld') && pdoc.getElementById('chat'));
        const hasCtx = Boolean(hostWin.SillyTavern?.getContext?.());
        const preloaderEl = pdoc.getElementById('preloader');
        const preloaderGone = !preloaderEl || preloaderEl.style?.display === 'none' || hostWin.getComputedStyle(preloaderEl).display === 'none';
        const isHomeReady = Boolean(
            pdoc.documentElement?.classList?.contains(BODY_IS_HOME_CLS) &&
            pdoc.getElementById(HERO_ID)
        );
        const isChatReady = Boolean(pdoc.querySelector('#chat > .mes'));
        const isNativeHomeReady = !profile.windowEnabled && Boolean(pdoc.querySelector('#chat .welcomePanel'));
        const targetReady = isHomeReady || isChatReady || isNativeHomeReady;

        if (targetReady && preloaderGone) {
            return { pct: 100, ready: true };
        }
        if (preloaderGone && hasCtx) {
            return { pct: Math.min(92, Math.max(splashProgressPct + 5, 68)), ready: false };
        }
        if (hasSheld) {
            return { pct: Math.min(64, Math.max(splashProgressPct + 3, 38)), ready: false };
        }
        return { pct: Math.max(20, splashProgressPct), ready: false };
    }

    function openSplashScreen(isPreview = false) {
        if (destroyed) return;
        injectStyles();
        clearSplashTimers();
        pdoc.getElementById(SPLASH_ID)?.remove();

        const acc = syncAccentVars(false);
        const parsedAcc = parseRgbColor(acc.color) || { r: 194, g: 136, b: 158 };
        const cached = readSplashBakeCache();
        // [P1 FIX] 首次无缓存首帧用 tileSize: 128 轻量毫秒级速绘纯黑胶聚光墙，绝不阻塞冷启动主线程
        const wallSrc = (cached && cached.dataUrl) || drawStaircaseRecordWallToCanvas([], [parsedAcc.r, parsedAcc.g, parsedAcc.b], { tileSize: 128, quality: 0.8 });
        const titleFormatted = formatSplashDisplayTitle(profile.splashTitle);
        const authorTxt = (profile.splashAuthor || `@${profile.nickname || '午夜橱窗'}`).trim();
        const authorFinal = authorTxt.startsWith('@') ? authorTxt : `@${authorTxt}`;
        const dateTxt = profile.splashDateText || formatDefaultSplashDateSpan();
        const line1Txt = profile.splashLine1 || (latestChatInfo?.charName ? `最近同频 · ${latestChatInfo.charName}` : '重逢于午夜橱窗');
        const line2Txt = profile.splashLine2 || 'Come & See Me';
        const imprintTxt = typeof profile.splashFooterText === 'string' ? profile.splashFooterText.trim() : '午夜橱窗 · NO.01';

        splashActive = true;
        splashIsPreview = Boolean(isPreview);
        splashMountTs = Date.now();
        splashProgressPct = isPreview ? 24 : 20;

        const wrap = pdoc.createElement('div');
        wrap.id = SPLASH_ID;
        wrap.setAttribute('data-font', profile.fontMode === 'theme' ? 'theme' : 'system');
        wrap.innerHTML = `
            <div class="syoki-sp-stage">
                <div class="syoki-sp-wall-wrap" data-syoki-sp-wall-box>
                    ${wallSrc ? `<img class="syoki-sp-wall-img" data-syoki-sp-img src="${escapeHtml(wallSrc)}" alt="" />` : buildFallbackRecordWallHtml()}
                    <div class="syoki-sp-sheen" aria-hidden="true"></div>
                </div>
                <div class="syoki-sp-lower">
                    <div class="syoki-sp-editorial">
                        <div class="syoki-sp-left">
                            <div class="syoki-sp-title">${escapeHtml(titleFormatted)}</div>
                            <div class="syoki-sp-author">${escapeHtml(authorFinal)}</div>
                        </div>
                        <div class="syoki-sp-right">
                            <div class="syoki-sp-date">${escapeHtml(dateTxt)}</div>
                            ${line1Txt ? `<div class="syoki-sp-line">${escapeHtml(line1Txt)}</div>` : ''}
                            ${line2Txt ? `<div class="syoki-sp-line syoki-sp-line--sub">${escapeHtml(line2Txt)}</div>` : ''}
                        </div>
                    </div>
                    <div class="syoki-sp-foot">
                        <div class="syoki-sp-imprint" style="${imprintTxt ? '' : 'visibility:hidden !important;'}">${escapeHtml(imprintTxt)}</div>
                        <button type="button" class="syoki-sp-skip" data-syoki-sp-skip aria-label="跳过开屏">
                            <span class="syoki-sp-skip-track"><span class="syoki-sp-skip-fill" data-syoki-sp-fill style="width:${splashProgressPct}%;"></span></span>
                            <span class="syoki-sp-skip-txt">跳过</span>
                            <span class="syoki-sp-skip-arr">›</span>
                        </button>
                    </div>
                </div>
            </div>
        `;
        wrap.addEventListener('click', (e) => {
            e.stopPropagation();
            if (e.target?.closest?.('[data-syoki-sp-skip]')) {
                e.preventDefault();
                if (Date.now() - splashMountTs < 140) return;
                dismissSplashScreen(true);
            }
        });
        pdoc.documentElement?.classList?.add(HTML_SPLASH_OPEN_CLS);
        (pdoc.documentElement || pdoc.body).appendChild(wrap);
        syncActiveSplashViewport();
        syncHostOverlayClasses();

        const swapLiveSplashImg = (freshUrl) => {
            if (destroyed || !splashActive || !wrap.isConnected || !freshUrl) return;
            const imgEl = wrap.querySelector('[data-syoki-sp-img]');
            if (imgEl) {
                if (imgEl.getAttribute('src') !== freshUrl) imgEl.setAttribute('src', freshUrl);
            } else {
                const wallBox = wrap.querySelector('[data-syoki-sp-wall-box]');
                const fbEl = wallBox?.querySelector('.syoki-sp-wall-fallback');
                if (wallBox && fbEl) {
                    const newImg = pdoc.createElement('img');
                    newImg.className = 'syoki-sp-wall-img';
                    newImg.setAttribute('data-syoki-sp-img', '');
                    newImg.setAttribute('src', freshUrl);
                    newImg.setAttribute('alt', '');
                    fbEl.replaceWith(newImg);
                }
            }
        };

        const curSig = computeCurrentSplashSignature();
        const needFreshBake = !cached || cached.sig !== curSig || (profile.splashMixMode !== 'vinyl_only' && !cached.count);
        if (needFreshBake) {
            bakeSplashCollageNow(true).then(swapLiveSplashImg).catch(() => { /* ignore */ });
        }

        const fillEl = wrap.querySelector('[data-syoki-sp-fill]');
        const minHoldMs = isPreview ? 2400 : 1800;

        splashPollTimer = hostWin.setInterval(() => {
            if (destroyed || !splashActive) {
                clearSplashTimers();
                return;
            }
            const elapsed = Date.now() - splashMountTs;
            if (splashIsPreview) {
                splashProgressPct = Math.min(100, Math.round(24 + (elapsed / minHoldMs) * 76));
                if (fillEl) fillEl.style.width = `${splashProgressPct}%`;
                if (elapsed >= minHoldMs) {
                    dismissSplashScreen(false);
                }
                return;
            }
            // 若 IndexedDB 1024x1536 高清原图异步就位，静默无感升级冷启动速览层
            if (cached && cached.hasIdbHd && idbUrlCache.has(SPLASH_IDB_KEY)) {
                swapLiveSplashImg(idbUrlCache.get(SPLASH_IDB_KEY));
            }
            const st = evaluateHostBootProgress();
            const smoothPct = Math.min(99, Math.round(20 + (elapsed / minHoldMs) * 80));
            splashProgressPct = st.ready ? (elapsed >= minHoldMs ? 100 : smoothPct) : Math.max(splashProgressPct, Math.min(st.pct, smoothPct));
            if (fillEl) fillEl.style.width = `${splashProgressPct}%`;
            if (st.ready && elapsed >= minHoldMs) {
                dismissSplashScreen(false);
            }
        }, 120);

        splashMaxTimer = hostWin.setTimeout(() => {
            splashMaxTimer = 0;
            if (splashActive) dismissSplashScreen(false);
        }, isPreview ? 4200 : 18000);
    }

    // ========= 酒馆「扩展程序」原生折叠面板入口 + 旧版酒馆助手脚本多波次冲突保护 =========
    function neutralizeLegacyTavernHelperScript() {
        if (destroyed || hostWin.__SYOKI_WINDOW_DEV_OVERRIDE__) return;
        try {
            let hitLegacy = false;
            if (hostWin[LEGACY_TH_KEY] && typeof hostWin[LEGACY_TH_KEY].destroy === 'function') {
                hostWin[LEGACY_TH_KEY].destroy();
                hitLegacy = true;
            }
            const legacyStyle = pdoc.getElementById(LEGACY_STYLE_ID);
            if (legacyStyle) {
                legacyStyle.remove();
                hitLegacy = true;
            }
            if (hitLegacy) {
                injectStyles();
                applyCustomThemePackCss();
                groupChats();
                if (!warnedLegacyScript) {
                    warnedLegacyScript = true;
                    showHomeToast('《午夜橱窗》扩展已接管主页，可去酒馆助手关掉旧版《仿网易云主页》脚本');
                }
            }
        } catch (e) { /* ignore */ }
    }

    function returnToWelcomeHome() {
        const closeOpt = pdoc.getElementById('option_close_chat');
        if (closeOpt) {
            closeOpt.click();
            return;
        }
        try {
            const ctx = hostWin.SillyTavern?.getContext?.();
            if (typeof ctx?.executeSlashCommandsWithOptions === 'function') {
                ctx.executeSlashCommandsWithOptions('/closechat');
                return;
            }
            if (typeof ctx?.executeSlashCommands === 'function') {
                ctx.executeSlashCommands('/closechat');
            }
        } catch (e) { /* ignore */ }
    }

    function syncExtDrawerUi() {
        const box = pdoc.getElementById(EXT_DRAWER_ID);
        if (!box) return;
        const masterRow = box.querySelector('[data-syoki-ext-master]');
        if (masterRow) masterRow.setAttribute('data-on', profile.windowEnabled ? 'true' : 'false');
        const themeSpan = box.querySelector('[data-syoki-ext-theme]');
        if (themeSpan) themeSpan.textContent = `当前主题：${getActiveThemeDisplayName()}`;
    }

    function mountExtensionSettingsDrawer() {
        if (destroyed) return false;
        if (pdoc.getElementById(EXT_DRAWER_ID)) {
            syncExtDrawerUi();
            return true;
        }
        const host = pdoc.getElementById('extensions_settings2') || pdoc.getElementById('extensions_settings');
        if (!host) return false;

        const drawer = pdoc.createElement('div');
        drawer.id = EXT_DRAWER_ID;
        drawer.className = 'inline-drawer';
        drawer.innerHTML = `
            <div class="inline-drawer-toggle inline-drawer-header">
                <b>午夜橱窗</b>
                <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
            </div>
            <div class="inline-drawer-content">
                <div class="syoki-ext-box">
                    <div class="syoki-ext-row" data-syoki-ext-master data-on="${profile.windowEnabled ? 'true' : 'false'}">
                        <span>启用午夜橱窗（主页与开屏美化）</span>
                        <span class="syoki-ext-sw"></span>
                    </div>
                    <div class="syoki-ext-note" data-syoki-ext-theme>当前主题：${escapeHtml(getActiveThemeDisplayName())}</div>
                    <div class="syoki-ext-btns">
                        <button type="button" class="syoki-ext-btn" data-syoki-ext-act="decorate">打开装扮</button>
                        <button type="button" class="syoki-ext-btn" data-syoki-ext-act="splash">预览开屏</button>
                        <button type="button" class="syoki-ext-btn" data-syoki-ext-act="gohome">回欢迎页</button>
                    </div>
                    <div class="syoki-ext-note">仅接管启动开屏与退出聊天后的欢迎首页，进入角色聊天后自动隐藏不干扰对话。</div>
                </div>
            </div>
        `;
        drawer.addEventListener('click', (e) => {
            const masterRow = e.target?.closest?.('[data-syoki-ext-master]');
            if (masterRow) {
                e.stopPropagation();
                profile.windowEnabled = !profile.windowEnabled;
                saveProfile();
                applyCustomThemePackCss();
                syncExtDrawerUi();
                groupChats();
                showHomeToast(profile.windowEnabled ? '已启用午夜橱窗美化' : '已暂停午夜橱窗，恢复酒馆原生欢迎页');
                return;
            }
            const actBtn = e.target?.closest?.('[data-syoki-ext-act]');
            if (actBtn) {
                e.stopPropagation();
                const act = actBtn.getAttribute('data-syoki-ext-act');
                if (act === 'decorate') {
                    openDecorateModal('look');
                } else if (act === 'splash') {
                    openSplashScreen(true);
                } else if (act === 'gohome') {
                    returnToWelcomeHome();
                }
            }
        });
        host.appendChild(drawer);
        return true;
    }

    function ensureExtensionDrawerMounted() {
        if (mountExtensionSettingsDrawer()) return;
        let attempts = 0;
        extDrawerMountTimer = hostWin.setInterval(() => {
            attempts++;
            if (destroyed || mountExtensionSettingsDrawer() || attempts >= 25) {
                if (extDrawerMountTimer) {
                    hostWin.clearInterval(extDrawerMountTimer);
                    extDrawerMountTimer = 0;
                }
            }
        }, 600);
    }

    // ========= 启动与零残留卸载生命周期 =========
    const initLoad = loadProfile();
    if (initLoad.shouldPersist && !profileLoadCorrupted) {
        saveProfile();
    }
    loadMediaMirrorFromLs();
    injectStyles();
    applyCustomThemePackCss();
    pdoc.documentElement?.classList?.toggle(HTML_WIN_OFF_CLS, !profile.windowEnabled);
    if (isColdPageBoot && profile.windowEnabled && profile.splashEnabled) {
        openSplashScreen(false);
    }
    ensureObserverScope();
    ensureBodyOverlayObserver();
    bindSettingsUpdatedEvent();
    ensureExtensionDrawerMounted();
    [250, 900, 2000, 3800, 6500].forEach((ms) => {
        resyncTimers.push(hostWin.setTimeout(() => {
            if (!destroyed) {
                if (ms === 900) cleanupLegacyPrebootCustomCss();
                neutralizeLegacyTavernHelperScript();
            }
        }, ms));
    });
    loadAllMediaFromIdb().then(() => {
        if (!destroyed) {
            groupChats();
            refreshHeroAndVinyl(false);
        }
    });
    groupChats();

    const onDocVisibilityChange = () => {
        if (destroyed) return;
        if (pdoc.visibilityState === 'hidden') {
            if (typeof flushModalPendingSync === 'function') flushModalPendingSync();
            return;
        }
        onViewportMetricsChanged();
    };

    const onPageHide = (e) => {
        if (typeof flushModalPendingSync === 'function') flushModalPendingSync();
        if (e && e.persisted) return;
        destroy();
    };

    const onPageShow = (e) => {
        if (destroyed) return;
        if (e && e.persisted) {
            applyThemeVisualsOnly();
            resyncAllHeaders(false);
            scheduleGroupChats();
        }
    };

    const destroy = () => {
        if (destroyed) return;
        destroyed = true;
        dismissSplashScreen(true);
        if (splashBakeTimer) { hostWin.clearTimeout(splashBakeTimer); splashBakeTimer = 0; }
        if (extDrawerMountTimer) { hostWin.clearInterval(extDrawerMountTimer); extDrawerMountTimer = 0; }
        pdoc.getElementById(EXT_DRAWER_ID)?.remove();
        pdoc.getElementById(PACK_STYLE_ID)?.remove();
        closeDecorateModal();
        syncImmersiveBodyClasses(false);
        setTopbarRevealed(false);
        syncIosViewportZoomGuard(false);
        [
            '--st-rcg-hero-blur', '--st-rcg-hero-bf', '--st-rcg-hero-veil-light', '--st-rcg-hero-veil-dark',
            '--st-rcg-card-blur', '--st-rcg-card-bf', '--st-rcg-btn-bf',
            '--st-rcg-sheet-bg-light', '--st-rcg-sheet-bg-dark',
            '--st-rcg-card-bg-light', '--st-rcg-card-bg-dark',
            '--st-rcg-vinyl-bg-dark', '--st-rcg-vinyl-bg-light',
            '--st-rcg-modal-bg-dark', '--st-rcg-modal-bg-light',
            '--st-rcg-pill-bg-dark', '--st-rcg-pill-bg-light',
            '--st-rcg-accent', '--st-rcg-on-accent', '--st-rcg-accent-rgb', '--st-rcg-hero-extra-top',
        ].forEach((k) => {
            pdoc.documentElement.style.removeProperty(k);
        });
        pdoc.getElementById(ACCENT_PROBE_ID)?.remove();
        if (groupRaf) { hostWin.cancelAnimationFrame(groupRaf); groupRaf = 0; }
        if (overlayCheckRaf) { hostWin.cancelAnimationFrame(overlayCheckRaf); overlayCheckRaf = 0; }
        if (topLockRaf) { hostWin.cancelAnimationFrame(topLockRaf); topLockRaf = 0; }
        clearRafList(miscRafs);
        obs.disconnect();
        observedTarget = null;
        if (formResizeObs) { try { formResizeObs.disconnect(); } catch (e) { /* ignore */ } formResizeObs = null; }
        observedFormEl = null;
        if (bodyOverlayObs) { try { bodyOverlayObs.disconnect(); } catch (e) { /* ignore */ } bodyOverlayObs = null; }
        if (drawerStateObs) { try { drawerStateObs.disconnect(); } catch (e) { /* ignore */ } drawerStateObs = null; }
        observedDrawerHost = null;
        unbindListDelegation();
        if (rootThemeObs) { try { rootThemeObs.disconnect(); } catch (e) { /* ignore */ } rootThemeObs = null; }
        if (privacyToastTimer) { hostWin.clearTimeout(privacyToastTimer); privacyToastTimer = 0; }
        if (overlayClickTimer) { hostWin.clearTimeout(overlayClickTimer); overlayClickTimer = 0; }
        if (copyDiagTimer) { hostWin.clearTimeout(copyDiagTimer); copyDiagTimer = 0; }
        if (minHeightReleaseTimer) { hostWin.clearTimeout(minHeightReleaseTimer); minHeightReleaseTimer = 0; }
        if (leaveHomeTimer) { hostWin.clearTimeout(leaveHomeTimer); leaveHomeTimer = 0; }
        if (vinylSingleTapTimer) { hostWin.clearTimeout(vinylSingleTapTimer); vinylSingleTapTimer = 0; }
        if (vinylPrimeResetTimer) { hostWin.clearTimeout(vinylPrimeResetTimer); vinylPrimeResetTimer = 0; }
        lastHomeScrollEventTs = 0;
        lastIsHomeState = null;
        lastVinylLayoutSig = '';
        lastVpSizeSig = '';
        lastHeroExtraTopPx = -1;
        pdoc.body?.classList?.remove(BODY_IS_HOME_CLS, BODY_HAS_WALLPAPER_CLS, BODY_HIDE_INPUT_CLS, BODY_HIDE_TOPBAR_CLS, BODY_TOPBAR_REVEAL_CLS);
        pdoc.documentElement?.classList?.remove(BODY_IS_HOME_CLS, BODY_HAS_WALLPAPER_CLS, BODY_HIDE_INPUT_CLS, BODY_HIDE_TOPBAR_CLS, BODY_TOPBAR_REVEAL_CLS, HTML_DRAWER_OPEN_CLS, HTML_TOP_DRAWER_CLS, HTML_MODAL_OPEN_CLS, HTML_WIN_OFF_CLS, HTML_SPLASH_OPEN_CLS);
        cachedHeroEl = null;
        cachedSheetBar = null;
        lastHomeScroller = null;
        lastHomeScrollTop = 0;
        lastListHeight = 0;
        recentCardActionTs = 0;
        pendingActionScrollTop = -1;
        cardActionDialogOpen = false;
        clearPendingDeleteVisual();
        flushModalPendingSync = null;
        clearTimerList(topLockTimers);
        clearTimerList(resyncTimers);
        clearTimerList(themeSyncTimers);
        clearTimerList(vinylSettleTimers);
        clearTimerList(cardScrollSettleTimers);
        clearTimerList(pinVerifyTimers);
        clearAvatarObservers();
        persistedOpenGroups.clear();
        pendingBlobUrls.forEach((tid, blobUrl) => {
            hostWin.clearTimeout(tid);
            try { URL.revokeObjectURL(blobUrl); } catch (e) { /* ignore */ }
        });
        pendingBlobUrls.clear();
        idbUrlCache.clear();
        galleryColorCache.clear();
        sharedSampleCanvas = null;
        sharedSampleCtx = null;
        splashNoiseLut = null;
        latestChatInfo = null;
        lastHeroSig = '';
        lastVinylSig = '';
        lastWallpaperSig = '';
        wallpaperVisibleActive = false;
        if (activeWpPreImg) { activeWpPreImg.onload = null; activeWpPreImg = null; }
        wallpaperLoadSeq++;
        profileLoadGen = 0;
        profileLoadCorrupted = false;
        idbLastStatus = 'init';
        lsLastStatus = 'ok';
        lastMirrorCount = 0;
        undoLookSnapshot = null;
        rememberedPhotoTitles = [];
        activeBakeAborters.forEach((fn) => fn());
        activeBakeAborters.clear();
        lastBakedSig = '';
        splashHdMemUrl = '';
        splashHdMemSig = '';
        isBakingSplash = false;
        isSplashActionBusy = false;
        suppressSelfSettingsTs = 0;
        invalidateThemeCache();

        pdoc.removeEventListener('scroll', onHomeChatScroll, true);
        pdoc.removeEventListener('touchstart', onUserInteractChat, true);
        pdoc.removeEventListener('wheel', onUserInteractChat, true);
        pdoc.removeEventListener('pointerdown', onUserInteractChat, true);
        pdoc.removeEventListener('touchstart', onAutoDismissTopbar, true);
        pdoc.removeEventListener('pointerdown', onAutoDismissTopbar, true);
        pdoc.removeEventListener('change', onThemeSelectChange, true);
        pdoc.removeEventListener('click', onDocClickOverlayCheck, true);
        pdoc.removeEventListener('keydown', onPopupEnterKey, true);
        pdoc.removeEventListener('focusout', onAnyInputFocusOut, true);
        hostWin.removeEventListener('resize', onViewportMetricsChanged);
        hostWin.removeEventListener('focus', onViewportMetricsChanged);
        pdoc.removeEventListener('visibilitychange', onDocVisibilityChange);
        if (hostWin.visualViewport) {
            hostWin.visualViewport.removeEventListener('resize', onViewportMetricsChanged);
            hostWin.visualViewport.removeEventListener('scroll', onViewportMetricsChanged);
        }
        hostWin.removeEventListener('pagehide', onPageHide);
        hostWin.removeEventListener('pageshow', onPageShow);

        if (settingsEventSource && settingsEventName && settingsEventHandler) {
            try {
                if (typeof settingsEventSource.removeListener === 'function') {
                    settingsEventSource.removeListener(settingsEventName, settingsEventHandler);
                } else if (typeof settingsEventSource.off === 'function') {
                    settingsEventSource.off(settingsEventName, settingsEventHandler);
                }
            } catch (e) { /* ignore */ }
        }
        settingsEventSource = null;
        settingsEventHandler = null;
        settingsEventName = '';

        const homeBgEl = pdoc.getElementById(HOME_BG_ID);
        if (homeBgEl) {
            const bgImg = homeBgEl.querySelector('img');
            if (bgImg) { bgImg.onload = null; bgImg.onerror = null; }
            homeBgEl.remove();
        }
        pdoc.getElementById(HERO_ID)?.remove();
        pdoc.getElementById(VINYL_ID)?.remove();
        pdoc.getElementById(PRIVACY_TOAST_ID)?.remove();
        restoreNativeWelcomeChrome();
        const list = pdoc.querySelector('.recentChatList');
        if (list) unwrapGroupedList(list);
        pdoc.getElementById(STYLE_ID)?.remove();
    };

    hostWin[INSTANCE_KEY] = {
        version: EXT_VERSION,
        destroy,
        resyncAvatars: () => resyncAllHeaders(true),
        openDecorate: openDecorateModal,
        previewSplash: () => openSplashScreen(true),
    };
    hostWin.addEventListener('resize', onViewportMetricsChanged);
    hostWin.addEventListener('focus', onViewportMetricsChanged);
    pdoc.addEventListener('visibilitychange', onDocVisibilityChange);
    if (hostWin.visualViewport) {
        hostWin.visualViewport.addEventListener('resize', onViewportMetricsChanged);
        hostWin.visualViewport.addEventListener('scroll', onViewportMetricsChanged);
    }
    hostWin.addEventListener('pagehide', onPageHide);
    hostWin.addEventListener('pageshow', onPageShow);
})();
