// ==UserScript==
// @name         间奏集
// @version      1.7.7
// @description  剧情片段检索与收纳工具：三大检索归档视图、满框实心黑胶与极简细线图标、5 款无勾呼吸环面板主题、全文上下文段落节选、单图「融底/画幅」无损取景、原生 3x 视网膜长图直绘与多端防丢双备份。
// @author       Syokino
// @license      Non-Commercial (个人免费使用，禁止任何形式商用及付费整合包捆绑售卖)
// ==/UserScript==

(() => {
  'use strict';

  const VERSION = '1.7.7';
  const INSTANCE_KEY = '__JZJ_INTERLUDE_V1__';
  const BOOT_TOKEN = `jzj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  const hostWin = (() => {
    try {
      return window.parent && window.parent !== window ? window.parent : window;
    } catch {
      return window;
    }
  })();

  if (!hostWin || !hostWin.document) {
    console.warn('[JianZouJi] host document unavailable.');
    return;
  }

  const doc = hostWin.document;
  const IS_NATIVE_HOST = hostWin === window;
  const rawHostRaf = (hostWin.requestAnimationFrame ?? requestAnimationFrame).bind(hostWin);
  const rawHostCaf = (hostWin.cancelAnimationFrame ?? cancelAnimationFrame).bind(hostWin);
  const trackedRafIds = new Set();
  const hostRaf = fn => {
    const id = rawHostRaf(ts => {
      trackedRafIds.delete(id);
      fn(ts);
    });
    trackedRafIds.add(id);
    return id;
  };
  const hostCaf = id => {
    if (!id) return;
    trackedRafIds.delete(id);
    rawHostCaf(id);
  };
  const notifier = {
    info(...a) { return (window.toastr ?? hostWin.toastr)?.info?.(...a); },
    success(...a) { return (window.toastr ?? hostWin.toastr)?.success?.(...a); },
    warning(...a) { return (window.toastr ?? hostWin.toastr)?.warning?.(...a); },
    error(...a) { return (window.toastr ?? hostWin.toastr)?.error?.(...a); },
  };
  const rawLogger = window.log ?? hostWin.log ?? console;
  const diagLogEntries = [];

  function pushDiagLog(level, args) {
    try {
      const now = new Date();
      const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      const text = args
        .map(a => {
          if (a instanceof Error) return `${a.name}: ${a.message}`;
          if (a && typeof a === 'object') {
            try { return JSON.stringify(a).slice(0, 180); } catch { return String(a); }
          }
          return String(a ?? '');
        })
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 260);
      if (!text) return;
      diagLogEntries.push(`[${ts}] [${level}] ${text}`);
      if (diagLogEntries.length > 36) diagLogEntries.shift();
    } catch { /* ignore */ }
  }

  const logger = {
    info(...args) { pushDiagLog('INFO', args); rawLogger.info?.(...args); },
    warn(...args) { pushDiagLog('WARN', args); (rawLogger.warn ?? console.warn).call(rawLogger, ...args); },
    error(...args) { pushDiagLog('ERROR', args); (rawLogger.error ?? console.error).call(rawLogger, ...args); },
  };

  function compareVer(a, b) {
    const pa = String(a || '0').split('.').map(n => parseInt(n, 10) || 0);
    const pb = String(b || '0').split('.').map(n => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
      if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
    }
    return 0;
  }

  // 同步接管并销毁旧实例：若主窗口已运行更高版本实例，则旧版本自动让位不反向覆盖
  try {
    const prevInst = hostWin[INSTANCE_KEY];
    if (prevInst && prevInst.version && compareVer(prevInst.version, VERSION) > 0) {
      return;
    }
    prevInst?.destroy?.();
  } catch (err) {
    logger.warn?.('[JianZouJi] destroy previous instance warning:', err);
  }

  let db = null;
  let destroyed = false;
  let configSyncTimer = 0;
  let isRestoringConfig = false;
  let quotaWarned = false;
  let bannerCacheDataUrl = '';

  const isBootActive = () => !destroyed && hostWin[INSTANCE_KEY]?.token === BOOT_TOKEN;

  // =========================================================================
  // 常量与专属命名空间（jzj-*）
  // =========================================================================
  const ID = {
    style: 'jzj-core-style',
    panel: 'jzj-panel',
    input: 'jzj-search-input',
    results: 'jzj-results',
    counter: 'jzj-counter',
    empty: 'jzj-empty',
    reader: 'jzj-reader-modal',
    editor: 'jzj-editor-modal',
    cast: 'jzj-cast-modal',
    branch: 'jzj-branch-modal',
    relink: 'jzj-relink-modal',
    exclude: 'jzj-exclude-modal',
    banner: 'jzj-banner-modal',
    diag: 'jzj-diag-modal',
    imgPreview: 'jzj-img-preview-modal',
    confirm: 'jzj-confirm-modal',
    expStage: 'jzj-exp-stage-root',
    extMenuWrap: 'jzj-ext-menu-wrap',
    menuBtn: 'jzj-ext-menu-btn',
    importFile: 'jzj-import-json-input',
    photoFile: 'jzj-attach-photo-input',
    bannerFile: 'jzj-banner-file-input',
  };

  const CLS = {
    mesBtn: 'jzj-mes-disc',
    targetPulse: 'jzj-floor-pulse',
  };

  const QR_NAME = '间奏集';
  const SEARCH_CHUNK = 36;
  const SEARCH_AUTO_BUDGET = 360;
  const PREVIEW_MAX_LEN = 480;
  const SLICE_RADIUS = 5;

  const DB_NAME = 'jianzouji_vault_db';
  const DB_VERSION = 1;
  const STORE_CLIPS = 'clips';
  const STORE_BODIES = 'bodies';
  const STORE_META = 'meta';

  const EXT_SETTINGS_KEY = 'jianzouji_v1';
  const LS_KEY = {
    prefs: 'jzj_ui_prefs_v1',
    casts: 'jzj_card_casts_v1',
    tags: 'jzj_general_tags_v1',
    history: 'jzj_search_history_v1',
    branches: 'jzj_branch_aliases_v1',
    masks: 'jzj_mask_terms_v1',
    excludes: 'jzj_exclude_rules_v1',
    metaTs: 'jzj_config_ts_v1',
  };

  const DEFAULT_TAGS = ['高光', '温情', '拉扯', '日常', '设定'];

  const DEFAULT_EXCLUDE_TAGS = [
    'think',
    'thinking',
    'status',
    'summary',
    'options',
    'branches',
    'UpdateVariable',
  ];

  const BUILTIN_SILENT_EXCLUDE_TAGS = [
    'thought',
    'status_bar',
    'statusbar',
    'meta',
    'panel',
    'system_note',
    'info_bar',
    'recap',
    'memo',
    'choice',
    'small_theater',
    '小剧场',
  ];

  const DEFAULT_EXCLUDE_KEYWORDS = [];

  const BODY_WRAPPER_TAGS = ['content', '正文', 'main_text', 'story_body'];

  const RESERVED_HTML_TAGS = new Set([
    'html', 'head', 'body', 'div', 'span', 'p', 'br', 'hr', 'a', 'img',
    'em', 'strong', 'b', 'i', 'u', 's', 'del', 'ins', 'mark', 'small', 'sub', 'sup',
    'blockquote', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'section', 'article', 'main', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
    'figure', 'figcaption', 'picture', 'font',
  ]);

  const BODY_FIELDS = [
    'message',
    'messageHtml',
    'images',
    'customImage',
    'photoLayout',
    'photoPosY',
    'photoOpacity',
    'editedMessage',
    'editedMessageHtml',
    'editedAt',
    'excerptParas',
    'excerptState',
  ];

  // =========================================================================
  // 图标体系：裁边满框实心黑胶（Remix disc-fill）+ Lucide 1.65px 极简细线 SVG
  // =========================================================================
  const SVG = {
    discFill: '<svg width="1em" height="1em" viewBox="2 2 20 20" fill="currentColor" aria-hidden="true" style="display:block;flex:none;"><path d="M13 9.17A3 3 0 1 0 15 12V2.458c4.057 1.277 7 5.064 7 9.542 0 5.523-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2c.337 0 .671.017 1 .05v7.12z"/></svg>',
    penLine: '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/></svg>',
    arrowUpRight: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg>',
    trash2: '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>',
    imagePlus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="M16 5h6"/><path d="M19 2v6"/><path d="M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/><circle cx="9" cy="9" r="2"/></svg>',
    search: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
    ellipsis: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="display:block;flex:none;"><circle cx="5" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="19" cy="12" r="1.5" fill="currentColor"/></svg>',
    close: '<svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true" style="display:block;flex:none;"><path d="M2.6 2.6L9.4 9.4M9.4 2.6L2.6 9.4" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/></svg>',
    closeSm: '<svg width="9" height="9" viewBox="0 0 12 12" aria-hidden="true" style="display:block;flex:none;"><path d="M2.8 2.8L9.2 9.2M9.2 2.8L2.8 9.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    hintClose: '<svg width="9.5" height="9.5" viewBox="0 0 12 12" aria-hidden="true" style="display:inline-block;vertical-align:-1px;margin:0 1px;flex:none;"><path d="M2.8 2.8L9.2 9.2M9.2 2.8L2.8 9.2" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>',
    plusSm: '<svg width="9.5" height="9.5" viewBox="0 0 12 12" fill="none" aria-hidden="true" style="display:block;flex:none;"><path d="M6 2.1v7.8M2.1 6h7.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    checkSm: '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true" style="display:block;flex:none;"><path d="M2.2 6.3L4.9 9L9.8 3.2" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    chevL: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="m15 18-6-6 6-6"/></svg>',
    chevR: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="m9 18 6-6-6-6"/></svg>',
    chevD: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="m6 9 6 6 6-6"/></svg>',
    chevU: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="m18 15-6-6-6 6"/></svg>',
    linkSm: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    arrowLeft: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>',
    userSm: '<svg width="9.5" height="9.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
    upload: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>',
    download: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>',
    restore: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="m7 6 5 5 5-5"/><path d="m7 13 5 5 5-5"/></svg>',
    broom: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8"/><path d="M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7"/><path d="m2.1 21.8 6.4-6.3"/><path d="m19 5-7 7"/></svg>',
    pulse: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>',
    copy: '<svg width="12.5" height="12.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
    quoteL: '<svg width="11" height="9" viewBox="0 0 16 12" fill="currentColor" aria-hidden="true" style="display:inline-block;flex:none;"><path d="M4.6 11.2c-1.8 0-3.1-1.2-3.1-3.1 0-2.5 1.7-5 4.7-6.9l.8 1.1C4.9 3.8 3.8 5.4 3.7 6.8c.3-.2.8-.3 1.3-.3 1.4 0 2.4 1 2.4 2.3 0 1.4-1.1 2.4-2.8 2.4zm8.2 0c-1.8 0-3.1-1.2-3.1-3.1 0-2.5 1.7-5 4.7-6.9l.8 1.1c-2.1 1.5-3.2 3.1-3.3 4.5.3-.2.8-.3 1.3-.3 1.4 0 2.4 1 2.4 2.3 0 1.4-1.1 2.4-2.8 2.4z"/></svg>',
    quoteR: '<svg width="11" height="9" viewBox="0 0 16 12" fill="currentColor" aria-hidden="true" style="display:inline-block;flex:none;"><path d="M11.4.8c1.8 0 3.1 1.2 3.1 3.1 0 2.5-1.7 5-4.7 6.9L9 9.7c2.1-1.5 3.2-3.1 3.3-4.5-.3.2-.8.3-1.3.3-1.4 0-2.4-1-2.4-2.3 0-1.4 1.1-2.4 2.8-2.4zM3.2.8c1.8 0 3.1 1.2 3.1 3.1 0 2.5-1.7 5-4.7 6.9L.8 9.7C2.9 8.2 4 6.6 4.1 5.2c-.3.2-.8.3-1.3.3-1.4 0-2.4-1-2.4-2.3C.4 1.8 1.5.8 3.2.8z"/></svg>',
    branch: '<svg width="11.5" height="11.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><line x1="6" x2="6" y1="3" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>',
    sort: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="m21 8-4-4-4 4"/><path d="M17 4v16"/></svg>',
    sliders: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none;"><line x1="4" x2="10" y1="6" y2="6"/><line x1="14" x2="20" y1="6" y2="6"/><circle cx="12" cy="6" r="2"/><line x1="4" x2="14" y1="12" y2="12"/><line x1="18" x2="20" y1="12" y2="12"/><circle cx="16" cy="12" r="2"/><line x1="4" x2="8" y1="18" y2="18"/><line x1="12" x2="20" y1="18" y2="18"/><circle cx="10" cy="18" r="2"/></svg>',
  };

  // 统一 5 色极简圆形主题色点（素白 / 瓷粉 / 暖纸 / 夜间 / 跟随，无勾呼吸环）
  const SKINS = [
    { key: 'white', label: '素白', swatch: '#f4f5f8' },
    { key: 'rosemilk', label: '瓷粉', swatch: '#f2dde6' },
    { key: 'paper', label: '暖纸', swatch: '#eee5d3' },
    { key: 'dark', label: '夜间', swatch: '#23252c' },
    { key: 'auto', label: '跟随酒馆', swatch: 'linear-gradient(135deg, #c9d6e8 0%, #dcd4c6 48%, #e2b4c6 100%)' },
  ];

  const EXPORT_THEMES = [
    { key: 'white', label: '素白' },
    { key: 'rosemilk', label: '瓷粉' },
    { key: 'paper', label: '暖纸' },
    { key: 'dark', label: '夜间' },
    { key: 'auto', label: '跟随' },
  ];

  const EXPORT_MASK_MODES = [
    { key: 'none', label: '原名' },
    { key: 'block', label: '色块' },
    { key: 'placeholder', label: '{{user}}' },
  ];

  const BUILTIN_EXPORT_FONTS = [
    { key: 'inherit', label: '跟随当前字体', stack: '' },
    {
      key: 'serif',
      rawFamily: 'Noto Serif SC',
      label: '思源宋体 / 书卷明朝',
      stack: '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", "SimSun", Georgia, serif',
      cssUrls: [
        'https://fonts.loli.net/css2?family=Noto+Serif+SC:wght@400;600;700&display=swap',
        'https://fonts.font.im/css2?family=Noto+Serif+SC:wght@400;600;700&display=swap',
        'https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;600;700&display=swap',
      ],
    },
    {
      key: 'kai',
      rawFamily: 'LXGW WenKai',
      label: '霞鹜文楷 / 温润手写',
      stack: '"LXGW WenKai", "Kaiti SC", "STKaiti", "KaiTi", "BiauKai", serif',
      cssUrls: [
        'https://fastly.jsdelivr.net/npm/lxgw-wenkai-webfont@1.1.0/style.css',
        'https://cdn.jsdelivr.net/npm/lxgw-wenkai-webfont@1.1.0/style.css',
        'https://gcore.jsdelivr.net/npm/lxgw-wenkai-webfont@1.1.0/style.css',
      ],
    },
    {
      key: 'sans',
      rawFamily: 'Noto Sans SC',
      label: '思源黑体 / 现代清晰',
      stack: '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif',
      cssUrls: [
        'https://fonts.loli.net/css2?family=Noto+Sans+SC:wght@400;500;700&display=swap',
        'https://fonts.font.im/css2?family=Noto+Sans+SC:wght@400;500;700&display=swap',
        'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700&display=swap',
      ],
    },
    {
      key: 'xiaowei',
      rawFamily: 'ZCOOL XiaoWei',
      label: '站酷小薇体 / 文艺清冷',
      stack: '"ZCOOL XiaoWei", "Noto Serif SC", "Songti SC", serif',
      cssUrls: [
        'https://fonts.loli.net/css2?family=ZCOOL+XiaoWei&display=swap',
        'https://fonts.font.im/css2?family=ZCOOL+XiaoWei&display=swap',
        'https://fonts.googleapis.com/css2?family=ZCOOL+XiaoWei&display=swap',
      ],
    },
    {
      key: 'huiwen',
      rawFamily: 'Huiwen-mincho',
      label: '汇文明朝体 / 复古铅字',
      stack: '"Huiwen-mincho", "Noto Serif SC", "Songti SC", "STSong", serif',
      cssUrls: [
        'https://fastly.jsdelivr.net/npm/@chinese-fonts/hwmct@3.0.0/dist/汇文明朝体/result.css',
        'https://cdn.jsdelivr.net/npm/@chinese-fonts/hwmct@3.0.0/dist/汇文明朝体/result.css',
        'https://gcore.jsdelivr.net/npm/@chinese-fonts/hwmct@3.0.0/dist/汇文明朝体/result.css',
      ],
    },
  ];

  // =========================================================================
  // 通用工具函数
  // =========================================================================
  function propOwned(target, prop) {
    return target != null && typeof Object.hasOwn === 'function'
      ? Object.hasOwn(target, prop)
      : Boolean(target && Object.prototype.hasOwnProperty.call(target, prop));
  }

  function isMobileTouchDevice() {
    try {
      const coarse = hostWin.matchMedia?.('(pointer: coarse)')?.matches;
      const narrow = (hostWin.innerWidth || 0) <= 768;
      return Boolean(coarse || narrow);
    } catch {
      return false;
    }
  }

  function getStContext() {
    try {
      return hostWin?.SillyTavern?.getContext?.() || window?.SillyTavern?.getContext?.() || null;
    } catch {
      return null;
    }
  }

  function getStorage() {
    try {
      if (hostWin.localStorage) return hostWin.localStorage;
    } catch { /* fallback */ }
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }

  const HTML_ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function encodeHtml(raw) {
    const str = String(raw ?? '');
    return /[&<>"']/.test(str) ? str.replace(/[&<>"']/g, ch => HTML_ESC_MAP[ch]) : str;
  }

  function escapeRegexPattern(raw) {
    return String(raw ?? '').replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
  }

  function squishSpaces(raw) {
    return String(raw ?? '').replace(/\s+/g, ' ').trim();
  }

  function createInterludeId() {
    try {
      if (typeof crypto?.randomUUID === 'function') return `jzj-${crypto.randomUUID()}`;
    } catch { /* fallback */ }
    const stamp = Date.now().toString(36);
    const r1 = Math.random().toString(36).slice(2, 10);
    const r2 = Math.random().toString(36).slice(2, 10);
    return `jzj-${stamp}-${r1}${r2}`;
  }

  function coerceTs(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  }

  function normalizeTagArray(val) {
    if (!Array.isArray(val)) return [];
    return Array.from(
      new Set(
        val
          .map(x => String(x ?? '').trim())
          .filter(Boolean)
          .slice(0, 24),
      ),
    );
  }

  function parseTagString(raw) {
    return Array.from(
      new Set(
        String(raw || '')
          .split(/[,，、\s]+/)
          .map(s => s.trim().replace(/^#+/, ''))
          .filter(Boolean),
      ),
    );
  }

  function parseMaskTerms(raw) {
    return Array.from(
      new Set(
        String(raw || '')
          .split(/[,，、\s]+/)
          .map(s => s.trim())
          .filter(Boolean),
      ),
    )
      .slice(0, 20)
      .sort((a, b) => b.length - a.length);
  }

  // 单图模式读取（平滑兼容 v1.1.0 的 customImages 数组首图）
  function getClipCustomPhoto(clip) {
    if (!clip) return '';
    if (typeof clip.customImage === 'string' && clip.customImage.trim()) {
      return clip.customImage.trim();
    }
    if (Array.isArray(clip.customImages) && clip.customImages.length) {
      const first = clip.customImages.find(x => typeof x === 'string' && x.trim());
      if (first) return first.trim();
    }
    return '';
  }

  // 单图排版模式：默认「融底」(header)，可切「画幅」(wide)
  function resolvePhotoLayout(hasPhoto, rawLayout) {
    if (!hasPhoto) return 'header';
    return rawLayout === 'wide' ? 'wide' : 'header';
  }

  function toFiniteNum(val) {
    if (val === null || val === undefined || val === '') return NaN;
    const n = Number(val);
    return Number.isFinite(n) ? n : NaN;
  }

  function clampPosY(val, fallback = 25) {
    const n = toFiniteNum(val);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback;
  }

  function clampPhotoOpacity(val, fallback = 88) {
    if (val === null || val === undefined || val === '') return fallback;
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    if (n > 0 && n <= 1) return Math.max(20, Math.min(100, Math.round(n * 100)));
    return Math.max(20, Math.min(100, Math.round(n)));
  }

  function syncRangeFill(el) {
    if (!el) return;
    const lo = Number.isFinite(parseFloat(el.min)) ? parseFloat(el.min) : 0;
    const hi = Number.isFinite(parseFloat(el.max)) && parseFloat(el.max) > lo ? parseFloat(el.max) : 100;
    const cur = Number.isFinite(parseFloat(el.value)) ? Math.max(lo, Math.min(hi, parseFloat(el.value))) : lo;
    const pct = Math.round(((cur - lo) / (hi - lo)) * 1000) / 10;
    el.style.setProperty('--jzj-range-pct', `${pct}%`);
  }

  // =========================================================================
  // 本地配置 + 酒馆 extensionSettings + IndexedDB 三端防丢同步
  // =========================================================================
  function defaultPrefs() {
    return {
      skin: 'auto',
      lastTab: 'search',
      readingFontSize: 15,
      readingFont: 'inherit',
      readingAlignLeft: false,
      searchOrder: 'desc',
      clipOrder: 'time_desc',
      hideBeautify: false,
      exportTheme: 'rosemilk',
      exportFontSize: 15,
      exportFont: 'inherit',
      exportFramed: true,
      exportAlignLeft: false,
      exportShowHeader: true,
      exportShowNote: true,
      exportShowTags: true,
      exportShowProgress: true,
      exportShowQuoteColor: false,
      exportMaskMode: 'none',
      bannerUrl: '',
      bannerOpacity: 0.72,
      bannerReach: 36,
      bannerPosY: 25,
    };
  }

  function sanitizePrefs(p) {
    const d = defaultPrefs();
    let skinKey = p?.skin;
    if (skinKey === 'light') skinKey = 'white';
    else if (skinKey === 'warm' || skinKey === 'green') skinKey = 'paper';
    else if (skinKey === 'purple') skinKey = 'rosemilk';

    let expKey = p?.exportTheme;
    if (expKey === 'night') expKey = 'dark';
    else if (expKey === 'follow') expKey = 'auto';

    const rFs = toFiniteNum(p?.readingFontSize);
    const eFs = toFiniteNum(p?.exportFontSize);
    const bOp = toFiniteNum(p?.bannerOpacity);
    const bRc = toFiniteNum(p?.bannerReach);
    return {
      skin: SKINS.some(s => s.key === skinKey) ? skinKey : d.skin,
      lastTab: (p?.lastTab === 'clips' || p?.lastTab === 'collections') ? p.lastTab : 'search',
      readingFontSize: Number.isFinite(rFs) ? Math.max(13, Math.min(20, Math.round(rFs))) : d.readingFontSize,
      readingFont: typeof p?.readingFont === 'string' && p.readingFont.trim() ? p.readingFont.trim() : 'inherit',
      readingAlignLeft: Boolean(p?.readingAlignLeft),
      searchOrder: p?.searchOrder === 'asc' ? 'asc' : 'desc',
      clipOrder: p?.clipOrder === 'floor_asc' ? 'floor_asc' : 'time_desc',
      hideBeautify: Boolean(p?.hideBeautify),
      exportTheme: EXPORT_THEMES.some(t => t.key === expKey) ? expKey : d.exportTheme,
      exportFontSize: Number.isFinite(eFs) ? Math.max(12, Math.min(20, Math.round(eFs))) : d.exportFontSize,
      exportFont: typeof p?.exportFont === 'string' && p.exportFont.trim() ? p.exportFont.trim() : 'inherit',
      exportFramed: p?.exportFramed !== false,
      exportAlignLeft: Boolean(p?.exportAlignLeft),
      exportShowHeader: p?.exportShowHeader !== false,
      exportShowNote: p?.exportShowNote !== false,
      exportShowTags: p?.exportShowTags !== false,
      exportShowProgress: p?.exportShowProgress !== false,
      exportShowQuoteColor: Boolean(p?.exportShowQuoteColor),
      exportMaskMode: EXPORT_MASK_MODES.some(m => m.key === p?.exportMaskMode) ? p.exportMaskMode : 'none',
      bannerUrl: typeof p?.bannerUrl === 'string' ? p.bannerUrl.trim().slice(0, 2048) : '',
      bannerOpacity: Number.isFinite(bOp) ? Math.max(0.2, Math.min(1, bOp)) : d.bannerOpacity,
      bannerReach: Number.isFinite(bRc) ? Math.max(20, Math.min(65, Math.round(bRc))) : d.bannerReach,
      bannerPosY: clampPosY(p?.bannerPosY, d.bannerPosY),
    };
  }

  function loadJsonLS(key, fallback) {
    try {
      const raw = getStorage()?.getItem(key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      logger.warn?.(`[JianZouJi] loadJsonLS(${key}) failed:`, err);
      return fallback;
    }
  }

  function safeWriteLS(key, valueObj, explicitTs = 0) {
    try {
      const st = getStorage();
      if (!st) return;
      st.setItem(key, JSON.stringify(valueObj));
      st.setItem(LS_KEY.metaTs, String(explicitTs > 0 ? explicitTs : Date.now()));
    } catch (err) {
      logger.warn?.(`[JianZouJi] safeWriteLS(${key}) failed:`, err);
      if (err?.name === 'QuotaExceededError' && !quotaWarned) {
        quotaWarned = true;
        notifier?.warning?.('浏览器本地存储空间已满，已自动切换至酒馆后台与数据库双备份');
      }
    }
  }

  let uiPrefs = sanitizePrefs(loadJsonLS(LS_KEY.prefs, null));
  let cardCastMap = (() => {
    const raw = loadJsonLS(LS_KEY.casts, {});
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    Object.entries(raw).forEach(([k, v]) => {
      if (typeof k === 'string' && k && Array.isArray(v)) out[k] = normalizeTagArray(v);
    });
    return out;
  })();
  let generalTags = (() => {
    const raw = loadJsonLS(LS_KEY.tags, null);
    if (raw === null) return [...DEFAULT_TAGS];
    return Array.isArray(raw) ? normalizeTagArray(raw) : [...DEFAULT_TAGS];
  })();
  let searchHistory = (() => {
    const raw = loadJsonLS(LS_KEY.history, []);
    return Array.isArray(raw) ? raw.map(x => String(x || '').trim()).filter(Boolean).slice(0, 6) : [];
  })();
  let branchAliasMap = (() => {
    const raw = loadJsonLS(LS_KEY.branches, {});
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    Object.entries(raw).forEach(([k, v]) => {
      const ck = String(k || '').trim();
      const cv = String(v || '').trim();
      if (ck && cv) out[ck] = cv.slice(0, 40);
    });
    return out;
  })();
  let maskTermsMap = (() => {
    const raw = loadJsonLS(LS_KEY.masks, {});
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    Object.entries(raw).forEach(([k, v]) => {
      if (typeof k === 'string' && k && Array.isArray(v)) {
        out[k] = Array.from(new Set(v.map(x => String(x || '').trim()).filter(Boolean))).slice(0, 20);
      }
    });
    return out;
  })();

  function normalizeExcludeTagToken(raw) {
    const clean = String(raw ?? '')
      .trim()
      .replace(/^[<\/#]+|[>\/]+$/g, '')
      .trim();
    if (!clean || clean.length > 36) return '';
    if (!/^[A-Za-z0-9_\-.:\u4e00-\u9fa5]+$/.test(clean)) return '';
    if (RESERVED_HTML_TAGS.has(clean.toLowerCase())) return '';
    return clean;
  }

  function normalizeExcludeKeywordToken(raw) {
    const clean = squishSpaces(String(raw ?? '')).slice(0, 36);
    if (!clean || clean.length < 2) return '';
    return clean;
  }

  function defaultExcludeRules() {
    return {
      extractContent: true,
      stripDetails: true,
      applyToStyled: false,
      tags: [...DEFAULT_EXCLUDE_TAGS],
      keywords: [...DEFAULT_EXCLUDE_KEYWORDS],
    };
  }

  function sanitizeExcludeRules(raw) {
    const d = defaultExcludeRules();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
    const tags = Array.isArray(raw.tags)
      ? Array.from(new Set(raw.tags.map(normalizeExcludeTagToken).filter(Boolean))).slice(0, 48)
      : d.tags;
    const keywords = Array.isArray(raw.keywords)
      ? Array.from(new Set(raw.keywords.map(normalizeExcludeKeywordToken).filter(Boolean))).slice(0, 36)
      : d.keywords;
    return {
      extractContent: raw.extractContent !== false,
      stripDetails: raw.stripDetails !== false,
      applyToStyled: Boolean(raw.applyToStyled),
      tags,
      keywords,
    };
  }

  let excludeRules = sanitizeExcludeRules(loadJsonLS(LS_KEY.excludes, null));

  function buildConfigSnapshot() {
    return {
      version: VERSION,
      updatedAt: Date.now(),
      uiPrefs,
      cardCastMap,
      generalTags,
      searchHistory,
      branchAliasMap,
      maskTermsMap,
      excludeRules,
    };
  }

  function flushConfigBackupNow() {
    if (destroyed || isRestoringConfig) return;
    const snap = buildConfigSnapshot();
    try {
      const ctx = getStContext();
      if (ctx && ctx.extensionSettings) {
        ctx.extensionSettings[EXT_SETTINGS_KEY] = JSON.parse(JSON.stringify(snap));
        state.lastSelfBackupTs = snap.updatedAt;
        state.selfSettingsSaveUntil = Date.now() + 4200;
        ctx.saveSettingsDebounced?.();
      }
    } catch (err) {
      logger.warn?.('[JianZouJi] extensionSettings backup failed:', err);
    }
    if (db) {
      saveMetaDB('config_backup', snap).catch(err => logger.warn?.('[JianZouJi] IDB config backup failed:', err));
    }
  }

  function flushPendingConfigSync() {
    if (state.skinPrefsSaveTimer) {
      clearTimeout(state.skinPrefsSaveTimer);
      state.skinPrefsSaveTimer = 0;
      safeWriteLS(LS_KEY.prefs, uiPrefs);
      scheduleConfigSync();
    }
    if (!configSyncTimer) return;
    clearTimeout(configSyncTimer);
    configSyncTimer = 0;
    flushConfigBackupNow();
  }

  function scheduleConfigSync() {
    if (destroyed || isRestoringConfig) return;
    if (configSyncTimer) clearTimeout(configSyncTimer);
    configSyncTimer = setTimeout(() => {
      configSyncTimer = 0;
      if (isBootActive()) flushConfigBackupNow();
    }, 280);
  }

  function savePrefs() { safeWriteLS(LS_KEY.prefs, uiPrefs); scheduleConfigSync(); }
  function saveCasts() { safeWriteLS(LS_KEY.casts, cardCastMap); scheduleConfigSync(); }
  function saveTags() { safeWriteLS(LS_KEY.tags, generalTags); scheduleConfigSync(); }
  function saveHistory() { safeWriteLS(LS_KEY.history, searchHistory); scheduleConfigSync(); }
  function saveBranches() { safeWriteLS(LS_KEY.branches, branchAliasMap); scheduleConfigSync(); }
  function saveMasks() { safeWriteLS(LS_KEY.masks, maskTermsMap); scheduleConfigSync(); }
  function saveExcludes() { safeWriteLS(LS_KEY.excludes, excludeRules); scheduleConfigSync(); }

  async function reconcileConfigBackup() {
    const st = getStorage();
    let extBak = null;
    let idbBak = null;

    try {
      const ctx = getStContext();
      if (ctx?.extensionSettings?.[EXT_SETTINGS_KEY] && typeof ctx.extensionSettings[EXT_SETTINGS_KEY] === 'object') {
        extBak = ctx.extensionSettings[EXT_SETTINGS_KEY];
      }
    } catch (err) {
      logger.warn?.('[JianZouJi] read extensionSettings failed:', err);
    }

    if (db) {
      try {
        const res = await getMetaDB('config_backup');
        if (res && typeof res === 'object') idbBak = res;
      } catch (err) {
        logger.warn?.('[JianZouJi] read IDB config_backup failed:', err);
      }
    }

    const extTs = coerceTs(extBak?.updatedAt, 0);
    const idbTs = coerceTs(idbBak?.updatedAt, 0);
    const backup = extTs >= idbTs ? (extBak || idbBak) : (idbBak || extBak);
    if (!backup || typeof backup !== 'object') return;

    const localTs = coerceTs(st?.getItem(LS_KEY.metaTs), 0);
    const backupTs = coerceTs(backup.updatedAt, 0);
    const backupIsNewer = backupTs > localTs;

    const syncTs = Math.max(localTs, backupTs, Date.now());
    isRestoringConfig = true;
    try {
      if (backup.uiPrefs && (st?.getItem(LS_KEY.prefs) === null || backupIsNewer)) {
        uiPrefs = sanitizePrefs(backup.uiPrefs);
        safeWriteLS(LS_KEY.prefs, uiPrefs, syncTs);
      }
      if (backup.cardCastMap && typeof backup.cardCastMap === 'object' && !Array.isArray(backup.cardCastMap) && (st?.getItem(LS_KEY.casts) === null || backupIsNewer)) {
        const nextCasts = {};
        Object.entries(backup.cardCastMap).forEach(([k, arr]) => {
          if (typeof k === 'string' && k && Array.isArray(arr)) nextCasts[k] = normalizeTagArray(arr);
        });
        cardCastMap = nextCasts;
        safeWriteLS(LS_KEY.casts, cardCastMap, syncTs);
      }
      if (Array.isArray(backup.generalTags) && (st?.getItem(LS_KEY.tags) === null || backupIsNewer)) {
        generalTags = normalizeTagArray(backup.generalTags);
        safeWriteLS(LS_KEY.tags, generalTags, syncTs);
      }
      if (Array.isArray(backup.searchHistory) && (st?.getItem(LS_KEY.history) === null || backupIsNewer)) {
        searchHistory = backup.searchHistory.map(x => String(x || '').trim()).filter(Boolean).slice(0, 6);
        safeWriteLS(LS_KEY.history, searchHistory, syncTs);
      }
      if (backup.branchAliasMap && typeof backup.branchAliasMap === 'object' && !Array.isArray(backup.branchAliasMap) && (st?.getItem(LS_KEY.branches) === null || backupIsNewer)) {
        const nextBranches = {};
        Object.entries(backup.branchAliasMap).forEach(([k, v]) => {
          const ck = String(k || '').trim();
          const cv = String(v || '').trim().slice(0, 40);
          if (ck && cv) nextBranches[ck] = cv;
        });
        branchAliasMap = nextBranches;
        safeWriteLS(LS_KEY.branches, branchAliasMap, syncTs);
      }
      if (backup.maskTermsMap && typeof backup.maskTermsMap === 'object' && !Array.isArray(backup.maskTermsMap) && (st?.getItem(LS_KEY.masks) === null || backupIsNewer)) {
        const nextMasks = {};
        Object.entries(backup.maskTermsMap).forEach(([k, arr]) => {
          if (typeof k === 'string' && k && Array.isArray(arr)) {
            nextMasks[k] = Array.from(new Set(arr.map(x => String(x || '').trim()).filter(Boolean))).slice(0, 20);
          }
        });
        maskTermsMap = nextMasks;
        safeWriteLS(LS_KEY.masks, maskTermsMap, syncTs);
      }
      if (backup.excludeRules && typeof backup.excludeRules === 'object' && !Array.isArray(backup.excludeRules) && (st?.getItem(LS_KEY.excludes) === null || backupIsNewer)) {
        excludeRules = sanitizeExcludeRules(backup.excludeRules);
        safeWriteLS(LS_KEY.excludes, excludeRules, syncTs);
      }
    } finally {
      isRestoringConfig = false;
    }
  }

  // =========================================================================
  // 辅助数据操作（人物 / 标签 / 分支 / 打码 / 导出字体）
  // =========================================================================
  function normalizeChatId(raw) {
    const s = String(raw ?? '').trim();
    if (!s || s === 'unknown') return '';
    return s.replace(/\.jsonl$/i, '').trim();
  }

  function resolveCardKey(avatar, charName) {
    const av = String(avatar ?? '').trim();
    if (av && av !== 'unknown') return `av:${av}`;
    const nm = String(charName ?? '').trim();
    if (nm && nm !== '未知') return `nm:${nm}`;
    return 'default';
  }

  function buildLiveCharacterLookup() {
    const byAvatar = new Map();
    const byChat = new Map();
    const list = [];
    const ctx = getStContext();
    const chars = ctx?.characters;
    const activeSlot = ctx?.characterId;
    const isGroup = Boolean(ctx?.groupId);
    const activeChatNorm = !isGroup ? normalizeChatId(readActiveChatId()) : '';
    const pushChar = (item, slotVal) => {
      if (!item || typeof item !== 'object') return;
      const avatar = String(item.avatar ?? '').trim();
      if (!avatar || avatar === 'unknown') return;
      const name = String(item.name ?? '').trim() || avatar.replace(/\.[^.]+$/, '');
      const chatNorm = normalizeChatId(item.chat);
      const isActive = !isGroup && activeSlot !== undefined && activeSlot !== null && String(slotVal) === String(activeSlot);
      const entry = { slot: slotVal, avatar, name, chatNorm, isActive };
      byAvatar.set(avatar, entry);
      if (chatNorm && !byChat.has(chatNorm)) byChat.set(chatNorm, entry);
      if (isActive && activeChatNorm) byChat.set(activeChatNorm, entry);
      list.push(entry);
    };
    if (Array.isArray(chars)) {
      chars.forEach((item, idx) => pushChar(item, idx));
    } else if (chars && typeof chars === 'object') {
      Object.entries(chars).forEach(([k, item]) => {
        const num = Number(k);
        pushChar(item, Number.isInteger(num) ? num : k);
      });
    }
    list.sort((a, b) => (b.isActive ? 1 : 0) - (a.isActive ? 1 : 0) || a.name.localeCompare(b.name, 'zh-Hans-CN'));
    return { byAvatar, byChat, list, hasHostChars: list.length > 0 };
  }

  function resolveLiveClipCharInfo(clip, lookup = null) {
    const lk = lookup || buildLiveCharacterLookup();
    const rawAv = String(clip?.characterAvatar ?? '').trim();
    const rawNm = String(clip?.charName ?? '未知').trim() || '未知';
    const chatNorm = normalizeChatId(clip?.chatId);
    const byAv = rawAv && rawAv !== 'unknown' ? lk.byAvatar.get(rawAv) : null;
    const byCh = !byAv && chatNorm ? lk.byChat.get(chatNorm) : null;
    const live = byAv || byCh || null;
    if (live) {
      return {
        name: live.name,
        avatar: live.avatar,
        cardKey: resolveCardKey(live.avatar, live.name),
        slot: live.slot,
        isLinked: true,
      };
    }
    return {
      name: rawNm,
      avatar: rawAv && rawAv !== 'unknown' ? rawAv : '',
      cardKey: resolveCardKey(rawAv, rawNm),
      slot: null,
      isLinked: !lk.hasHostChars,
    };
  }

  function migrateCardScopedMetadata(oldCardKey, newCardKey, removeOld = true) {
    if (!oldCardKey || !newCardKey || oldCardKey === newCardKey) return;
    if (Array.isArray(cardCastMap[oldCardKey]) && cardCastMap[oldCardKey].length) {
      cardCastMap[newCardKey] = Array.from(new Set([...(cardCastMap[newCardKey] || []), ...cardCastMap[oldCardKey]])).slice(0, 24);
      if (removeOld) delete cardCastMap[oldCardKey];
      saveCasts();
    } else if (removeOld && propOwned(cardCastMap, oldCardKey)) {
      delete cardCastMap[oldCardKey];
      saveCasts();
    }
    if (Array.isArray(maskTermsMap[oldCardKey]) && maskTermsMap[oldCardKey].length) {
      maskTermsMap[newCardKey] = Array.from(new Set([...(maskTermsMap[newCardKey] || []), ...maskTermsMap[oldCardKey]])).slice(0, 20);
      if (removeOld) delete maskTermsMap[oldCardKey];
      saveMasks();
    } else if (removeOld && propOwned(maskTermsMap, oldCardKey)) {
      delete maskTermsMap[oldCardKey];
      saveMasks();
    }
  }

  function getCardKeyForCurrentChat() {
    const ctx = getStContext();
    const ch = !ctx?.groupId ? ctx?.characters?.[ctx?.characterId] : null;
    const groupObj = ctx?.groupId && Array.isArray(ctx?.groups) ? ctx.groups.find(g => g?.id === ctx.groupId) : null;
    return resolveCardKey(ch?.avatar, ch?.name || groupObj?.name || ctx?.name2);
  }

  function getCardCastList(cardKey, clipsForCard = []) {
    const stored = Array.isArray(cardCastMap[cardKey]) ? cardCastMap[cardKey] : [];
    const merged = new Set(stored);
    (clipsForCard || []).forEach(c => {
      normalizeTagArray(c?.castTags).forEach(t => merged.add(t));
    });
    return Array.from(merged);
  }

  function addCardCastNames(cardKey, names) {
    if (!cardKey) return [];
    const list = Array.isArray(cardCastMap[cardKey]) ? [...cardCastMap[cardKey]] : [];
    let changed = false;
    names.forEach(n => {
      const clean = String(n || '').trim();
      if (clean && !list.includes(clean)) {
        list.push(clean);
        changed = true;
      }
    });
    if (changed) {
      cardCastMap[cardKey] = list;
      saveCasts();
    }
    return list;
  }

  function removeCardCastName(cardKey, name) {
    if (!cardKey || !Array.isArray(cardCastMap[cardKey])) return;
    cardCastMap[cardKey] = cardCastMap[cardKey].filter(x => x !== name);
    saveCasts();
  }

  function addGeneralTagNames(names) {
    let changed = false;
    names.forEach(n => {
      const clean = String(n || '').trim();
      if (clean && !generalTags.includes(clean)) {
        generalTags.push(clean);
        changed = true;
      }
    });
    if (changed) saveTags();
    return [...generalTags];
  }

  function removeGeneralTagName(name) {
    generalTags = generalTags.filter(x => x !== name);
    saveTags();
  }

  function getAllGeneralTags(extraClips = []) {
    const merged = new Set(generalTags);
    const pool = [
      ...(Array.isArray(state.allClipsCache) ? state.allClipsCache : []),
      ...(Array.isArray(state.clips) ? state.clips : []),
      ...(Array.isArray(extraClips) ? extraClips : []),
    ];
    pool.forEach(c => {
      if (!c || c.deletedAt) return;
      normalizeTagArray(c.tags).forEach(t => merged.add(t));
    });
    return Array.from(merged);
  }

  function pushSearchHistory(term) {
    const clean = String(term || '').trim();
    if (!clean) return;
    searchHistory = [clean, ...searchHistory.filter(x => x !== clean)].slice(0, 6);
    saveHistory();
  }

  function clearSearchHistory() {
    searchHistory = [];
    saveHistory();
  }

  function formatDefaultBranchLabel(chatId, idx = 1) {
    const raw = String(chatId || '').trim();
    if (!raw || raw === 'unknown') return `未命名分支 ${idx}`;
    const cleaned = raw.replace(/\.jsonl$/i, '').trim();
    const m = cleaned.match(/(\d{4}-\d{2}-\d{2})(?:\s*@?(\d{2}h\d{2}m|\d{2}[:.]\d{2}))?/);
    if (m) {
      const sd = m[1].slice(5);
      const st = m[2] ? ` ${m[2].replace('h', ':').replace('m', '')}` : '';
      return `分支 ${sd}${st}`;
    }
    return cleaned.length > 16 ? `${cleaned.slice(0, 15)}…` : cleaned;
  }

  function getBranchDisplayName(chatId, idx = 1) {
    const key = String(chatId || '').trim();
    if (key && branchAliasMap[key]) return branchAliasMap[key];
    return formatDefaultBranchLabel(key, idx);
  }

  function setBranchDisplayName(chatId, alias) {
    const key = String(chatId || '').trim();
    if (!key) return;
    const clean = String(alias || '').trim().slice(0, 40);
    if (clean) branchAliasMap[key] = clean;
    else delete branchAliasMap[key];
    saveBranches();
  }

  function getDefaultMaskTerms(clip, cardKey) {
    if (cardKey && propOwned(maskTermsMap, cardKey)) {
      return [...maskTermsMap[cardKey]];
    }
    const baseName = String(clip?.userName || getStContext()?.name1 || '').trim();
    return baseName ? [baseName] : [];
  }

  function setCardMaskTerms(cardKey, terms) {
    if (!cardKey) return;
    maskTermsMap[cardKey] = Array.from(new Set((terms || []).map(x => String(x || '').trim()).filter(Boolean))).slice(0, 20);
    saveMasks();
  }

  const IGNORED_HOST_FONT_RE = /^(?:Font\s*Awesome.*|FontAwesome.*|fa-.*|KaTeX.*|Material\s*(?:Icons|Symbols).*|codicon.*|Glyphicons.*|remixicon.*|iconfont.*|lucide.*|bootstrap-icons.*|Noto\s+Color\s+Emoji|JetBrains\s+Mono|Twemoji.*|Segoe\s+UI\s+Emoji|Apple\s+Color\s+Emoji)$/i;

  function collectBuiltinHostSheetFamilies() {
    const sys = new Set(
      BUILTIN_EXPORT_FONTS.map(f => String(f.rawFamily || '').trim().toLowerCase()).filter(Boolean),
    );
    sys.add('noto sans');
    try {
      if (doc.styleSheets) {
        for (const sheet of Array.from(doc.styleSheets)) {
          const href = String(sheet.href || '');
          if (!href) continue;
          const isHostCoreSheet = /\/(?:css|lib|webfonts)\b|fontawesome|katex/i.test(href);
          if (!isHostCoreSheet) continue;
          const scanSheet = (sh, depth = 0) => {
            if (!sh || depth > 2) return;
            let rules;
            try { rules = sh.cssRules; } catch { return; }
            if (!rules) return;
            for (const r of Array.from(rules)) {
              if (r.type === 5 && r.cssText) {
                const m = r.cssText.match(/font-family\s*:\s*['"]?([^;'"]+)['"]?/i);
                if (m && m[1]) sys.add(m[1].trim().toLowerCase());
              } else if (r.type === 3 && r.styleSheet) {
                scanSheet(r.styleSheet, depth + 1);
              }
            }
          };
          scanSheet(sheet, 0);
        }
      }
    } catch { /* ignore */ }
    return sys;
  }

  function getAvailableExportFonts() {
    const options = BUILTIN_EXPORT_FONTS.map(f => ({ ...f, source: 'builtin' }));
    const seenKeys = new Set(options.map(o => o.key));
    const seenFamLower = collectBuiltinHostSheetFamilies();

    const pushImported = (rawName, rawAlias = '') => {
      const clean = String(rawName || '').trim().replace(/^["']|["']$/g, '');
      if (!clean || IGNORED_HOST_FONT_RE.test(clean)) return;
      const lower = clean.toLowerCase();
      const key = `fm:${clean}`;
      if (seenKeys.has(key) || seenFamLower.has(lower)) return;
      seenKeys.add(key);
      seenFamLower.add(lower);
      const alias = String(rawAlias || '').trim();
      const safeFam = clean.replace(/"/g, '');
      options.push({
        key,
        rawFamily: safeFam,
        label: alias && alias !== clean ? `${alias}（已导入）` : `${clean}（已导入）`,
        stack: `"${safeFam}", "PingFang SC", "Microsoft YaHei", sans-serif`,
        source: 'font-manager',
      });
    };

    try {
      const st = getStorage();
      const rawFonts = st?.getItem('fontManagerImportedFonts');
      const rawMeta = st?.getItem('fontManagerFontMeta');
      const families = rawFonts ? JSON.parse(rawFonts) : [];
      const meta = rawMeta ? JSON.parse(rawMeta) : {};
      if (Array.isArray(families)) {
        families.forEach(fam => {
          const clean = String(fam || '').trim();
          pushImported(clean, meta?.[clean]?.alias);
        });
      }
    } catch (err) {
      logger.warn?.('[JianZouJi] read font manager localStorage failed:', err);
    }

    // 兼容酒馆 extensionSettings 中的字体管理器元数据（如 Ny-font-manager / Font Manager 别名映射）
    const extAliasMap = new Map();
    try {
      const extSet = hostWin.SillyTavern?.getContext?.()?.extensionSettings || hostWin.extension_settings;
      if (extSet && typeof extSet === 'object') {
        for (const [k, val] of Object.entries(extSet)) {
          if (!/font/i.test(k) || !val || typeof val !== 'object') continue;
          const lists = [val.fonts, val.customFonts, val.importedFonts, val.fontList, val.items];
          for (const arr of lists) {
            if (Array.isArray(arr)) {
              arr.forEach(item => {
                if (typeof item === 'string') {
                  pushImported(item);
                } else if (item && typeof item === 'object') {
                  const fam = String(item.fontFamily || item.family || item.cssName || item.id || item.name || '').trim();
                  const alias = String(item.displayName || item.alias || item.label || item.title || item.name || '').trim();
                  if (fam) {
                    if (alias) extAliasMap.set(fam.toLowerCase(), alias);
                    pushImported(fam, alias);
                  }
                }
              });
            } else if (arr && typeof arr === 'object') {
              Object.entries(arr).forEach(([fk, fv]) => {
                if (fv && typeof fv === 'object') {
                  const fam = String(fv.fontFamily || fv.family || fv.cssName || fk || '').trim();
                  const alias = String(fv.displayName || fv.alias || fv.label || fv.name || '').trim();
                  if (fam) {
                    if (alias) extAliasMap.set(fam.toLowerCase(), alias);
                    pushImported(fam, alias);
                  }
                }
              });
            }
          }
        }
      }
    } catch { /* ignore */ }

    // 兼容 Ny-font-manager 等通过 IndexedDB + FontFace API 或动态 <style> 注入 hostWin.document.fonts 的字体管理器
    try {
      if (doc.fonts && typeof doc.fonts.forEach === 'function') {
        doc.fonts.forEach(face => {
          const fam = String(face?.family || '').trim().replace(/^["']|["']$/g, '');
          if (fam) pushImported(fam, extAliasMap.get(fam.toLowerCase()) || '');
        });
      }
    } catch { /* ignore */ }

    return options;
  }

  function loadFontStylesheetUrl(key, url, timeoutMs = 2400) {
    return new Promise(resolve => {
      if (!url || !doc.head) { resolve(null); return; }
      const existing = doc.head.querySelector(`link[data-jzj-webfont="${key}"][href="${url}"]`);
      if (existing) { resolve(existing); return; }
      const link = doc.createElement('link');
      link.rel = 'stylesheet';
      link.href = url;
      link.setAttribute('data-jzj-webfont', key);
      let settled = false;
      const done = ok => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (!ok) link.remove();
        resolve(ok ? link : null);
      };
      const timer = setTimeout(() => done(false), timeoutMs);
      link.addEventListener('load', () => done(true), { once: true });
      link.addEventListener('error', () => done(false), { once: true });
      doc.head.appendChild(link);
    });
  }

  function hasRegisteredFontFamily(targetFam) {
    if (!targetFam || !doc.fonts || typeof doc.fonts.forEach !== 'function') return false;
    const needle = targetFam.trim().replace(/^["']|["']$/g, '').toLowerCase();
    let found = false;
    try {
      doc.fonts.forEach(face => {
        const fam = String(face?.family || '').trim().replace(/^["']|["']$/g, '').toLowerCase();
        if (fam === needle) found = true;
      });
    } catch { /* ignore */ }
    return found;
  }

  const webfontRaceInFlight = new Map();

  async function ensureWebfontStylesheetRace(chosenFont, targetFam) {
    const urls = Array.isArray(chosenFont?.cssUrls) ? chosenFont.cssUrls.filter(Boolean) : [];
    if (!urls.length || !doc.head) return;
    const verified = doc.head.querySelector(`link[data-jzj-webfont="${chosenFont.key}"][data-jzj-verified="1"]`);
    if (verified && hasRegisteredFontFamily(targetFam)) return;
    if (webfontRaceInFlight.has(chosenFont.key)) {
      await webfontRaceInFlight.get(chosenFont.key);
      return;
    }

    const job = new Promise(resolve => {
      let finished = false;
      let pending = urls.length;
      const staggerTimers = [];
      const createdLinks = [];

      const finish = winnerLink => {
        if (finished) return;
        finished = true;
        staggerTimers.forEach(t => clearTimeout(t));
        clearTimeout(hardTimer);
        if (winnerLink) {
          winnerLink.setAttribute('data-jzj-verified', '1');
          createdLinks.forEach(l => { if (l && l !== winnerLink) l.remove(); });
        }
        resolve();
      };

      const hardTimer = setTimeout(() => finish(null), 3200);

      urls.forEach((url, idx) => {
        const launch = async () => {
          if (finished) return;
          const link = await loadFontStylesheetUrl(chosenFont.key, url, 2400);
          if (link) createdLinks.push(link);
          if (finished) {
            if (link && link.getAttribute('data-jzj-verified') !== '1') link.remove();
            return;
          }
          if (link) {
            try {
              if (targetFam && doc.fonts?.load) {
                await Promise.race([
                  doc.fonts.load(`400 16px "${targetFam}"`, '月光间奏'),
                  new Promise(r => setTimeout(r, 1200)),
                ]);
              }
            } catch { /* ignore */ }
            if (!finished && (!targetFam || hasRegisteredFontFamily(targetFam))) {
              finish(link);
              return;
            }
          }
          pending--;
          if (pending <= 0) finish(link || null);
        };
        if (idx === 0) void launch();
        else staggerTimers.push(setTimeout(() => { void launch(); }, idx * 260));
      });
    });
    webfontRaceInFlight.set(chosenFont.key, job);
    try {
      await job;
    } finally {
      webfontRaceInFlight.delete(chosenFont.key);
    }
  }

  function doesUnicodeRangeHitCodePoints(rangeStr, codePoints) {
    const raw = String(rangeStr || '').trim();
    if (!raw || raw.toUpperCase() === 'U+0-10FFFF' || !codePoints || !codePoints.size) return true;
    const parts = raw.split(',');
    for (const tok of parts) {
      const m = tok.trim().match(/^U\+([0-9A-Fa-f?]{1,6})(?:-([0-9A-Fa-f]{1,6}))?$/i);
      if (!m) continue;
      const sCp = m[1].includes('?') ? parseInt(m[1].replace(/\?/g, '0'), 16) : parseInt(m[1], 16);
      const eCp = m[1].includes('?') ? parseInt(m[1].replace(/\?/g, 'F'), 16) : (m[2] ? parseInt(m[2], 16) : sCp);
      if (!Number.isFinite(sCp) || !Number.isFinite(eCp)) continue;
      for (const cp of codePoints) {
        if (cp >= sCp && cp <= eCp) return true;
      }
    }
    return false;
  }

  function isExportFontReadySync(chosenFont, sampleText = '') {
    if (!chosenFont || !chosenFont.stack) return true;
    const targetFam = (chosenFont.rawFamily || chosenFont.stack.split(',')[0].trim().replace(/^["']|["']$/g, '')).trim();
    if (!targetFam) return true;
    if (Array.isArray(chosenFont.cssUrls) && chosenFont.cssUrls.length) {
      const verified = doc.head?.querySelector(`link[data-jzj-webfont="${chosenFont.key}"][data-jzj-verified="1"]`);
      if (!verified && !hasRegisteredFontFamily(targetFam)) return false;
    }
    if (!doc.fonts) return true;
    const needle = targetFam.toLowerCase();
    const matched = [];
    if (typeof doc.fonts.forEach === 'function') {
      try {
        doc.fonts.forEach(face => {
          const fam = String(face?.family || '').trim().replace(/^["']|["']$/g, '').toLowerCase();
          if (fam === needle) matched.push(face);
        });
      } catch { /* ignore */ }
    }
    if (matched.length > 0) {
      const usedCps = new Set();
      const textSrc = sampleText ? String(sampleText) : '间奏集汉字月光Aa123';
      for (const ch of Array.from(textSrc)) {
        if (/\s/.test(ch)) continue;
        const cp = ch.codePointAt(0);
        if (cp) usedCps.add(cp);
      }
      const hasPending = matched.some(face => {
        const st = face?.status;
        if (st === 'loaded' || st === 'error') return false;
        return doesUnicodeRangeHitCodePoints(face?.unicodeRange, usedCps);
      });
      return !hasPending;
    }
    if (typeof doc.fonts.check === 'function') {
      try { return Boolean(doc.fonts.check(`400 16px "${targetFam}"`, '月光间奏')); }
      catch { return false; }
    }
    return true;
  }

  async function ensureExportFontLoaded(chosenFont, sampleText = '') {
    if (!chosenFont || !chosenFont.stack) return;
    try {
      const targetFam = (chosenFont.rawFamily || chosenFont.stack.split(',')[0].trim().replace(/^["']|["']$/g, '')).trim();
      if (!targetFam) return;
      if (Array.isArray(chosenFont.cssUrls) && chosenFont.cssUrls.length) {
        await ensureWebfontStylesheetRace(chosenFont, targetFam);
      }
      if (!doc.fonts) return;

      const needle = targetFam.toLowerCase();
      const matchedFaces = [];
      if (typeof doc.fonts.forEach === 'function') {
        try {
          doc.fonts.forEach(face => {
            const fam = String(face?.family || '').trim().replace(/^["']|["']$/g, '').toLowerCase();
            if (fam === needle) matchedFaces.push(face);
          });
        } catch { /* ignore */ }
      }

      if (matchedFaces.length > 0) {
        const usedCps = new Set();
        const textSrc = sampleText ? String(sampleText) : '间奏集汉字月光Aa123';
        for (const ch of Array.from(textSrc)) {
          if (/\s/.test(ch)) continue;
          const cp = ch.codePointAt(0);
          if (cp) usedCps.add(cp);
        }
        const pendingFaces = matchedFaces.filter(face => {
          const st = face?.status;
          if (st === 'loaded' || st === 'error') return false;
          return doesUnicodeRangeHitCodePoints(face?.unicodeRange, usedCps);
        });
        // 已导入本地字体或在存图预览中已加载完毕的分片：0ms 瞬时直通，绝不空等超时
        if (pendingFaces.length === 0) return;

        const perFaceTimeout = chosenFont.source === 'font-manager' ? 900 : 1800;
        await Promise.all(pendingFaces.map(face => {
          if (typeof face.load !== 'function') return Promise.resolve(null);
          return Promise.race([
            face.load().catch(() => null),
            new Promise(r => setTimeout(r, perFaceTimeout)),
          ]);
        }));
        return;
      }

      if (typeof doc.fonts.check === 'function') {
        try {
          if (doc.fonts.check(`400 16px "${targetFam}"`, '月光间奏')) return;
        } catch { /* ignore */ }
      }
      if (typeof doc.fonts.load === 'function') {
        const probe = sampleText
          ? Array.from(new Set(Array.from(String(sampleText)).filter(c => !/\s/.test(c)))).slice(0, 96).join('')
          : '间奏集汉字月光Aa123';
        await Promise.race([
          doc.fonts.load(`400 16px "${targetFam}"`, probe || '间奏集Aa123').catch(() => null),
          new Promise(r => setTimeout(r, 900)),
        ]);
      }
    } catch (err) {
      logger.warn?.('[JianZouJi] ensureExportFontLoaded warning:', err);
    }
  }

  // =========================================================================
  // 正文与摘要双源净化引擎（<content> 正文提取 + 自定义排除标签/特征词 + DOM 清洗）
  // =========================================================================
  const NOISE_SELECTORS = [
    'pre',
    'code',
    'style',
    'script',
    'iframe',
    'noscript',
    'template',
    'button',
    '.mes_reasoning_details',
    '.mes_reasoning',
    '.mes_reasoning_header',
    '.th-code-toggle',
    '.code-block-header',
    '.custom-code-block',
    '[class*="frontend-code"]',
    '[class*="code_toggle"]',
  ].join(',');

  function getEffectiveExcludeTags() {
    return Array.from(new Set([...(excludeRules?.tags || []), ...BUILTIN_SILENT_EXCLUDE_TAGS]));
  }

  // 在进入 HTML 解析或行级清洗前，先从原始文本提取 <content> 正文块并剥离注释与自定义排除标签
  function preStripRawMarkup(rawInput, { allowExtractContent = true, allowStripDetails = true } = {}) {
    let s = String(rawInput ?? '').replace(/\r\n|\r/g, '\n');
    if (!s.trim()) return '';
    // 1. 剥离 HTML 注释（如 <!-- SDC-start | ... -->）与三反引号代码块
    s = s.replace(/<!--[\s\S]*?-->/g, '');
    s = s.replace(/```[\s\S]*?```/g, '\n');

    // 2. 若开启 <content> 正文提取且原文含有 <content>...</content>（或 <正文> 等包裹块），直接提取块内正文
    if (allowExtractContent && excludeRules?.extractContent !== false) {
      for (const wTag of BODY_WRAPPER_TAGS) {
        const escW = escapeRegexPattern(wTag);
        const reWrap = new RegExp(`<${escW}(?=[\\s>])[^>]*>([\\s\\S]*?)<\\/${escW}\\s*>`, 'gi');
        const chunks = [];
        let m;
        while ((m = reWrap.exec(s)) !== null) {
          if (m[1] && m[1].trim()) chunks.push(m[1].trim());
        }
        if (chunks.length) {
          const joined = chunks.join('\n\n');
          if (joined.length >= 16) {
            s = joined;
            break;
          }
        }
      }
    }

    // 3. 剥离全部排除标签闭合块（支持英文、下划线及中文自定义标签如 <status>、<statusbar>、<小剧场>）
    for (const tag of getEffectiveExcludeTags()) {
      const cleanTag = normalizeExcludeTagToken(tag);
      if (!cleanTag) continue;
      const esc = escapeRegexPattern(cleanTag);
      const rePair = new RegExp(`<${esc}(?=[\\s>/])[^>]*>[\\s\\S]*?<\\/${esc}\\s*>`, 'gi');
      const reSelf = new RegExp(`<${esc}(?=[\\s>/])[^>]*\\/>`, 'gi');
      s = s.replace(rePair, '\n').replace(reSelf, '');
    }

    // 4. 若开启折叠抽屉过滤，直接剥离 <details>...</details>（覆盖分支选项与各类折叠小剧场）
    if (allowStripDetails && excludeRules?.stripDetails !== false) {
      s = s.replace(/<details\b[^>]*>[\s\S]*?<\/details>/gi, '\n');
    }
    return s;
  }

  // 精准识别角色卡状态栏与小组件方括号行（如 [Nodes]、[Node1|...]、[Meta]、[Date|...]、[Hero]、[Location]、[Epigraph]、[Quote|...]）
  function isBracketMetaLine(line) {
    const t = String(line || '').trim();
    if (!t) return false;
    if (t.startsWith('[') && t.endsWith(']')) {
      const inner = t.slice(1, -1).trim();
      if (!inner) return true;
      if (/^[A-Za-z0-9_\-\u4e00-\u9fa5]{1,24}\s*[|｜]/.test(inner)) return true;
      if (/^\/?[A-Za-z][A-Za-z0-9_\-\s]{0,28}$/.test(inner)) return true;
      if (/^[A-Za-z\u4e00-\u9fa5]{1,10}\s*[:：]\s*.+$/.test(inner) && inner.length <= 64) return true;
    }
    if (/^(?:\[[A-Za-z0-9_\-\u4e00-\u9fa5]+\s*(?:[|｜:：][^\]]*)?\]\s*){2,}$/.test(t)) return true;
    return false;
  }

  function lineHitsExcludeKeyword(trimmedLine) {
    const kws = excludeRules?.keywords;
    if (!Array.isArray(kws) || !kws.length || !trimmedLine) return false;
    // 仅过滤短状态/标题行（<= 140 字），避免误伤长段正文中偶然提及的同名普通词汇
    if (trimmedLine.length > 140) return false;
    const lower = trimmedLine.toLowerCase();
    return kws.some(k => k && lower.includes(k.toLowerCase()));
  }

  function stripStatusBlocksFromText(rawText) {
    let s = preStripRawMarkup(rawText);
    if (!s.trim()) return '';
    const keptLines = [];
    for (const rawLine of s.split('\n')) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        keptLines.push('');
        continue;
      }
      if (trimmed === '显示前端代码块' || trimmed === '隐藏前端代码块') continue;
      if (isBracketMetaLine(trimmed)) continue;
      if (lineHitsExcludeKeyword(trimmed)) continue;
      if (/^(?:serial\s*[:：]|No\.?\s*\d+\b|nsfw\s*[:：]|备忘\s*[:：]|(?:状态|摘要|总结|记录|进度|地点|时间|好感度|关系阶段)\s*[:：]\s*\S)/i.test(trimmed) && trimmed.length <= 120) continue;
      if (/^(?:[^“”"「」『』]{1,28}[|｜]){2,}[^“”"「」『』]{1,36}$/.test(trimmed) && /(?:nsfw|好感|地点|时间|进度|关系|状态|备忘|日期|天气|场景|情绪|数值)/i.test(trimmed)) continue;
      keptLines.push(trimmed);
    }
    return keptLines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function stripInlineMarkdownMarkers(text) {
    return String(text ?? '')
      .replace(/\*\*([^*\n]+?)\*\*/g, '$1')
      .replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1$2');
  }

  function formatInlineEmphasisSafe(rawSeg) {
    let safe = encodeHtml(rawSeg);
    safe = safe.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
    safe = safe.replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>');
    return safe;
  }

  function detectInlineQuoteColor(domHtml) {
    const s = String(domHtml || '');
    if (!s || /<q[\s>]/i.test(s) || !/(?:color\s*:|<font\b)/i.test(s)) return '';
    try {
      const box = doc.createElement('div');
      box.innerHTML = s;
      const nodes = box.querySelectorAll('span[style*="color"], em[style*="color"], font[color]');
      for (const el of nodes) {
        const txt = String(el.textContent || '').trim();
        if (txt.length < 3 || txt.length > 360) continue;
        const isQuoted = (txt.startsWith('\u201c') && txt.endsWith('\u201d')) || (txt.startsWith('"') && txt.endsWith('"'));
        if (!isQuoted) continue;
        const rawCol = String(el.style?.color || el.getAttribute('color') || '').replace(/\s*!important\s*$/i, '').trim();
        if (!rawCol) continue;
        const rgb = parseRgb(rawCol);
        if (rgb) {
          const chroma = (Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2])) / 255;
          if (chroma >= 0.08) return rawCol;
        }
      }
    } catch { /* ignore */ }
    return '';
  }

  function formatCleanParagraphInnerHtml(line, { wrapCornerQuotes = false, inlineQuoteColor = '' } = {}) {
    const src = String(line ?? '').replace(/\x00/g, '');
    if (!src) return '';
    const quoteRe = wrapCornerQuotes
      ? /(\u201c[^\u201c\u201d\n]+\u201d|"[^"\n]+"|\u300c[^\u300c\u300d\n]+\u300d|\u300e[^\u300e\u300f\n]+\u300f)/g
      : /(\u201c[^\u201c\u201d\n]+\u201d|"[^"\n]+")/g;
    let qAttr = '';
    if (inlineQuoteColor) {
      const cRgb = parseRgb(inlineQuoteColor);
      if (cRgb) {
        const pal = resolveSkinPalette(uiPrefs.skin);
        const hHex = computeHarmonizedQuoteHex(cRgb, pal.textRgb || [36, 38, 46], pal.bgRgb || [252, 250, 252], Boolean(pal.isDark));
        qAttr = ` style="--jzj-q-custom:${hHex}"`;
      }
    }
    const slots = [];
    const tokenized = src.replace(quoteRe, match => {
      const idx = slots.length;
      slots.push(`<q${qAttr}>${formatInlineEmphasisSafe(match)}</q>`);
      return `\x00Q${idx}\x00`;
    });
    const formatted = formatInlineEmphasisSafe(tokenized);
    return slots.length
      ? formatted.replace(/\x00Q(\d+)\x00/g, (_, n) => slots[Number(n)] ?? '')
      : formatted;
  }

  function isPollutedPreview(str) {
    const s = String(str || '').trim();
    if (!s) return true;
    if (/^(?:显示前端代码块|隐藏前端代码块|<!DOCTYPE\s+html|<html\b|&lt;!DOCTYPE|&lt;html\b|<!--[\s\S]*?-->)/i.test(s)) return true;
    const firstLine = s.split(/\r?\n/)[0]?.trim() || '';
    if (isBracketMetaLine(firstLine)) return true;
    if (lineHitsExcludeKeyword(firstLine.slice(0, 120))) return true;
    return false;
  }

  function removeExcludedDomWidgets(rootEl, { stripAllDetails = true } = {}) {
    if (!rootEl) return;
    if (stripAllDetails && excludeRules?.stripDetails !== false) {
      rootEl.querySelectorAll('details').forEach(det => det.remove());
    } else {
      rootEl.querySelectorAll('details').forEach(det => {
        const sum = det.querySelector('summary')?.textContent || '';
        if (/前端|代码|状态|栏|面板|属性|数值|节点|目录|总结|摘要|备忘|记录|日志|分支|剧场|听证|手机|thinking|思考|推理|profile|status|meta|node|panel|system|recap|summary|memo|record/i.test(sum)) {
          det.remove();
        }
      });
    }
    const tagSel = getEffectiveExcludeTags()
      .map(normalizeExcludeTagToken)
      .filter(t => t && /^[A-Za-z][A-Za-z0-9_\-]*$/.test(t))
      .join(',');
    if (tagSel) {
      try { rootEl.querySelectorAll(tagSel).forEach(el => el.remove()); } catch { /* ignore */ }
    }
    rootEl.querySelectorAll('[class*="status"], [class*="hud"], [class*="widget"], [class*="header-bar"], [class*="footer-bar"], [class*="meta-box"], [class*="summary"], [class*="recap"], [class*="memo"], [class*="record"], [class*="card-meta"]').forEach(el => {
      const txt = squishSpaces(el.textContent || '');
      const totalLen = squishSpaces(rootEl.textContent || '').length;
      if (txt.length < 700 && txt.length < totalLen * 0.75) el.remove();
    });
    const kws = Array.isArray(excludeRules?.keywords) ? excludeRules.keywords.filter(Boolean) : [];
    if (kws.length) {
      const lowerKws = kws.map(k => k.toLowerCase());
      const candidates = Array.from(rootEl.querySelectorAll('aside, header, footer, table, details, section, div'));
      // 自底向上移除最内层命中的独立小卡片，避免误删包含全文的父级根容器
      for (let i = candidates.length - 1; i >= 0; i--) {
        const el = candidates[i];
        if (!el.isConnected) continue;
        const txt = squishSpaces(el.textContent || '');
        if (!txt || txt.length > 680) continue;
        const lower = txt.toLowerCase();
        if (!lowerKws.some(k => lower.includes(k))) continue;
        const remainLen = squishSpaces(rootEl.textContent || '').length - txt.length;
        if (remainLen >= 24) el.remove();
      }
    }
  }

  function extractNarrativeParagraphs(rawHtmlOrText, { preserveInlineMarks = false } = {}) {
    const raw = String(rawHtmlOrText ?? '');
    if (!raw.trim()) return '';
    const preCleaned = preStripRawMarkup(raw);
    if (!preCleaned.trim()) return '';
    let textWithBreaks = '';
    const looksLikeHtml = /<[a-z!/][\s\S]*>/i.test(preCleaned);
    if (looksLikeHtml) {
      try {
        const box = doc.createElement('div');
        box.innerHTML = preCleaned;
        box.querySelectorAll(`${NOISE_SELECTORS}, svg, canvas, .custom-mermaid, [style*="position:fixed"], [style*="position: fixed"]`).forEach(el => el.remove());
        removeExcludedDomWidgets(box, { stripAllDetails: true });
        if (preserveInlineMarks) {
          box.querySelectorAll('strong, b').forEach(el => {
            const t = String(el.textContent || '').trim();
            if (t && !t.includes('\n') && !t.startsWith('**')) {
              el.insertBefore(doc.createTextNode('**'), el.firstChild);
              el.appendChild(doc.createTextNode('**'));
            }
          });
          box.querySelectorAll('em, i:not([class*="fa-"]):not([class*="icon"])').forEach(el => {
            const t = String(el.textContent || '').trim();
            if (t && !t.includes('\n') && !t.startsWith('*')) {
              el.insertBefore(doc.createTextNode('*'), el.firstChild);
              el.appendChild(doc.createTextNode('*'));
            }
          });
        }
        box.querySelectorAll('br, hr').forEach(br => br.replaceWith('\n'));
        box.querySelectorAll('p, div, blockquote, li, h1, h2, h3, h4, h5, h6, section, article, tr, [style*="display:block"], [style*="display: block"]').forEach(el => {
          el.insertBefore(doc.createTextNode('\n'), el.firstChild);
          el.appendChild(doc.createTextNode('\n'));
        });
        textWithBreaks = box.textContent || '';
      } catch {
        textWithBreaks = preCleaned
          .replace(/<style[\s\S]*?<\/style>/gi, '\n')
          .replace(/<script[\s\S]*?<\/script>/gi, '\n')
          .replace(/<pre[\s\S]*?<\/pre>/gi, '\n')
          .replace(/<iframe[\s\S]*?<\/iframe>/gi, '\n')
          .replace(/<(?:br|hr)\s*\/?>/gi, '\n')
          .replace(/<\/?(?:p|div|blockquote|li|h[1-6]|section|article|tr)\b[^>]*>/gi, '\n')
          .replace(/<[^>]+>/g, '');
      }
    } else {
      textWithBreaks = preCleaned;
    }
    const purified = stripStatusBlocksFromText(textWithBreaks);
    if (purified) return purified;
    return squishSpaces(textWithBreaks).replace(/^(?:显示前端代码块|隐藏前端代码块)\s*/g, '').trim();
  }

  function extractCleanPlainText(rawHtmlOrText) {
    return squishSpaces(stripInlineMarkdownMarkers(extractNarrativeParagraphs(rawHtmlOrText)));
  }

  function fastStripMessageToPlain(rawHtmlOrText) {
    const raw = String(rawHtmlOrText ?? '');
    if (!raw.trim()) return '';
    const preCleaned = preStripRawMarkup(raw);
    if (!preCleaned.trim()) return '';
    const stripped = preCleaned
      .replace(/<style[\s\S]*?<\/style>/gi, '\n')
      .replace(/<script[\s\S]*?<\/script>/gi, '\n')
      .replace(/<pre[\s\S]*?<\/pre>/gi, '\n')
      .replace(/<code[\s\S]*?<\/code>/gi, '\n')
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, '\n')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, '\n')
      .replace(/<template[\s\S]*?<\/template>/gi, '\n')
      .replace(/<button[\s\S]*?<\/button>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|blockquote|li|h[1-6]|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'");
    const purified = squishSpaces(stripInlineMarkdownMarkers(stripStatusBlocksFromText(stripped)));
    return purified || squishSpaces(stripInlineMarkdownMarkers(stripped)).replace(/^(?:显示前端代码块|隐藏前端代码块)\s*/g, '').trim();
  }

  function getSearchableMessageText(chatId, item) {
    const raw = String(item?.message ?? '');
    if (!raw) return '';
    const key = `${chatId || '_'}::${item?.message_id ?? ''}`;
    const cached = state.searchPlainCache.get(key);
    if (cached && cached.raw === raw) return cached.plain;
    const plain = fastStripMessageToPlain(raw);
    if (state.searchPlainCache.size > 2000) state.searchPlainCache.clear();
    state.searchPlainCache.set(key, { raw, plain });
    return plain;
  }

  function splitCleanParagraphLines(paraText) {
    if (!paraText) return [];
    return String(paraText)
      .split(/\n+/)
      .map(line => line.trim())
      .filter(Boolean);
  }

  function extractCleanImgsHtml(rawHtml, fallbackImages = null) {
    const domStr = String(rawHtml ?? '').trim();
    if (domStr) {
      try {
        const tmp = doc.createElement('div');
        tmp.innerHTML = domStr;
        const imgBox = tmp.querySelector('.mes_img_container');
        if (imgBox) {
          const cleanBox = imgBox.cloneNode(true);
          cleanBox.querySelectorAll('button, .menu_button, .mes_img_controls, .mes_buttons').forEach(n => n.remove());
          if (cleanBox.querySelector('img')) return cleanBox.outerHTML;
        }
      } catch { /* ignore */ }
    }
    return Array.isArray(fallbackImages) && fallbackImages.length ? buildFloorImagesHtml(fallbackImages) : '';
  }

  function stripImgContainerFromHtml(htmlStr) {
    const s = String(htmlStr ?? '').trim();
    if (!s) return '';
    try {
      const tmp = doc.createElement('div');
      tmp.innerHTML = s;
      tmp.querySelectorAll('.mes_img_container').forEach(n => n.remove());
      return tmp.innerHTML;
    } catch {
      return s;
    }
  }

  function extractCleanParagraphList(preferredRawSource = '', rawHtml = '') {
    const prefStr = String(preferredRawSource ?? '').trim();
    const domStr = String(rawHtml ?? '').trim();
    const rawList = prefStr ? splitCleanParagraphLines(extractNarrativeParagraphs(prefStr, { preserveInlineMarks: true })) : [];
    const domList = domStr ? splitCleanParagraphLines(extractNarrativeParagraphs(domStr, { preserveInlineMarks: true })) : [];
    // 兼容旧版收藏/编辑片段：旧版编辑正文时曾将 clip.message 压平为无换行的单行纯文本，此时回退采用保留了 <p>/<br> 结构的 messageHtml 分段
    return (!rawList.length || (rawList.length <= 1 && domList.length > 1)) ? domList : rawList;
  }

  function formatParagraphLinesToHtml(lines, refDomHtml = '', imgsHtml = '') {
    const cleanLines = (lines || []).map(s => String(s ?? '').trim()).filter(Boolean);
    if (!cleanLines.length) return imgsHtml || '<em>（暂无正文内容）</em>';
    const domStr = String(refDomHtml ?? '');
    const wrapCornerQuotes = /<q\b[^>]*>\s*[\u300c\u300e]/i.test(domStr);
    const inlineQuoteColor = detectInlineQuoteColor(domStr);
    const pHtml = cleanLines
      .map(line => `<p>${formatCleanParagraphInnerHtml(line, { wrapCornerQuotes, inlineQuoteColor })}</p>`)
      .join('');
    return `${pHtml}${imgsHtml}`;
  }

  function deserializePickedParaSet(parasLen, excerptState) {
    if (!parasLen || parasLen <= 0) return new Set();
    if (excerptState && typeof excerptState === 'object') {
      if (Array.isArray(excerptState.picked)) {
        return new Set(
          excerptState.picked
            .map(Number)
            .filter(i => Number.isInteger(i) && i >= 0 && i < parasLen),
        );
      }
      // 兼容内测版 sel 对象结构平滑过渡
      if (excerptState.sel && typeof excerptState.sel === 'object') {
        const migrated = [];
        for (let i = 0; i < parasLen; i++) {
          const v = excerptState.sel[i] ?? excerptState.sel[String(i)];
          if (v === 'all' || (Array.isArray(v) && v.length > 0)) migrated.push(i);
        }
        if (migrated.length > 0) return new Set(migrated);
      }
    }
    const all = new Set();
    for (let i = 0; i < parasLen; i++) all.add(i);
    return all;
  }

  function normalizeParaCompareKey(str) {
    return squishSpaces(stripInlineMarkdownMarkers(String(str ?? '')))
      .replace(/[\s\u201c\u201d"'\u300c\u300d\u300e\u300f]/g, '');
  }

  function inferPickedParasFromSavedLines(originParas, savedLines) {
    const normOrigin = originParas.map(normalizeParaCompareKey);
    const picked = [];
    let searchFrom = 0;
    let allExact = true;
    for (const sLine of savedLines) {
      const target = normalizeParaCompareKey(sLine);
      if (!target) continue;
      let hitIdx = -1;
      for (let i = searchFrom; i < normOrigin.length; i++) {
        if (normOrigin[i] === target) { hitIdx = i; break; }
      }
      if (hitIdx < 0) {
        for (let i = 0; i < normOrigin.length; i++) {
          if (normOrigin[i] === target || (target.length >= 6 && normOrigin[i].includes(target))) {
            hitIdx = i;
            if (normOrigin[i] !== target) allExact = false;
            break;
          }
        }
      }
      if (hitIdx >= 0) {
        if (!picked.includes(hitIdx)) picked.push(hitIdx);
        searchFrom = hitIdx + 1;
      } else {
        allExact = false;
      }
    }
    if (!picked.length) return null;
    return {
      picked: picked.sort((a, b) => a - b),
      exact: allExact && picked.length === savedLines.filter(x => normalizeParaCompareKey(x)).length,
    };
  }

  function resolveClipExcerptSeed(clip, fallbackParas, fallbackRichHtml) {
    if (Array.isArray(clip?.excerptParas) && clip.excerptParas.length > 0) {
      const cleanParas = clip.excerptParas.map(s => String(s ?? '').trim()).filter(Boolean);
      if (cleanParas.length > 0) {
        const st = (clip.excerptState && typeof clip.excerptState === 'object') ? clip.excerptState : null;
        return { paras: cleanParas, excerptState: st };
      }
    }
    // 兼容旧版已截断收藏：若当前处于同一聊天存档，自动从酒馆原楼层无损找回完整段落供补勾
    if (clip && normalizeChatId(clip.chatId) && normalizeChatId(clip.chatId) === normalizeChatId(readActiveChatId())) {
      const mid = Number(clip.messageId);
      if (Number.isSafeInteger(mid) && mid >= 0) {
        const liveMsg = readFastSingleMessage(mid)?.message || '';
        const liveDom = getRenderedMessageHtml(mid) || '';
        const liveParas = extractCleanParagraphList(liveMsg, liveDom);
        if (liveParas.length > fallbackParas.length && liveParas.length >= 2) {
          const inferred = inferPickedParasFromSavedLines(liveParas, fallbackParas);
          if (inferred) {
            return {
              paras: liveParas,
              excerptState: {
                mode: inferred.exact ? 'excerpt' : 'text',
                picked: inferred.picked,
              },
            };
          }
          return {
            paras: liveParas,
            excerptState: {
              mode: 'text',
              picked: liveParas.map((_, i) => i),
            },
          };
        }
      }
    }
    const base = fallbackParas.length ? fallbackParas : extractCleanParagraphList('', fallbackRichHtml);
    return {
      paras: base,
      excerptState: null,
    };
  }

  function stripBeautifyHtml(rawHtml, preferredRawSource = '') {
    const domStr = String(rawHtml ?? '');
    const prefStr = String(preferredRawSource ?? '').trim();
    if (!prefStr && !domStr.trim()) return '';
    const imgsHtml = extractCleanImgsHtml(domStr);
    const chosenLines = extractCleanParagraphList(prefStr, domStr);
    return formatParagraphLinesToHtml(chosenLines, domStr, imgsHtml);
  }

  function stripFrontendToggleNoise(rawHtml, { preserveAllWidgets = false } = {}) {
    const raw = String(rawHtml ?? '');
    if (!raw.trim()) return '';
    const applyEx = !preserveAllWidgets && Boolean(excludeRules?.applyToStyled);
    const cleanedMarkup = applyEx
      ? preStripRawMarkup(raw, { allowExtractContent: false, allowStripDetails: true })
      : raw.replace(/<!--[\s\S]*?-->/g, '');
    try {
      const box = doc.createElement('div');
      box.innerHTML = cleanedMarkup;
      box.querySelectorAll('.th-code-toggle, [class*="code_toggle"], .code-block-header').forEach(el => el.remove());
      box.querySelectorAll('button, div, span').forEach(el => {
        if (el.children.length === 0) {
          const t = squishSpaces(el.textContent || '');
          if (t === '显示前端代码块' || t === '隐藏前端代码块') el.remove();
        }
      });
      if (applyEx) {
        removeExcludedDomWidgets(box, { stripAllDetails: true });
      }
      return box.innerHTML;
    } catch {
      return cleanedMarkup;
    }
  }

  // =========================================================================
  // 独立 IndexedDB 数据库层（jianzouji_vault_db · 正文表增量合并防覆盖丢正文）
  // =========================================================================
  function splitClipForVault(clip) {
    const uid = clip?.uid || createInterludeId();
    const meta = { ...(clip ?? {}), uid };
    const body = { uid };

    meta.tags = normalizeTagArray(meta.tags);
    meta.castTags = normalizeTagArray(meta.castTags);

    let hasBody = false;
    let touchedImages = false;
    let touchedCustomImg = false;

    if (propOwned(meta, 'customImages')) {
      if (!propOwned(meta, 'customImage')) {
        meta.customImage = getClipCustomPhoto(meta);
      }
      delete meta.customImages;
    }

    if (propOwned(meta, 'customImage')) {
      if (meta.customImage === undefined) {
        delete meta.customImage;
      } else {
        const normPhoto = getClipCustomPhoto(meta);
        meta.customImage = normPhoto;
        meta.photoLayout = resolvePhotoLayout(Boolean(normPhoto), meta.photoLayout);
        meta.photoPosY = clampPosY(meta.photoPosY, 25);
        meta.photoOpacity = clampPhotoOpacity(meta.photoOpacity, 88);
      }
    }

    for (const key of BODY_FIELDS) {
      if (!propOwned(meta, key)) continue;
      if (meta[key] === undefined) {
        delete meta[key];
        continue;
      }
      body[key] = meta[key];
      delete meta[key];
      hasBody = true;
      if (key === 'images') touchedImages = true;
      if (key === 'customImage') touchedCustomImg = true;
    }

    if (propOwned(meta, '__hydrated')) delete meta.__hydrated;

    const rawPrev = typeof meta.previewText === 'string' ? meta.previewText.trim() : '';
    if (rawPrev && !isPollutedPreview(rawPrev)) {
      meta.previewText = rawPrev.slice(0, PREVIEW_MAX_LEN);
    } else {
      const src = (!body.editedAt && body.message) ? body.message : (body.editedMessageHtml || body.messageHtml || body.editedMessage || body.message || '');
      const clean = src ? extractCleanPlainText(src) : '';
      if (clean) meta.previewText = clean.slice(0, PREVIEW_MAX_LEN);
    }

    const customPhoto = typeof body.customImage === 'string' ? body.customImage.trim() : '';
    if (touchedCustomImg) {
      meta.hasCustomImage = Boolean(customPhoto);
    } else {
      meta.hasCustomImage = Boolean(meta.hasCustomImage);
    }

    if (touchedImages || touchedCustomImg) {
      const firstFloorThumb = Array.isArray(body.images) && body.images.length ? (body.images[0]?.thumbnail || body.images[0]?.originalSrc || null) : null;
      if (touchedCustomImg && customPhoto) {
        meta.coverThumbnail = customPhoto;
        meta.hasImages = true;
      } else if (touchedImages) {
        meta.hasImages = Boolean(firstFloorThumb || meta.hasCustomImage);
        meta.coverThumbnail = customPhoto || firstFloorThumb || (meta.hasCustomImage ? meta.coverThumbnail : null);
      } else if (touchedCustomImg && !customPhoto) {
        meta.coverThumbnail = firstFloorThumb || null;
        meta.hasImages = Boolean(firstFloorThumb);
      }
    } else {
      meta.hasImages = Boolean(meta.hasImages || meta.hasCustomImage);
      if (meta.coverThumbnail === undefined) meta.coverThumbnail = null;
    }

    return { meta, body, hasBody };
  }

  function createMemoryVaultDB() {
    const tables = {
      [STORE_CLIPS]: new Map(),
      [STORE_BODIES]: new Map(),
      [STORE_META]: new Map(),
    };
    const keyProp = { [STORE_CLIPS]: 'uid', [STORE_BODIES]: 'uid', [STORE_META]: 'key' };
    return {
      __isMemoryFallback: true,
      close() {},
      transaction(names) {
        const list = Array.isArray(names) ? names : [names];
        const tx = { oncomplete: null, onerror: null, onabort: null };
        let pending = 0;
        let finished = false;
        const checkDone = () => {
          if (!finished && pending <= 0) {
            finished = true;
            queueMicrotask(() => { if (typeof tx.oncomplete === 'function') tx.oncomplete(); });
          }
        };
        queueMicrotask(checkDone);
        const fire = (req, val) => {
          pending++;
          queueMicrotask(() => {
            req.result = val;
            if (typeof req.onsuccess === 'function') req.onsuccess({ target: req });
            pending--;
            checkDone();
          });
        };
        tx.objectStore = storeName => {
          if (!list.includes(storeName)) throw new Error('Store not in tx: ' + storeName);
          const map = tables[storeName];
          const kp = keyProp[storeName];
          return {
            get(k) { const r = {}; fire(r, map.get(k)); return r; },
            put(v) { const r = {}; const k = v?.[kp]; if (k !== undefined) map.set(k, { ...v }); fire(r, k); return r; },
            delete(k) { const r = {}; map.delete(k); fire(r, undefined); return r; },
            getAll() { const r = {}; fire(r, Array.from(map.values()).map(x => ({ ...x }))); return r; },
            index(idxName) {
              return {
                getAll(q) {
                  const r = {};
                  const all = Array.from(map.values());
                  let matched = all;
                  if (idxName === 'chatId') matched = all.filter(x => x?.chatId === q);
                  else if (idxName === 'charName') matched = all.filter(x => x?.charName === q);
                  else if (idxName === 'chatId_messageId' && Array.isArray(q)) {
                    matched = all.filter(x => x?.chatId === q[0] && x?.messageId === q[1]);
                  }
                  fire(r, matched.map(x => ({ ...x })));
                  return r;
                },
              };
            },
            openCursor() {
              const r = {};
              const entries = Array.from(map.entries());
              let i = 0;
              const step = () => {
                pending++;
                queueMicrotask(() => {
                  if (i >= entries.length) {
                    r.result = null;
                  } else {
                    const [ck, cv] = entries[i];
                    r.result = {
                      key: ck,
                      value: { ...cv },
                      delete() { map.delete(ck); },
                      continue() { i++; step(); },
                    };
                  }
                  if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                  pending--;
                  checkDone();
                });
              };
              step();
              return r;
            },
          };
        };
        return tx;
      },
    };
  }

  async function openVaultDatabase() {
    if (db) return db;
    const idbFactory = hostWin.indexedDB || window.indexedDB;
    if (!idbFactory || typeof idbFactory.open !== 'function') {
      db = createMemoryVaultDB();
      return db;
    }
    try {
      return await new Promise((resolve, reject) => {
        let req;
        try { req = idbFactory.open(DB_NAME, DB_VERSION); }
        catch (syncErr) { reject(syncErr); return; }
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const opened = req.result;
        opened.onversionchange = () => {
          try { opened.close(); } catch { /* ignore */ }
          if (db === opened) db = null;
        };
        db = opened;
        resolve(db);
      };
      req.onupgradeneeded = event => {
        const upDb = event.target.result;
        if (!upDb.objectStoreNames.contains(STORE_CLIPS)) {
          const s = upDb.createObjectStore(STORE_CLIPS, { keyPath: 'uid' });
          s.createIndex('chatId', 'chatId', { unique: false });
          s.createIndex('charName', 'charName', { unique: false });
          s.createIndex('createdAt', 'createdAt', { unique: false });
          s.createIndex('chatId_messageId', ['chatId', 'messageId'], { unique: false });
        }
        if (!upDb.objectStoreNames.contains(STORE_BODIES)) {
          upDb.createObjectStore(STORE_BODIES, { keyPath: 'uid' });
        }
        if (!upDb.objectStoreNames.contains(STORE_META)) {
          upDb.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      };
      });
    } catch (err) {
      logger.warn?.('[JianZouJi] IndexedDB unavailable, falling back to session vault:', err);
      db = createMemoryVaultDB();
      return db;
    }
  }

  async function saveMetaDB(key, value) {
    if (!db) await openVaultDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_META], 'readwrite');
      tx.objectStore(STORE_META).put({ key, value, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getMetaDB(key) {
    if (!db) await openVaultDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_META], 'readonly');
      const req = tx.objectStore(STORE_META).get(key);
      req.onsuccess = () => resolve(req.result?.value ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteMetaDB(key) {
    if (!db) await openVaultDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_META], 'readwrite');
      tx.objectStore(STORE_META).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function mergePutBodyInTx(bodyStore, uid, patchBody) {
    const getReq = bodyStore.get(uid);
    getReq.onsuccess = () => {
      const existing = getReq.result && typeof getReq.result === 'object' ? getReq.result : {};
      const cleanPatch = {};
      Object.entries(patchBody || {}).forEach(([k, v]) => {
        if (v !== undefined) cleanPatch[k] = v;
      });
      const merged = { ...existing, ...cleanPatch, uid };
      if (propOwned(merged, 'customImages')) delete merged.customImages;
      bodyStore.put(merged);
    };
  }

  async function putClipDB(clip) {
    if (!db) await openVaultDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_CLIPS, STORE_BODIES], 'readwrite');
      const clipStore = tx.objectStore(STORE_CLIPS);
      const bodyStore = tx.objectStore(STORE_BODIES);
      const { meta, body, hasBody } = splitClipForVault(clip);
      clipStore.put(meta);
      if (hasBody) mergePutBodyInTx(bodyStore, meta.uid, body);
      tx.oncomplete = () => resolve(meta.uid);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('DB transaction aborted'));
    });
  }

  async function batchPutClipsDB(clips) {
    if (!Array.isArray(clips) || !clips.length) return;
    if (!db) await openVaultDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_CLIPS, STORE_BODIES], 'readwrite');
      const clipStore = tx.objectStore(STORE_CLIPS);
      const bodyStore = tx.objectStore(STORE_BODIES);
      for (const clip of clips) {
        const { meta, body, hasBody } = splitClipForVault(clip);
        clipStore.put(meta);
        if (hasBody) mergePutBodyInTx(bodyStore, meta.uid, body);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Batch put aborted'));
    });
  }

  async function getAllClipsDB({ includeBody = false } = {}) {
    if (!db) await openVaultDatabase();
    if (!includeBody) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction([STORE_CLIPS], 'readonly');
        const req = tx.objectStore(STORE_CLIPS).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => reject(req.error);
      });
    }
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_CLIPS, STORE_BODIES], 'readonly');
      const mReq = tx.objectStore(STORE_CLIPS).getAll();
      const bReq = tx.objectStore(STORE_BODIES).getAll();
      let metas = null;
      let bodies = null;
      const done = () => {
        if (!metas || !bodies) return;
        const map = new Map(bodies.map(b => [b?.uid, b]));
        resolve(metas.map(m => {
          const b = m?.uid ? map.get(m.uid) : null;
          if (!b) return { ...m };
          const combined = { ...m, ...b };
          const photo = getClipCustomPhoto(combined);
          if (photo || propOwned(combined, 'customImage') || propOwned(combined, 'customImages')) {
            combined.customImage = photo;
            combined.photoLayout = resolvePhotoLayout(Boolean(photo), combined.photoLayout);
            combined.photoPosY = clampPosY(combined.photoPosY, 25);
            combined.photoOpacity = clampPhotoOpacity(combined.photoOpacity, 88);
            delete combined.customImages;
          }
          return combined;
        }));
      };
      mReq.onsuccess = () => { metas = Array.isArray(mReq.result) ? mReq.result : []; done(); };
      mReq.onerror = () => reject(mReq.error);
      bReq.onsuccess = () => { bodies = Array.isArray(bReq.result) ? bReq.result : []; done(); };
      bReq.onerror = () => reject(bReq.error);
    });
  }

  async function getClipByUidDB(uid) {
    if (!uid) return null;
    if (!db) await openVaultDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_CLIPS], 'readonly');
      const req = tx.objectStore(STORE_CLIPS).get(uid);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  async function getBodyByUidDB(uid) {
    if (!uid) return null;
    if (!db) await openVaultDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_BODIES], 'readonly');
      const req = tx.objectStore(STORE_BODIES).get(uid);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteBodyByUidDB(uid) {
    if (!uid) return;
    if (!db) await openVaultDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_BODIES], 'readwrite');
      tx.objectStore(STORE_BODIES).delete(uid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function hydrateClipBody(clip) {
    if (!clip || typeof clip !== 'object') return clip;
    if (clip.__hydrated) return clip;
    if (propOwned(clip, 'message') || propOwned(clip, 'messageHtml')) {
      const photo = getClipCustomPhoto(clip);
      clip.customImage = photo;
      clip.photoLayout = resolvePhotoLayout(Boolean(photo), clip.photoLayout);
      clip.photoPosY = clampPosY(clip.photoPosY, 25);
      clip.photoOpacity = clampPhotoOpacity(clip.photoOpacity, 88);
      delete clip.customImages;
      clip.__hydrated = true;
      return clip;
    }
    if (!clip.uid) return clip;
    const body = await getBodyByUidDB(clip.uid);
    if (body && typeof body === 'object') {
      BODY_FIELDS.forEach(k => {
        if (propOwned(body, k)) clip[k] = body[k];
      });
      if (!clip.customImage && Array.isArray(body.customImages) && body.customImages.length) {
        clip.customImage = getClipCustomPhoto(body);
      }
      clip.photoLayout = resolvePhotoLayout(Boolean(clip.customImage), clip.photoLayout);
      clip.photoPosY = clampPosY(clip.photoPosY, 25);
      clip.photoOpacity = clampPhotoOpacity(clip.photoOpacity, 88);
      clip.__hydrated = true;
    }
    return clip;
  }

  async function getClipsByChatIdDB(chatId) {
    if (!chatId) return [];
    if (!db) await openVaultDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_CLIPS], 'readonly');
      const store = tx.objectStore(STORE_CLIPS);
      const req = store.index('chatId').getAll(chatId);
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
  }

  async function getClipsByChatAndMesDB(chatId, messageId) {
    if (!db) await openVaultDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_CLIPS], 'readonly');
      const store = tx.objectStore(STORE_CLIPS);
      const req = store.index('chatId_messageId').getAll([chatId, messageId]);
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
  }

  const TOMBSTONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

  async function hardPurgeDeletedDB(olderThanMs = 0) {
    if (!db) await openVaultDatabase();
    const cutoff = olderThanMs > 0 ? (Date.now() - olderThanMs) : Infinity;
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_CLIPS, STORE_BODIES], 'readwrite');
      const cStore = tx.objectStore(STORE_CLIPS);
      const bStore = tx.objectStore(STORE_BODIES);
      let count = 0;
      const curReq = cStore.openCursor();
      curReq.onerror = () => reject(curReq.error);
      curReq.onsuccess = () => {
        const cur = curReq.result;
        if (!cur) return;
        const rec = cur.value;
        if (rec && rec.deletedAt != null) {
          const delTs = Number(rec.deletedAt);
          if (olderThanMs <= 0 || (Number.isFinite(delTs) && delTs > 0 && delTs <= cutoff)) {
            if (rec.uid) bStore.delete(rec.uid);
            cur.delete();
            count++;
          }
        }
        cur.continue();
      };
      tx.oncomplete = () => resolve(count);
      tx.onerror = () => reject(tx.error);
    });
  }

  function scheduleIdleTombstoneMaintenance() {
    if (state.idlePurgeTimer) clearTimeout(state.idlePurgeTimer);
    state.idlePurgeTimer = setTimeout(() => {
      state.idlePurgeTimer = 0;
      if (!isBootActive()) return;
      const runPurge = () => {
        state.idlePurgeHandle = 0;
        if (!isBootActive()) return;
        hardPurgeDeletedDB(TOMBSTONE_TTL_MS).catch(() => {});
      };
      const ric = hostWin.requestIdleCallback ?? window.requestIdleCallback;
      if (typeof ric === 'function') {
        state.idlePurgeHandle = ric(runPurge, { timeout: 3000 });
      } else {
        runPurge();
      }
    }, 4500);
  }

  // =========================================================================
  // 移动端高兼容图片解码压缩（createImageBitmap -> ObjectURL -> FileReader）
  // =========================================================================
  function drawDrawableToDataUrl(drawable, rawW, rawH, maxSide, quality) {
    const w = Math.max(1, Number(rawW) || 1);
    const h = Math.max(1, Number(rawH) || 1);
    const side = Math.max(w, h, 1);
    const scale = Math.min(1, maxSide / side);
    const canvas = doc.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(drawable, 0, 0, canvas.width, canvas.height);
    let out = '';
    try {
      out = canvas.toDataURL('image/webp', quality);
    } catch { /* fallback to jpeg */ }
    if (!out || !out.startsWith('data:image/webp')) {
      out = canvas.toDataURL('image/jpeg', quality);
    }
    return { dataUrl: out, width: w, height: h };
  }

  async function compressImageSource(srcOrFile, maxSide = 1080, quality = 0.85) {
    if (srcOrFile && typeof srcOrFile === 'object' && (srcOrFile instanceof Blob || (hostWin.Blob && srcOrFile instanceof hostWin.Blob) || typeof srcOrFile.arrayBuffer === 'function')) {
      const createBmp = hostWin.createImageBitmap || window.createImageBitmap;
      if (typeof createBmp === 'function') {
        try {
          const bmp = await createBmp(srcOrFile);
          const res = drawDrawableToDataUrl(bmp, bmp.width, bmp.height, maxSide, quality);
          try { bmp.close?.(); } catch { /* ignore */ }
          return res;
        } catch { /* fallback to ObjectURL */ }
      }

      const urlApi = hostWin.URL || window.URL;
      if (urlApi && typeof urlApi.createObjectURL === 'function') {
        try {
          const objUrl = urlApi.createObjectURL(srcOrFile);
          try {
            return await new Promise((resolve, reject) => {
              const img = new (hostWin.Image || Image)();
              img.onload = () => {
                try {
                  resolve(drawDrawableToDataUrl(img, img.naturalWidth || img.width, img.naturalHeight || img.height, maxSide, quality));
                } catch (err) {
                  reject(err);
                }
              };
              img.onerror = () => reject(new Error('Blob image decode failed'));
              img.src = objUrl;
            });
          } finally {
            setTimeout(() => { try { urlApi.revokeObjectURL(objUrl); } catch { /* ignore */ } }, 1200);
          }
        } catch { /* fallback to FileReader */ }
      }

      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          if (!dataUrl) { reject(new Error('Empty dataUrl')); return; }
          const img = new (hostWin.Image || Image)();
          img.onload = () => {
            try {
              resolve(drawDrawableToDataUrl(img, img.naturalWidth || img.width, img.naturalHeight || img.height, maxSide, quality));
            } catch {
              resolve({ dataUrl, width: img.naturalWidth || 800, height: img.naturalHeight || 600 });
            }
          };
          img.onerror = () => reject(new Error('DataURL decode failed'));
          img.src = dataUrl;
        };
        reader.onerror = () => reject(new Error('FileReader failed'));
        reader.readAsDataURL(srcOrFile);
      });
    }

    if (typeof srcOrFile === 'string' && srcOrFile.trim()) {
      const url = srcOrFile.trim();
      const isLocalLike = /^(?:data:|blob:|\/|\.)/i.test(url);
      const tryLoad = useCors => new Promise((resolve, reject) => {
        const img = new (hostWin.Image || Image)();
        if (useCors) img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            resolve(drawDrawableToDataUrl(img, img.naturalWidth || img.width, img.naturalHeight || img.height, maxSide, quality));
          } catch (err) {
            reject(err);
          }
        };
        img.onerror = () => reject(new Error('URL image load failed'));
        img.src = url;
      });

      if (isLocalLike) return tryLoad(false);
      try {
        return await tryLoad(true);
      } catch {
        return tryLoad(false);
      }
    }

    throw new Error('Unsupported image source');
  }

  function scanFloorImages(messageId) {
    const msgEl = doc.querySelector(`div.mes[mesid="${messageId}"]`);
    if (!msgEl) return [];
    const seen = new Set();
    const list = [];
    msgEl.querySelectorAll('.mes_img_container img, .mes_text img').forEach(img => {
      const src = img.currentSrc || img.getAttribute('src') || '';
      if (!src || seen.has(src)) return;
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      if ((w > 0 && w < 48) || (h > 0 && h < 48)) return;
      seen.add(src);
      list.push({ src, width: w, height: h });
    });
    return list;
  }

  async function captureFloorImagesData(messageId, selectedSrcs = null) {
    const found = scanFloorImages(messageId);
    const targets = Array.isArray(selectedSrcs)
      ? found.filter(item => selectedSrcs.includes(item.src))
      : found;
    const out = [];
    for (const item of targets) {
      try {
        const comp = await compressImageSource(item.src, 780, 0.84);
        out.push({
          originalSrc: item.src,
          thumbnail: comp.dataUrl,
          width: comp.width,
          height: comp.height,
        });
      } catch {
        out.push({
          originalSrc: item.src,
          thumbnail: item.src,
          width: item.width,
          height: item.height,
        });
      }
    }
    return out;
  }

  // =========================================================================
  // 主题色彩引擎（5 套清透无灰皮肤 + 缓存自动跟随 + 顶部渐变头图可读性衬底）
  // =========================================================================
  function parseRgb(str) {
    const s = String(str || '').trim();
    const m = s.match(/rgba?\(\s*([\d.]+)\s*[,\s]+([\d.]+)\s*[,\s]+([\d.]+)/i);
    if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
    const srgb = s.match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i);
    if (srgb) return [Math.round(Number(srgb[1]) * 255), Math.round(Number(srgb[2]) * 255), Math.round(Number(srgb[3]) * 255)];
    const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) {
      const h = hex[1].length === 3 ? hex[1].split('').map(c => c + c).join('') : hex[1];
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    return null;
  }

  function rgbToHex(rgb) {
    const c = v => Math.max(0, Math.min(255, Math.round(v)));
    return '#' + rgb.map(v => c(v).toString(16).padStart(2, '0')).join('');
  }

  function calcRelLum(rgb) {
    const ch = v => {
      const s = Math.max(0, Math.min(255, v)) / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * ch(rgb[0]) + 0.7152 * ch(rgb[1]) + 0.0722 * ch(rgb[2]);
  }

  function calcContrast(a, b) {
    const la = calcRelLum(a);
    const lb = calcRelLum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  function pickInk(rgb) {
    if (!rgb) return '#ffffff';
    return calcRelLum(rgb) >= 0.44 ? '#1d1e26' : '#ffffff';
  }

  function rgbToHsl(rgb) {
    const r = rgb[0] / 255;
    const g = rgb[1] / 255;
    const b = rgb[2] / 255;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const l = (mx + mn) / 2;
    const d = mx - mn;
    if (d < 1e-6) return [0, 0, l];
    const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    let h = 0;
    if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return [h / 6, s, l];
  }

  function hslToRgb(h, s, l) {
    if (s < 1e-6) {
      const v = Math.round(l * 255);
      return [v, v, v];
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const h2r = t => {
      let nt = t;
      if (nt < 0) nt += 1;
      if (nt > 1) nt -= 1;
      if (nt < 1 / 6) return p + (q - p) * 6 * nt;
      if (nt < 1 / 2) return q;
      if (nt < 2 / 3) return p + (q - p) * (2 / 3 - nt) * 6;
      return p;
    };
    return [
      Math.round(h2r(h + 1 / 3) * 255),
      Math.round(h2r(h) * 255),
      Math.round(h2r(h - 1 / 3) * 255),
    ];
  }

  // 四步自适应彩墨台词调色：保留原色相 + 糖果高饱和弹性软封顶/素净色零损耗 + 纸面正文墨色融合 + WCAG >= 4.6:1 对比度兜底
  function computeHarmonizedQuoteHex(srcRgb, textRgb, bgRgb, isDark) {
    const safeSrc = Array.isArray(srcRgb) && srcRgb.length >= 3 ? srcRgb : (isDark ? [162, 176, 200] : [88, 108, 134]);
    const safeTxt = Array.isArray(textRgb) && textRgb.length >= 3 ? textRgb : (isDark ? [236, 238, 242] : [36, 38, 46]);
    const safeBg = Array.isArray(bgRgb) && bgRgb.length >= 3 ? bgRgb : (isDark ? [24, 25, 30] : [252, 252, 253]);
    let [h, s, l] = rgbToHsl(safeSrc);
    if (s < 0.04) {
      h = isDark ? 218 / 360 : 214 / 360;
      s = isDark ? 0.24 : 0.22;
    } else if (s > 0.36) {
      s = 0.36 + (s - 0.36) * 0.26;
    }
    const lTarget = isDark
      ? Math.min(0.77, Math.max(0.68, l * 0.42 + 0.43))
      : Math.min(0.45, Math.max(0.34, l * 0.55 + 0.14));
    const toned = hslToRgb(h, s, lTarget);
    const wInk = isDark ? 0.18 : 0.20;
    const w1 = 1 - wInk;
    let anchored = [
      Math.round(toned[0] * w1 + safeTxt[0] * wInk),
      Math.round(toned[1] * w1 + safeTxt[1] * wInk),
      Math.round(toned[2] * w1 + safeTxt[2] * wInk),
    ];
    if (calcContrast(anchored, safeBg) < 4.6) {
      for (let step = 1; step <= 12; step++) {
        const k = step * 0.08;
        const k1 = 1 - k;
        const cand = [
          Math.round(anchored[0] * k1 + safeTxt[0] * k),
          Math.round(anchored[1] * k1 + safeTxt[1] * k),
          Math.round(anchored[2] * k1 + safeTxt[2] * k),
        ];
        if (calcContrast(cand, safeBg) >= 4.6) {
          anchored = cand;
          break;
        }
      }
    }
    return rgbToHex(anchored);
  }

  function softenVividRgb(rgb, isDark) {
    if (!rgb) return null;
    const rn = rgb[0] / 255;
    const gn = rgb[1] / 255;
    const bn = rgb[2] / 255;
    const mx = Math.max(rn, gn, bn);
    const mn = Math.min(rn, gn, bn);
    const l = (mx + mn) / 2;
    const chroma = mx - mn;
    if (chroma <= 0.40) return { rgb, hex: rgbToHex(rgb) };

    let h = 0;
    if (mx === rn) h = (gn - bn) / chroma + (gn < bn ? 6 : 0);
    else if (mx === gn) h = (bn - rn) / chroma + 2;
    else h = (rn - gn) / chroma + 4;
    h /= 6;

    const targetChroma = 0.32 + Math.min(0.06, (chroma - 0.40) * 0.12);
    const lNew = isDark
      ? Math.min(0.74, Math.max(0.58, l + (0.68 - l) * 0.35))
      : Math.min(0.65, Math.max(0.45, l + (0.60 - l) * 0.35));
    const denom = Math.max(0.01, 1 - Math.abs(2 * lNew - 1));
    const sNew = Math.min(0.58, targetChroma / denom);
    const q = lNew < 0.5 ? lNew * (1 + sNew) : lNew + sNew - lNew * sNew;
    const p = 2 * lNew - q;
    const h2r = (p0, q0, t) => {
      let nt = t;
      if (nt < 0) nt += 1;
      if (nt > 1) nt -= 1;
      if (nt < 1 / 6) return p0 + (q0 - p0) * 6 * nt;
      if (nt < 1 / 2) return q0;
      if (nt < 2 / 3) return p0 + (q0 - p0) * (2 / 3 - nt) * 6;
      return p0;
    };
    const out = [
      Math.round(h2r(p, q, h + 1 / 3) * 255),
      Math.round(h2r(p, q, h) * 255),
      Math.round(h2r(p, q, h - 1 / 3) * 255),
    ];
    return { rgb: out, hex: rgbToHex(out) };
  }

  const FIXED_SKIN_PALETTES = {
    rosemilk: {
      isDark: false,
      glassBg: 'rgba(245, 241, 244, 0.90)',
      solidBg: '#fcf9fb',
      popBg: 'rgba(255, 253, 254, 0.98)',
      btnHeroBg: 'rgba(255, 252, 254, 0.84)',
      inputHeroBg: 'rgba(255, 253, 254, 0.48)',
      inputHeroFocus: 'rgba(255, 253, 254, 0.85)',
      inputClearHero: 'rgba(255, 255, 255, 0.56)',
      tray: 'rgba(196, 148, 170, 0.13)',
      card: 'rgba(255, 255, 255, 0.94)',
      cardBanner: 'rgba(255, 255, 255, 0.78)',
      cardHover: '#ffffff',
      divider: 'rgba(196, 148, 170, 0.20)',
      text: '#2d2328',
      textRgb: [45, 35, 40],
      bgRgb: [252, 249, 251],
      muted: '#745e68',
      accent: '#be869f',
      quote: computeHarmonizedQuoteHex([190, 134, 159], [45, 35, 40], [252, 249, 251], false),
      accentInk: '#ffffff',
      accentSoft: 'rgba(190, 134, 159, 0.17)',
      accentSoft2: 'rgba(190, 134, 159, 0.30)',
      badgeBg: 'rgba(165, 180, 172, 0.22)',
      badgeInk: '#4e5d55',
      hlBg: 'rgba(206, 156, 178, 0.34)',
      danger: '#c45b69',
      dangerSoft: 'rgba(196, 91, 105, 0.13)',
      shadow: 'rgba(64, 38, 50, 0.13)',
    },
    white: {
      isDark: false,
      glassBg: 'rgba(244, 245, 248, 0.90)',
      solidBg: '#fcfcfd',
      popBg: 'rgba(255, 255, 255, 0.98)',
      btnHeroBg: 'rgba(255, 255, 255, 0.86)',
      inputHeroBg: 'rgba(255, 255, 255, 0.50)',
      inputHeroFocus: 'rgba(255, 255, 255, 0.86)',
      inputClearHero: 'rgba(255, 255, 255, 0.58)',
      tray: 'rgba(78, 82, 90, 0.085)',
      card: 'rgba(255, 255, 255, 0.96)',
      cardBanner: 'rgba(255, 255, 255, 0.79)',
      cardHover: '#ffffff',
      divider: 'rgba(78, 82, 90, 0.13)',
      text: '#222428',
      textRgb: [34, 36, 40],
      bgRgb: [252, 252, 253],
      muted: '#696d75',
      accent: '#4e525a',
      quote: computeHarmonizedQuoteHex([88, 108, 134], [34, 36, 40], [252, 252, 253], false),
      accentInk: '#ffffff',
      accentSoft: 'rgba(78, 82, 90, 0.11)',
      accentSoft2: 'rgba(78, 82, 90, 0.22)',
      badgeBg: 'rgba(78, 82, 90, 0.09)',
      badgeInk: '#555961',
      hlBg: 'rgba(78, 82, 90, 0.18)',
      danger: '#c45864',
      dangerSoft: 'rgba(196, 88, 100, 0.12)',
      shadow: 'rgba(20, 22, 26, 0.12)',
    },
    paper: {
      isDark: false,
      glassBg: 'rgba(242, 237, 226, 0.90)',
      solidBg: '#f8f4ea',
      popBg: 'rgba(253, 250, 243, 0.98)',
      btnHeroBg: 'rgba(252, 248, 240, 0.86)',
      inputHeroBg: 'rgba(255, 253, 248, 0.50)',
      inputHeroFocus: 'rgba(255, 253, 249, 0.86)',
      inputClearHero: 'rgba(255, 253, 248, 0.58)',
      tray: 'rgba(148, 119, 80, 0.12)',
      card: 'rgba(255, 253, 248, 0.94)',
      cardBanner: 'rgba(255, 253, 248, 0.79)',
      cardHover: '#fffdf9',
      divider: 'rgba(148, 119, 80, 0.18)',
      text: '#382f24',
      textRgb: [56, 47, 36],
      bgRgb: [248, 244, 234],
      muted: '#786a56',
      accent: '#947750',
      quote: computeHarmonizedQuoteHex([154, 108, 66], [56, 47, 36], [248, 244, 234], false),
      accentInk: '#ffffff',
      accentSoft: 'rgba(148, 119, 80, 0.15)',
      accentSoft2: 'rgba(148, 119, 80, 0.27)',
      badgeBg: 'rgba(148, 119, 80, 0.13)',
      badgeInk: '#6b563a',
      hlBg: 'rgba(186, 152, 102, 0.30)',
      danger: '#b85a52',
      dangerSoft: 'rgba(184, 90, 82, 0.13)',
      shadow: 'rgba(54, 42, 24, 0.14)',
    },
    dark: {
      isDark: true,
      glassBg: 'rgba(21, 22, 27, 0.975)',
      solidBg: '#18191e',
      popBg: 'rgba(29, 30, 36, 0.98)',
      btnHeroBg: 'rgba(6, 7, 10, 0.68)',
      inputHeroBg: 'rgba(0, 0, 0, 0.44)',
      inputHeroFocus: 'rgba(0, 0, 0, 0.72)',
      inputClearHero: 'rgba(0, 0, 0, 0.42)',
      tray: 'rgba(255, 255, 255, 0.068)',
      card: 'rgba(255, 255, 255, 0.056)',
      cardBanner: 'rgba(255, 255, 255, 0.056)',
      cardHover: 'rgba(255, 255, 255, 0.095)',
      divider: 'rgba(255, 255, 255, 0.085)',
      text: '#eceef2',
      textRgb: [236, 238, 242],
      bgRgb: [24, 25, 30],
      muted: '#989ca8',
      accent: '#aeb3bf',
      quote: computeHarmonizedQuoteHex([162, 176, 200], [236, 238, 242], [24, 25, 30], true),
      accentInk: '#18191e',
      accentSoft: 'rgba(174, 179, 191, 0.17)',
      accentSoft2: 'rgba(174, 179, 191, 0.28)',
      badgeBg: 'rgba(255, 255, 255, 0.09)',
      badgeInk: '#c5c9d3',
      hlBg: 'rgba(174, 179, 191, 0.28)',
      danger: '#e47d8a',
      dangerSoft: 'rgba(228, 125, 138, 0.16)',
      shadow: 'rgba(0, 0, 0, 0.52)',
    },
  };

  function readHostThemeRawSignature() {
    try {
      const rootEl = doc.documentElement;
      if (!rootEl) return '';
      const cs = hostWin.getComputedStyle(rootEl);
      return [
        rootEl.className || '',
        rootEl.getAttribute('data-theme') || '',
        rootEl.getAttribute('data-sf-mode') || '',
        cs?.getPropertyValue('--SmartThemeBodyColor')?.trim() || '',
        cs?.getPropertyValue('--SmartThemeBlurTintColor')?.trim() || '',
        cs?.getPropertyValue('--SmartThemeChatTintColor')?.trim() || '',
        cs?.getPropertyValue('--SmartThemeQuoteColor')?.trim() || '',
        cs?.getPropertyValue('--theme-color-1')?.trim() || '',
      ].join('|');
    } catch {
      return '';
    }
  }

  function checkAutoThemeFreshness() {
    if ((uiPrefs.skin || 'auto') !== 'auto' && uiPrefs.exportTheme !== 'auto') return false;
    const curSig = readHostThemeRawSignature();
    if (curSig && curSig !== state.cachedAutoHostSig) {
      state.themeDirty = true;
      state.cachedAutoPalette = null;
      state.discFsChecked = false;
      return true;
    }
    return false;
  }

  function resolveSkinPalette(skinKey = uiPrefs.skin) {
    if (propOwned(FIXED_SKIN_PALETTES, skinKey)) {
      return FIXED_SKIN_PALETTES[skinKey];
    }

    // auto: 跟随酒馆智能探测（命中缓存且宿主主题签名未变时直接复用，零回流且杜绝启动早期锁死白底）
    if (!state.themeDirty && state.cachedAutoPalette) return state.cachedAutoPalette;

    const parseRgbaArr = str => {
      const s = String(str || '').trim();
      if (!s || s === 'transparent') return null;
      const m = s.match(/rgba?\(\s*([\d.]+)\s*[,\s]+([\d.]+)\s*[,\s]+([\d.]+)(?:\s*[,\/]\s*([\d.%]+))?\s*\)/i);
      if (m) {
        let a = 1;
        if (m[4] !== undefined) a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
        return [Number(m[1]), Number(m[2]), Number(m[3]), Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1];
      }
      const rgb = parseRgb(s);
      return rgb ? [rgb[0], rgb[1], rgb[2], 1] : null;
    };
    const luma = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    const mix = (a, b, w2) => {
      const w1 = 1 - w2;
      return [Math.round(a[0] * w1 + b[0] * w2), Math.round(a[1] * w1 + b[1] * w2), Math.round(a[2] * w1 + b[2] * w2)];
    };

    let isDark = true;
    let smartBodyRgb = null;
    let rawText = null;
    let rawBg = null;
    let rawAccent = null;
    let rawQuote = null;

    try {
      const rootCs = hostWin.getComputedStyle(doc.documentElement);
      const bodyCs = doc.body ? hostWin.getComputedStyle(doc.body) : null;
      smartBodyRgb = parseRgb(rootCs.getPropertyValue('--SmartThemeBodyColor'));
      rawText = smartBodyRgb || parseRgb(bodyCs?.color);

      if (doc.body) {
        for (const expr of ['var(--SmartThemeBlurTintColor)', 'var(--SmartThemeChatTintColor)']) {
          const p = doc.createElement('span');
          p.setAttribute('aria-hidden', 'true');
          p.style.cssText = 'position:fixed!important;left:-9999px!important;top:-9999px!important;width:0!important;height:0!important;opacity:0!important;pointer-events:none!important;';
          p.style.setProperty('background-color', expr, 'important');
          doc.body.appendChild(p);
          const parsed = parseRgbaArr(hostWin.getComputedStyle(p)?.backgroundColor);
          p.remove();
          if (parsed && parsed[3] >= 0.05) { rawBg = parsed; break; }
        }
        if (!rawBg) {
          for (const el of [doc.getElementById('sheld'), doc.getElementById('top-settings-holder'), doc.body]) {
            if (!el) continue;
            const parsed = parseRgbaArr(hostWin.getComputedStyle(el)?.backgroundColor);
            if (parsed && parsed[3] >= 0.05) { rawBg = parsed; break; }
          }
        }
      }

      if (rawBg && rawBg[3] >= 0.20 && luma(rawBg) < 105 && !smartBodyRgb) {
        isDark = true;
      } else if (smartBodyRgb) {
        isDark = luma(smartBodyRgb) >= 135;
      } else if (rawBg && rawBg[3] >= 0.15) {
        isDark = luma(rawBg) < 135;
      } else if (rawText) {
        isDark = luma(rawText) >= 135;
      }

      if (doc.body) {
        const probe = doc.createElement('span');
        probe.setAttribute('aria-hidden', 'true');
        probe.style.cssText = 'position:fixed!important;left:-9999px!important;top:-9999px!important;width:0!important;height:0!important;opacity:0!important;pointer-events:none!important;';
        probe.style.setProperty('color', `var(--theme-color-1, var(--SmartThemeQuoteColor, ${isDark ? '#b6a2c9' : '#be869f'}))`, 'important');
        doc.body.appendChild(probe);
        rawAccent = parseRgb(hostWin.getComputedStyle(probe)?.color);
        const chroma = c => (c ? (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])) / 255 : 0);
        if (!rawAccent || chroma(rawAccent) < 0.08) {
          probe.style.setProperty('color', 'var(--SmartThemeUnderlineColor)', 'important');
          const ulRgb = parseRgb(hostWin.getComputedStyle(probe)?.color);
          if (ulRgb && chroma(ulRgb) >= 0.08) rawAccent = ulRgb;
        }
        probe.style.setProperty('color', 'var(--SmartThemeQuoteColor)', 'important');
        const qRgb = parseRgb(hostWin.getComputedStyle(probe)?.color);
        if (qRgb && chroma(qRgb) >= 0.05) rawQuote = qRgb;
        probe.remove();
      }
    } catch (err) {
      logger.warn?.('[JianZouJi] theme probe fallback:', err);
    }

    const baseBg = isDark ? [24, 25, 33] : [252, 250, 252];
    let bgRgb = baseBg;
    if (rawBg && rawBg[3] >= 0.05) {
      if (isDark) {
        const comp = mix([24, 25, 33], rawBg, rawBg[3]);
        if (luma(comp) <= 115) bgRgb = comp;
      } else {
        const comp = mix([255, 255, 255], rawBg, Math.min(0.65, rawBg[3]));
        if (luma(comp) >= 185) {
          bgRgb = mix([255, 255, 255], comp, 0.48);
        }
      }
    }

    const fbText = isDark ? [238, 240, 246] : [36, 38, 46];
    let textRgb = fbText;
    if (rawText) {
      const tl = luma(rawText);
      if (!((isDark && tl < 120) || (!isDark && tl > 145))) {
        if (calcContrast(rawText, bgRgb) >= 6.0) textRgb = rawText;
        else {
          const anchor = isDark ? [244, 246, 250] : [24, 27, 32];
          for (let step = 1; step <= 10; step++) {
            const cand = mix(rawText, anchor, step * 0.1);
            if (calcContrast(cand, bgRgb) >= 6.2) { textRgb = cand; break; }
          }
        }
      }
    }

    const mutedRgb = mix(textRgb, bgRgb, 0.36);
    const fbAccent = isDark ? [182, 162, 201] : [190, 134, 159];
    const soft = softenVividRgb(rawAccent || fbAccent, isDark);
    let accRgb = soft ? soft.rgb : fbAccent;
    if (calcContrast(accRgb, bgRgb) < 2.2) accRgb = mix(accRgb, textRgb, 0.32);

    const glassRgb = isDark
      ? bgRgb
      : [Math.max(0, bgRgb[0] - 5), Math.max(0, bgRgb[1] - 5), Math.max(0, bgRgb[2] - 4)];
    const resolvedAuto = {
      isDark,
      glassBg: `rgba(${glassRgb[0]}, ${glassRgb[1]}, ${glassRgb[2]}, ${isDark ? 0.94 : 0.90})`,
      solidBg: rgbToHex(bgRgb),
      popBg: isDark ? `rgba(${Math.min(255, bgRgb[0] + 5)}, ${Math.min(255, bgRgb[1] + 5)}, ${Math.min(255, bgRgb[2] + 7)}, 0.98)` : 'rgba(255, 255, 255, 0.98)',
      btnHeroBg: isDark ? 'rgba(6, 7, 10, 0.68)' : 'rgba(255, 255, 255, 0.85)',
      inputHeroBg: isDark ? 'rgba(0, 0, 0, 0.44)' : 'rgba(255, 255, 255, 0.49)',
      inputHeroFocus: isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(255, 255, 255, 0.85)',
      inputClearHero: isDark ? 'rgba(0, 0, 0, 0.42)' : 'rgba(255, 255, 255, 0.56)',
      tray: isDark ? 'rgba(255, 255, 255, 0.068)' : `rgba(${accRgb[0]}, ${accRgb[1]}, ${accRgb[2]}, 0.12)`,
      card: isDark ? 'rgba(255, 255, 255, 0.058)' : 'rgba(255, 255, 255, 0.94)',
      cardBanner: isDark ? 'rgba(255, 255, 255, 0.058)' : 'rgba(255, 255, 255, 0.78)',
      cardHover: isDark ? 'rgba(255, 255, 255, 0.098)' : '#ffffff',
      divider: isDark ? `rgba(${textRgb[0]}, ${textRgb[1]}, ${textRgb[2]}, 0.09)` : `rgba(${accRgb[0]}, ${accRgb[1]}, ${accRgb[2]}, 0.18)`,
      text: rgbToHex(textRgb),
      textRgb,
      bgRgb,
      muted: rgbToHex(mutedRgb),
      accent: rgbToHex(accRgb),
      quote: computeHarmonizedQuoteHex(rawQuote || rawAccent || fbAccent, textRgb, bgRgb, isDark),
      accentInk: pickInk(accRgb),
      accentSoft: `rgba(${accRgb[0]}, ${accRgb[1]}, ${accRgb[2]}, ${isDark ? 0.20 : 0.16})`,
      accentSoft2: `rgba(${accRgb[0]}, ${accRgb[1]}, ${accRgb[2]}, ${isDark ? 0.32 : 0.28})`,
      badgeBg: isDark ? 'rgba(255, 255, 255, 0.09)' : `rgba(${accRgb[0]}, ${accRgb[1]}, ${accRgb[2]}, 0.13)`,
      badgeInk: rgbToHex(mutedRgb),
      hlBg: `rgba(${accRgb[0]}, ${accRgb[1]}, ${accRgb[2]}, 0.34)`,
      danger: isDark ? '#e47d8a' : '#c25e6c',
      dangerSoft: isDark ? 'rgba(228, 125, 138, 0.16)' : 'rgba(194, 94, 108, 0.13)',
      shadow: isDark ? 'rgba(0, 0, 0, 0.50)' : 'rgba(24, 30, 44, 0.12)',
    };
    const hostSigNow = readHostThemeRawSignature();
    state.cachedAutoPalette = resolvedAuto;
    state.cachedAutoHostSig = hostSigNow;
    state.themeDirty = !(smartBodyRgb || rawBg);
    return resolvedAuto;
  }

  function getActiveBannerSrc() {
    if (bannerCacheDataUrl) return bannerCacheDataUrl;
    if (uiPrefs.bannerUrl) return uiPrefs.bannerUrl;
    return '';
  }

  function prewarmBannerBitmap(src) {
    if (!src || typeof Image !== 'function') return;
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      img.decode?.().catch(() => {});
    } catch { /* ignore */ }
  }

  async function loadBannerFromVault() {
    try {
      const saved = await getMetaDB('custom_banner_data');
      bannerCacheDataUrl = typeof saved === 'string' ? saved : '';
    } catch (err) {
      logger.warn?.('[JianZouJi] loadBannerFromVault failed:', err);
      bannerCacheDataUrl = '';
    }
    const activeSrc = getActiveBannerSrc();
    if (activeSrc) prewarmBannerBitmap(activeSrc);
    applyBannerVisuals();
  }

  // 无损纵向取景偏移（单帧 rAF 节流 + GPU 合成，零强制同步回流）
  const panTaskMap = new WeakMap();
  const activePanRafIds = new Set();

  function cancelPanTaskRaf(task) {
    if (task && task.rafId) {
      hostCaf(task.rafId);
      activePanRafIds.delete(task.rafId);
      task.rafId = 0;
    }
  }

  function syncImgVerticalPan(imgEl, containerEl, posY = 25, maxBoxH = 0, immediate = false) {
    if (!imgEl || !containerEl) return;
    let task = panTaskMap.get(imgEl);
    if (!task) {
      task = { rafId: 0, pct: 25, maxBoxH: 0, containerEl, lastCw: 0 };
      panTaskMap.set(imgEl, task);
    }
    task.pct = clampPosY(posY, 25);
    task.maxBoxH = maxBoxH;
    task.containerEl = containerEl;

    const commit = () => {
      if (task.rafId) {
        activePanRafIds.delete(task.rafId);
        task.rafId = 0;
      }
      if (!isBootActive() || !imgEl.isConnected || !task.containerEl?.isConnected) return;
      const nw = imgEl.naturalWidth || 0;
      const nh = imgEl.naturalHeight || 0;
      const cw = task.containerEl.clientWidth || task.lastCw || 0;
      if (cw > 0) task.lastCw = cw;
      let imgH = 0;
      if (nw > 0 && nh > 0 && cw > 0) imgH = Math.round((nh / nw) * cw);
      else imgH = imgEl.offsetHeight || 0;
      const boxH = task.maxBoxH > 0 ? Math.min(task.maxBoxH, imgH || task.maxBoxH) : (task.containerEl.clientHeight || imgH);
      const overflow = Math.max(0, imgH - boxH);
      const shift = Math.round((overflow * task.pct) / 100);
      imgEl.style.transform = shift > 0 ? `translate3d(0, -${shift}px, 0)` : 'translate3d(0, 0, 0)';
    };

    const canSyncNow = Boolean(
      immediate
      || (imgEl.complete && imgEl.naturalWidth > 0 && (containerEl.clientWidth > 0 || task.lastCw > 0)),
    );
    if (canSyncNow) {
      cancelPanTaskRaf(task);
      commit();
      return;
    }
    if (!imgEl.complete || !imgEl.naturalWidth) {
      imgEl.addEventListener('load', () => {
        cancelPanTaskRaf(task);
        commit();
      }, { once: true });
    }
    if (!task.rafId) {
      const id = hostRaf(commit);
      task.rafId = id;
      activePanRafIds.add(id);
    }
  }

  const bannerSigMap = new WeakMap();
  const skinSigMap = new WeakMap();
  const readerSwipeMap = new WeakMap();
  const expPaletteSigMap = new WeakMap();
  const expMaskSigMap = new WeakMap();
  const fontSwapSeqMap = new WeakMap();

  function applyBannerVisuals({ immediatePan = false } = {}) {
    const src = getActiveBannerSrc();
    const opacity = uiPrefs.bannerOpacity ?? 0.72;
    const reachPct = uiPrefs.bannerReach ?? 36;
    const posY = clampPosY(uiPrefs.bannerPosY, 25);
    const refH = Math.min(720, Math.max(360, Math.round(getVisualViewportRect().height * 0.82)));
    const reachPx = Math.max(108, Math.round((refH * reachPct) / 100));

    [doc.getElementById(ID.panel), doc.getElementById(ID.reader), doc.getElementById(ID.editor)].forEach(root => {
      if (!root) return;
      if (root.id === ID.editor && !root.classList.contains('is-body-step')) return;
      const layer = root.querySelector('.jzj-banner-layer');
      const card = root.id === ID.editor
        ? root.querySelector('[data-ed-body-card]')
        : root.querySelector('.jzj-shell, .jzj-rd-card');
      if (!layer) return;
      let img = layer.querySelector('img.jzj-banner-img');
      const suppressed = root.id === ID.reader && layer.dataset.suppressed === '1';
      const cw = Math.round(card?.clientWidth || layer.clientWidth || 0);
      const srcTag = src ? `${src.length}:${src.slice(0, 32)}:${src.slice(-24)}` : '';
      const nextSig = `${suppressed ? 1 : 0}|${srcTag}|${opacity}|${reachPx}|${posY}|${cw}`;
      if (cw > 0 && bannerSigMap.get(layer) === nextSig) {
        if (suppressed || src) card?.classList.add('is-has-banner');
        else card?.classList.remove('is-has-banner');
        return;
      }
      if (cw > 0) bannerSigMap.set(layer, nextSig);

      if (suppressed) {
        layer.style.opacity = '0';
        layer.classList.remove('is-active');
        card?.classList.add('is-has-banner');
        return;
      }
      if (src) {
        if (!img) {
          img = doc.createElement('img');
          img.className = 'jzj-banner-img';
          img.decoding = 'async';
          img.alt = '';
          layer.appendChild(img);
        }
        if (img.dataset.src !== src) {
          img.dataset.src = src;
          img.src = src;
        }
        img.style.display = 'block';
        layer.style.maxHeight = `${reachPx}px`;
        layer.style.opacity = String(opacity);
        layer.classList.add('is-active');
        card?.classList.add('is-has-banner');
        syncImgVerticalPan(img, layer, posY, reachPx, immediatePan);
      } else {
        if (img) {
          img.removeAttribute('src');
          delete img.dataset.src;
          img.style.display = 'none';
        }
        layer.style.opacity = '0';
        layer.classList.remove('is-active');
        card?.classList.remove('is-has-banner');
      }
    });
  }

  function isAnyUiOpen() {
    if (ui?.panel?.classList.contains('is-open')) return true;
    if (state.readerOpen) return true;
    return Boolean(
      doc.getElementById(ID.editor)
      || doc.getElementById(ID.cast)
      || doc.getElementById(ID.branch)
      || doc.getElementById(ID.relink)
      || doc.getElementById(ID.exclude)
      || doc.getElementById(ID.banner)
      || doc.getElementById(ID.diag)
      || doc.getElementById(ID.imgPreview)
      || doc.getElementById(ID.confirm),
    );
  }

  const SKIN_VAR_KEYS = [
    '--jzj-glass', '--jzj-bg', '--jzj-pop-bg', '--jzj-btn-hero-bg',
    '--jzj-input-hero-bg', '--jzj-input-hero-focus', '--jzj-input-clear-hero',
    '--jzj-tray', '--jzj-card', '--jzj-card-banner', '--jzj-card-hover', '--jzj-divider',
    '--jzj-text', '--jzj-muted', '--jzj-accent', '--jzj-quote', '--jzj-accent-ink',
    '--jzj-accent-soft', '--jzj-accent-soft2', '--jzj-badge-bg', '--jzj-badge-ink',
    '--jzj-hl', '--jzj-danger', '--jzj-danger-soft', '--jzj-shadow',
  ];

  function buildStaticSkinVarsCss(p) {
    return `--jzj-glass:${p.glassBg};--jzj-bg:${p.solidBg};--jzj-pop-bg:${p.popBg};--jzj-btn-hero-bg:${p.btnHeroBg};`
      + `--jzj-input-hero-bg:${p.inputHeroBg};--jzj-input-hero-focus:${p.inputHeroFocus};--jzj-input-clear-hero:${p.inputClearHero};`
      + `--jzj-tray:${p.tray};--jzj-card:${p.card};--jzj-card-banner:${p.cardBanner || p.card};--jzj-card-hover:${p.cardHover};--jzj-divider:${p.divider};`
      + `--jzj-text:${p.text};--jzj-muted:${p.muted};--jzj-accent:${p.accent};--jzj-quote:${p.quote || p.accent};--jzj-accent-ink:${p.accentInk};`
      + `--jzj-accent-soft:${p.accentSoft};--jzj-accent-soft2:${p.accentSoft2};--jzj-badge-bg:${p.badgeBg};--jzj-badge-ink:${p.badgeInk};`
      + `--jzj-hl:${p.hlBg};--jzj-danger:${p.danger};--jzj-danger-soft:${p.dangerSoft};--jzj-shadow:${p.shadow};`;
  }

  function clearSkinSwitchingLock() {
    if (state.skinSwitchRaf1) { hostCaf(state.skinSwitchRaf1); state.skinSwitchRaf1 = 0; }
    if (state.skinSwitchRaf2) { hostCaf(state.skinSwitchRaf2); state.skinSwitchRaf2 = 0; }
    [
      doc.getElementById(ID.panel), doc.getElementById(ID.reader), doc.getElementById(ID.editor),
      doc.getElementById(ID.cast), doc.getElementById(ID.branch), doc.getElementById(ID.relink),
      doc.getElementById(ID.exclude), doc.getElementById(ID.banner), doc.getElementById(ID.diag),
      doc.getElementById(ID.imgPreview), doc.getElementById(ID.confirm),
    ].forEach(el => el?.classList.remove('is-skin-switching'));
  }

  function syncHostAccentToken(accentHex, deferMs = 0) {
    if (!doc.documentElement || !accentHex) return;
    if (state.hostAccentTimer) {
      clearTimeout(state.hostAccentTimer);
      state.hostAccentTimer = 0;
    }
    if (state.lastAppliedHostAccent === accentHex) return;
    const commit = () => {
      state.hostAccentTimer = 0;
      if (!isBootActive() || !doc.documentElement || state.lastAppliedHostAccent === accentHex) return;
      state.lastAppliedHostAccent = accentHex;
      doc.documentElement.style.setProperty('--jzj-host-accent', accentHex);
    };
    if (deferMs > 0) {
      state.hostAccentTimer = setTimeout(commit, deferMs);
    } else {
      commit();
    }
  }

  function syncBackdropBlurPause() {
    const topDialogOpen = Boolean(
      doc.getElementById(ID.editor)
      || doc.getElementById(ID.cast)
      || doc.getElementById(ID.branch)
      || doc.getElementById(ID.relink)
      || doc.getElementById(ID.exclude)
      || doc.getElementById(ID.banner)
      || doc.getElementById(ID.diag)
      || doc.getElementById(ID.imgPreview)
      || doc.getElementById(ID.confirm),
    );
    const readerEl = doc.getElementById(ID.reader);
    const readerVisible = Boolean(state.readerOpen || readerEl?.classList.contains('is-open'));
    const panelEl = ui?.panel || doc.getElementById(ID.panel);
    panelEl?.classList.toggle('is-blur-paused', readerVisible || topDialogOpen);
    readerEl?.classList.toggle('is-blur-paused', topDialogOpen);
  }

  function primeModalSkinBeforeMount(el) {
    if (!el) return;
    checkAutoThemeFreshness();
    const curSkinKey = uiPrefs.skin || 'auto';
    const isStaticSkin = propOwned(FIXED_SKIN_PALETTES, curSkinKey);
    const p = resolveSkinPalette(curSkinKey);
    const skinSig = isStaticSkin
      ? curSkinKey
      : `${curSkinKey}|${p.glassBg}|${p.solidBg}|${p.accent}|${p.text}|${p.quote || ''}`;
    skinSigMap.set(el, skinSig);
    el.dataset.jzjSkin = curSkinKey;
    if (!isStaticSkin) {
      el.dataset.jzjInlineSkin = '1';
      [
        ['--jzj-glass', p.glassBg], ['--jzj-bg', p.solidBg], ['--jzj-pop-bg', p.popBg],
        ['--jzj-btn-hero-bg', p.btnHeroBg], ['--jzj-input-hero-bg', p.inputHeroBg],
        ['--jzj-input-hero-focus', p.inputHeroFocus], ['--jzj-input-clear-hero', p.inputClearHero],
        ['--jzj-tray', p.tray], ['--jzj-card', p.card], ['--jzj-card-banner', p.cardBanner || p.card],
        ['--jzj-card-hover', p.cardHover], ['--jzj-divider', p.divider], ['--jzj-text', p.text],
        ['--jzj-muted', p.muted], ['--jzj-accent', p.accent], ['--jzj-quote', p.quote || p.accent],
        ['--jzj-accent-ink', p.accentInk], ['--jzj-accent-soft', p.accentSoft],
        ['--jzj-accent-soft2', p.accentSoft2], ['--jzj-badge-bg', p.badgeBg],
        ['--jzj-badge-ink', p.badgeInk], ['--jzj-hl', p.hlBg], ['--jzj-danger', p.danger],
        ['--jzj-danger-soft', p.dangerSoft], ['--jzj-shadow', p.shadow],
      ].forEach(([k, v]) => el.style.setProperty(k, v));
    }
  }

  function applySkinTokens({ atomic = false, checkFresh = false } = {}) {
    if (checkFresh) checkAutoThemeFreshness();
    const curSkinKey = uiPrefs.skin || 'auto';
    const isStaticSkin = propOwned(FIXED_SKIN_PALETTES, curSkinKey);
    const p = resolveSkinPalette(curSkinKey);
    const targets = [
      doc.getElementById(ID.panel),
      doc.getElementById(ID.reader),
      doc.getElementById(ID.editor),
      doc.getElementById(ID.cast),
      doc.getElementById(ID.branch),
      doc.getElementById(ID.relink),
      doc.getElementById(ID.exclude),
      doc.getElementById(ID.banner),
      doc.getElementById(ID.diag),
      doc.getElementById(ID.imgPreview),
      doc.getElementById(ID.confirm),
    ].filter(Boolean);

    if (atomic && targets.length) {
      if (state.skinSwitchRaf1) { hostCaf(state.skinSwitchRaf1); state.skinSwitchRaf1 = 0; }
      if (state.skinSwitchRaf2) { hostCaf(state.skinSwitchRaf2); state.skinSwitchRaf2 = 0; }
      targets.forEach(el => el.classList.add('is-skin-switching'));
    }

    const skinSig = isStaticSkin
      ? curSkinKey
      : `${curSkinKey}|${p.glassBg}|${p.solidBg}|${p.accent}|${p.text}|${p.quote || ''}`;

    let autoVars = null;
    if (!isStaticSkin) {
      autoVars = [
        ['--jzj-glass', p.glassBg],
        ['--jzj-bg', p.solidBg],
        ['--jzj-pop-bg', p.popBg],
        ['--jzj-btn-hero-bg', p.btnHeroBg],
        ['--jzj-input-hero-bg', p.inputHeroBg],
        ['--jzj-input-hero-focus', p.inputHeroFocus],
        ['--jzj-input-clear-hero', p.inputClearHero],
        ['--jzj-tray', p.tray],
        ['--jzj-card', p.card],
        ['--jzj-card-banner', p.cardBanner || p.card],
        ['--jzj-card-hover', p.cardHover],
        ['--jzj-divider', p.divider],
        ['--jzj-text', p.text],
        ['--jzj-muted', p.muted],
        ['--jzj-accent', p.accent],
        ['--jzj-quote', p.quote || p.accent],
        ['--jzj-accent-ink', p.accentInk],
        ['--jzj-accent-soft', p.accentSoft],
        ['--jzj-accent-soft2', p.accentSoft2],
        ['--jzj-badge-bg', p.badgeBg],
        ['--jzj-badge-ink', p.badgeInk],
        ['--jzj-hl', p.hlBg],
        ['--jzj-danger', p.danger],
        ['--jzj-danger-soft', p.dangerSoft],
        ['--jzj-shadow', p.shadow],
      ];
    }

    targets.forEach(el => {
      if (skinSigMap.get(el) === skinSig && el.dataset.jzjSkin === curSkinKey) return;
      skinSigMap.set(el, skinSig);
      el.dataset.jzjSkin = curSkinKey;
      if (isStaticSkin) {
        if (el.dataset.jzjInlineSkin === '1') {
          SKIN_VAR_KEYS.forEach(k => el.style.removeProperty(k));
          delete el.dataset.jzjInlineSkin;
        }
      } else {
        el.dataset.jzjInlineSkin = '1';
        autoVars.forEach(([k, v]) => el.style.setProperty(k, v));
      }
    });

    syncHostAccentToken(p.accent, atomic ? 120 : 0);

    if (atomic && targets.length) {
      state.skinSwitchRaf1 = hostRaf(() => {
        state.skinSwitchRaf1 = 0;
        state.skinSwitchRaf2 = hostRaf(() => {
          state.skinSwitchRaf2 = 0;
          if (!isBootActive()) return;
          targets.forEach(el => el.classList.remove('is-skin-switching'));
        });
      });
    }

    if (uiPrefs.exportTheme === 'auto') {
      const epAuto = resolveExportPalette('auto');
      const previewBody = doc.querySelector(`#${ID.reader} .jzj-rd-body.is-export-preview`);
      const expBarEl = doc.querySelector(`#${ID.reader} .jzj-exp-bar`);
      if (previewBody) { expPaletteSigMap.delete(previewBody); applyExportCssVars(previewBody, epAuto); }
      if (expBarEl) applyExportCssVars(expBarEl, epAuto);
    }
    applyBannerVisuals();
  }

  function getVisualViewportRect() {
    const vv = hostWin.visualViewport;
    if (vv && Number.isFinite(vv.width) && vv.width > 0 && Number.isFinite(vv.height) && vv.height > 0) {
      return {
        top: Math.max(0, Math.round(vv.offsetTop || 0)),
        left: Math.max(0, Math.round(vv.offsetLeft || 0)),
        width: Math.ceil(vv.width),
        height: Math.ceil(vv.height),
      };
    }
    return {
      top: 0,
      left: 0,
      width: Math.ceil(hostWin.innerWidth || 380),
      height: Math.ceil(hostWin.innerHeight || 720),
    };
  }

  // =========================================================================
  // 样式注入（单层毛玻璃防漏绘 · 非触屏限定 hover · 单图融底/画幅 · 全自定义控件）
  // =========================================================================
  function mountCoreStylesheet() {
    doc.getElementById(ID.style)?.remove();
    const style = doc.createElement('style');
    style.id = ID.style;
    style.textContent = `
/* 1. 楼层满框实心黑胶按钮（原生继承宿主与美化主题 .mes_button 字号、宽高、内边距与边框） */
#chat .ch_name .mes_buttons .${CLS.mesBtn},
#chat .extraMesButtons .${CLS.mesBtn},
.${CLS.mesBtn} {
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  vertical-align: middle;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  -webkit-touch-callout: none !important;
  -webkit-user-select: none !important;
  user-select: none !important;
  -webkit-user-drag: none !important;
  touch-action: none !important;
  transition: color 0.18s ease, transform 0.15s ease, opacity 0.18s ease;
}
.${CLS.mesBtn}::before,
.${CLS.mesBtn}::after {
  content: none !important;
  display: none !important;
}
#chat .${CLS.mesBtn} svg,
.${CLS.mesBtn} svg,
#chat .${CLS.mesBtn} svg *,
.${CLS.mesBtn} svg * {
  pointer-events: none !important;
}
#chat .${CLS.mesBtn} svg,
.${CLS.mesBtn} svg {
  width: var(--jzj-disc-fs, 0.96em) !important;
  height: var(--jzj-disc-fs, 0.96em) !important;
  min-width: 0 !important;
  min-height: 0 !important;
  max-width: none !important;
  max-height: none !important;
  flex: 0 0 auto !important;
  display: block !important;
  margin: 0 !important;
  padding: 0 !important;
}
#chat .${CLS.mesBtn}.is-saved,
.${CLS.mesBtn}.is-saved {
  color: var(--jzj-host-accent, var(--theme-color-1, var(--SmartThemeQuoteColor, #be869f))) !important;
  opacity: 1 !important;
}
#chat .${CLS.mesBtn}:active,
#chat .${CLS.mesBtn}[data-jzj-pressing="1"],
.${CLS.mesBtn}:active,
.${CLS.mesBtn}[data-jzj-pressing="1"] { transform: scale(0.86); }

/* 1b. 魔棒扩展菜单项原生级对齐（复用 .fa-fw.extensionsMenuExtensionButton 原生盒模型并屏蔽字体伪元素） */
#${ID.menuBtn} {
  align-items: center !important;
}
#${ID.menuBtn} .jzj-ext-ico {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  flex-shrink: 0 !important;
  line-height: 1 !important;
  vertical-align: middle !important;
}
#${ID.menuBtn} .jzj-ext-ico::before,
#${ID.menuBtn} .jzj-ext-ico::after {
  content: none !important;
  display: none !important;
}
#${ID.menuBtn} .jzj-ext-ico svg {
  width: 0.92em !important;
  height: 0.92em !important;
  display: block !important;
  pointer-events: none;
}

/* 2. 目标楼层定位脉冲 */
.${CLS.targetPulse} {
  animation: jzj-pulse 1.5s ease-in-out 2;
  box-shadow: 0 0 0 2px var(--jzj-host-accent, #be869f) inset,
    0 0 18px color-mix(in srgb, var(--jzj-host-accent, #be869f) 32%, transparent) !important;
  border-radius: 10px !important;
}
@keyframes jzj-pulse {
  0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--jzj-host-accent, #be869f) 72%, transparent); }
  50% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--jzj-host-accent, #be869f) 0%, transparent); }
  100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--jzj-host-accent, #be869f) 72%, transparent); }
}

/* 3. 全局通用盒模型与 UI 控件字体隔离（排除阅读纸面与卡片正文摘要，保留阅读/酒馆正文韵味） */
:is(#${ID.panel}, #${ID.reader}, #${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.relink}, #${ID.exclude}, #${ID.banner}, #${ID.diag}, #${ID.imgPreview}, #${ID.confirm}) {
  box-sizing: border-box;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  -webkit-touch-callout: none;
  -webkit-user-select: none;
  user-select: none;
  ${buildStaticSkinVarsCss(FIXED_SKIN_PALETTES.dark)}
}
:is(#${ID.panel} .jzj-snippet, #${ID.panel} .jzj-note-line, #${ID.reader} .jzj-rd-msg, #${ID.reader} .jzj-rd-title, #${ID.reader} .jzj-rd-note-txt, #${ID.editor} .jzj-rd-msg, #${ID.diag} .jzj-diag-pre) {
  -webkit-user-select: text !important;
  user-select: text !important;
}
:is(#${ID.panel}, #${ID.reader}, #${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.relink}, #${ID.exclude}, #${ID.banner}) :is(input, textarea, [contenteditable="true"]) {
  -webkit-touch-callout: default !important;
  -webkit-user-select: text !important;
  user-select: text !important;
}
:is(#${ID.panel}, #${ID.reader}, #${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.relink}, #${ID.exclude}, #${ID.banner}, #${ID.diag}, #${ID.imgPreview}, #${ID.confirm}) :is(*, *::before, *::after) {
  box-sizing: border-box;
}
html body :is(#${ID.panel}, #${ID.reader}, #${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.relink}, #${ID.exclude}, #${ID.banner}, #${ID.diag}, #${ID.imgPreview}, #${ID.confirm}, #${ID.expStage}),
html body :is(#${ID.panel}, #${ID.reader}, #${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.relink}, #${ID.exclude}, #${ID.banner}, #${ID.diag}, #${ID.imgPreview}, #${ID.confirm}, #${ID.expStage}) * {
  text-shadow: none !important;
}
:is(#${ID.panel} .jzj-head, #${ID.panel} .jzj-toolbar, #${ID.panel} .jzj-status, #${ID.panel} .jzj-card-top, #${ID.panel} .jzj-card-foot, #${ID.panel} .jzj-col-head, #${ID.panel} .jzj-col-meta, #${ID.empty}, #${ID.reader} .jzj-rd-head, #${ID.reader} .jzj-aa-bar, #${ID.reader} .jzj-photo-bar, #${ID.reader} .jzj-exp-bar, #${ID.reader} .jzj-rd-foot, #${ID.reader} .jzj-rde-toggle, #${ID.reader} .jzj-rde-sec, #${ID.reader} .jzj-exw-bar, #${ID.reader} .jzj-exw-lead, #${ID.reader} .jzj-exw-fold, #${ID.cast} .jzj-dlg, #${ID.branch} .jzj-dlg, #${ID.relink} .jzj-dlg, #${ID.exclude} .jzj-dlg, #${ID.banner} .jzj-dlg, #${ID.diag} .jzj-dlg, #${ID.imgPreview} .jzj-dlg, #${ID.confirm} .jzj-dlg, #${ID.editor} .jzj-dlg-head, #${ID.editor} .jzj-field-lbl, #${ID.editor} .jzj-chip-box, #${ID.editor} .jzj-add-row, #${ID.editor} .jzj-body-entry, #${ID.editor} .jzj-dlg-foot, #${ID.editor} .jzj-rd-head, #${ID.editor} .jzj-rd-foot, #${ID.editor} .jzj-exw-bar, #${ID.editor} .jzj-exw-lead, #${ID.editor} .jzj-exw-fold) {
  font-family: system-ui, -apple-system, "PingFang SC", "HarmonyOS Sans SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
}

/* 3b. 四套固定主题静态变量表与零延迟原子瞬切锁（避免切换主题时 26 次内联写入与半透层过渡掉帧） */
:is(#${ID.panel}, #${ID.reader}, #${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.relink}, #${ID.exclude}, #${ID.banner}, #${ID.diag}, #${ID.imgPreview}, #${ID.confirm})[data-jzj-skin="white"] {
  ${buildStaticSkinVarsCss(FIXED_SKIN_PALETTES.white)}
}
:is(#${ID.panel}, #${ID.reader}, #${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.relink}, #${ID.exclude}, #${ID.banner}, #${ID.diag}, #${ID.imgPreview}, #${ID.confirm})[data-jzj-skin="rosemilk"] {
  ${buildStaticSkinVarsCss(FIXED_SKIN_PALETTES.rosemilk)}
}
:is(#${ID.panel}, #${ID.reader}, #${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.relink}, #${ID.exclude}, #${ID.banner}, #${ID.diag}, #${ID.imgPreview}, #${ID.confirm})[data-jzj-skin="paper"] {
  ${buildStaticSkinVarsCss(FIXED_SKIN_PALETTES.paper)}
}
:is(#${ID.panel}, #${ID.reader}, #${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.relink}, #${ID.exclude}, #${ID.banner}, #${ID.diag}, #${ID.imgPreview}, #${ID.confirm})[data-jzj-skin="dark"] {
  ${buildStaticSkinVarsCss(FIXED_SKIN_PALETTES.dark)}
}
:is(#${ID.panel}, #${ID.reader}, #${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.relink}, #${ID.exclude}, #${ID.banner}, #${ID.diag}, #${ID.imgPreview}, #${ID.confirm}).is-skin-switching,
:is(#${ID.panel}, #${ID.reader}, #${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.relink}, #${ID.exclude}, #${ID.banner}, #${ID.diag}, #${ID.imgPreview}, #${ID.confirm}).is-skin-switching :is(*, *::before, *::after) {
  transition: none !important;
}

/* 4. 主面板外壳（显式像素满屏零缝底罩 + 兼容宿主 body transform/filter + 阅读页覆盖时暂停底层模糊） */
#${ID.panel} {
  position: fixed !important;
  z-index: 2147483000 !important;
  display: none !important;
  align-items: center !important;
  justify-content: center !important;
  padding: max(12px, env(safe-area-inset-top)) calc(max(12px, env(safe-area-inset-right)) + 2px) calc(max(12px, env(safe-area-inset-bottom)) + 4px) max(12px, env(safe-area-inset-left)) !important;
  background: rgba(10, 10, 14, 0.42) !important;
  backdrop-filter: blur(6px) !important;
  -webkit-backdrop-filter: blur(6px) !important;
}
#${ID.panel}.is-blur-paused {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
#${ID.panel}.is-open { display: flex !important; }

#${ID.panel} .jzj-shell {
  position: relative;
  width: min(460px, 100%);
  height: min(82dvh, 720px);
  max-height: 100%;
  min-height: min(320px, 100%);
  display: flex;
  flex-direction: column;
  background: var(--jzj-glass) !important;
  color: var(--jzj-text) !important;
  border: none !important;
  border-radius: 12px !important;
  box-shadow: 0 20px 56px var(--jzj-shadow) !important;
  transform: translateZ(0);
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  overflow: hidden;
  font-size: 13px;
}

/* 顶部渐变融底自定义头图（100% 原比例铺宽不放大照片，按渐变范围向下自然羽化） */
.jzj-banner-layer {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  max-height: 220px;
  border-radius: 12px 12px 0 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
  opacity: 0;
  transform: translateZ(0);
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  contain: layout paint;
  -webkit-mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.94) 0%, rgba(0, 0, 0, 0.68) 42%, rgba(0, 0, 0, 0.22) 76%, rgba(0, 0, 0, 0) 100%);
  mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.94) 0%, rgba(0, 0, 0, 0.68) 42%, rgba(0, 0, 0, 0.22) 76%, rgba(0, 0, 0, 0) 100%);
}
.jzj-banner-layer:not(.is-active) {
  display: none !important;
}
.jzj-banner-img {
  width: 100% !important;
  height: auto !important;
  display: block !important;
  pointer-events: none;
  user-select: none;
}
#${ID.panel} .jzj-shell > *:not(.jzj-banner-layer),
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-card > *:not(.jzj-banner-layer) {
  position: relative;
  z-index: 1;
}

/* 5. 极简顶栏 */
#${ID.panel} .jzj-head {
  position: relative;
  z-index: 35 !important;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 13px 14px 8px;
  flex-shrink: 0;
}
#${ID.panel} .jzj-tabs {
  display: inline-flex;
  align-items: center;
  gap: 18px;
}
#${ID.panel} .jzj-tab {
  position: relative;
  padding: 3px 2px 7px !important;
  margin: 0 !important;
  border: none !important;
  background: transparent !important;
  color: var(--jzj-muted) !important;
  font-size: 14.5px !important;
  font-weight: 500 !important;
  letter-spacing: 0.03em;
  cursor: pointer;
  transition: color 0.16s ease;
}
#${ID.panel} .jzj-shell.is-has-banner .jzj-tab {
  color: var(--jzj-text) !important;
  opacity: 0.80;
}
#${ID.panel} .jzj-shell.is-has-banner .jzj-tab.is-active {
  opacity: 1;
}
#${ID.panel} .jzj-tab.is-active {
  color: var(--jzj-text) !important;
  font-weight: 700 !important;
}
#${ID.panel} .jzj-tab.is-active::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  width: 18px;
  height: 2.5px;
  border-radius: 2px;
  background: var(--jzj-accent);
}
#${ID.panel} .jzj-head-right { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
#${ID.panel} .jzj-icon-btn {
  width: 28px !important;
  height: 28px !important;
  padding: 0 !important;
  margin: 0 !important;
  border-radius: 6px !important;
  border: none !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-text) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer;
  transition: background-color 0.15s ease;
}
#${ID.panel} .jzj-shell.is-has-banner .jzj-icon-btn {
  background: var(--jzj-btn-hero-bg) !important;
  box-shadow: 0 1px 6px rgba(0, 0, 0, 0.06);
}

/* 更多菜单浮层 */
#${ID.panel} .jzj-menu-wrap { position: relative; z-index: 40; }
#${ID.panel} .jzj-popover {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 224px;
  padding: 12px;
  border-radius: 10px;
  background: var(--jzj-pop-bg) !important;
  box-shadow: 0 16px 42px var(--jzj-shadow), 0 0 0 1px var(--jzj-divider);
  display: flex;
  flex-direction: column;
  gap: 6px;
  z-index: 100 !important;
  opacity: 0;
  transform: translateY(4px) scale(0.98);
  pointer-events: none;
  visibility: hidden;
  transition: opacity 0.15s ease, transform 0.15s ease, visibility 0.15s ease;
}
#${ID.panel} .jzj-popover.is-open {
  opacity: 1;
  transform: translateY(0) scale(1);
  pointer-events: auto !important;
  visibility: visible;
}
#${ID.panel} .jzj-pop-lbl {
  font-size: 11.5px;
  color: var(--jzj-muted);
  font-weight: 600;
  padding: 0 2px 2px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
#${ID.panel} .jzj-skin-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 8px 10px;
  margin-bottom: 2px;
  border-bottom: 1px solid var(--jzj-divider);
}
#${ID.panel} .jzj-skin-dot {
  position: relative;
  width: 20px !important;
  height: 20px !important;
  padding: 0 !important;
  margin: 0 !important;
  border-radius: 50% !important;
  border: none !important;
  outline: none !important;
  box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.18) !important;
  cursor: pointer;
  flex-shrink: 0;
}
#${ID.panel} .jzj-skin-dot::before {
  content: "";
  position: absolute;
  inset: -5px;
  border-radius: 50%;
}
#${ID.panel} .jzj-skin-dot[data-active="true"] {
  box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.10), 0 0 0 2px var(--jzj-pop-bg), 0 0 0 3.3px var(--jzj-accent) !important;
}
#${ID.panel} .jzj-pop-item {
  width: 100% !important;
  height: 32px !important;
  padding: 0 10px !important;
  margin: 0 !important;
  border-radius: 7px !important;
  border: none !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-text) !important;
  font-size: 12px !important;
  font-weight: 500 !important;
  line-height: 1 !important;
  display: flex !important;
  align-items: center !important;
  gap: 8px !important;
  cursor: pointer;
  transition: background-color 0.14s ease;
}
#${ID.panel} .jzj-pop-item .jzj-pop-ico {
  width: 15px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--jzj-accent);
  flex-shrink: 0;
}

/* 6. 搜索与筛选区 */
#${ID.panel} .jzj-toolbar {
  padding: 4px 14px 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}
#${ID.panel} .jzj-search-row { display: flex; align-items: center; gap: 7px; width: 100%; }
#${ID.panel} .jzj-input-wrap { position: relative; flex: 1 1 0; min-width: 0; display: flex; align-items: center; }
html body #${ID.panel} input.jzj-input,
#${ID.panel} input.jzj-input {
  width: 100% !important;
  height: 34px !important;
  margin: 0 !important;
  padding: 0 30px 0 13px !important;
  border-radius: 999px !important;
  border: none !important;
  background: var(--jzj-card) !important;
  color: var(--jzj-text) !important;
  font-size: 12.5px !important;
  outline: none !important;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.03) !important;
  transition: background-color 0.18s ease, box-shadow 0.18s ease;
}
html body #${ID.panel} .jzj-shell.is-has-banner input.jzj-input,
#${ID.panel} .jzj-shell.is-has-banner input.jzj-input {
  background: var(--jzj-input-hero-bg) !important;
  box-shadow: 0 1px 8px rgba(0, 0, 0, 0.05) !important;
}
html body #${ID.panel} .jzj-shell.is-has-banner input.jzj-input:focus,
#${ID.panel} .jzj-shell.is-has-banner input.jzj-input:focus {
  background: var(--jzj-input-hero-focus) !important;
  box-shadow: 0 0 0 1.5px var(--jzj-accent-soft2) !important;
}
#${ID.panel} input.jzj-input:focus {
  background: var(--jzj-card-hover) !important;
  box-shadow: 0 0 0 1.5px var(--jzj-accent-soft2) !important;
}
#${ID.panel} .jzj-shell.is-has-banner .jzj-tag-btn:not(.is-on):not(.jzj-tag-btn--add):not(.jzj-tag-btn--clear) {
  background: color-mix(in srgb, var(--jzj-btn-hero-bg) 74%, transparent) !important;
}
#${ID.panel} .jzj-shell.is-has-banner .jzj-tag-btn--add {
  background: color-mix(in srgb, var(--jzj-accent-soft) 72%, var(--jzj-btn-hero-bg)) !important;
}
#${ID.panel} .jzj-shell.is-has-banner .jzj-tag-btn--clear {
  background: color-mix(in srgb, var(--jzj-danger-soft) 74%, var(--jzj-btn-hero-bg)) !important;
}
#${ID.panel} .jzj-shell.is-has-banner .jzj-f-exp-btn:not(.is-on) {
  background: color-mix(in srgb, var(--jzj-btn-hero-bg) 74%, transparent) !important;
  color: var(--jzj-text) !important;
}
#${ID.panel} .jzj-shell.is-has-banner .jzj-f-exp-btn.is-on {
  background: color-mix(in srgb, var(--jzj-accent-soft) 76%, var(--jzj-btn-hero-bg)) !important;
  color: var(--jzj-accent) !important;
}
#${ID.panel} input.jzj-input::placeholder { color: var(--jzj-muted) !important; opacity: 0.78 !important; }
#${ID.panel} .jzj-shell.is-has-banner input.jzj-input::placeholder {
  color: color-mix(in srgb, var(--jzj-text) 64%, var(--jzj-muted)) !important;
  opacity: 0.88 !important;
}
#${ID.panel} .jzj-input-clear {
  position: absolute;
  right: 7px;
  width: 20px !important;
  height: 20px !important;
  padding: 0 !important;
  margin: 0 !important;
  border: none !important;
  border-radius: 999px !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-muted) !important;
  display: none !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer;
}
#${ID.panel} .jzj-shell.is-has-banner .jzj-input-clear {
  background: var(--jzj-input-clear-hero) !important;
  color: var(--jzj-text) !important;
  opacity: 0.86;
}
#${ID.panel} .jzj-input-clear.is-show { display: inline-flex !important; }
#${ID.panel} .jzj-search-go {
  width: 34px !important;
  height: 34px !important;
  flex: 0 0 34px !important;
  padding: 0 !important;
  margin: 0 !important;
  border-radius: 8px !important;
  border: none !important;
  background: var(--jzj-accent) !important;
  color: var(--jzj-accent-ink) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer;
}
#${ID.panel} .jzj-search-go.is-hidden { display: none !important; }

#${ID.panel} .jzj-filter-bar { display: flex; flex-direction: column; gap: 5px; }
#${ID.panel} .jzj-filter-line {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
#${ID.panel} .jzj-filter-line.is-expanded { align-items: flex-start; }
#${ID.panel} .jzj-filter-row {
  flex: 0 0 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
  padding-bottom: 1px;
}
#${ID.panel} .jzj-filter-line > .jzj-filter-row { flex: 1 1 0; }
#${ID.panel} .jzj-filter-row::-webkit-scrollbar { display: none; }
#${ID.panel} .jzj-filter-line.is-expanded .jzj-filter-row {
  flex-wrap: wrap;
  overflow-x: hidden;
  overflow-y: auto;
  max-height: 111px;
  padding-bottom: 0;
  overscroll-behavior: contain;
  align-content: flex-start;
  -webkit-mask-image: none !important;
  mask-image: none !important;
}
#${ID.panel} .jzj-filter-row.jzj-fade-r {
  -webkit-mask-image: linear-gradient(to right, #000 0, #000 calc(100% - 20px), transparent 100%);
  mask-image: linear-gradient(to right, #000 0, #000 calc(100% - 20px), transparent 100%);
}
#${ID.panel} .jzj-filter-row.jzj-fade-l {
  -webkit-mask-image: linear-gradient(to right, transparent 0, #000 18px, #000 100%);
  mask-image: linear-gradient(to right, transparent 0, #000 18px, #000 100%);
}
#${ID.panel} .jzj-filter-row.jzj-fade-lr {
  -webkit-mask-image: linear-gradient(to right, transparent 0, #000 18px, #000 calc(100% - 20px), transparent 100%);
  mask-image: linear-gradient(to right, transparent 0, #000 18px, #000 calc(100% - 20px), transparent 100%);
}
#${ID.panel} .jzj-filter-lbl { font-size: 11px; line-height: 24px; color: var(--jzj-muted); white-space: nowrap; flex-shrink: 0; width: 26px; min-width: 26px; }
#${ID.panel} .jzj-f-exp-btn {
  width: 24px !important;
  height: 24px !important;
  padding: 0 !important;
  margin: 0 !important;
  border-radius: 6px !important;
  border: none !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-muted) !important;
  display: none !important;
  align-items: center !important;
  justify-content: center !important;
  flex-shrink: 0 !important;
  cursor: pointer;
}
#${ID.panel} .jzj-f-exp-btn.is-needed { display: inline-flex !important; }
#${ID.panel} .jzj-f-exp-btn.is-on { background: var(--jzj-accent-soft) !important; color: var(--jzj-accent) !important; }
#${ID.panel} .jzj-tag-btn {
  height: 24px !important;
  padding: 0 9px !important;
  margin: 0 !important;
  border-radius: 6px !important;
  border: none !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-text) !important;
  opacity: 0.86;
  font-size: 11.5px !important;
  font-weight: 500 !important;
  white-space: nowrap !important;
  flex-shrink: 0 !important;
  display: inline-flex !important;
  align-items: center !important;
  gap: 4px !important;
  cursor: pointer;
  line-height: 1 !important;
  transition: background-color 0.14s ease, color 0.14s ease, opacity 0.14s ease;
}
#${ID.panel} .jzj-tag-btn.is-on {
  background: var(--jzj-accent) !important;
  color: var(--jzj-accent-ink) !important;
  opacity: 1;
  font-weight: 600 !important;
}
#${ID.panel} .jzj-tag-btn--cast.is-on {
  background: var(--jzj-accent-soft2) !important;
  color: var(--jzj-text) !important;
  opacity: 1;
  font-weight: 600 !important;
}
#${ID.panel} .jzj-tag-btn--add {
  background: var(--jzj-accent-soft) !important;
  color: var(--jzj-accent) !important;
  opacity: 1;
  font-weight: 600 !important;
}
#${ID.panel} .jzj-tag-btn--clear {
  background: var(--jzj-danger-soft) !important;
  color: var(--jzj-danger) !important;
  opacity: 1;
}
#${ID.panel} .jzj-shell.is-has-banner .jzj-search-go,
#${ID.panel} .jzj-shell.is-has-banner .jzj-tag-btn.is-on {
  background: color-mix(in srgb, var(--jzj-accent) 82%, transparent) !important;
}
#${ID.panel} .jzj-shell.is-has-banner .jzj-tag-btn--cast.is-on {
  background: color-mix(in srgb, var(--jzj-accent-soft2) 86%, transparent) !important;
}
#${ID.panel} .jzj-shell.is-has-banner .jzj-card,
#${ID.panel} .jzj-shell.is-has-banner .jzj-col-card {
  background: var(--jzj-card-banner) !important;
  box-shadow: 0 1px 5px rgba(0, 0, 0, 0.042);
}

/* 7. 状态栏与滚动列表 */
#${ID.panel} .jzj-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 14px 4px;
  font-size: 11.5px;
  color: var(--jzj-muted);
  flex-shrink: 0;
}
#${ID.panel} .jzj-status-l { display: inline-flex; align-items: center; gap: 6px; min-width: 0; flex: 1 1 auto; }
#${ID.panel} #${ID.counter} { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 0 1 auto; }
#${ID.panel} .jzj-cnt-row { display: flex; align-items: center; gap: 5px; min-width: 0; }
#${ID.panel} .jzj-cnt-name { color: var(--jzj-text); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
#${ID.panel} .jzj-status-r { display: inline-flex; align-items: center; gap: 4.5px; flex-shrink: 0; }
#${ID.panel} .jzj-mini-btn {
  height: 22px !important;
  padding: 0 8px !important;
  margin: 0 !important;
  border-radius: 5px !important;
  border: none !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-muted) !important;
  font-size: 11px !important;
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 4px !important;
  cursor: pointer;
  white-space: nowrap;
}
#${ID.panel} .jzj-mini-btn.is-warn {
  background: var(--jzj-danger-soft) !important;
  color: var(--jzj-danger) !important;
  font-weight: 600 !important;
}
#${ID.panel} .jzj-back-btn {
  width: 28px !important;
  height: 26px !important;
  padding: 0 !important;
  margin: 0 !important;
  border-radius: 5px !important;
  border: none !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-text) !important;
  display: none !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer;
  flex-shrink: 0;
}
#${ID.panel} .jzj-back-btn.is-show { display: inline-flex !important; }

#${ID.results} {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  overflow-anchor: auto;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  transform: translateZ(0);
  contain: layout style;
  padding: 6px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
#${ID.results}:empty { flex: 0 0 auto; padding: 0; }
#${ID.empty} {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  text-align: center;
  color: var(--jzj-muted);
  font-size: 12px;
  padding: 24px 18px;
  line-height: 1.55;
}

/* 8. 片段卡片与无底细线操作图标 */
#${ID.panel} .jzj-card {
  background: var(--jzj-card);
  border: none;
  border-radius: 8px;
  padding: 10px 11px;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  gap: 6px;
  cursor: pointer;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.035);
}
#${ID.panel} .jzj-card-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
#${ID.panel} .jzj-card-title-grp { display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1 1 auto; }
#${ID.panel} .jzj-floor-badge {
  height: 19px;
  line-height: 1;
  font-size: 10.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  padding: 0 5.5px;
  border-radius: 5px;
  background: var(--jzj-accent-soft);
  color: var(--jzj-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
#${ID.panel} .jzj-card-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--jzj-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
#${ID.panel} .jzj-role-badge {
  height: 18px;
  line-height: 1;
  font-size: 10px;
  padding: 0 5.5px;
  border-radius: 4px;
  background: var(--jzj-tray);
  color: var(--jzj-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
#${ID.panel} .jzj-card-btns { display: inline-flex; align-items: center; gap: 3px; flex-shrink: 0; }
#${ID.panel} .jzj-cbtn {
  width: 30px !important;
  height: 28px !important;
  padding: 0 !important;
  margin: 0 !important;
  border-radius: 6px !important;
  border: none !important;
  background: transparent !important;
  color: var(--jzj-muted) !important;
  opacity: 0.56;
  font-size: 13.5px !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer;
  transition: opacity 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}
#${ID.panel} .jzj-cbtn:active {
  opacity: 1;
  color: var(--jzj-text) !important;
  background: var(--jzj-tray) !important;
}
#${ID.panel} .jzj-cbtn:disabled,
#${ID.panel} .jzj-cbtn.is-disabled { opacity: 0.22 !important; color: var(--jzj-muted) !important; cursor: not-allowed !important; background: transparent !important; }
#${ID.panel} .jzj-cbtn.is-on { color: var(--jzj-accent) !important; opacity: 1; }
#${ID.panel} .jzj-cbtn.is-danger-armed {
  width: auto !important;
  padding: 0 7px !important;
  opacity: 1 !important;
  background: var(--jzj-danger) !important;
  color: #ffffff !important;
  font-size: 10.5px !important;
  font-weight: 600 !important;
  line-height: 1 !important;
}

#${ID.panel} .jzj-snippet {
  font-size: 12px;
  line-height: 1.54;
  color: var(--jzj-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
#${ID.panel} mark { background: var(--jzj-hl); color: var(--jzj-text); border-radius: 3px; padding: 0 2px; font-weight: 600; }

#${ID.panel} .jzj-match-nav { display: none; align-items: center; justify-content: flex-end; gap: 6px; font-size: 11px; color: var(--jzj-muted); }
#${ID.panel} .jzj-match-nav.is-show { display: flex; }
#${ID.panel} .jzj-mnav-btn {
  width: 22px !important;
  height: 20px !important;
  padding: 0 !important;
  margin: 0 !important;
  border-radius: 5px !important;
  border: none !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-text) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer;
}
#${ID.panel} .jzj-mnav-btn:disabled { opacity: 0.35; }

#${ID.panel} .jzj-clip-body { display: flex; gap: 9px; align-items: flex-start; }
#${ID.panel} .jzj-clip-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
#${ID.panel} .jzj-note-line {
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--jzj-text);
  opacity: 0.9;
  border-left: 2px solid var(--jzj-accent);
  padding: 1px 0 1px 8px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
#${ID.panel} .jzj-clip-thumb {
  width: 54px;
  height: 54px;
  border-radius: 6px;
  object-fit: cover;
  object-position: center 20%;
  flex-shrink: 0;
  background: var(--jzj-tray);
}
#${ID.panel} .jzj-card-foot { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
#${ID.panel} .jzj-chip-cast {
  height: 19px;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1;
  padding: 0 6.5px;
  border-radius: 5px;
  background: var(--jzj-accent-soft);
  color: var(--jzj-accent);
  display: inline-flex;
  align-items: center;
  gap: 3.5px;
  white-space: nowrap;
}
#${ID.panel} .jzj-chip-tag {
  height: 19px;
  font-size: 10.5px;
  line-height: 1;
  padding: 0 6.5px;
  border-radius: 5px;
  background: var(--jzj-tray);
  color: var(--jzj-muted);
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
}
#${ID.panel} .jzj-chip-more {
  height: 19px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--jzj-tray);
  color: var(--jzj-muted);
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
}
#${ID.panel} .jzj-chip-branch {
  height: 19px;
  font-size: 10px;
  line-height: 19px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--jzj-badge-bg);
  color: var(--jzj-badge-ink);
  display: inline-block;
  vertical-align: middle;
  white-space: nowrap;
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
}
#${ID.panel} .jzj-card-time { margin-left: auto; font-size: 10.5px; color: var(--jzj-muted); font-variant-numeric: tabular-nums; }

/* 9. 合集角色卡片 */
#${ID.panel} .jzj-col-card {
  display: flex;
  align-items: flex-start;
  flex-shrink: 0;
  gap: 11px;
  padding: 11px;
  border-radius: 8px;
  background: var(--jzj-card);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.035);
  cursor: pointer;
  transition: background-color 0.14s ease;
}
#${ID.panel} .jzj-col-avatar {
  width: 52px;
  height: 52px;
  border-radius: 6px;
  object-fit: cover;
  object-position: center 20%;
  flex-shrink: 0;
  background: var(--jzj-tray);
}
#${ID.panel} .jzj-col-fallback {
  width: 52px;
  height: 52px;
  border-radius: 6px;
  background: var(--jzj-accent-soft);
  color: var(--jzj-accent);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 17px;
  font-weight: 700;
  flex-shrink: 0;
}
#${ID.panel} .jzj-col-body { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
#${ID.panel} .jzj-col-head { display: flex; align-items: center; gap: 6px; }
#${ID.panel} .jzj-col-name {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--jzj-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
#${ID.panel} .jzj-col-num {
  height: 18px;
  line-height: 1;
  font-size: 10.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--jzj-accent-soft);
  color: var(--jzj-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
#${ID.panel} .jzj-col-unlinked-btn {
  height: 18px !important;
  line-height: 1 !important;
  padding: 0 6px !important;
  margin: 0 !important;
  border-radius: 5px !important;
  border: none !important;
  background: var(--jzj-danger-soft) !important;
  color: var(--jzj-danger) !important;
  font-size: 10.5px !important;
  font-weight: 600 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 3px !important;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
#${ID.panel} .jzj-col-date {
  margin-left: auto;
  font-size: 10.5px;
  color: var(--jzj-muted);
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}
#${ID.panel} .jzj-col-quote {
  font-size: 11.5px;
  line-height: 1.46;
  color: var(--jzj-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
#${ID.panel} .jzj-col-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin-top: 1px; }

/* 10. 分层弹窗体系 */
#${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.relink}, #${ID.exclude}, #${ID.banner}, #${ID.diag}, #${ID.imgPreview}, #${ID.confirm} {
  position: fixed !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  padding: max(12px, env(safe-area-inset-top)) calc(max(12px, env(safe-area-inset-right)) + 2px) calc(max(12px, env(safe-area-inset-bottom)) + 4px) max(12px, env(safe-area-inset-left)) !important;
  background: rgba(10, 10, 14, 0.50) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
#${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.exclude}, #${ID.banner}, #${ID.diag} { z-index: 2147483020 !important; }
#${ID.relink} { z-index: 2147483025 !important; }
#${ID.imgPreview} { z-index: 2147483030 !important; }
#${ID.confirm} { z-index: 2147483040 !important; }

#${ID.editor} .jzj-dlg, #${ID.cast} .jzj-dlg, #${ID.branch} .jzj-dlg, #${ID.relink} .jzj-dlg, #${ID.exclude} .jzj-dlg, #${ID.banner} .jzj-dlg, #${ID.diag} .jzj-dlg, #${ID.imgPreview} .jzj-dlg, #${ID.confirm} .jzj-dlg {
  width: min(430px, 100%);
  max-height: 100%;
  background: var(--jzj-glass) !important;
  color: var(--jzj-text) !important;
  border: none !important;
  border-radius: 12px !important;
  box-shadow: 0 20px 54px var(--jzj-shadow) !important;
  transform: translateZ(0);
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  font-size: 12.5px;
}
#${ID.cast} .jzj-dlg { width: min(360px, 100%); max-height: min(84dvh, 100%); }
#${ID.branch} .jzj-dlg, #${ID.relink} .jzj-dlg, #${ID.exclude} .jzj-dlg { width: min(406px, 100%); max-height: min(84dvh, 100%); }
html body .jzj-br-sec input.jzj-f-input {
  background: color-mix(in srgb, var(--jzj-tray) 45%, var(--jzj-bg)) !important;
  box-shadow: inset 0 0 0 1px var(--jzj-divider) !important;
}
html body .jzj-br-sec input.jzj-f-input:focus {
  box-shadow: 0 0 0 1.5px var(--jzj-accent-soft2) !important;
}
.jzj-ex-opt {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 7px 9px;
  border-radius: 7px;
  background: var(--jzj-tray);
  cursor: pointer;
  text-align: left;
  width: 100% !important;
  border: none !important;
  margin: 0 !important;
  color: var(--jzj-text) !important;
  transition: background-color 0.14s ease;
}
.jzj-ex-opt.is-on { background: var(--jzj-accent-soft); }
.jzj-ex-opt .jzj-chk-box { margin-top: 1px; }
.jzj-ex-opt-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1 1 auto; }
.jzj-ex-opt-title { font-size: 12px; font-weight: 600; color: var(--jzj-text); line-height: 1.35; }
.jzj-ex-opt-sub { font-size: 10.5px; color: var(--jzj-muted); line-height: 1.4; }
.jzj-ex-chip {
  display: inline-flex;
  align-items: center;
  height: 24px;
  border-radius: 6px;
  background: var(--jzj-tray);
  color: var(--jzj-text);
  padding: 0 3px 0 8px;
  gap: 3px;
  font-size: 11.5px;
  line-height: 1;
}
.jzj-ex-chip--tag {
  background: var(--jzj-accent-soft);
}
.jzj-ex-chip-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  color: var(--jzj-accent);
  opacity: 0.86;
}
.jzj-ex-chip-del {
  width: 18px !important;
  height: 18px !important;
  padding: 0 !important;
  margin: 0 !important;
  border: none !important;
  border-radius: 4px !important;
  background: transparent !important;
  color: var(--jzj-muted) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer;
  opacity: 0.76;
}
#${ID.banner} .jzj-dlg { width: min(380px, 100%); padding: 14px; gap: 11px; overflow-y: auto; overscroll-behavior: contain; }
#${ID.diag} .jzj-dlg { width: min(410px, 100%); max-height: min(84dvh, 100%); }
.jzj-diag-pre {
  margin: 0 !important;
  padding: 10px 11px !important;
  border-radius: 8px !important;
  background: var(--jzj-card) !important;
  color: var(--jzj-text) !important;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
  font-size: 11px !important;
  line-height: 1.55 !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  user-select: text !important;
  -webkit-user-select: text !important;
}
#${ID.imgPreview} .jzj-dlg { width: min(560px, 100%); max-height: min(90dvh, 100%); }
#${ID.confirm} .jzj-dlg { width: min(335px, 100%); padding: 16px; gap: 12px; overflow-y: auto; overscroll-behavior: contain; }

.jzj-dlg-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--jzj-divider);
  flex-shrink: 0;
}
.jzj-dlg-title { font-size: 13.5px; font-weight: 700; color: var(--jzj-text); display: inline-flex; align-items: center; gap: 6px; }
.jzj-dlg-close {
  width: 26px !important;
  height: 26px !important;
  padding: 0 !important;
  margin: 0 !important;
  border: none !important;
  border-radius: 6px !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-muted) !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer;
}
.jzj-dlg-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}
.jzj-dlg-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-top: 1px solid var(--jzj-divider);
  flex-shrink: 0;
}
.jzj-dlg-foot > .jzj-hint { min-width: 0; flex: 1 1 80px; }
.jzj-dlg-foot-r { display: inline-flex; gap: 7px; margin-left: auto; }

.jzj-field { display: flex; flex-direction: column; gap: 5px; }
.jzj-field-lbl { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; font-weight: 600; color: var(--jzj-text); }
.jzj-hint { font-size: 10.5px; font-weight: 400; color: var(--jzj-muted); }

html body input.jzj-f-input,
html body textarea.jzj-f-area {
  width: 100% !important;
  margin: 0 !important;
  padding: 8px 10px !important;
  border-radius: 7px !important;
  border: none !important;
  background: var(--jzj-card) !important;
  color: var(--jzj-text) !important;
  font-size: 12.5px !important;
  line-height: 1.45 !important;
  outline: none !important;
  box-shadow: none !important;
}
html body input.jzj-f-input:focus,
html body textarea.jzj-f-area:focus {
  box-shadow: 0 0 0 1.5px var(--jzj-accent-soft2) !important;
}
html body textarea.jzj-f-area { min-height: 58px !important; resize: vertical !important; }
html body textarea.jzj-f-area.jzj-f-area--note {
  min-height: 34px !important;
  height: 34px;
  max-height: 128px;
  padding: 7px 10px !important;
  resize: none !important;
  overflow-y: hidden;
  transition: height 0.14s ease, box-shadow 0.14s ease;
}

html body #${ID.banner} input[type="range"].jzj-range,
html body #${ID.reader} input[type="range"].jzj-range {
  -webkit-appearance: none !important;
  appearance: none !important;
  width: 100% !important;
  height: 5px !important;
  margin: 7px 0 !important;
  padding: 0 !important;
  border-radius: 999px !important;
  background: linear-gradient(to right, var(--jzj-accent-soft2) 0%, var(--jzj-accent-soft2) var(--jzj-range-pct, 50%), var(--jzj-accent-soft) var(--jzj-range-pct, 50%), var(--jzj-accent-soft) 100%) !important;
  box-shadow: none !important;
  filter: none !important;
  outline: none !important;
  border: none !important;
  cursor: pointer;
}
html body #${ID.banner} input[type="range"].jzj-range::-webkit-slider-runnable-track,
html body #${ID.reader} input[type="range"].jzj-range::-webkit-slider-runnable-track {
  -webkit-appearance: none !important;
  appearance: none !important;
  width: 100% !important;
  height: 5px !important;
  border-radius: 999px !important;
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  filter: none !important;
}
html body #${ID.banner} input[type="range"].jzj-range::-moz-range-track,
html body #${ID.reader} input[type="range"].jzj-range::-moz-range-track {
  width: 100% !important;
  height: 5px !important;
  border-radius: 999px !important;
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
}
html body #${ID.banner} input[type="range"].jzj-range::-webkit-slider-thumb,
html body #${ID.reader} input[type="range"].jzj-range::-webkit-slider-thumb {
  -webkit-appearance: none !important;
  appearance: none !important;
  width: 16px !important;
  height: 16px !important;
  margin-top: -5.5px !important;
  border-radius: 999px !important;
  background-color: var(--jzj-accent) !important;
  background-image: none !important;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.14) !important;
  border: 2.5px solid var(--jzj-pop-bg) !important;
  filter: none !important;
  opacity: 1 !important;
  cursor: pointer;
}
html body #${ID.banner} input[type="range"].jzj-range::-moz-range-thumb,
html body #${ID.reader} input[type="range"].jzj-range::-moz-range-thumb {
  width: 16px !important;
  height: 16px !important;
  border-radius: 999px !important;
  background-color: var(--jzj-accent) !important;
  background-image: none !important;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.14) !important;
  border: 2.5px solid var(--jzj-pop-bg) !important;
  filter: none !important;
  opacity: 1 !important;
  cursor: pointer;
}

.jzj-chip-box { display: flex; flex-wrap: wrap; gap: 5px; }
#${ID.exclude} .jzj-chip-box { max-height: 111px; overflow-y: auto; overscroll-behavior: contain; align-content: flex-start; }
.jzj-lbl-cnt { font-size: 10.5px; font-weight: 500; color: var(--jzj-accent); margin-left: 4px; font-variant-numeric: tabular-nums; }
.jzj-chip-box--ed {
  align-content: flex-start;
}
.jzj-chip-box--ed.is-empty { display: none !important; }
.jzj-add-row.is-collapsed { display: none !important; }
.jzj-ed-tail-btn {
  height: 25px !important;
  padding: 0 8.5px !important;
  margin: 0 !important;
  border-radius: 6px !important;
  border: none !important;
  background: var(--jzj-accent-soft) !important;
  color: var(--jzj-accent) !important;
  font-size: 11.5px !important;
  font-weight: 600 !important;
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 3.5px !important;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.jzj-ed-tail-btn.is-on {
  background: var(--jzj-accent-soft2) !important;
  color: var(--jzj-accent) !important;
}
.jzj-ed-tail-btn--fold {
  background: var(--jzj-tray) !important;
  color: var(--jzj-muted) !important;
  font-weight: 500 !important;
}
#${ID.reader} .jzj-rde-chips .jzj-ed-tail-btn {
  height: 24px !important;
  border-radius: 5px !important;
  font-size: 11px !important;
}
.jzj-chip-box--modal {
  max-height: 175px;
  overflow-y: auto;
  overscroll-behavior: contain;
  align-content: flex-start;
}
.jzj-split-chip {
  display: inline-flex;
  align-items: stretch;
  height: 25px;
  border-radius: 6px;
  background: var(--jzj-tray);
  color: var(--jzj-text);
  overflow: hidden;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.jzj-split-chip.is-on { background: var(--jzj-accent); color: var(--jzj-accent-ink); }
.jzj-split-chip--cast.is-on { background: var(--jzj-accent-soft2); color: var(--jzj-text); font-weight: 600; }
.jzj-split-main {
  height: 100% !important;
  border: none !important;
  background: transparent !important;
  color: inherit !important;
  padding: 0 6px 0 8px !important;
  margin: 0 !important;
  font-size: 11.5px !important;
  font-weight: 500 !important;
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  gap: 4px !important;
  cursor: pointer;
  white-space: nowrap;
}
.jzj-split-del {
  height: 100% !important;
  border: none !important;
  border-left: 1px solid color-mix(in srgb, currentColor 16%, transparent) !important;
  background: transparent !important;
  color: inherit !important;
  padding: 0 8px 0 7px !important;
  margin: 0 !important;
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer;
  opacity: 0.78;
}
.jzj-add-row { display: flex; gap: 6px; align-items: center; }
.jzj-add-row input.jzj-f-input { height: 31px !important; padding: 0 9px !important; font-size: 12px !important; }

.jzj-btn {
  height: 31px !important;
  padding: 0 13px !important;
  margin: 0 !important;
  border-radius: 6px !important;
  border: none !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-text) !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  line-height: 1 !important;
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 5px !important;
}
.jzj-btn--pri { background: var(--jzj-accent) !important; color: var(--jzj-accent-ink) !important; }
.jzj-btn--danger { background: var(--jzj-danger-soft) !important; color: var(--jzj-danger) !important; }

.jzj-body-entry {
  width: 100% !important;
  min-height: 36px !important;
  padding: 8px 11px !important;
  margin: 2px 0 0 !important;
  border-radius: 8px !important;
  border: none !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-text) !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  cursor: pointer;
  text-align: left !important;
  transition: background-color 0.14s ease;
}
.jzj-body-entry-main {
  font-size: 12px;
  font-weight: 500;
  line-height: 1.2;
  color: var(--jzj-text);
  font-variant-numeric: tabular-nums;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.jzj-body-entry-act {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1;
  color: var(--jzj-accent);
  flex-shrink: 0;
  white-space: nowrap;
}

.jzj-ed-roll-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 6px 5px 10px;
  margin: 0 0 1px;
  border-radius: 8px;
  background: var(--jzj-tray);
}
.jzj-ed-roll-lbl {
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
  color: var(--jzj-muted);
  white-space: nowrap;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}
.jzj-ed-roll-pills {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  -ms-overflow-style: none;
  touch-action: pan-x;
}
.jzj-ed-roll-pills::-webkit-scrollbar { display: none; }
.jzj-ed-roll-pill {
  height: 24px !important;
  padding: 0 8.5px !important;
  margin: 0 !important;
  border: none !important;
  border-radius: 6px !important;
  background: transparent !important;
  color: var(--jzj-muted) !important;
  font-size: 11.5px !important;
  font-weight: 600 !important;
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  flex-shrink: 0 !important;
  white-space: nowrap !important;
  cursor: pointer;
  touch-action: manipulation;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.jzj-ed-roll-pill.is-on {
  background: var(--jzj-accent) !important;
  color: var(--jzj-accent-ink) !important;
}

#${ID.editor}.is-body-step [data-ed-meta-card] { display: none !important; }
#${ID.editor}:not(.is-body-step) [data-ed-body-card] { display: none !important; }
#${ID.editor}.is-body-step .jzj-rd-card { height: min(86dvh, 780px); max-height: 100%; }

:is(#${ID.reader}, #${ID.editor}) .jzj-rd-body.is-edit-ws {
  padding: 12px 13px 16px;
}
.jzj-exw-pane.is-hidden { display: none !important; }
.jzj-exw-dock {
  padding: 7px 13px;
  border-bottom: 1px solid var(--jzj-divider);
  flex-shrink: 0;
}
.jzj-exw-dock.is-hidden { display: none !important; }
.jzj-exw-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 9px;
  margin: 0;
  border-radius: 7px;
  background: var(--jzj-tray);
}
.jzj-exw-stat {
  font-size: 11px;
  font-weight: 600;
  color: var(--jzj-text);
  font-variant-numeric: tabular-nums;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.jzj-exw-acts { display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; }
.jzj-mini-act {
  height: 21px !important;
  padding: 0 7px !important;
  margin: 0 !important;
  border-radius: 5px !important;
  border: none !important;
  background: var(--jzj-card) !important;
  color: var(--jzj-text) !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer;
  white-space: nowrap;
}
.jzj-exw-flow {
  display: flex;
  flex-direction: column;
  font-size: 13px;
}
.jzj-exw-item {
  width: 100%;
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  user-select: none;
}
.jzj-exw-item.is-off .jzj-exw-full { display: none; }
.jzj-exw-item:not(.is-off) .jzj-exw-fold { display: none; }
.jzj-exw-full {
  display: block;
  padding: 1px 0;
  margin: 0 0 9px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--jzj-text);
  text-align: justify;
  text-justify: inter-ideograph;
  word-break: break-word;
  quotes: none;
}
.jzj-exw-item:last-child .jzj-exw-full { margin-bottom: 0; }
.jzj-exw-lead {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-right: 6px;
  vertical-align: 1px;
}
.jzj-exw-lead .jzj-chk-box {
  width: 14px;
  height: 14px;
  border-radius: 3.5px;
}
.jzj-exw-num {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--jzj-muted);
  font-variant-numeric: tabular-nums;
}
.jzj-exw-p {
  display: inline;
  font-size: 13px;
  line-height: 1.6;
  color: var(--jzj-text);
  quotes: none;
}
.jzj-exw-p * { quotes: none; }
.jzj-exw-p q::before, .jzj-exw-p q::after { content: '' !important; }
.jzj-exw-p q { color: var(--jzj-quote) !important; }
:is(#${ID.reader}, #${ID.editor})[data-jzj-skin="auto"] .jzj-exw-p q[style*="--jzj-q-custom"] { color: var(--jzj-q-custom) !important; }
.jzj-exw-p :is(em, i) { color: color-mix(in srgb, var(--jzj-text) 82%, var(--jzj-muted)) !important; }
.jzj-exw-fold {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 9px;
  margin: 0 0 7px;
  border-radius: 6px;
  background: var(--jzj-tray);
  color: var(--jzj-muted);
  opacity: 0.68;
  transition: opacity 0.14s ease, background-color 0.14s ease;
}
.jzj-exw-item:last-child .jzj-exw-fold { margin-bottom: 0; }
.jzj-exw-snip {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 11.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.jzj-exw-restore {
  font-size: 11px;
  font-weight: 600;
  color: var(--jzj-accent);
  flex-shrink: 0;
}

.jzj-floor-img-strip { display: flex; gap: 7px; overflow-x: auto; padding: 2px 0; }
.jzj-floor-img-pick {
  position: relative;
  width: 62px;
  height: 62px;
  border-radius: 6px;
  overflow: hidden;
  flex-shrink: 0;
  cursor: pointer;
  opacity: 0.45;
  transition: opacity 0.15s ease, box-shadow 0.15s ease;
}
.jzj-floor-img-pick.is-picked { opacity: 1; box-shadow: 0 0 0 2px var(--jzj-accent); }
.jzj-floor-img-pick img { width: 100%; height: 100%; object-fit: cover; display: block; }
.jzj-floor-img-check {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 17px;
  height: 17px;
  border-radius: 4px;
  background: var(--jzj-accent);
  color: var(--jzj-accent-ink);
  display: none;
  align-items: center;
  justify-content: center;
}
.jzj-floor-img-pick.is-picked .jzj-floor-img-check { display: flex; }

.jzj-br-sec { display: flex; flex-direction: column; gap: 7px; padding: 10px; border-radius: 8px; background: var(--jzj-card); }
.jzj-br-item { display: flex; flex-direction: column; gap: 4px; }
.jzj-br-meta-line { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; padding: 0 2px; }
.jzj-br-badges { display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; }
.jzj-br-count { font-size: 10.5px; color: var(--jzj-muted); padding: 2px 6px; border-radius: 5px; background: var(--jzj-tray); white-space: nowrap; font-variant-numeric: tabular-nums; }
.jzj-br-merge-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 9px; border-radius: 7px; background: var(--jzj-tray); font-size: 12px; }
.jzj-br-merge-row.is-target { background: var(--jzj-accent-soft); }
.jzj-br-pick-btn {
  flex: 1 1 auto !important;
  min-width: 0 !important;
  border: none !important;
  background: transparent !important;
  color: var(--jzj-text) !important;
  padding: 0 !important;
  margin: 0 !important;
  display: inline-flex !important;
  align-items: center !important;
  gap: 8px !important;
  cursor: pointer;
  text-align: left;
  font-size: 12px !important;
}
.jzj-chk-box {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  background: var(--jzj-card);
  box-shadow: inset 0 0 0 1.25px var(--jzj-divider);
  color: var(--jzj-accent-ink);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background-color 0.14s ease, box-shadow 0.14s ease;
}
.jzj-chk-box.is-on {
  background: var(--jzj-accent);
  box-shadow: none;
}
.jzj-br-target-btn { height: 22px !important; padding: 0 8px !important; border-radius: 5px !important; border: none !important; background: var(--jzj-card) !important; color: var(--jzj-muted) !important; font-size: 10.5px !important; font-weight: 600 !important; cursor: pointer; flex-shrink: 0; }
.jzj-br-target-btn.is-on { background: var(--jzj-accent) !important; color: var(--jzj-accent-ink) !important; }

.jzj-banner-preview {
  position: relative;
  width: 100%;
  height: 122px;
  border-radius: 8px;
  background: var(--jzj-bg);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--jzj-muted);
  font-size: 11.5px;
  overflow: hidden;
  touch-action: none;
  user-select: none;
}
.jzj-banner-preview.is-draggable { cursor: ns-resize; }
.jzj-banner-prev-wrap {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  overflow: hidden;
  pointer-events: none;
  -webkit-mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.94) 0%, rgba(0, 0, 0, 0.68) 42%, rgba(0, 0, 0, 0.22) 76%, rgba(0, 0, 0, 0) 100%);
  mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.94) 0%, rgba(0, 0, 0, 0.68) 42%, rgba(0, 0, 0, 0.22) 76%, rgba(0, 0, 0, 0) 100%);
}
.jzj-banner-prev-wrap img {
  width: 100% !important;
  height: auto !important;
  display: block !important;
  pointer-events: none;
}
.jzj-banner-prev-tip {
  position: absolute;
  bottom: 6px;
  right: 8px;
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--jzj-pop-bg);
  color: var(--jzj-muted);
  font-size: 10px;
  pointer-events: none;
  box-shadow: 0 2px 8px var(--jzj-shadow);
}

/* 方案 A：按住滑轨或拖动取景时实时透视背后真实主面板 */
#${ID.banner}.is-peeking {
  background: transparent !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
#${ID.banner}.is-peeking .jzj-dlg {
  background: transparent !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
#${ID.banner}.is-peeking .jzj-dlg > *:not(.is-peek-active) {
  opacity: 0 !important;
  pointer-events: none !important;
}
#${ID.banner}.is-peeking .jzj-dlg > .is-peek-active {
  background: var(--jzj-pop-bg);
  border-radius: 9px;
  padding: 8px 11px;
  box-shadow: 0 8px 24px var(--jzj-shadow);
}
#${ID.banner}.is-peeking .jzj-banner-preview.is-peek-active {
  background: transparent !important;
  box-shadow: none !important;
  padding: 0 !important;
}
#${ID.banner}.is-peeking .jzj-banner-preview.is-peek-active .jzj-banner-prev-wrap {
  opacity: 0 !important;
}

.jzj-rl-list { display: flex; flex-direction: column; gap: 6px; max-height: 240px; overflow-y: auto; overscroll-behavior: contain; padding-right: 1px; }
.jzj-rl-item {
  width: 100% !important;
  padding: 7px 9px !important;
  margin: 0 !important;
  border-radius: 8px !important;
  border: none !important;
  background: var(--jzj-card) !important;
  color: var(--jzj-text) !important;
  display: flex !important;
  align-items: center !important;
  gap: 9px !important;
  cursor: pointer;
  text-align: left;
  transition: background-color 0.14s ease, box-shadow 0.14s ease;
}
.jzj-rl-item.is-picked {
  background: var(--jzj-accent-soft) !important;
  box-shadow: inset 0 0 0 1.5px var(--jzj-accent) !important;
}
.jzj-rl-av { width: 34px; height: 34px; border-radius: 6px; object-fit: cover; object-position: center 20%; flex-shrink: 0; background: var(--jzj-tray); }
.jzj-rl-fb { width: 34px; height: 34px; border-radius: 6px; background: var(--jzj-accent-soft); color: var(--jzj-accent); font-size: 13px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
.jzj-rl-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.jzj-rl-name-row { display: flex; align-items: center; gap: 5px; min-width: 0; }
.jzj-rl-name { font-size: 12.5px; font-weight: 600; color: var(--jzj-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.jzj-rl-sub { font-size: 10.5px; color: var(--jzj-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.jzj-rl-badge { font-size: 10px; font-weight: 600; padding: 1px 5px; border-radius: 4px; background: var(--jzj-accent-soft2); color: var(--jzj-accent); flex-shrink: 0; }

.jzj-imgprev-stage {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0;
  display: block;
  background: transparent;
}
.jzj-imgprev-stage img {
  width: 100%;
  height: auto;
  border-radius: 0;
  display: block;
  box-shadow: none;
  -webkit-touch-callout: default !important;
  user-select: auto !important;
}

/* 11. 沉浸阅读弹窗 */
#${ID.reader} {
  position: fixed !important;
  z-index: 2147483010 !important;
  display: none !important;
  align-items: center !important;
  justify-content: center !important;
  padding: max(12px, env(safe-area-inset-top)) calc(max(12px, env(safe-area-inset-right)) + 2px) calc(max(12px, env(safe-area-inset-bottom)) + 4px) max(12px, env(safe-area-inset-left)) !important;
  background: rgba(10, 10, 14, 0.52) !important;
  backdrop-filter: blur(6px) !important;
  -webkit-backdrop-filter: blur(6px) !important;
}
#${ID.reader}.is-open { display: flex !important; }
#${ID.reader}.is-blur-paused {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-card {
  position: relative;
  width: min(560px, 100%);
  max-height: 100%;
  background: var(--jzj-glass) !important;
  color: var(--jzj-text) !important;
  border: none !important;
  border-radius: 12px !important;
  box-shadow: 0 22px 58px var(--jzj-shadow) !important;
  transform: translateZ(0);
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
#${ID.reader} .jzj-rd-drawers {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  position: relative;
  z-index: 15 !important;
}
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-head {
  position: relative;
  z-index: 35 !important;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  padding: 9px 11px;
  border-bottom: 1px solid var(--jzj-divider);
  flex-shrink: 0;
}
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-pos {
  font-size: 11.5px;
  line-height: 1;
  color: var(--jzj-muted);
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
  flex-shrink: 0;
}
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-card.is-has-banner .jzj-rd-pos {
  height: 24px;
  padding: 0 7.5px;
  border-radius: 5px;
  background: var(--jzj-btn-hero-bg);
  color: var(--jzj-text);
}
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-tools { display: inline-flex; align-items: center; gap: 4px; flex-wrap: nowrap; flex-shrink: 0; }
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-btn {
  height: 27px !important;
  min-width: 27px !important;
  padding: 0 7px !important;
  margin: 0 !important;
  border-radius: 6px !important;
  border: none !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-text) !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 4px !important;
  cursor: pointer;
  white-space: nowrap;
}
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-card.is-has-banner .jzj-rd-btn:not(.is-on):not(.jzj-rd-btn--pri) {
  background: var(--jzj-btn-hero-bg) !important;
  box-shadow: 0 1px 5px rgba(0, 0, 0, 0.06);
}
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-btn.is-on { background: var(--jzj-accent-soft2) !important; color: var(--jzj-accent) !important; font-weight: 600 !important; }
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-card.is-has-banner .jzj-rd-btn.is-on {
  background: color-mix(in srgb, var(--jzj-accent) 84%, var(--jzj-bg)) !important;
  color: var(--jzj-accent-ink) !important;
}
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-btn:disabled,
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-btn.is-disabled { opacity: 0.30 !important; color: var(--jzj-muted) !important; cursor: not-allowed !important; }
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-btn--pri { background: var(--jzj-accent) !important; color: var(--jzj-accent-ink) !important; font-weight: 600 !important; padding: 0 11px !important; }
/* Aa 下嵌式两行阅读排版横条（字号 + 题头居中/左齐 + 阅读专属字体，零遮挡正文标题） */
#${ID.reader} .jzj-aa-bar {
  display: none;
  position: relative;
  flex-direction: column;
  gap: 6px;
  padding: 9px 12px;
  background: var(--jzj-tray);
  border-bottom: 1px solid var(--jzj-divider);
  font-size: 11.5px;
  flex-shrink: 0;
  overflow: visible;
  z-index: 25;
}
#${ID.reader} .jzj-aa-bar.is-open { display: flex; }
#${ID.reader} .jzj-aa-align-grp { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
#${ID.reader} .jzj-aa-align-grp .jzj-exp-lbl { width: auto; min-width: 0; }
#${ID.reader} .jzj-aa-pills { display: inline-flex; align-items: center; gap: 5px; }
#${ID.reader} .jzj-fs-ctrl { display: inline-flex; align-items: center; gap: 3px; flex-shrink: 0; }
#${ID.reader} .jzj-fs-ctrl--exp { margin-left: auto; }
#${ID.reader} .jzj-fs-step {
  width: 27px !important;
  height: 23px !important;
  padding: 0 !important;
  margin: 0 !important;
  border-radius: 5px !important;
  border: none !important;
  background: var(--jzj-card) !important;
  color: var(--jzj-text) !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer;
}
#${ID.reader} .jzj-fs-step:disabled { opacity: 0.32 !important; cursor: not-allowed !important; }
#${ID.reader} .jzj-fs-val {
  min-width: 22px;
  text-align: center;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--jzj-muted);
  user-select: none;
}

#${ID.reader} .jzj-photo-bar {
  display: none;
  flex-direction: column;
  gap: 7px;
  padding: 9px 12px 10px;
  background: var(--jzj-tray);
  border-bottom: 1px solid var(--jzj-divider);
  font-size: 11.5px;
  flex-shrink: 0;
  z-index: 4;
}
#${ID.reader} .jzj-photo-bar.is-open { display: flex; }
#${ID.reader} .jzj-pbar-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
#${ID.reader} .jzj-pbar-grp { display: inline-flex; align-items: center; gap: 5px; }
#${ID.reader} .jzj-pbar-row { display: flex; align-items: center; gap: 8px; }
#${ID.reader} .jzj-pbar-row.is-hidden { display: none; }
#${ID.reader} .jzj-pbar-row .jzj-exp-lbl { flex: 0 0 auto; }
#${ID.reader} .jzj-pbar-row .jzj-range { flex: 1 1 auto; min-width: 0; margin: 2px 0 !important; }
#${ID.reader} .jzj-pbar-end {
  flex: 0 0 auto;
  font-size: 11px;
  color: var(--jzj-muted);
  white-space: nowrap;
  user-select: none;
}
#${ID.reader} .jzj-pbar-val {
  flex: 0 0 32px;
  width: 32px;
  text-align: right;
  font-size: 11px;
  color: var(--jzj-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  user-select: none;
}

:is(#${ID.reader}, #${ID.editor}) .jzj-rd-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  overflow-anchor: none;
  -webkit-overflow-scrolling: touch;
  touch-action: manipulation;
  transform: translateZ(0);
  contain: layout style;
  padding: 20px 20px 24px;
}
#${ID.reader} .jzj-rd-paper { position: relative; }

/* 融底图层绝对定位：日常阅读无眉标时留出 56px 顶部画面呼吸窗（叠合 body 20px 共 76px） */
#${ID.reader} .jzj-rd-body:not(.is-export-preview) .jzj-rd-paper.is-has-hero { padding-top: 56px; }

.jzj-clip-hero {
  position: absolute;
  top: -20px;
  left: -20px;
  right: -20px;
  max-height: 360px;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
  transform: translateZ(0);
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
}
#${ID.reader} .jzj-rd-body:not(.is-export-preview) .jzj-clip-hero {
  -webkit-mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.92) 0%, rgba(0, 0, 0, 0.72) 34%, rgba(0, 0, 0, 0.30) 68%, rgba(0, 0, 0, 0) 100%);
  mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.92) 0%, rgba(0, 0, 0, 0.72) 34%, rgba(0, 0, 0, 0.30) 68%, rgba(0, 0, 0, 0) 100%);
}
#${ID.reader} .jzj-rd-body:not(.is-export-preview) .jzj-clip-hero-fade { display: none; }

#${ID.reader} .jzj-rd-body.is-export-preview .jzj-clip-hero,
.jzj-exp-stage .jzj-clip-hero {
  top: 0;
  left: 0;
  right: 0;
  max-height: 380px;
  border-radius: 12px 12px 0 0;
}
.jzj-clip-hero img {
  width: 100% !important;
  height: auto !important;
  display: block !important;
  opacity: 0.88;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  will-change: transform;
}
.jzj-clip-hero-fade {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to bottom,
    rgba(0, 0, 0, 0) 0%,
    var(--exp-hero-soft) 34%,
    var(--exp-hero-mid) 68%,
    var(--exp-card-bg) 100%
  );
}
#${ID.reader} .jzj-rd-paper > *:not(.jzj-clip-hero),
.jzj-exp-stage .jzj-exp-paper > *:not(.jzj-clip-hero) {
  position: relative;
  z-index: 1;
}

/* 画幅模式：纯净无框无阴影（7px 克制微圆角，与题记组或正文保持疏密节奏） */
.jzj-photo-wide {
  width: 100%;
  aspect-ratio: 16 / 9;
  margin: 0 auto 22px;
  border-radius: 7px;
  overflow: hidden;
  background: transparent;
}
#${ID.reader} .jzj-rd-paper.is-has-note .jzj-photo-wide,
.jzj-exp-stage .jzj-exp-paper.is-has-note .jzj-photo-wide {
  margin-bottom: 16px;
}
.jzj-photo-wide img {
  width: 100% !important;
  height: 100% !important;
  object-fit: cover !important;
  object-position: center 25%;
  display: block !important;
  transform: translateZ(0);
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
}

/* 扉页题头组“上紧下松”排版韵律：标题→标签 10px，标签→随记 13px，随记→正文 26px */
#${ID.reader} .jzj-rd-title {
  margin: 0 0 20px;
  text-align: center;
  font-size: calc(var(--jzj-fs, 15px) + 3.5px);
  font-weight: 700;
  line-height: 1.42;
  color: var(--jzj-text);
  letter-spacing: 0.03em;
}
#${ID.reader} .jzj-rd-paper.is-has-wide .jzj-rd-title,
#${ID.reader} .jzj-rd-paper.is-has-note .jzj-rd-title {
  margin-bottom: 14px;
}
#${ID.reader} .jzj-rd-paper.is-has-tags .jzj-rd-title {
  margin-bottom: 10px;
}
/* 阅读页与导出卡共享扉页人物/标签分层排版：<=4 单行精致排列，>4 自动拆为人物行 + #标签行，圆点后置杜绝换行行首悬空孤点 */
#${ID.reader} .jzj-rd-tags {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  margin-bottom: 20px;
  font-size: 11px;
  line-height: 1.48;
  color: color-mix(in srgb, var(--jzj-accent) 78%, var(--jzj-text));
  letter-spacing: 0.04em;
}
#${ID.reader} .jzj-hdr-tags-row,
.jzj-exp-stage .jzj-hdr-tags-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  row-gap: 4px;
  column-gap: 0;
  max-width: 100%;
}
#${ID.reader} .jzj-hdr-tags-row--inline,
.jzj-exp-stage .jzj-hdr-tags-row--inline { column-gap: 9px; }
#${ID.reader} .jzj-hdr-tags-row--hash,
.jzj-exp-stage .jzj-hdr-tags-row--hash { column-gap: 9px; opacity: 0.92; }
#${ID.reader} .jzj-hdr-cast,
.jzj-exp-stage .jzj-hdr-cast,
#${ID.reader} .jzj-hdr-tag,
.jzj-exp-stage .jzj-hdr-tag {
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
  font-weight: 500;
}
#${ID.reader} .jzj-hdr-cast.has-dot::after,
.jzj-exp-stage .jzj-hdr-cast.has-dot::after {
  content: "";
  display: inline-block;
  width: 3px;
  height: 3px;
  border-radius: 999px;
  background: currentColor;
  opacity: 0.44;
  margin: 0 7px;
  flex-shrink: 0;
}
#${ID.reader} .jzj-hdr-tags-row--inline .jzj-hdr-cast.has-dot::after,
.jzj-exp-stage .jzj-hdr-tags-row--inline .jzj-hdr-cast.has-dot::after {
  margin-left: 7px;
  margin-right: -2px;
}
#${ID.reader} .jzj-rd-paper.is-has-note .jzj-rd-tags { margin-bottom: 13px; }
#${ID.reader} .jzj-rd-paper.is-has-wide .jzj-rd-tags { margin-bottom: 14px; }
/* 方案 A：无底框杂志引言风随记（居中题记配柔和引号 SVG，与正文拉开 26px 呼吸停顿） */
#${ID.reader} .jzj-rd-note {
  margin: 0 auto 26px;
  max-width: 90%;
  padding: 0 6px;
  background: transparent;
  border: none;
  text-align: center;
  font-size: calc(var(--jzj-fs, 15px) - 1.5px);
  line-height: 1.72;
  color: color-mix(in srgb, var(--jzj-accent) 62%, var(--jzj-text));
  letter-spacing: 0.02em;
}
#${ID.reader} .jzj-note-q {
  display: inline-flex;
  align-items: center;
  color: var(--jzj-accent);
  opacity: 0.56;
  vertical-align: 0.14em;
}
#${ID.reader} .jzj-note-q--l,
.jzj-exp-stage .jzj-note-q--l { margin-right: 6px; }
#${ID.reader} .jzj-note-q--r,
.jzj-exp-stage .jzj-note-q--r { margin-left: 6px; }
#${ID.reader} .jzj-rd-note-txt,
.jzj-exp-stage .jzj-exp-note-txt { white-space: pre-wrap; word-break: break-word; }
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-msg { font-size: var(--jzj-fs, 15px) !important; line-height: 1.84; color: var(--jzj-text); text-align: justify; text-justify: inter-ideograph; word-break: break-word; quotes: none; padding: 0 !important; margin: 0 !important; max-width: 100% !important; }
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-msg :is(p, li, blockquote) { font-size: inherit; }
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-msg p { margin: 0 0 0.9em; text-align: justify; text-justify: inter-ideograph; }
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-msg p:last-child { margin-bottom: 0; }
#${ID.reader} .jzj-rd-msg mark { background: var(--jzj-hl); color: var(--jzj-text); border-radius: 3px; padding: 0 2.5px; font-weight: 600; }
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-msg * { quotes: none; }
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-msg q::before, :is(#${ID.reader}, #${ID.editor}) .jzj-rd-msg q::after,
.jzj-exp-stage .jzj-exp-msg q::before, .jzj-exp-stage .jzj-exp-msg q::after { content: '' !important; }
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-body:not(.is-export-preview) .jzj-rd-msg q { color: var(--jzj-quote) !important; }
:is(#${ID.reader}, #${ID.editor})[data-jzj-skin="auto"] .jzj-rd-body:not(.is-export-preview) .jzj-rd-msg q[style*="--jzj-q-custom"] { color: var(--jzj-q-custom) !important; }
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-body:not(.is-export-preview) .jzj-rd-msg :is(em, i) { color: color-mix(in srgb, var(--jzj-text) 82%, var(--jzj-muted)) !important; }
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-msg :is(q, em, i, strong, b, font),
.jzj-exp-stage .jzj-exp-msg :is(q, em, i, strong, b, font) { color: var(--exp-text) !important; }
#${ID.reader} .jzj-rd-body.is-export-preview.is-quote-on .jzj-rd-msg q,
.jzj-exp-stage.is-quote-on .jzj-exp-msg q { color: var(--exp-quote) !important; }
#${ID.reader} .jzj-rd-body.is-export-preview.is-quote-on[data-exp-theme="auto"] .jzj-rd-msg q[style*="--jzj-q-custom"],
.jzj-exp-stage.is-quote-on[data-exp-theme="auto"] .jzj-exp-msg q[style*="--jzj-q-custom"] { color: var(--jzj-q-custom) !important; }
#${ID.reader} .jzj-rd-msg:not(.is-raw-inspect) svg { max-width: 100% !important; max-height: 48px !important; width: auto; height: auto; }
#${ID.reader} .jzj-rd-msg.is-raw-inspect svg { max-width: 100%; height: auto; }
#${ID.reader} .jzj-raw-fe-frame { width: 100% !important; border: none !important; display: block !important; background: transparent !important; min-height: 56px; margin: 8px 0; overflow: hidden; }
#${ID.reader} .jzj-rd-msg .mes_img_container { display: flex; justify-content: center; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
#${ID.reader} .jzj-rd-msg .mes_img_container img { max-width: 100%; height: auto; border-radius: 4px; }
#${ID.reader} .jzj-rd-msg .mes_img_container button,
#${ID.reader} .jzj-rd-msg .mes_img_container .menu_button,
#${ID.reader} .jzj-rd-msg .mes_img_container .mes_img_controls,
#${ID.reader} .jzj-rd-msg .mes_img_container .mes_buttons { display: none !important; }
#${ID.reader} .jzj-rd-meta {
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px solid var(--jzj-divider);
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
  color: var(--jzj-muted);
}
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 12px;
  border-top: 1px solid var(--jzj-divider);
  flex-shrink: 0;
}
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-nav {
  flex: 1 1 0;
  height: 32px !important;
  margin: 0 !important;
  padding: 0 10px !important;
  border-radius: 7px !important;
  border: none !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-text) !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 6px !important;
  cursor: pointer;
}
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-nav:disabled { opacity: 0.34; cursor: not-allowed; }
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-nav--pri { background: var(--jzj-accent) !important; color: var(--jzj-accent-ink) !important; }

#${ID.reader} .jzj-rde-title { width: 100% !important; margin: 0 0 12px !important; padding: 8px 11px !important; border-radius: 7px !important; border: none !important; background: var(--jzj-card) !important; color: var(--jzj-text) !important; font-size: 15.5px !important; font-weight: 700 !important; text-align: center !important; outline: none !important; }
#${ID.reader} .jzj-rde-toggle {
  width: 100% !important;
  height: 30px !important;
  margin: 0 0 8px !important;
  padding: 0 10px !important;
  border-radius: 7px !important;
  border: none !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-muted) !important;
  font-size: 11.5px !important;
  font-weight: 600 !important;
  line-height: 1 !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  cursor: pointer;
}
#${ID.reader} .jzj-rde-sec { display: flex; flex-direction: column; gap: 7px; margin-bottom: 12px; padding: 10px; border-radius: 8px; background: var(--jzj-card); }
#${ID.reader} .jzj-rde-sec.is-collapsed { display: none; }
html body #${ID.reader} .jzj-rde-sec :is(input.jzj-f-input, textarea.jzj-f-area) {
  background: color-mix(in srgb, var(--jzj-tray) 45%, var(--jzj-bg)) !important;
  box-shadow: none !important;
}
html body #${ID.reader} .jzj-rde-sec :is(input.jzj-f-input, textarea.jzj-f-area):focus {
  box-shadow: 0 0 0 1.5px var(--jzj-accent-soft2) !important;
}
#${ID.reader} .jzj-rde-lbl-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
#${ID.reader} .jzj-rde-lbl { font-size: 11px; font-weight: 600; color: var(--jzj-muted); }
#${ID.reader} .jzj-rde-chips { display: flex; flex-wrap: wrap; gap: 5px; align-content: flex-start; }
#${ID.reader} .jzj-rde-chips.is-empty { display: none !important; }
#${ID.reader} .jzj-rde-chip { height: 24px !important; padding: 0 9px !important; border-radius: 5px !important; border: none !important; background: var(--jzj-tray) !important; color: var(--jzj-text) !important; font-size: 11px !important; line-height: 1 !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; gap: 4px !important; cursor: pointer; }
#${ID.reader} .jzj-rde-chip.is-on { background: var(--jzj-accent) !important; color: var(--jzj-accent-ink) !important; font-weight: 600 !important; }
#${ID.reader} .jzj-rde-chip--cast.is-on { background: var(--jzj-accent-soft2) !important; color: var(--jzj-text) !important; font-weight: 600 !important; }
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-msg.is-editing {
  min-height: 220px;
  padding: 10px 11px !important;
  border-radius: 8px;
  background: var(--jzj-card);
  font-size: 13px !important;
  line-height: 1.6 !important;
  outline: none;
}
:is(#${ID.reader}, #${ID.editor}) .jzj-rd-msg.is-editing p { margin: 0 0 0.68em; }

/* 12. 存图导出工具栏（底色自然融入当前面板，选中胶囊联动所选主题色）与离屏卡片 */
#${ID.reader} .jzj-exp-bar {
  display: none;
  position: relative;
  flex-direction: column;
  gap: 6px;
  padding: 9px 12px;
  background: color-mix(in srgb, var(--jzj-bg) 86%, var(--jzj-tray));
  border-bottom: 1px solid var(--jzj-divider);
  font-size: 11.5px;
  flex-shrink: 0;
  overflow: visible;
  z-index: 25;
}
#${ID.reader} .jzj-exp-bar.is-open { display: flex; }
#${ID.reader} .jzj-exp-row { display: flex; align-items: center; gap: 6px; flex-wrap: nowrap; }
#${ID.reader} .jzj-exp-pills { flex: 1 1 0; min-width: 0; display: flex; align-items: center; flex-wrap: wrap; gap: 5px; }
#${ID.reader} .jzj-exp-mask-row { display: none; }
#${ID.reader} .jzj-exp-mask-row.is-show { display: flex; }
#${ID.reader} .jzj-exp-lbl { font-size: 11px; color: var(--jzj-muted); width: 26px; min-width: 26px; flex-shrink: 0; line-height: 23px; }
#${ID.reader} .jzj-exp-pill { height: 23px !important; padding: 0 8px !important; margin: 0 !important; border-radius: 5px !important; border: none !important; background: var(--jzj-card) !important; color: var(--jzj-text) !important; opacity: 0.86; font-size: 11px !important; line-height: 1 !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; cursor: pointer; white-space: nowrap; }
@media (max-width: 382px) {
  #${ID.reader} .jzj-exp-bar .jzj-exp-pills { gap: 4px; }
  #${ID.reader} .jzj-exp-bar .jzj-exp-pill { padding: 0 6.5px !important; }
  #${ID.reader} .jzj-exp-bar [data-rd-png] { padding: 0 8px !important; }
}
#${ID.reader} .jzj-exp-pill.is-on { background: var(--jzj-accent) !important; color: var(--jzj-accent-ink) !important; opacity: 1; font-weight: 600 !important; }
#${ID.reader} .jzj-exp-bar .jzj-exp-pill.is-on { background: var(--exp-bar-accent, var(--jzj-accent)) !important; color: var(--exp-bar-ink, var(--jzj-accent-ink)) !important; }
#${ID.reader} .jzj-exp-bar .jzj-rd-btn--pri { background: var(--exp-bar-accent, var(--jzj-accent)) !important; color: var(--exp-bar-ink, var(--jzj-accent-ink)) !important; }
#${ID.reader} .jzj-exp-pill--danger { background: var(--jzj-danger-soft) !important; color: var(--jzj-danger) !important; opacity: 1; }
html body #${ID.reader} input.jzj-exp-input {
  flex: 1 1 130px !important;
  min-width: 0 !important;
  height: 26px !important;
  padding: 0 8px !important;
  border-radius: 6px !important;
  border: none !important;
  background: var(--jzj-card) !important;
  color: var(--jzj-text) !important;
  font-size: 11.5px !important;
  outline: none !important;
}
#${ID.reader} .jzj-exp-row--font {
  position: relative;
  z-index: 15;
}
#${ID.reader} .jzj-font-select {
  position: relative;
  flex: 1 1 130px;
  min-width: 0;
  display: flex;
}
#${ID.reader} .jzj-font-trigger {
  width: 100% !important;
  flex: 1 1 auto !important;
  min-width: 0 !important;
  height: 26px !important;
  padding: 0 9px !important;
  margin: 0 !important;
  border-radius: 6px !important;
  border: none !important;
  background: var(--jzj-card) !important;
  color: var(--jzj-text) !important;
  font-size: 11.5px !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 6px !important;
  cursor: pointer;
}
#${ID.reader} .jzj-font-menu {
  display: none;
  position: absolute;
  top: calc(100% + 5px);
  left: 0;
  right: 0;
  z-index: 80;
  flex-direction: column;
  gap: 3px;
  padding: 5px;
  margin: 0;
  border-radius: 8px;
  background: var(--jzj-pop-bg, var(--jzj-bg));
  box-shadow: 0 12px 32px var(--jzj-shadow), inset 0 0 0 1px var(--jzj-divider);
  max-height: 176px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
#${ID.reader} .jzj-font-menu.is-open { display: flex; }
#${ID.reader} .jzj-font-opt {
  width: 100% !important;
  min-height: 25px !important;
  padding: 3px 8px !important;
  margin: 0 !important;
  border: none !important;
  border-radius: 5px !important;
  background: transparent !important;
  color: var(--jzj-text) !important;
  font-size: 11.5px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  text-align: left;
  cursor: pointer;
}
#${ID.reader} .jzj-font-opt.is-on {
  background: var(--jzj-accent-soft) !important;
  color: var(--jzj-accent) !important;
  font-weight: 600 !important;
}
#${ID.reader} .jzj-exp-rows { display: flex; flex-direction: column; gap: 6px; }
#${ID.reader} .jzj-exp-bar.is-collapsed { padding: 7px 12px; overflow: hidden; }
#${ID.reader} .jzj-exp-bar.is-collapsed .jzj-exp-rows { display: none !important; }
#${ID.reader} .jzj-exp-act { display: none; align-items: center; justify-content: space-between; gap: 8px; }
#${ID.reader} .jzj-exp-bar.is-collapsed .jzj-exp-act { display: flex; }
#${ID.reader} .jzj-exp-fold-mini {
  height: 23px !important;
  padding: 0 7px !important;
  margin: 0 !important;
  border-radius: 5px !important;
  border: none !important;
  background: var(--jzj-card) !important;
  color: var(--jzj-muted) !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 3px !important;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
#${ID.reader} .jzj-exp-fold-btn {
  height: 27px !important;
  padding: 0 9px !important;
  margin: 0 !important;
  border-radius: 6px !important;
  border: none !important;
  background: var(--jzj-card) !important;
  color: var(--jzj-text) !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  gap: 5px !important;
  cursor: pointer;
  min-width: 0;
  max-width: calc(100% - 96px);
}
#${ID.reader} .jzj-exp-fold-ico { display: inline-flex; align-items: center; color: var(--jzj-muted); flex-shrink: 0; }
#${ID.reader} .jzj-exp-sum {
  display: none;
  font-weight: 400;
  color: var(--jzj-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
#${ID.reader} .jzj-exp-bar.is-collapsed .jzj-exp-sum { display: inline; }

.jzj-exp-stage {
  position: fixed !important;
  left: -9999px !important;
  top: 0 !important;
  bottom: auto !important;
  right: auto !important;
  width: 360px;
  height: auto !important;
  padding: 16px !important;
  background: var(--exp-outer-bg) !important;
  color: var(--exp-text) !important;
  pointer-events: none !important;
  z-index: -1 !important;
  -webkit-font-smoothing: antialiased;
}
.jzj-exp-stage.is-pseudo-materialized *::before,
.jzj-exp-stage.is-pseudo-materialized *::after {
  content: none !important;
  display: none !important;
}
.jzj-exp-stage.is-unframed {
  padding: 0 !important;
  background: var(--exp-card-bg) !important;
}
.jzj-exp-stage * { box-sizing: border-box; quotes: none; }
.jzj-exp-stage .jzj-exp-paper {
  position: relative;
  overflow: hidden;
  background: var(--exp-card-bg);
  border-radius: 12px;
  padding: 24px 24px 20px;
  box-shadow: 0 10px 28px var(--exp-shadow);
  display: flex;
  flex-direction: column;
}
.jzj-exp-stage.is-unframed .jzj-exp-paper {
  border-radius: 0 !important;
  box-shadow: none !important;
  padding: 26px 24px 22px;
}
.jzj-exp-stage.is-unframed .jzj-clip-hero { border-radius: 0 !important; }
/* 融底头图天头解耦：开启眉标时眉标贴顶角（20~22px），将 48px 画面呼吸窗留给眉标与主标题之间；关闭眉标时保留 68~70px 顶部画面留白 */
.jzj-exp-stage .jzj-exp-paper.is-has-hero:not(.is-no-head),
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-paper.is-has-hero:not(.is-no-head) {
  padding-top: 20px;
}
.jzj-exp-stage.is-unframed .jzj-exp-paper.is-has-hero:not(.is-no-head),
#${ID.reader} .jzj-rd-body.is-export-preview.is-unframed .jzj-rd-paper.is-has-hero:not(.is-no-head) {
  padding-top: 22px;
}
.jzj-exp-stage .jzj-exp-paper.is-has-hero.is-no-head,
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-paper.is-has-hero.is-no-head {
  padding-top: 68px;
}
.jzj-exp-stage.is-unframed .jzj-exp-paper.is-has-hero.is-no-head,
#${ID.reader} .jzj-rd-body.is-export-preview.is-unframed .jzj-rd-paper.is-has-hero.is-no-head {
  padding-top: 70px;
}

/* 去掉天头眉标下方通栏横线，清冷浮于四角；融底模式下在眉标下方留出 48px 主体显影窗 */
.jzj-exp-stage .jzj-exp-eyebrow,
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-exp-eyebrow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 10.5px;
  letter-spacing: 0.06em;
  color: var(--exp-muted);
  margin-bottom: 18px;
}
.jzj-exp-stage .jzj-exp-paper.is-has-hero .jzj-exp-eyebrow,
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-paper.is-has-hero .jzj-exp-eyebrow {
  margin-bottom: 48px;
}
.jzj-exp-stage .jzj-exp-brand,
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-exp-brand {
  font-weight: 600;
  color: var(--exp-muted);
  letter-spacing: 0.1em;
  white-space: nowrap;
  flex-shrink: 0;
}
.jzj-exp-stage .jzj-exp-title {
  margin: 0 0 20px;
  text-align: center;
  font-size: calc(var(--exp-fs, 15px) + 4px);
  font-weight: 700;
  line-height: 1.42;
  color: var(--exp-text);
  letter-spacing: 0.03em;
}
.jzj-exp-stage .jzj-exp-paper.is-has-wide .jzj-exp-title,
.jzj-exp-stage .jzj-exp-paper.is-has-note .jzj-exp-title {
  margin-bottom: 14px;
}
.jzj-exp-stage .jzj-exp-paper.is-has-tags .jzj-exp-title {
  margin-bottom: 10px;
}

/* 导出卡去胶囊纯文字细标（与阅读页共享双层分层与后置圆点规则） */
.jzj-exp-stage .jzj-exp-tags {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  margin-bottom: 20px;
  font-size: 11px;
  line-height: 1.48;
  color: color-mix(in srgb, var(--exp-accent) 82%, var(--exp-text));
  letter-spacing: 0.04em;
}
.jzj-exp-stage .jzj-exp-paper.is-has-note .jzj-exp-tags { margin-bottom: 13px; }
.jzj-exp-stage .jzj-exp-paper.is-has-wide .jzj-exp-tags { margin-bottom: 14px; }

.jzj-exp-stage .jzj-exp-note {
  margin: 0 auto 26px;
  max-width: 90%;
  padding: 0 6px;
  background: transparent;
  border: none;
  text-align: center;
  font-size: calc(var(--exp-fs, 15px) - 1.5px);
  line-height: 1.72;
  color: color-mix(in srgb, var(--exp-accent) 64%, var(--exp-text));
  letter-spacing: 0.02em;
}
.jzj-exp-stage .jzj-note-q { display: inline-flex; align-items: center; color: var(--exp-accent); opacity: 0.56; vertical-align: 0.14em; }
.jzj-exp-stage .jzj-exp-msg { font-size: var(--exp-fs, 15px) !important; line-height: 1.88 !important; color: var(--exp-text) !important; text-align: justify; text-justify: inter-ideograph; word-break: break-word; padding: 0 !important; margin: 0 !important; max-width: 100% !important; }
.jzj-exp-stage .jzj-exp-msg :is(p, li, blockquote) { font-size: inherit; line-height: inherit; }
.jzj-exp-stage .jzj-exp-msg p { margin: 0 0 0.9em; text-align: justify; text-justify: inter-ideograph; }
.jzj-exp-stage .jzj-exp-msg p:last-child { margin-bottom: 0; }
.jzj-exp-stage .jzj-exp-msg .mes_img_container { display: flex; justify-content: center; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.jzj-exp-stage .jzj-exp-msg .mes_img_container img { max-width: 100%; height: auto; border-radius: 6px; }

.jzj-vinyl-prog {
  margin-top: 22px;
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 10px;
  color: var(--exp-muted);
  font-variant-numeric: tabular-nums;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  white-space: nowrap;
}
.jzj-vinyl-track { position: relative; flex: 1 1 auto; height: 2px; border-radius: 2px; background: var(--exp-border); }
.jzj-vinyl-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 2px; background: var(--exp-accent); }
.jzj-vinyl-dot {
  position: absolute;
  top: 50%;
  width: 6.5px;
  height: 6.5px;
  border-radius: 999px;
  background: var(--exp-accent);
  transform: translate(-50%, -50%);
  box-shadow: 0 0 0 2.5px var(--exp-accent-soft);
}

/* 底部页脚：开启进度条时去掉重复横线，未开进度条时仅留极淡分割线 */
.jzj-exp-stage .jzj-exp-footer,
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-exp-footer {
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px solid var(--exp-border);
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 12px !important;
  font-size: 10.5px;
  color: var(--exp-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap !important;
}
.jzj-exp-stage .jzj-exp-paper.is-has-prog .jzj-exp-footer,
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-paper.is-has-prog .jzj-exp-footer {
  margin-top: 10px;
  padding-top: 2px;
  border-top: none !important;
}
.jzj-exp-stage .jzj-exp-footer > span,
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-exp-footer > span {
  white-space: nowrap !important;
  flex-shrink: 0 !important;
}

/* 现代左对齐画报版式（is-align-left） */
.jzj-exp-stage.is-align-left .jzj-exp-eyebrow,
#${ID.reader} .jzj-rd-body.is-export-preview.is-align-left .jzj-exp-eyebrow {
  justify-content: flex-start;
  gap: 0;
}
.jzj-exp-stage.is-align-left .jzj-exp-eyebrow .jzj-exp-brand::before,
#${ID.reader} .jzj-rd-body.is-export-preview.is-align-left .jzj-exp-eyebrow .jzj-exp-brand::before {
  content: "";
  display: inline-block;
  width: 3px;
  height: 3px;
  border-radius: 999px;
  background: currentColor;
  opacity: 0.46;
  vertical-align: middle;
  margin: 0 8px;
}
.jzj-exp-stage.is-align-left .jzj-exp-title,
#${ID.reader} .jzj-rd-body.is-export-preview.is-align-left .jzj-rd-title {
  text-align: left !important;
  font-size: calc(var(--exp-fs, var(--jzj-fs, 15px)) + 6px);
}
#${ID.reader} .jzj-rd-body:not(.is-export-preview).is-rd-align-left .jzj-rd-title {
  text-align: left !important;
  font-size: calc(var(--jzj-fs, 15px) + 5.5px);
}
.jzj-exp-stage.is-align-left .jzj-exp-tags,
#${ID.reader} .jzj-rd-body.is-export-preview.is-align-left .jzj-rd-tags,
#${ID.reader} .jzj-rd-body:not(.is-export-preview).is-rd-align-left .jzj-rd-tags {
  align-items: flex-start !important;
}
.jzj-exp-stage.is-align-left .jzj-hdr-tags-row,
#${ID.reader} .jzj-rd-body.is-export-preview.is-align-left .jzj-hdr-tags-row,
#${ID.reader} .jzj-rd-body:not(.is-export-preview).is-rd-align-left .jzj-hdr-tags-row {
  justify-content: flex-start !important;
}
.jzj-exp-stage.is-align-left .jzj-exp-note,
#${ID.reader} .jzj-rd-body.is-export-preview.is-align-left .jzj-rd-note,
#${ID.reader} .jzj-rd-body:not(.is-export-preview).is-rd-align-left .jzj-rd-note {
  text-align: left !important;
  margin-left: 0 !important;
  margin-right: 0 !important;
  max-width: 100% !important;
  padding-left: 0 !important;
  padding-right: 0 !important;
}
.jzj-exp-stage.is-align-left .jzj-exp-footer,
#${ID.reader} .jzj-rd-body.is-export-preview.is-align-left .jzj-exp-footer {
  justify-content: flex-start !important;
  gap: 14px !important;
}

/* 存图实时预览态（100% 同步导出配色、去胶囊标签、满铺无外框与留白） */
#${ID.reader} .jzj-rd-body.is-export-preview { background: var(--exp-outer-bg) !important; padding: 16px !important; }
#${ID.reader} .jzj-rd-body.is-export-preview.is-unframed { background: var(--exp-card-bg) !important; padding: 0 !important; }
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-paper { overflow: hidden; background: var(--exp-card-bg); border-radius: 12px; padding: 24px 24px 20px; box-shadow: 0 10px 28px var(--exp-shadow); color: var(--exp-text); }
#${ID.reader} .jzj-rd-body.is-export-preview.is-unframed .jzj-rd-paper { border-radius: 0 !important; box-shadow: none !important; padding: 26px 24px 22px; }
#${ID.reader} .jzj-rd-body.is-export-preview.is-unframed .jzj-clip-hero { border-radius: 0 !important; }
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-title { color: var(--exp-text); font-size: calc(var(--exp-fs, 15px) + 4px); }
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-tags {
  color: color-mix(in srgb, var(--exp-accent) 82%, var(--exp-text));
}
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-note {
  background: transparent;
  color: color-mix(in srgb, var(--exp-accent) 64%, var(--exp-text));
  font-size: calc(var(--exp-fs, 15px) - 1.5px);
}
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-note-q { color: var(--exp-accent); }
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-msg { font-size: var(--exp-fs, 15px) !important; color: var(--exp-text) !important; line-height: 1.88 !important; padding: 0 !important; margin: 0 !important; max-width: 100% !important; }
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-msg :is(p, li, blockquote) { font-size: inherit; line-height: inherit; }
#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-meta { display: none; }
#${ID.reader} .jzj-rd-body:not(.is-export-preview) .jzj-exp-eyebrow,
#${ID.reader} .jzj-rd-body:not(.is-export-preview) .jzj-vinyl-prog,
#${ID.reader} .jzj-rd-body:not(.is-export-preview) .jzj-exp-footer { display: none; }

/* 阅读与导出字体多重 ID 最高权重隔离（彻底免疫字体管理器与美化主题 html body * !important 全局字体污染） */
html body #${ID.reader}#${ID.reader}#${ID.reader} .jzj-rd-body:not(.is-export-preview) .jzj-rd-paper.jzj-has-rd-font,
html body #${ID.reader}#${ID.reader}#${ID.reader} .jzj-rd-body:not(.is-export-preview) .jzj-rd-paper.jzj-has-rd-font *:not(code):not(pre):not(.katex):not(.katex *):not([class*="fa-"]):not([class*="icon"]) {
  font-family: var(--rd-font) !important;
}
html body #${ID.reader}#${ID.reader}#${ID.reader} .jzj-rd-body:not(.is-export-preview) .jzj-rd-paper.jzj-has-rd-font :is(code, pre) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
}
html body #${ID.reader}#${ID.reader}#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-paper.jzj-has-exp-font,
html body #${ID.reader}#${ID.reader}#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-paper.jzj-has-exp-font *:not(.jzj-vinyl-prog):not(.jzj-vinyl-prog *):not(code):not(pre):not(.katex):not(.katex *):not([class*="fa-"]):not([class*="icon"]),
html body #${ID.expStage}#${ID.expStage}#${ID.expStage}.jzj-exp-stage.jzj-has-exp-font,
html body #${ID.expStage}#${ID.expStage}#${ID.expStage}.jzj-exp-stage.jzj-has-exp-font *:not(.jzj-vinyl-prog):not(.jzj-vinyl-prog *):not(code):not(pre):not(.katex):not(.katex *):not([class*="fa-"]):not([class*="icon"]) {
  font-family: var(--exp-font) !important;
}
html body #${ID.reader}#${ID.reader}#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-paper.jzj-has-exp-font :is(.jzj-vinyl-prog, .jzj-vinyl-prog *, code, pre),
html body #${ID.expStage}#${ID.expStage}#${ID.expStage}.jzj-exp-stage :is(.jzj-vinyl-prog, .jzj-vinyl-prog *, code, pre) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
}
html body #${ID.reader}#${ID.reader}#${ID.reader} .jzj-rd-body.is-export-preview .jzj-rd-paper.jzj-has-exp-font :is(.katex, .katex *),
html body #${ID.expStage}#${ID.expStage}#${ID.expStage}.jzj-exp-stage :is(.katex, .katex *) {
  font-family: KaTeX_Main, "Times New Roman", serif !important;
}

.jzj-mask-block { display: inline-flex !important; align-items: center !important; gap: 2px !important; vertical-align: -0.1em !important; margin: 0 1.5px !important; line-height: 1 !important; }
.jzj-mask-sq { display: inline-block !important; width: 0.82em !important; height: 0.82em !important; border-radius: 2px !important; background: var(--exp-mask-bg, currentColor) !important; flex-shrink: 0 !important; }

/* 仅桌面精细指针设备启用 :hover，彻底消除触屏点击粘连 */
@media (hover: hover) and (pointer: fine) {
  #${ID.panel} .jzj-icon-btn:hover { background: var(--jzj-accent-soft) !important; }
  #${ID.panel} .jzj-pop-item:hover { background: var(--jzj-accent-soft) !important; }
  #${ID.panel} .jzj-card, #${ID.panel} .jzj-col-card { transition: background-color 0.14s ease; }
  #${ID.panel} .jzj-card:hover, #${ID.panel} .jzj-col-card:hover { background: var(--jzj-card-hover); }
  #${ID.panel} .jzj-cbtn:not(.is-disabled):hover { opacity: 1; color: var(--jzj-text) !important; background: var(--jzj-tray) !important; }
  #${ID.panel} .jzj-cbtn.is-danger:not(.is-disabled):hover { color: var(--jzj-danger) !important; background: var(--jzj-danger-soft) !important; }
  #${ID.reader} .jzj-font-opt:hover { background: var(--jzj-tray) !important; }
  #${ID.relink} .jzj-rl-item:not(.is-picked):hover { background: var(--jzj-card-hover) !important; }
  .jzj-ex-chip-del:hover { color: var(--jzj-danger) !important; background: var(--jzj-danger-soft) !important; opacity: 1; }
  .jzj-ed-tail-btn:not(.is-on):hover { background: var(--jzj-accent-soft2) !important; color: var(--jzj-accent) !important; }
  .jzj-body-entry:hover { background: var(--jzj-accent-soft) !important; }
  .jzj-ed-roll-pill:not(.is-on):hover { background: var(--jzj-accent-soft) !important; color: var(--jzj-text) !important; }
  .jzj-mini-act:hover { background: var(--jzj-accent-soft) !important; color: var(--jzj-accent) !important; }
  .jzj-exw-fold:hover { opacity: 0.92; background: var(--jzj-accent-soft); }
  #${ID.panel} .jzj-load-more-btn:hover { background: var(--jzj-accent-soft) !important; }
}
#${ID.panel} .jzj-load-more-wrap {
  display: flex;
  justify-content: center;
  padding: 6px 0 10px;
  width: 100%;
  flex-shrink: 0;
}
#${ID.panel} .jzj-load-more-btn {
  height: 30px !important;
  padding: 0 14px !important;
  margin: 0 !important;
  border-radius: 7px !important;
  border: none !important;
  background: var(--jzj-tray) !important;
  color: var(--jzj-accent) !important;
  font-size: 11.5px !important;
  font-weight: 600 !important;
  line-height: 1 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer;
  white-space: nowrap;
  text-shadow: none !important;
  font-variant-numeric: tabular-nums;
}

`;
    doc.head.appendChild(style);
  }

  // =========================================================================
  // 运行状态与资源清理
  // =========================================================================
  const state = {
    tavernBridge: null,
    queryTokens: [],
    searchHits: [],
    totalHitCount: 0,
    searchRoleFilter: 'all',
    searchCleanView: true,
    readerContext: 'clip',
    searchInspectIdx: -1,
    activeTab: 'search',
    clips: [],
    allClipsCache: [],
    clipsLoaded: false,
    clipsChatNorm: '',
    searchRenderList: [],
    searchRenderCount: 0,
    searchAutoLimit: SEARCH_AUTO_BUDGET,
    clipRenderList: [],
    clipRenderCount: 0,
    clipRenderOpts: null,
    currentChatClipIds: new Set(),
    clipQuery: '',
    clipSelectedCasts: new Set(),
    clipSelectedTags: new Set(),
    colQuery: '',
    colSelectedCasts: new Set(),
    colSelectedTags: new Set(),
    colSelectedBranch: '',
    filterExpanded: { cast: false, tag: false, colTag: false, branch: false },
    colGroupsCache: null,
    selectedCollectionKey: null,
    readingList: [],
    currentReadingClip: null,
    readingEditMode: false,
    readingEditDirty: false,
    pulsingFloorEl: null,
    pulseClearTimer: 0,
    scrollAdjustTimers: [],
    scrollInterruptCleanup: null,
    navBusy: false,
    sliceTicket: 0,
    reloadSeq: 0,
    markerSeq: 0,
    editorOpenSeq: 0,
    readerOpenSeq: 0,
    themeDirty: true,
    cachedAutoPalette: null,
    cachedAutoHostSig: '',
    discFsChecked: false,
    lastSelfBackupTs: 0,
    selfSettingsSaveUntil: 0,
    purgingMetaBusy: false,
    removingClipUids: new Set(),
    scrollLockActive: false,
    savedScrollPref: null,
    sliceNoticeShown: false,
    actionsOpen: false,
    readerOpen: false,
    expBarCollapsed: false,
    exportingPng: false,
    imgPreviewObjUrl: '',
    missingChatIds: new Set(),
    cardArmTimers: new Set(),
    lpTimers: new Set(),
    lpFingerDown: false,
    lpReleaseTs: 0,
    lpGhostClickUntil: 0,
    discGestureCleanup: null,
    readerImgTimers: new Set(),
    searchPlainCache: new Map(),
    rawInspectHtmlCache: new Map(),
    searchBaseCache: { sig: '', chatHash: 0, matches: [] },
    siPrefetchTimer: 0,
    resultsScrollRaf: 0,
    pollReadyTimer: 0,
    qrRetryTimer: 0,
    menuRetryTimer: 0,
    chatMountRetryTimer: 0,
    chatObserverRaf: 0,
    idlePurgeTimer: 0,
    idlePurgeHandle: 0,
    liveFilterTimer: 0,
    maskDebounceTimer: 0,
    prefetchAdjTimer: 0,
    filterFadeRaf: 0,
    skinSwitchRaf1: 0,
    skinSwitchRaf2: 0,
    autoPrewarmRaf: 0,
    skinPrefsSaveTimer: 0,
    hostAccentTimer: 0,
    lastAppliedHostAccent: '',
    themeSyncTimers: [],
    vvCleanups: {},
    bannerPeekCleanup: null,
    extMenuSyncCleanup: null,
    confirmResolve: null,
    escKeyListener: null,
    outsideClickListener: null,
    uiContextMenuGuard: null,
    themeChangeHandler: null,
    filterResizeHandler: null,
    pagehideHandler: null,
    hostPagehideHandler: null,
    visibilityHandler: null,
    chatObserver: null,
    rootThemeObserver: null,
    qrTopic: null,
    qrBound: false,
    qrFallbackBinding: null,
    qrUnsubscribe: null,
    stUnsubs: [],
  };

  let ui = null;

  function cancelJumpRetries() {
    while (state.scrollAdjustTimers.length) clearTimeout(state.scrollAdjustTimers.pop());
    if (typeof state.scrollInterruptCleanup === 'function') {
      try { state.scrollInterruptCleanup(); } catch { /* ignore */ }
      state.scrollInterruptCleanup = null;
    }
  }

  function bindViewportSync(el, key) {
    if (typeof state.vvCleanups[key] === 'function') {
      try { state.vvCleanups[key](); } catch { /* ignore */ }
      delete state.vvCleanups[key];
    }
    let vvRaf = 0;
    let lastGeomSig = '';
    const isTargetVisible = () => {
      if (!el || !el.isConnected) return false;
      if (el.id === ID.panel || el.id === ID.reader) return el.classList.contains('is-open');
      return true;
    };
    const sync = () => {
      vvRaf = 0;
      if (!isTargetVisible()) return;
      const r = getVisualViewportRect();
      const layoutW = Math.max(
        r.width,
        Math.ceil(hostWin.innerWidth || 0),
        Math.ceil(doc.documentElement?.clientWidth || 0),
      );
      const layoutH = Math.max(
        r.height,
        Math.ceil(hostWin.innerHeight || 0),
        Math.ceil(doc.documentElement?.clientHeight || 0),
      );
      const kbShrink = layoutH - (r.top + r.height);
      const kbActive = kbShrink > 56 || r.top > 4;
      const bleedX = 2;
      const bleedY = 4;
      const targetTop = kbActive ? 0 : r.top;
      const targetLeft = kbActive ? 0 : r.left;
      const targetW = Math.max(280, layoutW + bleedX);
      const targetH = Math.max(320, layoutH + bleedY);
      const geomSig = `${targetTop}|${targetLeft}|${targetW}|${targetH}|${kbActive ? 1 : 0}|${r.top}|${r.height}`;
      if (geomSig === lastGeomSig) return;
      lastGeomSig = geomSig;

      // 显式写入像素宽高：即使宿主 body 被其它插件施加 transform/filter 且自身高度为 0px，也能 100% 撑满全屏，同时向下出血 4px 彻底消除安卓手势条上方 1px 亚像素白缝
      el.style.setProperty('top', `${targetTop}px`, 'important');
      el.style.setProperty('left', `${targetLeft}px`, 'important');
      el.style.setProperty('width', `${targetW}px`, 'important');
      el.style.setProperty('height', `${targetH}px`, 'important');
      el.style.removeProperty('right');
      el.style.removeProperty('bottom');

      try {
        const actual = el.getBoundingClientRect();
        if (actual.width > 0 || actual.height > 0) {
          const dx = actual.left - targetLeft;
          const dy = actual.top - targetTop;
          if (Math.abs(dx) > 0.5) {
            el.style.setProperty('left', `${Math.round(targetLeft - dx)}px`, 'important');
          }
          if (Math.abs(dy) > 0.5) {
            el.style.setProperty('top', `${Math.round(targetTop - dy)}px`, 'important');
          }
        }
      } catch { /* ignore */ }

      if (kbActive) {
        const padTop = Math.max(12, r.top + 12);
        const padBot = Math.max(16, Math.round(targetH - (r.top + r.height)) + 12);
        el.style.setProperty('padding-top', `${padTop}px`, 'important');
        el.style.setProperty('padding-bottom', `${padBot}px`, 'important');
      } else {
        el.style.removeProperty('padding-top');
        el.style.removeProperty('padding-bottom');
      }
    };
    const scheduleSync = () => {
      if (vvRaf) return;
      vvRaf = hostRaf(sync);
    };
    sync();
    const vv = hostWin.visualViewport;
    hostWin.addEventListener('resize', scheduleSync, { passive: true });
    if (vv) {
      vv.addEventListener('resize', scheduleSync, { passive: true });
      vv.addEventListener('scroll', scheduleSync, { passive: true });
    }
    state.vvCleanups[key] = () => {
      if (vvRaf) { hostCaf(vvRaf); vvRaf = 0; }
      hostWin.removeEventListener('resize', scheduleSync);
      if (vv) {
        vv.removeEventListener('resize', scheduleSync);
        vv.removeEventListener('scroll', scheduleSync);
      }
      if (el) {
        el.style.removeProperty('padding-top');
        el.style.removeProperty('padding-bottom');
      }
    };
  }

  function unbindViewportSync(key) {
    if (typeof state.vvCleanups[key] === 'function') {
      try { state.vvCleanups[key](); } catch { /* ignore */ }
      delete state.vvCleanups[key];
    }
  }

  function destroy() {
    if (destroyed) return;
    flushPendingConfigSync();
    destroyed = true;
    cancelJumpRetries();
    if (state.scrollLockActive) {
      try {
        const pus = getStContext()?.powerUserSettings;
        if (pus && typeof pus === 'object' && typeof state.savedScrollPref === 'boolean' && 'auto_scroll_chat_to_bottom' in pus) {
          pus.auto_scroll_chat_to_bottom = state.savedScrollPref;
        }
      } catch { /* ignore */ }
      state.scrollLockActive = false;
      state.savedScrollPref = null;
    }

    if (state.pollReadyTimer) { clearTimeout(state.pollReadyTimer); state.pollReadyTimer = 0; }
    if (state.filterFadeRaf) { hostCaf(state.filterFadeRaf); state.filterFadeRaf = 0; }
    if (state.autoPrewarmRaf) { hostCaf(state.autoPrewarmRaf); state.autoPrewarmRaf = 0; }
    if (state.chatObserverRaf) { hostCaf(state.chatObserverRaf); state.chatObserverRaf = 0; }
    if (state.resultsScrollRaf) { hostCaf(state.resultsScrollRaf); state.resultsScrollRaf = 0; }
    if (state.siPrefetchTimer) { clearTimeout(state.siPrefetchTimer); state.siPrefetchTimer = 0; }
    if (state.idlePurgeTimer) { clearTimeout(state.idlePurgeTimer); state.idlePurgeTimer = 0; }
    if (state.idlePurgeHandle) {
      const cic = hostWin.cancelIdleCallback ?? window.cancelIdleCallback;
      if (typeof cic === 'function') { try { cic(state.idlePurgeHandle); } catch { /* ignore */ } }
      state.idlePurgeHandle = 0;
    }
    clearSkinSwitchingLock();
    if (state.hostAccentTimer) { clearTimeout(state.hostAccentTimer); state.hostAccentTimer = 0; }
    state.lastAppliedHostAccent = '';
    activePanRafIds.forEach(id => hostCaf(id));
    activePanRafIds.clear();
    trackedRafIds.forEach(id => rawHostCaf(id));
    trackedRafIds.clear();
    [state.qrRetryTimer, state.menuRetryTimer, state.chatMountRetryTimer, state.liveFilterTimer, state.maskDebounceTimer, state.prefetchAdjTimer]
      .forEach(t => { if (t) clearTimeout(t); });
    state.qrRetryTimer = 0;
    state.menuRetryTimer = 0;
    state.chatMountRetryTimer = 0;
    state.liveFilterTimer = 0;
    state.maskDebounceTimer = 0;
    state.prefetchAdjTimer = 0;

    state.cardArmTimers.forEach(t => clearTimeout(t));
    state.cardArmTimers.clear();
    const hostClearTimeout = (hostWin.clearTimeout ?? clearTimeout).bind(hostWin);
    state.lpTimers.forEach(t => { try { hostClearTimeout(t); } catch { clearTimeout(t); } });
    state.lpTimers.clear();
    state.lpFingerDown = false;
    state.lpGhostClickUntil = 0;
    state.readerImgTimers.forEach(t => clearTimeout(t));
    state.readerImgTimers.clear();
    state.themeSyncTimers.forEach(t => clearTimeout(t));
    state.themeSyncTimers = [];
    state.searchPlainCache.clear();
    state.rawInspectHtmlCache.clear();
    state.searchBaseCache = { sig: '', chatHash: 0, matches: [] };
    Object.keys(state.vvCleanups).forEach(k => unbindViewportSync(k));
    if (typeof state.extMenuSyncCleanup === 'function') {
      try { state.extMenuSyncCleanup(); } catch { /* ignore */ }
      state.extMenuSyncCleanup = null;
    }

    closeReaderModal();
    closeEditorModal();
    closeCastModal();
    closeBranchModal();
    closeImgPreviewModal();
    closeExcludeModal();
    closeRelinkModal();
    closeDiagModal();
    closeBannerModal();
    closeConfirmDialog(false);
    state.missingChatIds.clear();
    if (typeof state.bannerPeekCleanup === 'function') {
      try { state.bannerPeekCleanup(); } catch { /* ignore */ }
      state.bannerPeekCleanup = null;
    }
    Object.values(ID).forEach(id => doc.getElementById(id)?.remove());
    doc.querySelectorAll(`.${CLS.mesBtn}, .jzj-exp-stage`).forEach(el => el.remove());
    doc.querySelectorAll('link[data-jzj-webfont]').forEach(el => el.remove());

    if (state.escKeyListener) doc.removeEventListener('keydown', state.escKeyListener, true);
    if (state.outsideClickListener) doc.removeEventListener('click', state.outsideClickListener, true);
    if (state.uiContextMenuGuard) doc.removeEventListener('contextmenu', state.uiContextMenuGuard, true);
    if (typeof state.discGestureCleanup === 'function') {
      try { state.discGestureCleanup(); } catch { /* ignore */ }
      state.discGestureCleanup = null;
    }
    if (state.themeChangeHandler) doc.removeEventListener('change', state.themeChangeHandler, true);
    if (state.filterResizeHandler) hostWin.removeEventListener('resize', state.filterResizeHandler);
    if (state.pagehideHandler) window.removeEventListener('pagehide', state.pagehideHandler);
    if (state.hostPagehideHandler) hostWin.removeEventListener('pagehide', state.hostPagehideHandler);
    if (state.visibilityHandler) doc.removeEventListener('visibilitychange', state.visibilityHandler);
    if (state.chatObserver) state.chatObserver.disconnect();
    if (state.rootThemeObserver) state.rootThemeObserver.disconnect();
    if (state.pulseClearTimer) clearTimeout(state.pulseClearTimer);
    if (state.pulsingFloorEl) state.pulsingFloorEl.classList.remove(CLS.targetPulse);
    doc.documentElement?.style?.removeProperty('--jzj-host-accent');
    doc.documentElement?.style?.removeProperty('--jzj-disc-fs');

    if (state.qrFallbackBinding?.el && state.qrFallbackBinding.fn) {
      state.qrFallbackBinding.el.removeEventListener('click', state.qrFallbackBinding.fn);
      state.qrFallbackBinding = null;
    }
    if (typeof state.qrUnsubscribe === 'function') {
      try { state.qrUnsubscribe(); } catch { /* ignore */ }
      state.qrUnsubscribe = null;
    }
    while (state.stUnsubs.length) {
      try { state.stUnsubs.pop()(); } catch { /* ignore */ }
    }
    if (db) { try { db.close(); } catch { /* ignore */ } db = null; }
    if (hostWin[INSTANCE_KEY]?.token === BOOT_TOKEN) {
      try { delete hostWin[INSTANCE_KEY]; } catch { hostWin[INSTANCE_KEY] = undefined; }
    }
    if (window.JianZouJi?.token === BOOT_TOKEN) {
      try { delete window.JianZouJi; } catch { window.JianZouJi = undefined; }
    }
    ui = null;
  }

  hostWin[INSTANCE_KEY] = { destroy, token: BOOT_TOKEN, version: VERSION, isNativeHost: IS_NATIVE_HOST };

  async function pollHostReady(probeFn, limitMs = 15000, stepMs = 140) {
    const deadline = Date.now() + limitMs;
    while (isBootActive() && Date.now() <= deadline) {
      try {
        const found = probeFn();
        if (found) return found;
      } catch { /* retry */ }
      await new Promise(done => {
        const tid = setTimeout(() => {
          if (state.pollReadyTimer === tid) state.pollReadyTimer = 0;
          done();
        }, stepMs);
        state.pollReadyTimer = tid;
      });
    }
    return null;
  }

  // =========================================================================
  // 聊天根节点定位与检索命中提取器
  // =========================================================================
  function locateChatRoot() {
    return doc.getElementById('chat') || doc.getElementById('chatHistory') || doc.querySelector('.chat') || doc.body;
  }

  function readActiveChatId() {
    try {
      const st = getStContext();
      return typeof st?.getCurrentChatId === 'function' ? (st.getCurrentChatId() || null) : (st?.chatId || null);
    } catch (err) {
      logger.warn?.('[JianZouJi] readActiveChatId failed:', err);
      return null;
    }
  }

  function readActiveCharIndex() {
    const st = getStContext();
    return st?.characterId ?? null;
  }

  function getClipJumpStatus(clip, crossChat = false) {
    const floorNum = Number(clip?.messageId);
    if (!clip || !Number.isInteger(floorNum) || floorNum < 0) {
      return { ok: false, mode: 'disabled', targetAvatar: '', reason: '该片段缺少有效楼层号，无法定位' };
    }
    const activeChatNorm = normalizeChatId(readActiveChatId());
    const clipChatNorm = normalizeChatId(clip.chatId);
    const isSameChat = !crossChat || Boolean(activeChatNorm && clipChatNorm && activeChatNorm === clipChatNorm);

    if (isSameChat) {
      const maxFloor = readFastLastMessageId();
      if (Number.isInteger(maxFloor) && maxFloor >= 0 && floorNum > maxFloor) {
        const chatArr = getStContext()?.chat;
        const fb = Array.isArray(chatArr)
          ? matchFloorBySnippet(chatArr, floorNum, String(clip.previewText ?? clip.message ?? ''))
          : null;
        if (fb === null) {
          return {
            ok: false,
            mode: 'disabled',
            targetAvatar: '',
            reason: `原楼层 #${floorNum} 超出当前对话范围（当前共 ${maxFloor + 1} 楼）`,
          };
        }
      }
      return { ok: true, mode: 'same', targetAvatar: '', reason: `定位到当前对话第 #${floorNum} 楼` };
    }

    if (!clipChatNorm) {
      return { ok: false, mode: 'disabled', targetAvatar: '', reason: '该片段未记录所属对话分支，无法自动跳转' };
    }
    if (state.missingChatIds.has(clipChatNorm)) {
      return {
        ok: false,
        mode: 'disabled',
        targetAvatar: '',
        reason: `未找到原对话分支「${getBranchDisplayName(clip.chatId)}」（原文件可能已改名或删除，可在分支管理中合并）`,
      };
    }

    const lookup = buildLiveCharacterLookup();
    const rawAv = String(clip.characterAvatar || '').trim();
    const liveChar = (rawAv && rawAv !== 'unknown' ? lookup.byAvatar.get(rawAv) : null) || lookup.byChat.get(clipChatNorm) || null;
    if (lookup.hasHostChars && !liveChar) {
      return {
        ok: false,
        mode: 'disabled',
        targetAvatar: '',
        reason: '该片段尚未关联当前酒馆角色卡，请先点击「未关联 / 关联角色」归并后再定位',
      };
    }

    const targetAv = liveChar?.avatar || (rawAv !== 'unknown' ? rawAv : '');
    if (!targetAv) {
      return { ok: false, mode: 'disabled', targetAvatar: '', reason: '缺少关联角色头像信息，请先在合集关联角色' };
    }

    const st = getStContext();
    if (typeof st?.openCharacterChat !== 'function') {
      return {
        ok: false,
        mode: 'disabled',
        targetAvatar: targetAv,
        reason: `该片段属于分支「${getBranchDisplayName(clip.chatId)}」，请先在酒馆切回该聊天后再定位`,
      };
    }

    return {
      ok: true,
      mode: 'branch',
      targetAvatar: targetAv,
      reason: `切换至分支「${getBranchDisplayName(clip.chatId)}」并定位 #${floorNum} 楼`,
    };
  }

  const ROLE_LABELS = { user: '用户', assistant: '角色', system: '系统' };
  function formatRoleBadge(roleKey) {
    return ROLE_LABELS[roleKey] ?? (roleKey || '');
  }

  // 酒馆将「隐藏楼层」存储为 chat[i].is_system = true，导致 TavernHelper 将已隐藏的角色/用户消息统一返回为 role='system'；此处回溯原生存档还原真实发言身份
  function resolveTrueMessageRole(item, ctx = getStContext()) {
    const mid = Number(item?.message_id ?? item?.messageId);
    const rawChat = (Number.isInteger(mid) && mid >= 0 && Array.isArray(ctx?.chat)) ? ctx.chat[mid] : null;
    if (rawChat && typeof rawChat === 'object') {
      if (rawChat.is_user === true) return 'user';
      const ex = rawChat.extra || {};
      const nm = String(rawChat.name ?? item?.name ?? '').trim();
      const chName = String(ctx?.name2 || '').trim();
      const isGenuineSys = Boolean(ex.isSmallSys)
        || ex.type === 'system'
        || ex.type === 'comment'
        || ex.type === 'narrator'
        || (!nm && Boolean(rawChat.is_system))
        || (/^(?:system|系统)$/i.test(nm) && chName.toLowerCase() !== nm.toLowerCase());
      return isGenuineSys ? 'system' : 'assistant';
    }
    const r = String(item?.role || '').trim();
    if (r === 'user' || r === 'assistant') return r;
    if (r === 'system' && item?.is_hidden) {
      const nm = String(item?.name || '').trim();
      const uName = String(ctx?.name1 || '').trim();
      if (uName && nm === uName) return 'user';
      if (nm && !/^(?:system|系统)$/i.test(nm)) return 'assistant';
    }
    return r || 'assistant';
  }

  function normalizeBridgeChatMessage(item, ctx = getStContext()) {
    if (!item || typeof item !== 'object') return item;
    const mid = Number(item.message_id);
    const rawChat = (Number.isInteger(mid) && mid >= 0 && Array.isArray(ctx?.chat)) ? ctx.chat[mid] : null;
    const trueRole = resolveTrueMessageRole(item, ctx);
    const isHidden = Boolean(item.is_hidden || (rawChat?.is_system && trueRole !== 'system'));
    return {
      ...item,
      role: trueRole,
      is_hidden: isHidden,
    };
  }

  function computeFastChatChecksum(maxFloor) {
    const c = getStContext()?.chat;
    if (!Array.isArray(c) || !c.length) return 0;
    const end = Math.min(c.length - 1, Number.isInteger(maxFloor) && maxFloor >= 0 ? maxFloor : c.length - 1);
    let h = (end + 1) | 0;
    for (let i = 0; i <= end; i++) {
      const item = c[i];
      if (!item) continue;
      const s = typeof item.mes === 'string' ? item.mes : '';
      const len = s.length;
      const sw = Number(item.swipe_id) || 0;
      const flags = (item.is_system ? 2 : 0) | (item.is_user ? 1 : 0);
      h = (((h * 31) + len) ^ (sw << 3) ^ flags) | 0;
      if (len > 0) {
        const c0 = s.charCodeAt(0);
        const c1 = s.charCodeAt(len >> 2);
        const c2 = s.charCodeAt(len >> 1);
        const c3 = s.charCodeAt((len * 3) >> 2);
        const c4 = s.charCodeAt(len - 1);
        h = (((h * 33) + c0 + (c1 << 2) + (c2 << 4) + (c3 << 6) + (c4 << 8))) | 0;
      }
    }
    return h >>> 0;
  }

  function readFastLastMessageId() {
    const c = getStContext()?.chat;
    if (Array.isArray(c)) return c.length ? c.length - 1 : -1;
    const fb = state.tavernBridge?.getLastMessageId?.();
    return Number.isInteger(fb) ? fb : -1;
  }

  function readFastSingleMessage(messageId) {
    const mid = Number(messageId);
    if (!Number.isInteger(mid) || mid < 0) return null;
    const ctx = getStContext();
    const c = ctx?.chat;
    if (Array.isArray(c)) {
      const item = c[mid];
      if (!item) return null;
      return normalizeBridgeChatMessage({
        message_id: mid,
        name: item.name || '',
        role: item.is_system ? 'system' : (item.is_user ? 'user' : 'assistant'),
        is_hidden: Boolean(item.is_system),
        message: String(item.mes ?? ''),
      }, ctx);
    }
    const raw = state.tavernBridge?.getChatMessages?.(`${mid}`, { include_swipes: false })?.[0] || null;
    return raw ? normalizeBridgeChatMessage(raw, ctx) : null;
  }

  function readFastAllChatMessages(maxFloor) {
    const ctx = getStContext();
    const c = ctx?.chat;
    if (Array.isArray(c)) {
      const end = Math.min(c.length - 1, Number.isInteger(maxFloor) ? maxFloor : c.length - 1);
      const out = new Array(Math.max(0, end + 1));
      let w = 0;
      for (let i = 0; i <= end; i++) {
        const item = c[i];
        if (!item) continue;
        out[w++] = normalizeBridgeChatMessage({
          message_id: i,
          name: item.name || '',
          role: item.is_system ? 'system' : (item.is_user ? 'user' : 'assistant'),
          is_hidden: Boolean(item.is_system),
          message: String(item.mes ?? ''),
        }, ctx);
      }
      if (w !== out.length) out.length = w;
      return out;
    }
    const rawMsgs = state.tavernBridge?.getChatMessages?.(`0-${maxFloor}`, { include_swipes: false }) || [];
    return rawMsgs.map(m => normalizeBridgeChatMessage(m, ctx));
  }

  function formatShortTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function formatShortDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    return `${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  }

  function collectTokenSpans(plainSource, tokens) {
    const valid = Array.from(new Set((tokens || []).map(t => String(t || '').trim()).filter(Boolean)));
    if (!valid.length || !plainSource) return [];
    const rx = new RegExp(valid.map(escapeRegexPattern).join('|'), 'gi');
    const spans = [];
    let m;
    while ((m = rx.exec(plainSource)) !== null) {
      spans.push({ offset: m.index, end: m.index + m[0].length });
      if (m[0].length === 0) rx.lastIndex++;
    }
    return spans;
  }

  function clusterTokenSpans(spans) {
    if (!spans.length) return [];
    const clusters = [];
    let first = spans[0].offset;
    let lastEnd = spans[0].end;
    for (let k = 1; k < spans.length; k++) {
      const s = spans[k];
      if (s.offset - lastEnd <= 84 && s.end - first <= 240) {
        lastEnd = Math.max(lastEnd, s.end);
      } else {
        clusters.push({ from: first, to: lastEnd });
        first = s.offset;
        lastEnd = s.end;
      }
    }
    clusters.push({ from: first, to: lastEnd });
    return clusters;
  }

  function composeHitExcerpt(rawText, tokens, clusterIdx = 0, cachedPlain = null) {
    const plain = cachedPlain != null ? cachedPlain : fastStripMessageToPlain(rawText);
    if (!plain) return '<em>(空内容)</em>';
    const valid = (tokens || []).filter(Boolean);
    if (!valid.length) return encodeHtml(plain.slice(0, 168)) + (plain.length > 168 ? ' …' : '');
    const clusters = clusterTokenSpans(collectTokenSpans(plain, valid));
    if (!clusters.length) return encodeHtml(plain.slice(0, 168)) + (plain.length > 168 ? ' …' : '');
    const win = clusters[Math.max(0, Math.min(clusterIdx, clusters.length - 1))];
    const left = Math.max(0, win.from - 28);
    const right = Math.min(plain.length, win.to + 84);
    const rx = new RegExp(valid.map(escapeRegexPattern).join('|'), 'gi');
    const highlighted = encodeHtml(plain.slice(left, right)).replace(rx, hit => `<mark>${hit}</mark>`);
    return `${left > 0 ? '… ' : ''}${highlighted}${right < plain.length ? ' …' : ''}`;
  }

  function highlightTokensInDom(rootEl, tokens) {
    if (!rootEl) return;
    const valid = Array.from(new Set((tokens || []).map(t => String(t || '').trim()).filter(Boolean)))
      .sort((a, b) => b.length - a.length);
    if (!valid.length) return;
    const rx = new RegExp(valid.map(escapeRegexPattern).join('|'), 'gi');
    const walker = doc.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p || p.closest('mark, style, script, pre, code')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const textNodes = [];
    let cur;
    while ((cur = walker.nextNode())) {
      rx.lastIndex = 0;
      if (rx.test(cur.nodeValue)) textNodes.push(cur);
    }
    for (const tNode of textNodes) {
      const val = tNode.nodeValue || '';
      rx.lastIndex = 0;
      let cursor = 0;
      let m;
      const frag = doc.createDocumentFragment();
      while ((m = rx.exec(val)) !== null) {
        if (m.index > cursor) frag.appendChild(doc.createTextNode(val.slice(cursor, m.index)));
        const mk = doc.createElement('mark');
        mk.textContent = m[0];
        frag.appendChild(mk);
        cursor = m.index + m[0].length;
        if (m[0].length === 0) rx.lastIndex++;
      }
      if (cursor < val.length) frag.appendChild(doc.createTextNode(val.slice(cursor)));
      tNode.replaceWith(frag);
    }
  }

  function looksLikeFrontendHtmlSnippet(codeText, classHint = '') {
    const t = String(codeText || '').trim();
    if (t.length < 18) return false;
    if (/^<!DOCTYPE\s+html\b|^<html\b/i.test(t)) return true;
    if (/html/i.test(classHint) && /<(?:style|div|section|table|details|svg|main|article|header)\b/i.test(t)) return true;
    if (/<style\b[\s\S]*?<\/style>/i.test(t) && /<(?:div|section|table|details|article)\b/i.test(t)) return true;
    return false;
  }

  function wrapFrontendSrcdoc(rawCode) {
    const t = String(rawCode || '').trim();
    if (/^<!DOCTYPE\s+html\b|^<html\b/i.test(t)) return t;
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;overflow-x:hidden;}</style></head><body>${t}</body></html>`;
  }

  function upgradeFencedFrontendBlocksInDom(box) {
    if (!box) return;
    box.querySelectorAll('pre').forEach(pre => {
      const codeEl = pre.querySelector('code') || pre;
      const txt = String(codeEl.textContent || '').trim();
      const cls = `${pre.className || ''} ${codeEl.className || ''}`;
      if (!looksLikeFrontendHtmlSnippet(txt, cls)) return;
      const frame = doc.createElement('iframe');
      frame.className = 'jzj-raw-fe-frame';
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      frame.setAttribute('referrerpolicy', 'no-referrer');
      frame.setAttribute('srcdoc', wrapFrontendSrcdoc(txt));
      pre.replaceWith(frame);
    });
  }

  function getRenderedMessageHtml(messageId, { captureLiveIframes = false } = {}) {
    try {
      const container = locateChatRoot();
      const mesEl = container?.querySelector(`div.mes[mesid="${messageId}"]`);
      const mesText = mesEl?.querySelector('.mes_text');
      if (!mesText) return null;
      let html = '';
      if (captureLiveIframes && mesText.querySelector('iframe, pre')) {
        const clone = mesText.cloneNode(true);
        const liveFrames = Array.from(mesText.querySelectorAll('iframe'));
        const clonedFrames = Array.from(clone.querySelectorAll('iframe'));
        liveFrames.forEach((lf, idx) => {
          const cf = clonedFrames[idx];
          if (!cf) return;
          cf.classList.add('jzj-raw-fe-frame');
          const liveH = Math.round(lf.getBoundingClientRect?.().height || 0);
          if (liveH > 24) cf.style.height = `${liveH}px`;
          if (!cf.getAttribute('srcdoc')) {
            try {
              const liveDocHtml = lf.contentDocument?.documentElement?.outerHTML || '';
              if (liveDocHtml && liveDocHtml.length > 45 && !/^<html><head><\/head><body><\/body><\/html>$/i.test(liveDocHtml.replace(/\s+/g, ''))) {
                cf.setAttribute('srcdoc', liveDocHtml);
                cf.removeAttribute('src');
              }
            } catch { /* cross-origin frame ignored */ }
          }
        });
        // 若酒馆助手将原 <pre> 隐藏但克隆出的 iframe 无有效内容，则恢复 <pre> 并转为自包含 srcdoc 渲染
        clonedFrames.forEach(cf => {
          if (!cf.getAttribute('srcdoc') && (!cf.getAttribute('src') || cf.getAttribute('src').startsWith('blob:'))) {
            cf.remove();
          }
        });
        clone.querySelectorAll('pre[style*="display: none"], pre[style*="display:none"]').forEach(p => {
          if (!clone.querySelector('iframe[srcdoc]')) p.style.removeProperty('display');
        });
        upgradeFencedFrontendBlocksInDom(clone);
        html = clone.innerHTML;
      } else {
        html = mesText.innerHTML;
      }
      const imgBox = mesEl.querySelector('.mes_img_container');
      if (imgBox) html += imgBox.outerHTML;
      return html;
    } catch {
      return null;
    }
  }

  function renderUnmountedOriginalHtml(hit) {
    const rawStr = String(hit?.message ?? '');
    if (!rawStr.trim()) return '<em>（空消息）</em>';
    const ctx = getStContext();
    const floorNum = Number(hit?.message_id);
    const trueRole = resolveTrueMessageRole(hit, ctx);
    let formatted = '';

    // 优先通过酒馆原生 messageFormatting 执行完整正则美化脚本（状态栏/小剧场）与 Markdown 转换
    if (typeof ctx?.messageFormatting === 'function') {
      try {
        formatted = String(
          ctx.messageFormatting(
            rawStr,
            String(hit?.name || ''),
            trueRole === 'system',
            trueRole === 'user',
            Number.isInteger(floorNum) ? floorNum : undefined,
          ) ?? '',
        );
      } catch (err) {
        logger.warn?.('[JianZouJi] native messageFormatting fallback:', err);
      }
    }

    if (!formatted.trim()) {
      // 原生格式化不可用时：先提取三反引号 html 前端块，再保留原生 HTML 与段落换行
      const feSlots = [];
      let working = rawStr.replace(/```(?:html|htm)\s*\n([\s\S]*?)```/gi, (_, body) => {
        const token = `\x00JZJFE${feSlots.length}\x00`;
        feSlots.push(body);
        return token;
      });
      if (!/<(?:div|p|style|details|table|section|span)\b/i.test(working)) {
        working = working
          .split(/\n{2,}/)
          .map(blk => `<p>${blk.trim().replace(/\n/g, '<br>')}</p>`)
          .join('');
      }
      formatted = working.replace(/\x00JZJFE(\d+)\x00/g, (_, idx) => {
        const code = feSlots[Number(idx)] || '';
        return `<pre><code class="language-html">${encodeHtml(code)}</code></pre>`;
      });
    }

    try {
      const box = doc.createElement('div');
      box.innerHTML = formatted;
      upgradeFencedFrontendBlocksInDom(box);
      return stripFrontendToggleNoise(box.innerHTML, { preserveAllWidgets: true });
    } catch {
      return stripFrontendToggleNoise(formatted, { preserveAllWidgets: true });
    }
  }

  function bindRawFrontendFrames(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('iframe.jzj-raw-fe-frame').forEach(frame => {
      const syncH = () => {
        try {
          const fDoc = frame.contentDocument;
          if (!fDoc) return;
          const h = Math.max(
            fDoc.body?.scrollHeight || 0,
            fDoc.documentElement?.scrollHeight || 0,
          );
          if (h > 20) frame.style.height = `${h + 4}px`;
        } catch { /* ignore */ }
      };
      frame.addEventListener('load', () => {
        syncH();
        const t1 = setTimeout(() => { state.readerImgTimers.delete(t1); syncH(); }, 160);
        const t2 = setTimeout(() => { state.readerImgTimers.delete(t2); syncH(); }, 520);
        state.readerImgTimers.add(t1);
        state.readerImgTimers.add(t2);
      }, { once: true });
    });
  }

  function buildFloorImagesHtml(images) {
    if (!Array.isArray(images) || !images.length) return '';
    const imgs = images
      .map(img => {
        const src = img?.thumbnail || img?.originalSrc;
        return src ? `<img src="${encodeHtml(src)}" style="max-width:100%;height:auto;" />` : '';
      })
      .filter(Boolean)
      .join('');
    return imgs ? `<div class="mes_img_container">${imgs}</div>` : '';
  }

  function buildClipContentHtml(clip) {
    if (clip?.messageHtml) return String(clip.messageHtml);
    if (clip?.editedMessageHtml) return String(clip.editedMessageHtml);
    if (clip?.editedMessage != null) {
      const html = encodeHtml(String(clip.editedMessage)).replace(/\r\n|\n|\r/g, '<br>');
      return `<div>${html}</div>${buildFloorImagesHtml(clip.images)}`;
    }
    return String(clip?.message ?? '');
  }

  function suggestDefaultTitle(rawText, messageId) {
    const plain = extractCleanPlainText(rawText);
    if (!plain) return `片段 #${messageId}`;
    const first = plain.split(/[。！？!?\n]/)[0]?.trim() || plain;
    return first.length > 20 ? `${first.slice(0, 20)}…` : first;
  }

  function sortClipsByPref(list) {
    const copy = list.slice();
    if (uiPrefs.clipOrder === 'floor_asc') {
      return copy.sort((a, b) => (Number(a.messageId) || 0) - (Number(b.messageId) || 0) || (a.createdAt || 0) - (b.createdAt || 0));
    }
    return copy.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  function pickSingleImageFile(inputId) {
    return new Promise(resolve => {
      doc.getElementById(inputId)?.remove();
      const inp = doc.createElement('input');
      inp.id = inputId;
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';
      let settled = false;
      const finish = file => {
        if (settled) return;
        settled = true;
        setTimeout(() => { try { inp.remove(); } catch { /* ignore */ } }, 400);
        resolve(isBootActive() ? file : null);
      };
      inp.addEventListener('change', () => finish(inp.files?.[0] ?? null), { once: true });
      inp.addEventListener('cancel', () => finish(null), { once: true });
      doc.body.appendChild(inp);
      inp.click();
    });
  }

  // =========================================================================
  // 确认弹窗 / 顶部头图弹窗 / 本卡人物弹窗 / 收录编辑弹窗
  // =========================================================================
  function closeConfirmDialog(val = false) {
    unbindViewportSync('confirm');
    doc.getElementById(ID.confirm)?.remove();
    syncBackdropBlurPause();
    if (typeof state.confirmResolve === 'function') {
      const res = state.confirmResolve;
      state.confirmResolve = null;
      res(Boolean(val));
    }
  }

  function showConfirmDialog({ title = '请确认', message = '', confirmText = '确定', cancelText = '取消', danger = false } = {}) {
    closeConfirmDialog(false);
    return new Promise(resolve => {
      state.confirmResolve = resolve;
      const wrap = doc.createElement('div');
      wrap.id = ID.confirm;
      wrap.innerHTML = `
        <div class="jzj-dlg" role="dialog" aria-modal="true">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <strong style="font-size:13.5px;color:var(--jzj-text);">${encodeHtml(title)}</strong>
            <button type="button" class="jzj-dlg-close" data-cf-cancel>${SVG.close}</button>
          </div>
          <div style="font-size:12px;line-height:1.6;color:var(--jzj-muted);white-space:pre-line;">${encodeHtml(message)}</div>
          <div style="display:flex;justify-content:flex-end;gap:7px;margin-top:2px;">
            <button type="button" class="jzj-btn" data-cf-cancel>${encodeHtml(cancelText)}</button>
            <button type="button" class="jzj-btn ${danger ? 'jzj-btn--danger' : 'jzj-btn--pri'}" data-cf-ok>${encodeHtml(confirmText)}</button>
          </div>
        </div>
      `;
      primeModalSkinBeforeMount(wrap);
      doc.body.appendChild(wrap);
      syncBackdropBlurPause();
      bindViewportSync(wrap, 'confirm');
      wrap.addEventListener('click', e => {
        e.stopPropagation();
        if (e.target === wrap || e.target.closest('[data-cf-cancel]')) { closeConfirmDialog(false); return; }
        if (e.target.closest('[data-cf-ok]')) closeConfirmDialog(true);
      });
    });
  }

  function closeDiagModal() {
    unbindViewportSync('diag');
    doc.getElementById(ID.diag)?.remove();
    syncBackdropBlurPause();
  }

  function runSafeAction(fn, label = 'action') {
    try {
      const res = fn();
      if (res && typeof res.then === 'function') {
        res.catch(err => {
          logger.error(`[JianZouJi] ${label} failed:`, err);
          notifier?.error?.(`操作异常（${err?.message || label}），可打开检测日志查看`);
        });
      }
    } catch (err) {
      logger.error(`[JianZouJi] ${label} sync error:`, err);
      notifier?.error?.(`操作异常（${err?.message || label}），可打开检测日志查看`);
    }
  }

  async function buildDiagReportText() {
    const safeRead = (fn, fb = 'err') => {
      try { return fn(); } catch (err) { return `${fb}(${err?.message || err})`; }
    };
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const vv = safeRead(() => getVisualViewportRect(), { width: 0, height: 0 });
    const dpr = safeRead(() => Math.round((hostWin.devicePixelRatio || 1) * 100) / 100, 1);
    const ua = safeRead(() => String(hostWin.navigator?.userAgent || navigator?.userAgent || 'unknown'), 'unknown');

    const ctx = safeRead(() => getStContext(), null);
    const chatId = safeRead(() => readActiveChatId(), null);
    const charId = safeRead(() => readActiveCharIndex(), null);
    const lastMesId = safeRead(() => readFastLastMessageId(), null);
    const domMesCount = safeRead(() => locateChatRoot()?.querySelectorAll?.('div.mes[mesid]')?.length ?? 0, 0);
    const discBtnCount = safeRead(() => locateChatRoot()?.querySelectorAll?.(`.${CLS.mesBtn}`)?.length ?? 0, 0);
    const extMenuMounted = safeRead(() => Boolean(doc.getElementById(ID.menuBtn)), false);
    const qrMounted = safeRead(() => Boolean(state.qrBound || (state.qrTopic && doc.getElementById(state.qrTopic))), false);

    let activeCount = 0;
    let deletedCount = 0;
    let customImgCount = 0;
    let dbStatus = db ? 'connected' : 'closed';
    try {
      const all = await getAllClipsDB({ includeBody: false });
      dbStatus = 'ok';
      all.forEach(c => {
        if (!c) return;
        if (c.deletedAt != null) deletedCount++;
        else {
          activeCount++;
          if (c.hasCustomImage) customImgCount++;
        }
      });
    } catch (err) {
      dbStatus = `error (${err?.message || err})`;
    }

    let lsBytes = 0;
    let lsStatus = 'unavailable';
    try {
      const st = getStorage();
      if (st) {
        Object.values(LS_KEY).forEach(k => {
          const v = st.getItem(k);
          if (v) lsBytes += v.length * 2;
        });
        lsStatus = `ok (~${Math.round((lsBytes / 1024) * 10) / 10} KB)`;
      }
    } catch (err) {
      lsStatus = `error (${err?.message || err})`;
    }

    const extBackupTs = safeRead(() => coerceTs(ctx?.extensionSettings?.[EXT_SETTINGS_KEY]?.updatedAt, 0), 0);
    const localTs = safeRead(() => coerceTs(getStorage()?.getItem(LS_KEY.metaTs), 0), 0);
    const bannerMode = bannerCacheDataUrl
      ? `local (${Math.round((bannerCacheDataUrl.length * 0.75) / 1024)} KB)`
      : (uiPrefs.bannerUrl ? 'url' : 'none');

    const lines = [
      `=== 间奏集 INTERLUDE 检测日志 ===`,
      `时间: ${stamp}`,
      `版本: v${VERSION} (${isBootActive() ? 'active' : 'inactive'})`,
      `视口: ${vv.width}x${vv.height} @${dpr}x | 触屏窄屏=${safeRead(() => (isMobileTouchDevice() ? '是' : '否'), '?')}`,
      `环境: ${ua}`,
      `宿主: ST=${ctx ? 'ok' : 'missing'} | Helper=${state.tavernBridge ? 'ok' : 'missing'} | 魔棒入口=${extMenuMounted ? 'ok' : 'missing'} | 快捷按钮=${qrMounted ? 'ok' : 'unmounted'}`,
      `对话: charId=${charId ?? 'none'} | chatId=${chatId ? String(chatId).slice(0, 36) : 'none'} | 最新楼层=${lastMesId ?? 'none'}`,
      `挂载: DOM楼层=${domMesCount} | 黑胶按钮=${discBtnCount} | 本话已收录=${state.currentChatClipIds.size}`,
      `存储: IndexedDB=${dbStatus} | 有效片段=${activeCount} (含单篇配图 ${customImgCount}) | 待清理缓存=${deletedCount}`,
      `配置: LocalStorage=${lsStatus} | localTs=${localTs || 0} | extBackupTs=${extBackupTs || 0}`,
      `偏好: 面板=${uiPrefs.skin} | 存图=${uiPrefs.exportTheme} | 字号=读${uiPrefs.readingFontSize}/存${uiPrefs.exportFontSize} | 外框=${uiPrefs.exportFramed ? '开' : '满铺'} | 左齐=${uiPrefs.exportAlignLeft ? '开' : '关'} | 头图=${bannerMode}`,
      `--- 最近运行记录 (${diagLogEntries.length}) ---`,
      ...(diagLogEntries.length ? diagLogEntries : ['(暂无异常或警告记录)']),
    ];
    return lines.join('\n');
  }

  async function copyTextWithFallback(text) {
    try {
      if (typeof navigator?.clipboard?.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch { /* fallback to execCommand */ }
    try {
      const ta = doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'readonly');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      doc.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = doc.execCommand('copy');
      ta.remove();
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  async function openDiagModal() {
    closeDiagModal();
    const wrap = doc.createElement('div');
    wrap.id = ID.diag;
    wrap.innerHTML = `
      <div class="jzj-dlg" role="dialog" aria-modal="true" aria-label="检测日志">
        <div class="jzj-dlg-head">
          <span class="jzj-dlg-title">${SVG.pulse}<span>检测日志</span></span>
          <button type="button" class="jzj-dlg-close" data-dg-close>${SVG.close}</button>
        </div>
        <div class="jzj-dlg-body">
          <div class="jzj-hint">包含当前环境、存储状态与最近异常记录，遇到问题可一键复制反馈。</div>
          <pre class="jzj-diag-pre" data-dg-pre>正在读取检测信息…</pre>
        </div>
        <div class="jzj-dlg-foot">
          <div style="display:inline-flex;gap:7px;">
            <button type="button" class="jzj-btn" data-dg-refresh>刷新</button>
            <button type="button" class="jzj-btn" data-dg-purge>${SVG.broom}<span>清理缓存</span></button>
          </div>
          <div class="jzj-dlg-foot-r">
            <button type="button" class="jzj-btn jzj-btn--pri" data-dg-copy>${SVG.copy}<span>复制日志</span></button>
          </div>
        </div>
      </div>
    `;
    primeModalSkinBeforeMount(wrap);
    doc.body.appendChild(wrap);
    syncBackdropBlurPause();
    bindViewportSync(wrap, 'diag');

    const preEl = wrap.querySelector('[data-dg-pre]');
    let latestReport = '';
    const refresh = async () => {
      if (preEl) preEl.textContent = '正在读取检测信息…';
      try {
        const txt = await buildDiagReportText();
        latestReport = txt;
        if (isBootActive() && preEl?.isConnected) preEl.textContent = txt;
      } catch (err) {
        logger.error('[JianZouJi] diag refresh failed:', err);
        const fb = `检测日志读取异常: ${err?.stack || err?.message || err}`;
        latestReport = fb;
        if (isBootActive() && preEl?.isConnected) preEl.textContent = fb;
      }
    };
    void refresh();

    wrap.addEventListener('click', async e => {
      e.stopPropagation();
      if (e.target === wrap || e.target.closest('[data-dg-close]')) {
        closeDiagModal();
        return;
      }
      if (e.target.closest('[data-dg-refresh]')) {
        await refresh();
        notifier?.info?.('已刷新检测状态');
        return;
      }
      if (e.target.closest('[data-dg-purge]')) {
        const ok = await showConfirmDialog({
          title: '清理已删缓存',
          message: '仅清理已移除片段的残留记录以释放空间，不影响当前保留的任何片段。',
          confirmText: '清理',
          danger: true,
        });
        if (ok) {
          const n = await hardPurgeDeletedDB();
          await refresh();
          notifier?.success?.(n > 0 ? `已清理 ${n} 条已删记录` : '没有需要清理的缓存');
        }
        return;
      }
      if (e.target.closest('[data-dg-copy]')) {
        if (!latestReport) latestReport = await buildDiagReportText();
        const ok = await copyTextWithFallback(latestReport);
        if (ok) notifier?.success?.('已复制检测日志');
        else notifier?.warning?.('自动复制受限，请长按上方文本框手动全选复制');
      }
    });
  }

  function closeExcludeModal() {
    unbindViewportSync('exclude');
    doc.getElementById(ID.exclude)?.remove();
    syncBackdropBlurPause();
  }

  function notifyExcludeRulesUpdated() {
    state.searchPlainCache.clear();
    state.rawInspectHtmlCache.clear();
    state.searchBaseCache = { sig: '', chatHash: 0, matches: [] };
    if (ui?.panel?.classList.contains('is-open')) {
      if (state.activeTab === 'search' && ui.input?.value?.trim()) {
        executeChatSearch();
      } else if (state.activeTab === 'clips') {
        renderClipsView();
      } else if (state.activeTab === 'collections') {
        renderCollectionsView();
      }
    }
  }

  async function refreshSavedClipsPreviews() {
    const all = await getAllClipsDB({ includeBody: true });
    const active = all.filter(c => c && !c.deletedAt);
    if (!active.length) return 0;
    const changed = [];
    for (const c of active) {
      const src = (!c.editedAt && typeof c.message === 'string' && c.message.trim())
        ? c.message
        : (c.editedMessageHtml || c.messageHtml || c.editedMessage || c.message || '');
      if (!src) continue;
      const clean = extractCleanPlainText(src);
      if (!clean) continue;
      const nextPrev = clean.slice(0, PREVIEW_MAX_LEN);
      let touched = false;
      if (nextPrev !== (c.previewText || '')) {
        c.previewText = nextPrev;
        touched = true;
      }
      if (c.title && isPollutedPreview(c.title)) {
        c.title = suggestDefaultTitle(clean, c.messageId);
        touched = true;
      }
      if (touched) changed.push(c);
    }
    if (changed.length) {
      await batchPutClipsDB(changed);
      await reloadClips();
    }
    notifyExcludeRulesUpdated();
    return changed.length;
  }

  function openExcludeModal() {
    closeExcludeModal();
    const wrap = doc.createElement('div');
    wrap.id = ID.exclude;
    wrap.innerHTML = `
      <div class="jzj-dlg" role="dialog" aria-modal="true" aria-label="正文净化规则">
        <div class="jzj-dlg-head">
          <span class="jzj-dlg-title">${SVG.sliders}<span>正文净化规则</span></span>
          <button type="button" class="jzj-dlg-close" data-ex-close>${SVG.close}</button>
        </div>
        <div class="jzj-dlg-body">
          <div class="jzj-br-sec" data-ex-opts></div>
          <div class="jzj-br-sec">
            <div class="jzj-field-lbl">
              <span>排除标签块</span>
              <span class="jzj-hint">剥离 &lt;标签&gt;…&lt;/标签&gt;</span>
            </div>
            <div class="jzj-chip-box" data-ex-tags></div>
            <div class="jzj-add-row">
              <input type="text" class="jzj-f-input" data-ex-tag-inp placeholder="输入标签名（如 statusbar note，空格分隔）" />
              <button type="button" class="jzj-btn" data-ex-tag-add>${SVG.plusSm}<span>添加</span></button>
            </div>
          </div>
          <div class="jzj-br-sec">
            <div class="jzj-field-lbl">
              <span>排除特征词</span>
              <span class="jzj-hint">过滤含该词的状态行或小卡片</span>
            </div>
            <div class="jzj-chip-box" data-ex-kws></div>
            <div class="jzj-add-row">
              <input type="text" class="jzj-f-input" data-ex-kw-inp placeholder="输入折叠栏特征词（如 状态栏 属性面板，空格分隔）" />
              <button type="button" class="jzj-btn" data-ex-kw-add>${SVG.plusSm}<span>添加</span></button>
            </div>
          </div>
        </div>
        <div class="jzj-dlg-foot">
          <button type="button" class="jzj-btn" data-ex-reset>恢复默认</button>
          <div class="jzj-dlg-foot-r">
            <button type="button" class="jzj-btn" data-ex-rebuild>刷新旧摘要</button>
            <button type="button" class="jzj-btn jzj-btn--pri" data-ex-close>完成</button>
          </div>
        </div>
      </div>
    `;
    primeModalSkinBeforeMount(wrap);
    doc.body.appendChild(wrap);
    syncBackdropBlurPause();
    bindViewportSync(wrap, 'exclude');

    const optsBox = wrap.querySelector('[data-ex-opts]');
    const tagsBox = wrap.querySelector('[data-ex-tags]');
    const kwsBox = wrap.querySelector('[data-ex-kws]');
    const tagInp = wrap.querySelector('[data-ex-tag-inp]');
    const kwInp = wrap.querySelector('[data-ex-kw-inp]');

    [wrap.querySelector('[data-ex-tag-add]'), wrap.querySelector('[data-ex-kw-add]')].forEach(b => {
      if (!b) return;
      b.addEventListener('pointerdown', e => e.preventDefault());
      b.addEventListener('mousedown', e => e.preventDefault());
    });

    const paintOpts = () => {
      const items = [
        {
          key: 'extractContent',
          on: excludeRules.extractContent !== false,
          title: '自动提取 <content> 正文块',
          sub: '检测到 <content> / <正文> 包裹时，自动忽略块外全部状态栏与附录',
        },
        {
          key: 'stripDetails',
          on: excludeRules.stripDetails !== false,
          title: '自动过滤 <details> 折叠抽屉',
          sub: '在全局查找、摘要与纯文模式下跳过剧情分支、折叠小剧场',
        },
        {
          key: 'applyToStyled',
          on: Boolean(excludeRules.applyToStyled),
          title: '阅读「样式」模式也套用排除',
          sub: '开启后在保留气泡/字体美化的同时，一并隐藏命中的排除块',
        },
      ];
      optsBox.innerHTML = items.map(it => `
        <button type="button" role="checkbox" aria-checked="${it.on ? 'true' : 'false'}" class="jzj-ex-opt ${it.on ? 'is-on' : ''}" data-ex-toggle="${it.key}">
          <span class="jzj-chk-box ${it.on ? 'is-on' : ''}">${it.on ? SVG.checkSm : ''}</span>
          <span class="jzj-ex-opt-main">
            <span class="jzj-ex-opt-title">${encodeHtml(it.title)}</span>
            <span class="jzj-ex-opt-sub">${encodeHtml(it.sub)}</span>
          </span>
        </button>
      `).join('');
    };

    const paintTags = () => {
      const arr = excludeRules.tags || [];
      tagsBox.innerHTML = arr.length
        ? arr.map(t => `
          <span class="jzj-ex-chip jzj-ex-chip--tag">
            <span class="jzj-ex-chip-code">&lt;${encodeHtml(t)}&gt;</span>
            <button type="button" class="jzj-ex-chip-del" data-ex-rm-tag="${encodeHtml(t)}" title="移除">${SVG.closeSm}</button>
          </span>
        `).join('')
        : '<span class="jzj-hint">暂无自定义排除标签</span>';
    };

    const paintKws = () => {
      const arr = excludeRules.keywords || [];
      kwsBox.innerHTML = arr.length
        ? arr.map(k => `
          <span class="jzj-ex-chip">
            <span>${encodeHtml(k)}</span>
            <button type="button" class="jzj-ex-chip-del" data-ex-rm-kw="${encodeHtml(k)}" title="移除">${SVG.closeSm}</button>
          </span>
        `).join('')
        : '<span class="jzj-hint">暂无排除特征词</span>';
    };

    paintOpts();
    paintTags();
    paintKws();

    const commitTags = () => {
      const rawParts = String(tagInp.value || '').split(/[,，、\s]+/).map(s => s.trim()).filter(Boolean);
      if (!rawParts.length) return;
      let added = 0;
      let blockedHtml = false;
      const next = [...(excludeRules.tags || [])];
      for (const part of rawParts) {
        const bare = part.replace(/^[<\/#]+|[>\/]+$/g, '').trim();
        if (RESERVED_HTML_TAGS.has(bare.toLowerCase())) {
          blockedHtml = true;
          continue;
        }
        const norm = normalizeExcludeTagToken(part);
        if (norm && !next.includes(norm) && next.length < 48) {
          next.push(norm);
          added++;
        }
      }
      if (blockedHtml) notifier?.warning?.('标准网页排版标签不可排除，请填写预设自定义标签名');
      if (added > 0) {
        excludeRules.tags = next;
        saveExcludes();
        paintTags();
        notifyExcludeRulesUpdated();
      }
      tagInp.value = '';
    };

    const commitKws = () => {
      const rawParts = String(kwInp.value || '').split(/[,，、\s]+/).map(s => s.trim()).filter(Boolean);
      if (!rawParts.length) return;
      let added = 0;
      const next = [...(excludeRules.keywords || [])];
      for (const part of rawParts) {
        const norm = normalizeExcludeKeywordToken(part);
        if (norm && !next.includes(norm) && next.length < 36) {
          next.push(norm);
          added++;
        }
      }
      if (added > 0) {
        excludeRules.keywords = next;
        saveExcludes();
        paintKws();
        notifyExcludeRulesUpdated();
      }
      kwInp.value = '';
    };

    tagInp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); commitTags(); } });
    kwInp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); commitKws(); } });

    wrap.addEventListener('click', async e => {
      e.stopPropagation();
      if (e.target === wrap || e.target.closest('[data-ex-close]')) {
        commitTags();
        commitKws();
        closeExcludeModal();
        return;
      }
      const tog = e.target.closest('[data-ex-toggle]');
      if (tog) {
        const k = tog.getAttribute('data-ex-toggle');
        if (k === 'extractContent') excludeRules.extractContent = !(excludeRules.extractContent !== false);
        else if (k === 'stripDetails') excludeRules.stripDetails = !(excludeRules.stripDetails !== false);
        else if (k === 'applyToStyled') excludeRules.applyToStyled = !excludeRules.applyToStyled;
        saveExcludes();
        paintOpts();
        notifyExcludeRulesUpdated();
        return;
      }
      if (e.target.closest('[data-ex-tag-add]')) {
        commitTags();
        try { tagInp.focus({ preventScroll: true }); } catch { tagInp.focus(); }
        return;
      }
      if (e.target.closest('[data-ex-kw-add]')) {
        commitKws();
        try { kwInp.focus({ preventScroll: true }); } catch { kwInp.focus(); }
        return;
      }
      const rmTag = e.target.closest('[data-ex-rm-tag]');
      if (rmTag) {
        const t = rmTag.getAttribute('data-ex-rm-tag');
        excludeRules.tags = (excludeRules.tags || []).filter(x => x !== t);
        saveExcludes();
        paintTags();
        notifyExcludeRulesUpdated();
        return;
      }
      const rmKw = e.target.closest('[data-ex-rm-kw]');
      if (rmKw) {
        const k = rmKw.getAttribute('data-ex-rm-kw');
        excludeRules.keywords = (excludeRules.keywords || []).filter(x => x !== k);
        saveExcludes();
        paintKws();
        notifyExcludeRulesUpdated();
        return;
      }
      if (e.target.closest('[data-ex-reset]')) {
        excludeRules = defaultExcludeRules();
        saveExcludes();
        paintOpts();
        paintTags();
        paintKws();
        notifyExcludeRulesUpdated();
        notifier?.info?.('已恢复默认净化规则');
        return;
      }
      const rebuildBtn = e.target.closest('[data-ex-rebuild]');
      if (rebuildBtn) {
        if (rebuildBtn.disabled) return;
        commitTags();
        commitKws();
        rebuildBtn.disabled = true;
        rebuildBtn.textContent = '刷新中…';
        try {
          const updated = await refreshSavedClipsPreviews();
          notifier?.success?.(updated > 0 ? `已刷新 ${updated} 条片段的纯净摘要` : '现有片段摘要均已干净');
        } catch (err) {
          logger.warn?.('[JianZouJi] refreshSavedClipsPreviews error:', err);
          notifier?.error?.('刷新摘要失败');
        } finally {
          if (rebuildBtn.isConnected) {
            rebuildBtn.disabled = false;
            rebuildBtn.textContent = '刷新旧摘要';
          }
        }
      }
    });
  }

  function closeBannerModal() {
    if (typeof state.bannerPeekCleanup === 'function') {
      try { state.bannerPeekCleanup(); } catch { /* ignore */ }
      state.bannerPeekCleanup = null;
    }
    unbindViewportSync('banner');
    doc.getElementById(ID.banner)?.remove();
    syncBackdropBlurPause();
  }

  function openBannerModal() {
    closeBannerModal();
    const wrap = doc.createElement('div');
    wrap.id = ID.banner;
    const curSrc = getActiveBannerSrc();

    wrap.innerHTML = `
      <div class="jzj-dlg" role="dialog" aria-modal="true">
        <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid var(--jzj-divider);">
          <span class="jzj-dlg-title">顶部渐变头图</span>
          <button type="button" class="jzj-dlg-close" data-bn-close>${SVG.close}</button>
        </div>
        <div class="jzj-banner-preview${curSrc ? ' is-draggable' : ''}" data-bn-prev>
          <div class="jzj-banner-prev-wrap" data-bn-prev-wrap></div>
          <span data-bn-empty-txt style="${curSrc ? 'display:none;' : ''}">未设置头图（仅在顶部柔和渐变显示）</span>
          <span class="jzj-banner-prev-tip" data-bn-pos-tip style="${curSrc ? '' : 'display:none;'}">上下拖动调位置 · ${clampPosY(uiPrefs.bannerPosY, 25)}%</span>
        </div>
        <div class="jzj-field">
          <div class="jzj-field-lbl"><span>图片直链（可选）</span><span class="jzj-hint">或直接从本地上传</span></div>
          <input type="text" class="jzj-f-input" data-bn-url value="${encodeHtml(uiPrefs.bannerUrl || '')}" placeholder="https://..." />
        </div>
        <div class="jzj-field" data-bn-op-field>
          <div class="jzj-field-lbl"><span>头图透明度</span><span class="jzj-hint" data-bn-op-val>${Math.round((uiPrefs.bannerOpacity ?? 0.72) * 100)}%</span></div>
          <input type="range" class="jzj-range" min="0.2" max="1" step="0.05" value="${uiPrefs.bannerOpacity ?? 0.72}" data-bn-op />
        </div>
        <div class="jzj-field" data-bn-reach-field>
          <div class="jzj-field-lbl"><span>渐变范围</span><span class="jzj-hint" data-bn-reach-val>${uiPrefs.bannerReach ?? 36}%</span></div>
          <input type="range" class="jzj-range" min="20" max="65" step="1" value="${uiPrefs.bannerReach ?? 36}" data-bn-reach />
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:7px;">
          <div style="display:flex;gap:6px;">
            <button type="button" class="jzj-btn" data-bn-upload>${SVG.upload}<span>上传图片</span></button>
            <button type="button" class="jzj-btn jzj-btn--danger" data-bn-clear>清除</button>
          </div>
          <button type="button" class="jzj-btn jzj-btn--pri" data-bn-save>应用</button>
        </div>
      </div>
    `;
    primeModalSkinBeforeMount(wrap);
    doc.body.appendChild(wrap);
    syncBackdropBlurPause();
    bindViewportSync(wrap, 'banner');

    const prevEl = wrap.querySelector('[data-bn-prev]');
    const prevWrap = wrap.querySelector('[data-bn-prev-wrap]');
    const emptyTxt = wrap.querySelector('[data-bn-empty-txt]');
    const posTip = wrap.querySelector('[data-bn-pos-tip]');
    const urlInp = wrap.querySelector('[data-bn-url]');
    urlInp?.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && !ev.isComposing && ev.keyCode !== 229) {
        ev.preventDefault();
        urlInp.blur();
      }
    });
    const opField = wrap.querySelector('[data-bn-op-field]');
    const opRange = wrap.querySelector('[data-bn-op]');
    const opVal = wrap.querySelector('[data-bn-op-val]');
    const reachField = wrap.querySelector('[data-bn-reach-field]');
    const reachRange = wrap.querySelector('[data-bn-reach]');
    const reachVal = wrap.querySelector('[data-bn-reach-val]');

    const renderPreviewBox = src => {
      const opacity = uiPrefs.bannerOpacity ?? 0.72;
      const reachPct = uiPrefs.bannerReach ?? 36;
      const posY = clampPosY(uiPrefs.bannerPosY, 25);
      const prevH = Math.max(54, Math.min(122, Math.round(122 * (reachPct / 50))));
      if (src) {
        let img = prevWrap.querySelector('img');
        if (!img) {
          img = doc.createElement('img');
          img.alt = '';
          prevWrap.appendChild(img);
        }
        if (img.dataset.src !== src) {
          img.dataset.src = src;
          img.src = src;
        }
        prevWrap.style.maxHeight = `${prevH}px`;
        prevWrap.style.opacity = String(opacity);
        prevEl.classList.add('is-draggable');
        emptyTxt.style.display = 'none';
        posTip.style.display = '';
        posTip.textContent = `上下拖动调位置 · ${posY}%`;
        syncImgVerticalPan(img, prevWrap, posY, prevH);
      } else {
        prevWrap.innerHTML = '';
        prevEl.classList.remove('is-draggable');
        emptyTxt.style.display = '';
        posTip.style.display = 'none';
      }
    };
    renderPreviewBox(curSrc);

    // 方案 A：按住滑轨或拖动取景时隐藏弹窗外壳，直接透视背后真实主面板
    let activePeekEl = null;
    const startPeek = targetEl => {
      if (!getActiveBannerSrc()) return;
      if (activePeekEl && activePeekEl !== targetEl) activePeekEl.classList.remove('is-peek-active');
      activePeekEl = targetEl;
      activePeekEl?.classList.add('is-peek-active');
      wrap.classList.add('is-peeking');
    };
    const endPeek = () => {
      wrap.classList.remove('is-peeking');
      if (activePeekEl) {
        activePeekEl.classList.remove('is-peek-active');
        activePeekEl = null;
      }
    };

    const bindSliderPeek = (rangeEl, fieldEl) => {
      rangeEl.addEventListener('pointerdown', () => startPeek(fieldEl));
      rangeEl.addEventListener('touchstart', () => startPeek(fieldEl), { passive: true });
    };
    bindSliderPeek(opRange, opField);
    bindSliderPeek(reachRange, reachField);

    // 预览框上下拖动无损调节纵向取景焦点（Pointer + Touch 双轨兼容安卓 WebView / TT酒馆 / iOS）
    let dragMode = '';
    let dragStartY = 0;
    let dragStartPos = 25;
    const beginDragAt = (clientY, mode) => {
      if (!getActiveBannerSrc()) return false;
      dragMode = mode;
      dragStartY = clientY;
      dragStartPos = clampPosY(uiPrefs.bannerPosY, 25);
      startPeek(prevEl);
      return true;
    };
    const updateDragAt = clientY => {
      if (!dragMode) return;
      const dy = clientY - dragStartY;
      const nextPos = clampPosY(dragStartPos - Math.round(dy * 0.55), 25);
      if (nextPos !== uiPrefs.bannerPosY) {
        uiPrefs.bannerPosY = nextPos;
        posTip.textContent = `上下拖动调位置 · ${nextPos}%`;
        renderPreviewBox(getActiveBannerSrc());
        applyBannerVisuals();
      }
    };
    const onPrevPointerDown = ev => {
      if (dragMode === 'touch') return;
      if (beginDragAt(ev.clientY, 'pointer')) {
        try { prevEl.setPointerCapture?.(ev.pointerId); } catch { /* ignore */ }
      }
    };
    const onPrevPointerMove = ev => {
      if (dragMode !== 'pointer') return;
      updateDragAt(ev.clientY);
    };
    const onPrevTouchStart = ev => {
      if (ev.touches.length !== 1) return;
      beginDragAt(ev.touches[0].clientY, 'touch');
    };
    const onPrevTouchMove = ev => {
      if (dragMode !== 'touch' || ev.touches.length !== 1) return;
      if (ev.cancelable) ev.preventDefault();
      updateDragAt(ev.touches[0].clientY);
    };
    const onGlobalRelease = () => {
      dragMode = '';
      endPeek();
    };
    prevEl.addEventListener('pointerdown', onPrevPointerDown);
    prevEl.addEventListener('pointermove', onPrevPointerMove);
    prevEl.addEventListener('touchstart', onPrevTouchStart, { passive: true });
    prevEl.addEventListener('touchmove', onPrevTouchMove, { passive: false });
    hostWin.addEventListener('pointerup', onGlobalRelease);
    hostWin.addEventListener('pointercancel', onGlobalRelease);
    hostWin.addEventListener('touchend', onGlobalRelease, { passive: true });
    hostWin.addEventListener('touchcancel', onGlobalRelease, { passive: true });
    state.bannerPeekCleanup = () => {
      prevEl.removeEventListener('pointerdown', onPrevPointerDown);
      prevEl.removeEventListener('pointermove', onPrevPointerMove);
      prevEl.removeEventListener('touchstart', onPrevTouchStart);
      prevEl.removeEventListener('touchmove', onPrevTouchMove);
      hostWin.removeEventListener('pointerup', onGlobalRelease);
      hostWin.removeEventListener('pointercancel', onGlobalRelease);
      hostWin.removeEventListener('touchend', onGlobalRelease);
      hostWin.removeEventListener('touchcancel', onGlobalRelease);
    };

    syncRangeFill(opRange);
    syncRangeFill(reachRange);

    opRange.addEventListener('input', () => {
      syncRangeFill(opRange);
      const v = parseFloat(opRange.value) || 0.72;
      opVal.textContent = `${Math.round(v * 100)}%`;
      uiPrefs.bannerOpacity = v;
      renderPreviewBox(getActiveBannerSrc());
      applyBannerVisuals();
    });

    reachRange.addEventListener('input', () => {
      syncRangeFill(reachRange);
      const r = Math.max(20, Math.min(65, Math.round(Number(reachRange.value) || 36)));
      reachVal.textContent = `${r}%`;
      uiPrefs.bannerReach = r;
      renderPreviewBox(getActiveBannerSrc());
      applyBannerVisuals();
    });

    wrap.addEventListener('click', async e => {
      e.stopPropagation();
      if (e.target === wrap || e.target.closest('[data-bn-close]')) {
        savePrefs();
        closeBannerModal();
        return;
      }
      if (e.target.closest('[data-bn-upload]')) {
        const file = await pickSingleImageFile(ID.bannerFile);
        if (!file) return;
        try {
          const comp = await compressImageSource(file, 1080, 0.85);
          bannerCacheDataUrl = comp.dataUrl;
          uiPrefs.bannerUrl = '';
          uiPrefs.bannerPosY = 25;
          urlInp.value = '';
          await saveMetaDB('custom_banner_data', bannerCacheDataUrl);
          savePrefs();
          renderPreviewBox(bannerCacheDataUrl);
          applyBannerVisuals();
          notifier?.success?.('顶部头图已更新');
        } catch (err) {
          logger.error('[JianZouJi] banner image failed:', err);
          notifier?.error?.('图片处理失败，请换一张重试');
        }
        return;
      }
      if (e.target.closest('[data-bn-clear]')) {
        bannerCacheDataUrl = '';
        uiPrefs.bannerUrl = '';
        urlInp.value = '';
        await deleteMetaDB('custom_banner_data').catch(err => logger.warn?.('[JianZouJi] delete banner failed:', err));
        savePrefs();
        renderPreviewBox('');
        applyBannerVisuals();
        notifier?.info?.('已清除顶部头图');
        return;
      }
      if (e.target.closest('[data-bn-save]')) {
        const url = String(urlInp.value || '').trim();
        if (url) {
          bannerCacheDataUrl = '';
          await deleteMetaDB('custom_banner_data').catch(err => logger.warn?.('[JianZouJi] delete banner failed:', err));
          uiPrefs.bannerUrl = url;
        }
        uiPrefs.bannerOpacity = parseFloat(opRange.value) || 0.72;
        uiPrefs.bannerReach = Math.max(20, Math.min(65, Math.round(Number(reachRange.value) || 36)));
        savePrefs();
        applyBannerVisuals();
        closeBannerModal();
        notifier?.success?.('头图设置已保存');
      }
    });
  }

  function closeCastModal() {
    unbindViewportSync('cast');
    doc.getElementById(ID.cast)?.remove();
    syncBackdropBlurPause();
  }

  function openCastModal(cardKey) {
    closeCastModal();
    const wrap = doc.createElement('div');
    wrap.id = ID.cast;
    const lkCast = buildLiveCharacterLookup();
    const curList = getCardCastList(
      cardKey,
      [...state.clips, ...state.allClipsCache].filter(c => resolveLiveClipCharInfo(c, lkCast).cardKey === cardKey),
    );
    wrap.innerHTML = `
      <div class="jzj-dlg" role="dialog" aria-modal="true">
        <div class="jzj-dlg-head">
          <span class="jzj-dlg-title">本卡人物标签</span>
          <button type="button" class="jzj-dlg-close" data-cm-close>${SVG.close}</button>
        </div>
        <div class="jzj-dlg-body">
          <div class="jzj-hint" style="line-height:1.5;">按当前角色卡独立保存，空格分隔可批量添加；点 ${SVG.hintClose} 可从本卡永久移除。</div>
          <div class="jzj-chip-box jzj-chip-box--modal" data-cm-list></div>
          <div class="jzj-add-row">
            <input type="text" class="jzj-f-input" data-cm-input placeholder="输入人物名称（空格分隔，可批量添加）" />
            <button type="button" class="jzj-btn jzj-btn--pri" data-cm-add>添加</button>
          </div>
        </div>
      </div>
    `;
    primeModalSkinBeforeMount(wrap);
    doc.body.appendChild(wrap);
    syncBackdropBlurPause();
    bindViewportSync(wrap, 'cast');

    let list = [...curList];
    const listBox = wrap.querySelector('[data-cm-list]');
    const input = wrap.querySelector('[data-cm-input]');
    const addBtn = wrap.querySelector('[data-cm-add]');
    addBtn.addEventListener('pointerdown', e => e.preventDefault());
    addBtn.addEventListener('mousedown', e => e.preventDefault());

    const paint = () => {
      listBox.innerHTML = list.length
        ? list.map(n => `<span class="jzj-split-chip jzj-split-chip--cast is-on"><span class="jzj-split-main">${SVG.userSm}<span>${encodeHtml(n)}</span></span><button type="button" class="jzj-split-del" data-cm-rm="${encodeHtml(n)}">${SVG.closeSm}</button></span>`).join('')
        : `<span class="jzj-hint">暂无人物标签</span>`;
    };
    paint();

    const commit = () => {
      const items = parseTagString(input.value);
      if (!items.length) return;
      addCardCastNames(cardKey, items);
      items.forEach(n => { if (!list.includes(n)) list.push(n); });
      input.value = '';
      paint();
      listBox.scrollTop = listBox.scrollHeight;
      if (state.activeTab === 'clips') renderClipsView();
      else if (state.activeTab === 'collections') renderCollectionsView();
    };

    input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); commit(); } });
    wrap.addEventListener('click', async e => {
      e.stopPropagation();
      if (e.target === wrap || e.target.closest('[data-cm-close]')) { closeCastModal(); return; }
      if (e.target.closest('[data-cm-add]')) { commit(); try { input.focus({ preventScroll: true }); } catch { input.focus(); } return; }
      const rm = e.target.closest('[data-cm-rm]');
      if (rm) {
        const name = rm.getAttribute('data-cm-rm');
        const ok = await purgeCastGlobally(cardKey, name);
        if (!ok) return;
        list = list.filter(x => x !== name);
        paint();
      }
    });
    setTimeout(() => { try { input.focus({ preventScroll: true }); } catch { input.focus(); } }, 20);
  }

  function openTagModal() {
    closeCastModal();
    const wrap = doc.createElement('div');
    wrap.id = ID.cast;
    const curList = getAllGeneralTags([...state.clips, ...state.allClipsCache]);
    wrap.innerHTML = `
      <div class="jzj-dlg" role="dialog" aria-modal="true">
        <div class="jzj-dlg-head">
          <span class="jzj-dlg-title">全局常用标签</span>
          <button type="button" class="jzj-dlg-close" data-tm-close>${SVG.close}</button>
        </div>
        <div class="jzj-dlg-body">
          <div class="jzj-hint" style="line-height:1.5;">新增标签将存入常用库供收录时一键点选（未绑片段前不占角色筛选条）；点 ${SVG.hintClose} 可全局永久移除。</div>
          <div class="jzj-chip-box jzj-chip-box--modal" data-tm-list></div>
          <div class="jzj-add-row">
            <input type="text" class="jzj-f-input" data-tm-input placeholder="例如：重逢 伏笔 名场面" />
            <button type="button" class="jzj-btn jzj-btn--pri" data-tm-add>添加</button>
          </div>
        </div>
      </div>
    `;
    primeModalSkinBeforeMount(wrap);
    doc.body.appendChild(wrap);
    syncBackdropBlurPause();
    bindViewportSync(wrap, 'cast');

    let list = [...curList];
    const listBox = wrap.querySelector('[data-tm-list]');
    const input = wrap.querySelector('[data-tm-input]');
    const addBtn = wrap.querySelector('[data-tm-add]');
    addBtn.addEventListener('pointerdown', e => e.preventDefault());
    addBtn.addEventListener('mousedown', e => e.preventDefault());

    const paint = () => {
      listBox.innerHTML = list.length
        ? list.map(t => `<span class="jzj-split-chip is-on"><span class="jzj-split-main">#${encodeHtml(t)}</span><button type="button" class="jzj-split-del" data-tm-rm="${encodeHtml(t)}">${SVG.closeSm}</button></span>`).join('')
        : `<span class="jzj-hint">暂无常用标签</span>`;
    };
    paint();

    const commit = () => {
      const items = parseTagString(input.value);
      if (!items.length) return;
      addGeneralTagNames(items);
      items.forEach(t => { if (!list.includes(t)) list.push(t); });
      input.value = '';
      paint();
      listBox.scrollTop = listBox.scrollHeight;
      if (state.activeTab === 'clips') renderClipsView();
      else if (state.activeTab === 'collections') renderCollectionsView();
    };

    input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); commit(); } });
    wrap.addEventListener('click', async e => {
      e.stopPropagation();
      if (e.target === wrap || e.target.closest('[data-tm-close]')) { closeCastModal(); return; }
      if (e.target.closest('[data-tm-add]')) { commit(); try { input.focus({ preventScroll: true }); } catch { input.focus(); } return; }
      const rm = e.target.closest('[data-tm-rm]');
      if (rm) {
        const tag = rm.getAttribute('data-tm-rm');
        const ok = await purgeTagGlobally(tag);
        if (!ok) return;
        list = list.filter(x => x !== tag);
        paint();
      }
    });
    setTimeout(() => { try { input.focus({ preventScroll: true }); } catch { input.focus(); } }, 20);
  }

  function bindAutoGrowNote(textareaEl) {
    if (!textareaEl) return () => {};
    let focused = false;
    const sync = () => {
      const hasVal = Boolean(String(textareaEl.value || '').trim());
      if (!hasVal && !focused) {
        textareaEl.style.setProperty('height', '34px', 'important');
        textareaEl.style.setProperty('overflow-y', 'hidden', 'important');
        return;
      }
      textareaEl.style.setProperty('height', 'auto', 'important');
      const rawH = textareaEl.scrollHeight || 58;
      const nextH = Math.min(128, Math.max(58, rawH));
      textareaEl.style.setProperty('height', `${nextH}px`, 'important');
      textareaEl.style.setProperty('overflow-y', rawH > 128 ? 'auto' : 'hidden', 'important');
    };
    textareaEl.addEventListener('focus', () => { focused = true; sync(); });
    textareaEl.addEventListener('input', sync);
    textareaEl.addEventListener('blur', () => { focused = false; sync(); });
    hostRaf(() => { if (isBootActive() && textareaEl.isConnected) sync(); });
    return sync;
  }

  function calcCleanLinesCharCount(lines) {
    return squishSpaces(stripInlineMarkdownMarkers((lines || []).join(' '))).replace(/\s+/g, '').length;
  }

  const CHIP_FOLD_LIMIT = 8;

  function orderChipsSelectedFirst(roster, selectedSet) {
    return [
      ...roster.filter(x => selectedSet.has(x)),
      ...roster.filter(x => !selectedSet.has(x)),
    ];
  }

  function buildExcerptDockMarkup() {
    return `
      <div class="jzj-exw-dock is-hidden" data-bws-dock>
        <div class="jzj-exw-bar">
          <span class="jzj-exw-stat" data-bws-stat></span>
          <div class="jzj-exw-acts">
            <button type="button" class="jzj-mini-act" data-bws-act="all">全选</button>
            <button type="button" class="jzj-mini-act" data-bws-act="invert">反选</button>
            <button type="button" class="jzj-mini-act" data-bws-act="none">清空</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildBodyWorkspaceMarkup({ initialHtml }) {
    return `
      <div class="jzj-exw-pane is-hidden" data-bws-excerpt-pane>
        <div class="jzj-exw-flow" data-bws-flow></div>
      </div>
      <div class="jzj-exw-pane" data-bws-text-pane>
        <div class="jzj-rd-msg mes_text is-editing" contenteditable="true" spellcheck="false" data-bws-rich>${initialHtml}</div>
      </div>
    `;
  }

  function bindBodyEditWorkspace({
    rootEl,
    initialParas,
    initialPickedSet = null,
    initialHtml,
    refDomHtml = '',
    getPreservedImgsHtml,
    initialTab = 'text',
    protectManualTextOnFirstPick = false,
    wasPreviouslyModified = false,
    onDirty,
    onExcerptTitleChange,
  }) {
    const paras = Array.isArray(initialParas) ? initialParas.map(s => String(s ?? '').trim()).filter(Boolean) : [];
    const picked = new Set(
      initialPickedSet instanceof Set
        ? Array.from(initialPickedSet).filter(i => i >= 0 && i < paras.length)
        : paras.map((_, i) => i),
    );
    let curImgsHtml = typeof getPreservedImgsHtml === 'function' ? String(getPreservedImgsHtml() || '') : '';
    const canExcerpt = paras.length >= 2;
    let activeTab = (canExcerpt && initialTab === 'excerpt') ? 'excerpt' : 'text';
    let excerptDirtySinceSync = false;
    let excerptMutatedEver = false;
    let textTypedSinceSync = false;
    let everTypedText = Boolean(protectManualTextOnFirstPick);
    let manualTextProtected = Boolean(protectManualTextOnFirstPick);
    let confirmBusy = false;

    const dockEl = rootEl.querySelector('[data-bws-dock]');
    const exPane = rootEl.querySelector('[data-bws-excerpt-pane]');
    const txPane = rootEl.querySelector('[data-bws-text-pane]');
    const statEl = rootEl.querySelector('[data-bws-stat]');
    const flowEl = rootEl.querySelector('[data-bws-flow]');
    const richEl = rootEl.querySelector('[data-bws-rich]');
    const tabBtns = Array.from(rootEl.querySelectorAll('[data-bws-tab]'));

    [...tabBtns, ...Array.from(rootEl.querySelectorAll('[data-bws-act]'))].forEach(b => {
      b.addEventListener('pointerdown', ev => ev.preventDefault());
      b.addEventListener('mousedown', ev => ev.preventDefault());
    });

    const lockRichImgs = () => {
      richEl?.querySelectorAll('img').forEach(img => {
        img.setAttribute('contenteditable', 'false');
        img.setAttribute('draggable', 'false');
      });
    };
    lockRichImgs();

    richEl?.addEventListener('input', () => {
      textTypedSinceSync = true;
      everTypedText = true;
      manualTextProtected = true;
      onDirty?.();
    });

    const getChosenLines = () => paras.filter((_, i) => picked.has(i));
    const serializePickedArr = () => Array.from(picked).filter(i => i >= 0 && i < paras.length).sort((a, b) => a - b);

    const updateStat = () => {
      const chosen = getChosenLines();
      const chars = calcCleanLinesCharCount(chosen);
      if (statEl) {
        statEl.textContent = picked.size
          ? `已留 ${picked.size}/${paras.length} 段 · 约 ${chars} 字`
          : `未保留段落（共 ${paras.length} 段 · 请至少保留 1 段）`;
      }
    };

    const renderFlowFull = () => {
      if (!flowEl) return;
      const domStr = String(refDomHtml || '');
      const wrapCornerQuotes = /<q\b[^>]*>\s*[\u300c\u300e]/i.test(domStr);
      const inlineQuoteColor = detectInlineQuoteColor(domStr);
      flowEl.innerHTML = paras.map((line, idx) => {
        const on = picked.has(idx);
        const fullInner = formatCleanParagraphInnerHtml(line, { wrapCornerQuotes, inlineQuoteColor });
        const snip = squishSpaces(stripInlineMarkdownMarkers(line));
        return `
          <div role="checkbox" tabindex="0" aria-checked="${on ? 'true' : 'false'}" class="jzj-exw-item ${on ? 'is-on' : 'is-off'}" data-bws-idx="${idx}">
            <div class="jzj-exw-full">
              <span class="jzj-exw-lead"><span class="jzj-chk-box is-on">${SVG.checkSm}</span><span class="jzj-exw-num">#${idx + 1}</span></span><span class="jzj-exw-p">${fullInner}</span>
            </div>
            <div class="jzj-exw-fold">
              <span class="jzj-exw-num">#${idx + 1}</span>
              <span class="jzj-exw-snip">${encodeHtml(snip)}</span>
              <span class="jzj-exw-restore">恢复</span>
            </div>
          </div>
        `;
      }).join('');
      updateStat();
    };

    const syncSingleItemDom = idx => {
      const itemEl = flowEl?.querySelector(`[data-bws-idx="${idx}"]`);
      if (!itemEl) return;
      const on = picked.has(idx);
      itemEl.classList.toggle('is-on', on);
      itemEl.classList.toggle('is-off', !on);
      itemEl.setAttribute('aria-checked', on ? 'true' : 'false');
    };

    const emitExcerptMutated = () => {
      excerptDirtySinceSync = true;
      excerptMutatedEver = true;
      everTypedText = false;
      textTypedSinceSync = false;
      updateStat();
      onDirty?.();
      if (picked.size > 0) {
        const plainSel = squishSpaces(stripInlineMarkdownMarkers(getChosenLines().join(' ')));
        onExcerptTitleChange?.(plainSel);
      }
    };

    const ensureCanMutateExcerpt = async () => {
      if (!manualTextProtected) return true;
      if (confirmBusy) return false;
      confirmBusy = true;
      try {
        const ok = await showConfirmDialog({
          title: '按原楼层重新勾选？',
          message: '当前正文含有在「文本编辑」中手动修改的字词。重新勾选段落将按原楼层段落重新拼合，是否继续？',
          confirmText: '重新勾选',
          cancelText: '保留手改',
        });
        if (ok) {
          manualTextProtected = false;
          everTypedText = false;
          textTypedSinceSync = false;
          return true;
        }
        return false;
      } finally {
        confirmBusy = false;
      }
    };

    const syncTabUi = () => {
      tabBtns.forEach(btn => {
        const t = btn.getAttribute('data-bws-tab');
        btn.classList.toggle('is-on', t === activeTab);
      });
      dockEl?.classList.toggle('is-hidden', !(canExcerpt && activeTab === 'excerpt'));
      exPane?.classList.toggle('is-hidden', activeTab !== 'excerpt');
      txPane?.classList.toggle('is-hidden', activeTab !== 'text');
    };

    let flowRendered = false;
    const ensureFlowRendered = () => {
      if (flowRendered || !canExcerpt) return;
      renderFlowFull();
      flowRendered = true;
    };

    const switchTab = nextTab => {
      if (nextTab === activeTab) return true;
      if (nextTab === 'excerpt' && !canExcerpt) return false;
      if (activeTab === 'excerpt' && nextTab === 'text') {
        if (picked.size === 0) {
          notifier?.warning?.('请至少保留 1 段后再切换至文本编辑');
          return false;
        }
        if (excerptDirtySinceSync && richEl) {
          curImgsHtml = typeof getPreservedImgsHtml === 'function' ? String(getPreservedImgsHtml() || '') : curImgsHtml;
          richEl.innerHTML = formatParagraphLinesToHtml(getChosenLines(), refDomHtml, curImgsHtml);
          lockRichImgs();
          excerptDirtySinceSync = false;
          textTypedSinceSync = false;
        }
      } else if (activeTab === 'text' && nextTab === 'excerpt') {
        if (textTypedSinceSync && richEl) {
          curImgsHtml = extractCleanImgsHtml(richEl.innerHTML) || curImgsHtml;
          manualTextProtected = true;
        }
        ensureFlowRendered();
      }
      activeTab = nextTab;
      syncTabUi();
      return true;
    };

    if (activeTab === 'excerpt') ensureFlowRendered();
    syncTabUi();

    const handleClick = target => {
      if (!target || !rootEl.contains(target)) return false;
      const tabBtn = target.closest('[data-bws-tab]');
      if (tabBtn) {
        switchTab(tabBtn.getAttribute('data-bws-tab'));
        return true;
      }
      const actBtn = target.closest('[data-bws-act]');
      if (actBtn) {
        const act = actBtn.getAttribute('data-bws-act');
        void (async () => {
          if (!(await ensureCanMutateExcerpt())) return;
          if (act === 'all') paras.forEach((_, i) => picked.add(i));
          else if (act === 'none') picked.clear();
          else if (act === 'invert') paras.forEach((_, i) => { if (picked.has(i)) picked.delete(i); else picked.add(i); });
          paras.forEach((_, i) => syncSingleItemDom(i));
          emitExcerptMutated();
        })();
        return true;
      }
      const itemEl = target.closest('[data-bws-idx]');
      if (itemEl && activeTab === 'excerpt') {
        const idx = Number(itemEl.getAttribute('data-bws-idx'));
        if (Number.isInteger(idx) && idx >= 0 && idx < paras.length) {
          void (async () => {
            if (!(await ensureCanMutateExcerpt())) return;
            if (picked.has(idx)) picked.delete(idx);
            else picked.add(idx);
            syncSingleItemDom(idx);
            emitExcerptMutated();
          })();
        }
        return true;
      }
      return false;
    };

    exPane?.addEventListener('keydown', ev => {
      if (activeTab !== 'excerpt') return;
      if (ev.key !== ' ' && ev.key !== 'Enter') return;
      const itemEl = ev.target?.closest?.('[data-bws-idx]');
      if (!itemEl) return;
      ev.preventDefault();
      handleClick(itemEl);
    });

    const resolveResult = () => {
      if (activeTab === 'excerpt' && picked.size === 0) {
        return { error: '请至少保留 1 段正文内容' };
      }
      const pickedArr = serializePickedArr();
      const isPartialSelection = canExcerpt && picked.size < paras.length;

      if (everTypedText && !excerptDirtySinceSync) {
        const clone = richEl ? richEl.cloneNode(true) : doc.createElement('div');
        clone.querySelectorAll('img').forEach(img => {
          img.removeAttribute('contenteditable');
          img.removeAttribute('draggable');
        });
        const newHtml = String(clone.innerHTML || '');
        const plainText = extractCleanPlainText(newHtml);
        if (!plainText.trim() && !clone.querySelector('img')) {
          return { error: '正文内容不能为空' };
        }
        const rawText = extractNarrativeParagraphs(newHtml);
        return {
          modified: true,
          source: 'text',
          html: newHtml,
          rawText,
          plainText,
          pickedCount: picked.size,
          totalCount: paras.length,
          paras: [...paras],
          pickedSet: new Set(picked),
          excerptParas: [...paras],
          excerptState: { mode: 'text', picked: pickedArr },
        };
      }

      if (!isPartialSelection && !wasPreviouslyModified && !excerptMutatedEver) {
        return {
          modified: false,
          paras: [...paras],
          pickedSet: new Set(picked),
          excerptParas: [...paras],
          excerptState: { mode: 'excerpt', picked: pickedArr },
        };
      }

      const chosen = getChosenLines();
      if (!chosen.length) return { error: '请至少保留 1 段正文内容' };
      const imgs = typeof getPreservedImgsHtml === 'function' ? String(getPreservedImgsHtml() || '') : curImgsHtml;
      const html = formatParagraphLinesToHtml(chosen, refDomHtml, imgs);
      const rawText = chosen.join('\n\n');
      const plainText = squishSpaces(stripInlineMarkdownMarkers(rawText));
      return {
        modified: true,
        isFullRestored: !isPartialSelection,
        source: 'excerpt',
        html,
        rawText,
        plainText,
        pickedCount: picked.size,
        totalCount: paras.length,
        paras: [...paras],
        pickedSet: new Set(picked),
        excerptParas: [...paras],
        excerptState: { mode: 'excerpt', picked: pickedArr },
      };
    };

    return {
      handleClick,
      resolveResult,
      getActiveTab: () => activeTab,
    };
  }

  function cloneClipPlainSnapshot(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const snap = {};
    Object.keys(obj).forEach(k => {
      const v = obj[k];
      if (Array.isArray(v)) snap[k] = v.map(item => (item && typeof item === 'object' ? { ...item } : item));
      else if (v && typeof v === 'object') snap[k] = { ...v };
      else snap[k] = v;
    });
    return snap;
  }

  function restoreClipFromSnapshot(target, snap) {
    if (!target || !snap) return;
    Object.keys(target).forEach(k => { if (!propOwned(snap, k)) delete target[k]; });
    Object.assign(target, snap);
  }

  function refreshActiveOpenViewsAfterClipChange({ preserveScroll = true } = {}) {
    if (!ui?.panel?.classList.contains('is-open')) return;
    if (state.activeTab === 'clips') renderClipsView({ preserveScroll });
    else if (state.activeTab === 'collections') renderCollectionsView({ preserveScroll });
    else if (state.activeTab === 'search') renderSearchResults(state.searchHits, ui?.input?.value?.trim() || '', { preserveScroll });
  }

  function upsertClipInMemoryState(clipObj, { renderOpenPanel = true } = {}) {
    if (!clipObj || !clipObj.uid) return;
    const { meta, hasBody } = splitClipForVault(clipObj);
    clipObj.tags = meta.tags;
    clipObj.castTags = meta.castTags;
    clipObj.previewText = meta.previewText;
    clipObj.hasCustomImage = meta.hasCustomImage;
    clipObj.hasImages = meta.hasImages;
    clipObj.coverThumbnail = meta.coverThumbnail;
    if (hasBody) clipObj.__hydrated = true;

    const activeChatNorm = normalizeChatId(readActiveChatId());
    const clipChatNorm = normalizeChatId(clipObj.chatId);
    const isCurChat = activeChatNorm ? (clipChatNorm === activeChatNorm) : !clipChatNorm;

    if (state.clipsLoaded || state.allClipsCache.length > 0) {
      const idxAll = state.allClipsCache.findIndex(c => c && c.uid === clipObj.uid);
      if (idxAll >= 0) {
        if (state.allClipsCache[idxAll] !== clipObj) Object.assign(state.allClipsCache[idxAll], clipObj);
      } else {
        state.allClipsCache.push(clipObj);
      }
    }
    if (state.clipsLoaded && state.clipsChatNorm === activeChatNorm) {
      const idxCur = state.clips.findIndex(c => c && c.uid === clipObj.uid);
      if (isCurChat) {
        if (idxCur >= 0) {
          if (state.clips[idxCur] !== clipObj) Object.assign(state.clips[idxCur], clipObj);
        } else {
          state.clips.push(clipObj);
        }
      } else if (idxCur >= 0) {
        state.clips.splice(idxCur, 1);
      }
    }
    state.colGroupsCache = null;
    if (isCurChat && Number.isInteger(Number(clipObj.messageId))) {
      state.currentChatClipIds.add(Number(clipObj.messageId));
      syncDiscButtons();
    }
    if (renderOpenPanel) refreshActiveOpenViewsAfterClipChange({ preserveScroll: true });
  }

  function removeClipFromMemoryState(uid, { renderOpenPanel = true, fallbackClip = null } = {}) {
    if (!uid) return { removedAll: null, removedCur: null, prevMesId: null, hadMesMarker: false };
    let removedAll = null;
    let removedCur = null;
    const idxAll = state.allClipsCache.findIndex(c => c && c.uid === uid);
    if (idxAll >= 0) removedAll = state.allClipsCache.splice(idxAll, 1)[0];
    const idxCur = state.clips.findIndex(c => c && c.uid === uid);
    if (idxCur >= 0) removedCur = state.clips.splice(idxCur, 1)[0];
    const ref = removedCur || removedAll || fallbackClip;
    const activeChatNorm = normalizeChatId(readActiveChatId());
    const refChatNorm = ref ? normalizeChatId(ref.chatId) : '';
    const isCurChat = ref ? (activeChatNorm ? refChatNorm === activeChatNorm : !refChatNorm) : false;
    const mesNum = ref ? Number(ref.messageId) : NaN;
    const hadMesMarker = isCurChat && Number.isInteger(mesNum) && state.currentChatClipIds.has(mesNum);
    if (hadMesMarker) {
      const stillHasSameFloor = state.clipsLoaded
        ? state.clips.some(c => c && !c.deletedAt && Number(c.messageId) === mesNum)
        : state.allClipsCache.some(c => {
            if (!c || c.deletedAt || Number(c.messageId) !== mesNum) return false;
            const cChatNorm = normalizeChatId(c.chatId);
            return activeChatNorm ? cChatNorm === activeChatNorm : !cChatNorm;
          });
      if (!stillHasSameFloor) {
        state.currentChatClipIds.delete(mesNum);
        syncDiscButtons();
      }
    }
    state.colGroupsCache = null;
    if (renderOpenPanel) refreshActiveOpenViewsAfterClipChange({ preserveScroll: true });
    return { removedAll, removedCur, prevMesId: Number.isInteger(mesNum) ? mesNum : null, hadMesMarker };
  }

  function buildRollSourceFp(plainStr) {
    const s = String(plainStr || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `${s.length}:${(h >>> 0).toString(36)}`;
  }

  function hasHighParagraphOverlap(parasA, parasB) {
    if (!Array.isArray(parasA) || !Array.isArray(parasB) || !parasA.length || !parasB.length) return false;
    const norm = p => String(p || '').replace(/\s+/g, ' ').trim();
    const aNorm = parasA.map(norm).filter(Boolean);
    const bNorm = parasB.map(norm).filter(Boolean);
    if (!aNorm.length || !bNorm.length) return false;
    if (aNorm.length === bNorm.length && aNorm.every((v, idx) => v === bNorm[idx])) return true;
    const maxLen = Math.max(aNorm.length, bNorm.length);
    if (maxLen < 2) return aNorm[0] === bNorm[0];
    const bSet = new Set(bNorm);
    let hits = 0;
    for (const p of aNorm) {
      if (bSet.has(p)) hits++;
    }
    return (hits / maxLen) >= 0.78;
  }

  function doesClipMatchLiveFloor(clip, livePlain, liveFp, liveParas) {
    if (!clip) return false;
    if (!liveFp) return true;
    if (clip.sourceFp) {
      if (clip.sourceFp === liveFp) return true;
      if (hasHighParagraphOverlap(clip.excerptParas, liveParas)) return true;
      return false;
    }
    if (Array.isArray(clip.excerptParas) && clip.excerptParas.length > 0 && liveParas.length > 0) {
      const savedParasFp = buildRollSourceFp(clip.excerptParas.join('\n'));
      const liveParasFp = buildRollSourceFp(liveParas.join('\n'));
      if (savedParasFp && savedParasFp === liveParasFp) return true;
      if (hasHighParagraphOverlap(clip.excerptParas, liveParas)) return true;
      return false;
    }
    const savedPlain = extractCleanPlainText(
      (!clip.editedAt && clip.message)
        ? clip.message
        : (buildClipContentHtml(clip) || clip.previewText || ''),
    );
    if (!savedPlain) return false;
    const probe = savedPlain.replace(/\s+/g, ' ').trim();
    const liveNorm = String(livePlain || '').replace(/\s+/g, ' ').trim();
    if (!propOwned(clip, 'message') && !propOwned(clip, 'messageHtml') && probe.length >= 16) {
      return liveNorm.includes(probe.slice(0, Math.min(probe.length, 64)));
    }
    if (!clip.editedAt) {
      return buildRollSourceFp(savedPlain) === liveFp;
    }
    if (probe.length >= 24 && liveNorm.includes(probe.slice(0, 48))) return true;
    return buildRollSourceFp(probe) === liveFp;
  }

  function isCustomOverwriteTitle(targetClip) {
    const t = String(targetClip?.title || '').trim();
    if (!t || isGenericDefaultClipTitle(t, targetClip?.messageId)) return false;
    const oldPlain = extractCleanPlainText(
      (!targetClip.editedAt && targetClip.message)
        ? targetClip.message
        : (buildClipContentHtml(targetClip) || targetClip.previewText || ''),
    );
    if (t === suggestDefaultTitle(oldPlain, targetClip.messageId)) return false;
    if (Array.isArray(targetClip.excerptParas) && targetClip.excerptParas.length) {
      if (t === suggestDefaultTitle(targetClip.excerptParas.join('\n'), targetClip.messageId)) return false;
    }
    return true;
  }

  function linkLiveSiblingClip(candidate) {
    if (!candidate?.uid) return candidate;
    return state.clips.find(c => c && c.uid === candidate.uid)
      || state.allClipsCache.find(c => c && c.uid === candidate.uid)
      || candidate;
  }

  function buildEditorRollBarHtml(rollCtx) {
    if (!rollCtx || !Array.isArray(rollCtx.siblings) || !rollCtx.siblings.length) return '';
    const count = rollCtx.siblings.length;
    if (!rollCtx.hasLiveNew && count < 2) return '';
    const lbl = rollCtx.hasLiveNew
      ? (count === 1 ? '检测到新内容' : `新内容 · 已存 ${count} 篇`)
      : `本楼已存 ${count} 篇`;
    const pills = [];
    if (rollCtx.hasLiveNew) {
      const ovIdx = Math.max(0, Math.min(count - 1, Number(rollCtx.overwriteIdx) || 0));
      const ovLabel = count === 1 ? '覆盖旧篇' : `覆盖篇 ${ovIdx + 1}`;
      pills.push(
        `<button type="button" class="jzj-ed-roll-pill ${rollCtx.activeAction === 'create_new' ? 'is-on' : ''}" data-ed-roll-act="create_new">新存一篇</button>`,
        `<button type="button" class="jzj-ed-roll-pill ${rollCtx.activeAction === 'overwrite' ? 'is-on' : ''}" data-ed-roll-act="overwrite">${encodeHtml(ovLabel)}</button>`,
      );
    }
    if (count === 1) {
      pills.push(
        `<button type="button" class="jzj-ed-roll-pill ${rollCtx.activeAction === 'view' ? 'is-on' : ''}" data-ed-roll-act="view" data-ed-roll-idx="0">查看旧篇</button>`,
      );
    } else {
      for (let i = 0; i < count; i++) {
        const isOn = rollCtx.activeAction === 'view' && rollCtx.activeIdx === i;
        pills.push(
          `<button type="button" class="jzj-ed-roll-pill ${isOn ? 'is-on' : ''}" data-ed-roll-act="view" data-ed-roll-idx="${i}">篇 ${i + 1}</button>`,
        );
      }
    }
    return `
      <div class="jzj-ed-roll-bar" data-ed-roll-bar>
        <span class="jzj-ed-roll-lbl">${encodeHtml(lbl)}</span>
        <div class="jzj-ed-roll-pills" data-ed-roll-pills>${pills.join('')}</div>
      </div>
    `;
  }

  function closeEditorModal() {
    state.editorOpenSeq++;
    unbindViewportSync('editor');
    const existingEl = doc.getElementById(ID.editor);
    if (existingEl) {
      if (existingEl.__jzjOnWrapClick) {
        existingEl.removeEventListener('click', existingEl.__jzjOnWrapClick);
        existingEl.__jzjOnWrapClick = null;
      }
      existingEl.remove();
    }
    syncBackdropBlurPause();
  }

  async function openClipEditor({ mode = 'create', clip = null, messageId = null, rollCtx = null, reuseWrap = null } = {}) {
    if (!isBootActive()) return;
    let prevRollScrollLeft = 0;
    if (reuseWrap && reuseWrap.isConnected) {
      prevRollScrollLeft = reuseWrap.querySelector('[data-ed-roll-pills]')?.scrollLeft || 0;
      if (reuseWrap.__jzjOnWrapClick) {
        reuseWrap.removeEventListener('click', reuseWrap.__jzjOnWrapClick);
        reuseWrap.__jzjOnWrapClick = null;
      }
      reuseWrap.classList.remove('is-body-step');
    } else {
      reuseWrap = null;
      closeEditorModal();
    }
    const openSeq = ++state.editorOpenSeq;
    const isLiveCaptureMode = mode === 'create' || mode === 'overwrite';

    let draft = clip;
    let overwriteTarget = mode === 'overwrite' ? clip : null;
    let cleanPlain = '';
    let liveFp = rollCtx?.liveFp || '';
    let cardKey = '';
    let existingRec = null;
    let rawMsgObj = null;
    let floorFoundImgs = [];

    if (isLiveCaptureMode) {
      const ctx = getStContext();
      const chatId = readActiveChatId() || 'unknown';

      if (mode === 'create' && !rollCtx) {
        const candidates = await getClipsByChatAndMesDB(chatId, messageId);
        if (openSeq !== state.editorOpenSeq || !isBootActive()) return;
        const activeSiblings = candidates
          .filter(item => item && !item.deletedAt)
          .map(linkLiveSiblingClip)
          .sort((a, b) => ((a.createdAt || 0) - (b.createdAt || 0)) || String(a.uid || '').localeCompare(String(b.uid || '')));

        rawMsgObj = readFastSingleMessage(messageId);
        if (!rawMsgObj) {
          if (activeSiblings.length) {
            return openClipEditor({ mode: 'edit', clip: activeSiblings[activeSiblings.length - 1], reuseWrap });
          }
          notifier?.warning?.('无法获取该楼层消息内容');
          return;
        }

        const probeDomHtml = getRenderedMessageHtml(messageId) || '';
        const probePlain = extractCleanPlainText(rawMsgObj.message || probeDomHtml || '');
        const probeParas = extractCleanParagraphList(rawMsgObj.message || '', probeDomHtml);
        liveFp = buildRollSourceFp(probePlain || String(rawMsgObj.message || '').trim());

        if (activeSiblings.length > 0) {
          await Promise.all(
            activeSiblings.map(c => hydrateClipBody(c).catch(err => logger.warn?.('[JianZouJi] hydrate sibling warning:', err))),
          );
          if (openSeq !== state.editorOpenSeq || !isBootActive()) return;
          const matchedIdx = activeSiblings.findIndex(c => doesClipMatchLiveFloor(c, probePlain, liveFp, probeParas));
          if (matchedIdx >= 0) {
            if (activeSiblings.length === 1) {
              return openClipEditor({ mode: 'edit', clip: activeSiblings[0], reuseWrap });
            }
            const multiSavedCtx = {
              messageId,
              siblings: activeSiblings,
              hasLiveNew: false,
              activeAction: 'view',
              activeIdx: matchedIdx,
              overwriteIdx: matchedIdx,
              liveFp,
            };
            return openClipEditor({
              mode: 'edit',
              clip: activeSiblings[matchedIdx],
              messageId,
              rollCtx: multiSavedCtx,
              reuseWrap,
            });
          }
          rollCtx = {
            messageId,
            siblings: activeSiblings,
            hasLiveNew: true,
            activeAction: 'create_new',
            activeIdx: -1,
            overwriteIdx: activeSiblings.length - 1,
            liveFp,
          };
        } else {
          const candTomb = candidates
            .filter(item => item && item.deletedAt != null)
            .sort((a, b) => (b?.updatedAt || b?.createdAt || 0) - (a?.updatedAt || a?.createdAt || 0))[0] ?? null;
          if (candTomb) {
            try { await hydrateClipBody(candTomb); } catch (err) { logger.warn?.('[JianZouJi] hydrate existingRec warning:', err); }
            if (openSeq !== state.editorOpenSeq || !isBootActive()) return;
            if (doesClipMatchLiveFloor(candTomb, probePlain, liveFp, probeParas)) {
              existingRec = candTomb;
            }
          }
        }
      } else {
        rawMsgObj = readFastSingleMessage(messageId);
        if (!rawMsgObj) {
          if (reuseWrap) closeEditorModal();
          notifier?.warning?.('无法获取该楼层消息内容');
          return;
        }
        if (mode === 'overwrite') {
          if (!overwriteTarget) return;
          try { await hydrateClipBody(overwriteTarget); } catch (err) { logger.warn?.('[JianZouJi] hydrate overwriteTarget warning:', err); }
        }
      }

      const ch = !ctx?.groupId ? ctx?.characters?.[ctx?.characterId] : null;
      const groupObj = ctx?.groupId && Array.isArray(ctx?.groups) ? ctx.groups.find(g => g?.id === ctx.groupId) : null;
      const avatar = ch?.avatar || 'unknown';
      const charName = String(ch?.name || groupObj?.name || ctx?.name2 || rawMsgObj.name || '未知').trim() || '未知';
      const userName = String(ctx?.name1 || '').trim();
      cardKey = resolveCardKey(avatar, charName);
      const liveDomHtmlNow = getRenderedMessageHtml(messageId) || '';
      cleanPlain = extractCleanPlainText(rawMsgObj.message || liveDomHtmlNow || '');
      if (!liveFp) liveFp = buildRollSourceFp(cleanPlain || String(rawMsgObj.message || '').trim());
      floorFoundImgs = scanFloorImages(messageId);

      if (mode === 'overwrite' && overwriteTarget) {
        draft = {
          messageId,
          chatId,
          characterId: ctx?.characterId ?? overwriteTarget.characterId ?? 'unknown',
          characterAvatar: avatar,
          charName,
          userName: userName || overwriteTarget.userName || '',
          chatName: ctx?.chatMetadata?.name || ctx?.name2 || overwriteTarget.chatName || '未知对话',
          role: resolveTrueMessageRole(rawMsgObj, ctx),
          title: isCustomOverwriteTitle(overwriteTarget) ? overwriteTarget.title : '',
          note: overwriteTarget.note || '',
          castTags: normalizeTagArray(overwriteTarget.castTags),
          tags: normalizeTagArray(overwriteTarget.tags),
        };
      } else {
        draft = {
          ...(existingRec || {}),
          messageId,
          chatId,
          characterId: ctx?.characterId ?? 'unknown',
          characterAvatar: avatar,
          charName,
          userName: userName || existingRec?.userName || '',
          chatName: ctx?.chatMetadata?.name || ctx?.name2 || '未知对话',
          role: resolveTrueMessageRole(rawMsgObj, ctx),
          title: existingRec?.title || '',
          note: existingRec?.note || '',
          castTags: normalizeTagArray(existingRec?.castTags),
          tags: normalizeTagArray(existingRec?.tags),
        };
      }
    } else {
      if (!draft) return;
      try { await hydrateClipBody(draft); } catch (err) { logger.warn?.('[JianZouJi] hydrate draft warning:', err); }
      cardKey = resolveLiveClipCharInfo(draft).cardKey;
      const rawEditSrc = (!draft.editedAt && draft.message) ? draft.message : (buildClipContentHtml(draft) || draft.previewText || '');
      cleanPlain = extractCleanPlainText(rawEditSrc);
    }

    if (!state.allClipsCache.length) {
      try {
        const all = await getAllClipsDB({ includeBody: false });
        state.allClipsCache = all.filter(c => c && !c.deletedAt);
        state.colGroupsCache = null;
      } catch (err) {
        logger.warn?.('[JianZouJi] preload allClipsCache failed:', err);
      }
    }

    if (openSeq !== state.editorOpenSeq || !isBootActive()) return;
    const pickedImgs = new Set(floorFoundImgs.map(i => i.src));
    const selectedCasts = new Set(normalizeTagArray(draft.castTags));
    const selectedTags = new Set(normalizeTagArray(draft.tags));
    const lkForEditor = buildLiveCharacterLookup();
    const cardPool = [...state.clips, ...state.allClipsCache].filter(
      c => resolveLiveClipCharInfo(c, lkForEditor).cardKey === cardKey,
    );
    let castRoster = getCardCastList(cardKey, cardPool);
    let tagRoster = getAllGeneralTags([draft]);
    selectedTags.forEach(t => { if (!tagRoster.includes(t)) tagRoster.push(t); });

    let curDefaultTitle = suggestDefaultTitle(cleanPlain, draft.messageId);
    const createDomHtml = isLiveCaptureMode ? (getRenderedMessageHtml(draft.messageId) || '') : '';
    const baseRichHtml = mode === 'edit'
      ? stripFrontendToggleNoise(buildClipContentHtml(draft) || getRenderedMessageHtml(draft.messageId) || '')
      : stripFrontendToggleNoise(createDomHtml || stripBeautifyHtml(createDomHtml, rawMsgObj?.message || ''));
    const rawCurrentParas = isLiveCaptureMode
      ? extractCleanParagraphList(rawMsgObj?.message || '', createDomHtml)
      : extractCleanParagraphList((!draft.editedAt && draft.message) ? draft.message : '', baseRichHtml || draft.message || '');
    const excerptSeed = mode === 'edit'
      ? resolveClipExcerptSeed(draft, rawCurrentParas, baseRichHtml)
      : { paras: rawCurrentParas, excerptState: null };
    const initParaList = excerptSeed.paras;
    const seedExcerptState = excerptSeed.excerptState;
    const seedPickedSet = deserializePickedParaSet(initParaList.length, seedExcerptState);
    const hasParaPicker = initParaList.length >= 2;
    const showBodyEntry = hasParaPicker || mode === 'edit';
    const baseCharCount = initParaList.length
      ? calcCleanLinesCharCount(initParaList)
      : cleanPlain.replace(/\s+/g, '').length;
    const savedCharCount = cleanPlain.replace(/\s+/g, '').length;
    const editPreservedImgsHtml = mode === 'edit' ? extractCleanImgsHtml(baseRichHtml, draft.images) : '';

    const formatBodySummaryText = snap => {
      if (!snap || !snap.modified) {
        if (mode === 'edit' && draft.editedAt) {
          if (seedExcerptState?.mode === 'excerpt' && initParaList.length >= 2 && seedPickedSet.size < initParaList.length) {
            return `正文内容 · 已节选 ${seedPickedSet.size}/${initParaList.length} 段（约 ${savedCharCount} 字）`;
          }
          return `正文内容 · 已编辑（约 ${savedCharCount} 字）`;
        }
        return initParaList.length >= 2
          ? `正文内容 · 共 ${initParaList.length} 段 / 约 ${baseCharCount} 字`
          : `正文内容 · 约 ${baseCharCount} 字`;
      }
      const chars = String(snap.plainText || '').replace(/\s+/g, '').length;
      if (snap.source === 'excerpt') {
        if (snap.isFullRestored) {
          return `正文内容 · 已恢复全部 ${snap.totalCount} 段（约 ${chars} 字）`;
        }
        if (snap.pickedCount < snap.totalCount) {
          return `正文内容 · 已节选 ${snap.pickedCount}/${snap.totalCount} 段（约 ${chars} 字）`;
        }
      }
      return `正文内容 · 已编辑（约 ${chars} 字）`;
    };

    const dlgTitleText = (() => {
      if (mode === 'overwrite') return `覆盖片段 #${draft.messageId}`;
      if (mode === 'create') return rollCtx?.hasLiveNew ? `新存片段 #${draft.messageId}` : `收录片段 #${draft.messageId}`;
      if (rollCtx && Array.isArray(rollCtx.siblings) && rollCtx.siblings.length >= 2 && rollCtx.activeIdx >= 0) {
        return `编辑片段 #${draft.messageId} · 篇 ${rollCtx.activeIdx + 1}`;
      }
      if (rollCtx?.hasLiveNew) return `编辑旧篇 #${draft.messageId}`;
      return `编辑片段 #${draft.messageId}`;
    })();

    const rollBarHtml = buildEditorRollBarHtml(rollCtx);
    const wrap = reuseWrap || doc.createElement('div');
    wrap.id = ID.editor;
    wrap.innerHTML = `
      <div class="jzj-dlg" role="dialog" aria-modal="true" data-ed-meta-card>
        <div class="jzj-dlg-head">
          <span class="jzj-dlg-title">${encodeHtml(dlgTitleText)}</span>
          <button type="button" class="jzj-dlg-close" data-ed-close>${SVG.close}</button>
        </div>

        <div class="jzj-dlg-body">
          ${rollBarHtml}
          <div class="jzj-field">
            <div class="jzj-field-lbl"><span>标题</span><span class="jzj-hint">留空自动截取首句</span></div>
            <input type="text" class="jzj-f-input" data-ed-title value="${encodeHtml(draft.title || '')}" placeholder="${encodeHtml(curDefaultTitle)}" />
          </div>

          <div class="jzj-field">
            <div class="jzj-field-lbl"><span>随记</span><span class="jzj-hint">批注、梗概或感想</span></div>
            <textarea class="jzj-f-area jzj-f-area--note" rows="1" data-ed-note placeholder="写下随记，支持检索…">${encodeHtml(draft.note || '')}</textarea>
          </div>

          ${isLiveCaptureMode && floorFoundImgs.length ? `
            <div class="jzj-field">
              <div class="jzj-field-lbl">
                <span>本楼插图（检测到 ${floorFoundImgs.length} 张）</span>
                <span class="jzj-hint">点击勾选是否一并收录</span>
              </div>
              <div class="jzj-floor-img-strip">
                ${floorFoundImgs.map((img, i) => `
                  <div class="jzj-floor-img-pick is-picked" data-ed-img-idx="${i}">
                    <img src="${encodeHtml(img.src)}" alt="" />
                    <span class="jzj-floor-img-check">${SVG.checkSm}</span>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div class="jzj-field">
            <div class="jzj-field-lbl">
              <span>本卡人物<span class="jzj-lbl-cnt" data-ed-cast-cnt></span></span>
              <span class="jzj-hint">按当前角色卡独立保存</span>
            </div>
            <div class="jzj-chip-box jzj-chip-box--ed ${castRoster.length === 0 ? 'is-empty' : ''}" data-ed-casts></div>
            <div class="jzj-add-row ${castRoster.length === 0 ? '' : 'is-collapsed'}" data-ed-cast-row>
              <input type="text" class="jzj-f-input" data-ed-new-cast placeholder="输入新人物（空格分隔）" />
              <button type="button" class="jzj-btn" data-ed-add-cast>添加</button>
            </div>
          </div>

          <div class="jzj-field">
            <div class="jzj-field-lbl">
              <span>标签<span class="jzj-lbl-cnt" data-ed-tag-cnt></span></span>
              <span class="jzj-hint">点右侧 ${SVG.hintClose} 可永久移除</span>
            </div>
            <div class="jzj-chip-box jzj-chip-box--ed ${tagRoster.length === 0 ? 'is-empty' : ''}" data-ed-tags></div>
            <div class="jzj-add-row ${tagRoster.length === 0 ? '' : 'is-collapsed'}" data-ed-tag-row>
              <input type="text" class="jzj-f-input" data-ed-new-tag placeholder="输入新标签（如：重逢 伏笔）" />
              <button type="button" class="jzj-btn" data-ed-add-tag>添加</button>
            </div>
          </div>

          ${showBodyEntry ? `
            <button type="button" class="jzj-body-entry" data-ed-open-body>
              <span class="jzj-body-entry-main" data-ed-body-stat>${encodeHtml(formatBodySummaryText(null))}</span>
              <span class="jzj-body-entry-act"><span>节选与编辑</span>${SVG.chevR}</span>
            </button>
          ` : ''}
        </div>

        <div class="jzj-dlg-foot">
          ${mode === 'edit' ? `<button type="button" class="jzj-btn jzj-btn--danger" data-ed-del>移除</button>` : '<span></span>'}
          <div class="jzj-dlg-foot-r">
            <button type="button" class="jzj-btn" data-ed-close>取消</button>
            <button type="button" class="jzj-btn jzj-btn--pri" data-ed-save>保存</button>
          </div>
        </div>
      </div>

      <div class="jzj-rd-card" role="dialog" aria-modal="true" data-ed-body-card>
        <div class="jzj-banner-layer" data-suppressed="0"></div>
        <div class="jzj-rd-head">
          <span class="jzj-rd-pos">${isLiveCaptureMode ? `节选 #${draft.messageId}` : `正文 #${draft.messageId}`}</span>
          <div class="jzj-rd-tools" data-ed-bws-head></div>
        </div>
        <div class="jzj-rd-drawers" data-ed-bws-dock></div>
        <div class="jzj-rd-body is-edit-ws" data-ed-bws-body></div>
        <div class="jzj-rd-foot">
          <button type="button" class="jzj-rd-nav" data-ed-body-cancel>取消</button>
          <button type="button" class="jzj-rd-nav jzj-rd-nav--pri" data-ed-body-done>完成</button>
        </div>
      </div>
    `;

    if (!reuseWrap) {
      primeModalSkinBeforeMount(wrap);
      doc.body.appendChild(wrap);
      syncBackdropBlurPause();
      bindViewportSync(wrap, 'editor');
    } else if (prevRollScrollLeft > 0) {
      const pillsStrip = wrap.querySelector('[data-ed-roll-pills]');
      if (pillsStrip) pillsStrip.scrollLeft = prevRollScrollLeft;
    }

    const titleInp = wrap.querySelector('[data-ed-title]');
    const noteInp = wrap.querySelector('[data-ed-note]');
    const castsBox = wrap.querySelector('[data-ed-casts]');
    const castCntEl = wrap.querySelector('[data-ed-cast-cnt]');
    const castRow = wrap.querySelector('[data-ed-cast-row]');
    const newCastInp = wrap.querySelector('[data-ed-new-cast]');
    const tagsBox = wrap.querySelector('[data-ed-tags]');
    const tagCntEl = wrap.querySelector('[data-ed-tag-cnt]');
    const tagRow = wrap.querySelector('[data-ed-tag-row]');
    let castExpanded = false;
    let tagExpanded = false;
    const newTagInp = wrap.querySelector('[data-ed-new-tag]');
    const bodyStatEl = wrap.querySelector('[data-ed-body-stat]');
    const bwsHeadEl = wrap.querySelector('[data-ed-bws-head]');
    const bwsDockEl = wrap.querySelector('[data-ed-bws-dock]');
    const bwsBodyEl = wrap.querySelector('[data-ed-bws-body]');

    bindAutoGrowNote(noteInp);

    let committedBody = null;
    let activeBws = null;

    const getCurFloorImgsHtml = () => {
      if (mode === 'edit') return editPreservedImgsHtml;
      const chosenImgs = floorFoundImgs.filter(img => pickedImgs.has(img.src));
      return chosenImgs.length ? buildFloorImagesHtml(chosenImgs) : '';
    };

    const openBodyStep = () => {
      if (!bwsHeadEl || !bwsBodyEl) return;
      const seedParas = committedBody?.excerptParas?.length ? committedBody.excerptParas : initParaList;
      const seedPicked = committedBody?.pickedSet instanceof Set ? committedBody.pickedSet : seedPickedSet;
      const seedHtml = committedBody?.modified ? committedBody.html : baseRichHtml;
      const canEx = seedParas.length >= 2;
      const isTextModeSaved = (committedBody?.excerptState?.mode || seedExcerptState?.mode) === 'text';
      const startTab = isTextModeSaved ? 'text' : (canEx ? 'excerpt' : 'text');

      bwsHeadEl.innerHTML = `
        ${canEx ? `
          <button type="button" class="jzj-rd-btn ${startTab === 'excerpt' ? 'is-on' : ''}" data-bws-tab="excerpt">段落节选</button>
          <button type="button" class="jzj-rd-btn ${startTab === 'text' ? 'is-on' : ''}" data-bws-tab="text">文本编辑</button>
        ` : ''}
        <button type="button" class="jzj-rd-btn" data-ed-body-cancel title="返回">${SVG.close}</button>
      `;
      if (bwsDockEl) bwsDockEl.innerHTML = canEx ? buildExcerptDockMarkup() : '';
      bwsBodyEl.innerHTML = buildBodyWorkspaceMarkup({
        initialHtml: seedHtml || '<em>（暂无正文内容）</em>',
      });
      bwsBodyEl.scrollTop = 0;

      activeBws = bindBodyEditWorkspace({
        rootEl: wrap.querySelector('[data-ed-body-card]'),
        initialParas: seedParas,
        initialPickedSet: seedPicked,
        initialHtml: seedHtml,
        refDomHtml: isLiveCaptureMode ? (createDomHtml || rawMsgObj?.message || '') : baseRichHtml,
        getPreservedImgsHtml: getCurFloorImgsHtml,
        initialTab: startTab,
        protectManualTextOnFirstPick: Boolean(isTextModeSaved && (committedBody?.modified || draft.editedAt)),
        wasPreviouslyModified: Boolean(mode === 'edit' && draft.editedAt),
      });
      if (mode === 'edit' && draft.images?.length) {
        processReaderFloorImages(bwsBodyEl, draft.images);
      }
      wrap.classList.add('is-body-step');
      applyBannerVisuals();
    };

    const closeBodyStep = commitChanges => {
      if (commitChanges && activeBws) {
        const res = activeBws.resolveResult();
        if (res.error) {
          notifier?.warning?.(res.error);
          return;
        }
        if (res.modified) {
          committedBody = res;
          curDefaultTitle = suggestDefaultTitle(res.plainText, draft.messageId);
        } else {
          committedBody = null;
          curDefaultTitle = suggestDefaultTitle(cleanPlain, draft.messageId);
        }
        if (titleInp) titleInp.placeholder = curDefaultTitle;
        if (bodyStatEl) bodyStatEl.textContent = formatBodySummaryText(committedBody);
      }
      activeBws = null;
      if (bwsDockEl) bwsDockEl.innerHTML = '';
      wrap.classList.remove('is-body-step');
    };

    let renderCasts = () => {};
    let renderTags = () => {};

    const setCastAddOpen = open => {
      castRow?.classList.toggle('is-collapsed', !open);
      renderCasts();
      if (open) newCastInp?.focus({ preventScroll: true });
    };
    const setTagAddOpen = open => {
      tagRow?.classList.toggle('is-collapsed', !open);
      renderTags();
      if (open) newTagInp?.focus({ preventScroll: true });
    };

    renderCasts = () => {
      if (castCntEl) castCntEl.textContent = selectedCasts.size ? `· 已选 ${selectedCasts.size}` : '';
      if (!castRoster.length) {
        castsBox.classList.add('is-empty');
        castsBox.innerHTML = '';
        if (castRow?.classList.contains('is-collapsed')) castRow.classList.remove('is-collapsed');
        return;
      }
      castsBox.classList.remove('is-empty');
      const ordered = orderChipsSelectedFirst(castRoster, selectedCasts);
      const visLimit = Math.max(CHIP_FOLD_LIMIT, selectedCasts.size);
      const needFold = ordered.length > visLimit;
      const shown = (needFold && !castExpanded) ? ordered.slice(0, visLimit) : ordered;
      const addOpen = Boolean(castRow && !castRow.classList.contains('is-collapsed'));
      let tailHtml = '';
      if (needFold && !castExpanded) {
        tailHtml = `<button type="button" class="jzj-ed-tail-btn jzj-ed-tail-btn--fold" data-ed-fold-cast><span>展开</span>${SVG.chevD}</button>`;
      } else {
        tailHtml = `<button type="button" class="jzj-ed-tail-btn ${addOpen ? 'is-on' : ''}" data-ed-toggle-cast>${SVG.plusSm}<span>人物</span></button>`;
        if (needFold) {
          tailHtml += `<button type="button" class="jzj-ed-tail-btn jzj-ed-tail-btn--fold" data-ed-fold-cast><span>收起</span>${SVG.chevU}</button>`;
        }
      }
      castsBox.innerHTML = shown.map(n => `
        <span class="jzj-split-chip jzj-split-chip--cast ${selectedCasts.has(n) ? 'is-on' : ''}">
          <button type="button" class="jzj-split-main" data-cast-val="${encodeHtml(n)}">${SVG.userSm}<span>${encodeHtml(n)}</span></button>
          <button type="button" class="jzj-split-del" data-cast-rm="${encodeHtml(n)}">${SVG.closeSm}</button>
        </span>`).join('') + tailHtml;
    };

    renderTags = () => {
      if (tagCntEl) tagCntEl.textContent = selectedTags.size ? `· 已选 ${selectedTags.size}` : '';
      if (!tagRoster.length) {
        tagsBox.classList.add('is-empty');
        tagsBox.innerHTML = '';
        if (tagRow?.classList.contains('is-collapsed')) tagRow.classList.remove('is-collapsed');
        return;
      }
      tagsBox.classList.remove('is-empty');
      const ordered = orderChipsSelectedFirst(tagRoster, selectedTags);
      const visLimit = Math.max(CHIP_FOLD_LIMIT, selectedTags.size);
      const needFold = ordered.length > visLimit;
      const shown = (needFold && !tagExpanded) ? ordered.slice(0, visLimit) : ordered;
      const addOpen = Boolean(tagRow && !tagRow.classList.contains('is-collapsed'));
      let tailHtml = '';
      if (needFold && !tagExpanded) {
        tailHtml = `<button type="button" class="jzj-ed-tail-btn jzj-ed-tail-btn--fold" data-ed-fold-tag><span>展开</span>${SVG.chevD}</button>`;
      } else {
        tailHtml = `<button type="button" class="jzj-ed-tail-btn ${addOpen ? 'is-on' : ''}" data-ed-toggle-tag>${SVG.plusSm}<span>标签</span></button>`;
        if (needFold) {
          tailHtml += `<button type="button" class="jzj-ed-tail-btn jzj-ed-tail-btn--fold" data-ed-fold-tag><span>收起</span>${SVG.chevU}</button>`;
        }
      }
      tagsBox.innerHTML = shown.map(t => `
        <span class="jzj-split-chip ${selectedTags.has(t) ? 'is-on' : ''}">
          <button type="button" class="jzj-split-main" data-tag-val="${encodeHtml(t)}">#${encodeHtml(t)}</button>
          <button type="button" class="jzj-split-del" data-tag-rm="${encodeHtml(t)}">${SVG.closeSm}</button>
        </span>`).join('') + tailHtml;
    };

    renderCasts();
    renderTags();

    const commitCast = () => {
      const items = parseTagString(newCastInp.value);
      if (!items.length) return;
      addCardCastNames(cardKey, items);
      items.forEach(n => { if (!castRoster.includes(n)) castRoster.push(n); selectedCasts.add(n); });
      newCastInp.value = '';
      renderCasts();
      castsBox.scrollTop = castsBox.scrollHeight;
    };
    const commitTag = () => {
      const items = parseTagString(newTagInp.value);
      if (!items.length) return;
      addGeneralTagNames(items);
      items.forEach(t => { if (!tagRoster.includes(t)) tagRoster.push(t); selectedTags.add(t); });
      newTagInp.value = '';
      renderTags();
      tagsBox.scrollTop = tagsBox.scrollHeight;
    };

    [
      wrap.querySelector('[data-ed-add-cast]'),
      wrap.querySelector('[data-ed-add-tag]'),
      wrap.querySelector('[data-ed-open-body]'),
    ].forEach(b => {
      if (!b) return;
      b.addEventListener('pointerdown', e => e.preventDefault());
      b.addEventListener('mousedown', e => e.preventDefault());
    });
    titleInp?.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); titleInp.blur(); }
    });
    newCastInp.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); commitCast(); }
    });
    newTagInp.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); commitTag(); }
    });

    let delArmed = false;
    let savingEditor = false;

    const onWrapClick = async e => {
      e.stopPropagation();
      if (wrap.classList.contains('is-body-step')) {
        if (e.target === wrap || e.target.closest('[data-ed-body-cancel]')) {
          closeBodyStep(false);
          return;
        }
        if (e.target.closest('[data-ed-body-done]')) {
          closeBodyStep(true);
          return;
        }
        activeBws?.handleClick(e.target);
        return;
      }

      if (e.target === wrap || e.target.closest('[data-ed-close]')) { closeEditorModal(); return; }

      const rollPill = e.target.closest('[data-ed-roll-act]');
      if (rollPill && rollCtx) {
        if (savingEditor) return;
        const act = rollPill.getAttribute('data-ed-roll-act');
        if (act === 'create_new' && rollCtx.hasLiveNew) {
          if (rollCtx.activeAction === 'create_new') return;
          void openClipEditor({
            mode: 'create',
            messageId: rollCtx.messageId,
            rollCtx: { ...rollCtx, activeAction: 'create_new', activeIdx: -1 },
            reuseWrap: wrap,
          });
          return;
        }
        if (act === 'overwrite' && rollCtx.hasLiveNew) {
          if (rollCtx.activeAction === 'overwrite') return;
          const ovIdx = Math.max(0, Math.min(rollCtx.siblings.length - 1, Number(rollCtx.overwriteIdx) || 0));
          const targetClip = rollCtx.siblings[ovIdx];
          if (!targetClip) return;
          void openClipEditor({
            mode: 'overwrite',
            clip: targetClip,
            messageId: rollCtx.messageId,
            rollCtx: { ...rollCtx, activeAction: 'overwrite', activeIdx: -1, overwriteIdx: ovIdx },
            reuseWrap: wrap,
          });
          return;
        }
        if (act === 'view') {
          const idx = Number(rollPill.getAttribute('data-ed-roll-idx'));
          if (!Number.isInteger(idx) || idx < 0 || idx >= rollCtx.siblings.length) return;
          if (rollCtx.activeAction === 'view' && rollCtx.activeIdx === idx) return;
          void openClipEditor({
            mode: 'edit',
            clip: rollCtx.siblings[idx],
            messageId: rollCtx.messageId,
            rollCtx: { ...rollCtx, activeAction: 'view', activeIdx: idx, overwriteIdx: idx },
            reuseWrap: wrap,
          });
          return;
        }
      }

      if (e.target.closest('[data-ed-fold-cast]')) {
        castExpanded = !castExpanded;
        if (!castExpanded && castRow && !castRow.classList.contains('is-collapsed')) castRow.classList.add('is-collapsed');
        renderCasts();
        return;
      }
      if (e.target.closest('[data-ed-fold-tag]')) {
        tagExpanded = !tagExpanded;
        if (!tagExpanded && tagRow && !tagRow.classList.contains('is-collapsed')) tagRow.classList.add('is-collapsed');
        renderTags();
        return;
      }
      if (e.target.closest('[data-ed-toggle-cast]')) {
        setCastAddOpen(Boolean(castRow?.classList.contains('is-collapsed')));
        return;
      }
      if (e.target.closest('[data-ed-toggle-tag]')) {
        setTagAddOpen(Boolean(tagRow?.classList.contains('is-collapsed')));
        return;
      }
      if (e.target.closest('[data-ed-open-body]')) {
        openBodyStep();
        return;
      }

      const imgPick = e.target.closest('[data-ed-img-idx]');
      if (imgPick) {
        const idx = Number(imgPick.getAttribute('data-ed-img-idx'));
        const item = floorFoundImgs[idx];
        if (item) {
          if (pickedImgs.has(item.src)) { pickedImgs.delete(item.src); imgPick.classList.remove('is-picked'); }
          else { pickedImgs.add(item.src); imgPick.classList.add('is-picked'); }
        }
        return;
      }

      const rmCast = e.target.closest('[data-cast-rm]');
      if (rmCast) {
        const name = rmCast.getAttribute('data-cast-rm');
        if (await purgeCastGlobally(cardKey, name)) {
          castRoster = castRoster.filter(x => x !== name);
          selectedCasts.delete(name);
          renderCasts();
        }
        return;
      }

      const rmTag = e.target.closest('[data-tag-rm]');
      if (rmTag) {
        const t = rmTag.getAttribute('data-tag-rm');
        if (await purgeTagGlobally(t)) {
          tagRoster = tagRoster.filter(x => x !== t);
          selectedTags.delete(t);
          renderTags();
        }
        return;
      }

      const castBtn = e.target.closest('[data-cast-val]');
      if (castBtn) {
        const v = castBtn.getAttribute('data-cast-val');
        if (selectedCasts.has(v)) selectedCasts.delete(v); else selectedCasts.add(v);
        renderCasts();
        return;
      }

      const tagBtn = e.target.closest('[data-tag-val]');
      if (tagBtn) {
        const v = tagBtn.getAttribute('data-tag-val');
        if (selectedTags.has(v)) selectedTags.delete(v); else selectedTags.add(v);
        renderTags();
        return;
      }

      if (e.target.closest('[data-ed-add-cast]')) { commitCast(); newCastInp.focus({ preventScroll: true }); return; }
      if (e.target.closest('[data-ed-add-tag]')) { commitTag(); newTagInp.focus({ preventScroll: true }); return; }

      const delBtn = e.target.closest('[data-ed-del]');
      if (delBtn && mode === 'edit') {
        if (!delArmed) {
          delArmed = true;
          delBtn.textContent = '再点确认移除';
          return;
        }
        if (savingEditor) return;
        savingEditor = true;
        try {
          await removeClip(draft.uid);
          closeEditorModal();
          if (state.readerOpen) {
            if (state.readerContext === 'search' && state.searchInspectIdx >= 0) {
              syncSearchInspectDiscState();
            } else {
              closeReaderModal();
            }
          }
          notifier?.info?.('已移除片段');
        } finally {
          savingEditor = false;
        }
        return;
      }

      if (e.target.closest('[data-ed-save]')) {
        if (savingEditor) return;
        savingEditor = true;
        try {
          commitCast();
          commitTag();
          const finalTitle = String(titleInp.value || '').trim() || curDefaultTitle;
          const finalNote = String(noteInp.value || '').trim();
          const finalCasts = Array.from(selectedCasts);
          const finalTags = Array.from(selectedTags);
          const now = Date.now();

          if (mode === 'create') {
            const images = pickedImgs.size ? await captureFloorImagesData(draft.messageId, Array.from(pickedImgs)) : [];
            const renderedHtml = getRenderedMessageHtml(draft.messageId);
            const prevPhoto = getClipCustomPhoto(existingRec);
            const useModified = Boolean(committedBody?.modified && !committedBody?.isFullRestored);
            const finalImgsHtml = buildFloorImagesHtml(images);
            const modifiedHtml = useModified
              ? `${stripImgContainerFromHtml(committedBody.html)}${finalImgsHtml}`
              : '';
            const finalPlain = useModified ? committedBody.plainText : cleanPlain;
            const nextClip = {
              ...(existingRec ? { ...existingRec } : {}),
              uid: existingRec?.uid || createInterludeId(),
              sourceFp: liveFp,
              messageId: draft.messageId,
              chatId: draft.chatId,
              characterId: draft.characterId,
              characterAvatar: draft.characterAvatar,
              charName: draft.charName,
              userName: draft.userName || '',
              chatName: draft.chatName,
              role: draft.role,
              title: finalTitle,
              note: finalNote,
              castTags: finalCasts,
              tags: finalTags,
              message: useModified ? committedBody.rawText : rawMsgObj.message,
              messageHtml: useModified ? modifiedHtml : (renderedHtml || rawMsgObj.message),
              previewText: finalPlain.slice(0, PREVIEW_MAX_LEN),
              editedAt: useModified ? now : null,
              excerptParas: committedBody?.excerptParas?.length ? committedBody.excerptParas : initParaList,
              excerptState: committedBody?.excerptState || { mode: 'excerpt', picked: initParaList.map((_, i) => i) },
              images,
              customImage: prevPhoto,
              photoLayout: resolvePhotoLayout(Boolean(prevPhoto), existingRec?.photoLayout),
              photoPosY: clampPosY(existingRec?.photoPosY, 25),
              photoOpacity: clampPhotoOpacity(existingRec?.photoOpacity, 88),
              createdAt: existingRec?.createdAt || now,
              updatedAt: now,
              deletedAt: null,
            };
            const hadMarkerBefore = state.currentChatClipIds.has(Number(nextClip.messageId));
            upsertClipInMemoryState(nextClip);
            if (state.readerOpen && state.readerContext === 'search') syncSearchInspectDiscState();
            closeEditorModal();
            try {
              await putClipDB(nextClip);
              notifier?.success?.(rollCtx?.hasLiveNew ? '已新存本楼片段' : '已收录片段');
            } catch (dbErr) {
              removeClipFromMemoryState(nextClip.uid, { fallbackClip: nextClip });
              if (hadMarkerBefore) { state.currentChatClipIds.add(Number(nextClip.messageId)); syncDiscButtons(); }
              if (state.readerOpen && state.readerContext === 'search') syncSearchInspectDiscState();
              throw dbErr;
            }
          } else if (mode === 'overwrite' && overwriteTarget) {
            const images = pickedImgs.size ? await captureFloorImagesData(draft.messageId, Array.from(pickedImgs)) : [];
            const renderedHtml = getRenderedMessageHtml(draft.messageId);
            const prevPhoto = getClipCustomPhoto(overwriteTarget);
            const useModified = Boolean(committedBody?.modified && !committedBody?.isFullRestored);
            const finalImgsHtml = buildFloorImagesHtml(images);
            const modifiedHtml = useModified
              ? `${stripImgContainerFromHtml(committedBody.html)}${finalImgsHtml}`
              : '';
            const finalPlain = useModified ? committedBody.plainText : cleanPlain;
            const prevTargetSnap = cloneClipPlainSnapshot(overwriteTarget);
            const nextOverwritten = {
              ...overwriteTarget,
              uid: overwriteTarget.uid,
              sourceFp: liveFp,
              messageId: draft.messageId,
              chatId: draft.chatId,
              characterId: draft.characterId,
              characterAvatar: draft.characterAvatar,
              charName: draft.charName,
              userName: draft.userName || overwriteTarget.userName || '',
              chatName: draft.chatName,
              role: draft.role,
              title: finalTitle,
              note: finalNote,
              castTags: finalCasts,
              tags: finalTags,
              message: useModified ? committedBody.rawText : rawMsgObj.message,
              messageHtml: useModified ? modifiedHtml : (renderedHtml || rawMsgObj.message),
              previewText: finalPlain.slice(0, PREVIEW_MAX_LEN),
              editedAt: useModified ? now : null,
              excerptParas: committedBody?.excerptParas?.length ? committedBody.excerptParas : initParaList,
              excerptState: committedBody?.excerptState || { mode: 'excerpt', picked: initParaList.map((_, i) => i) },
              images,
              customImage: prevPhoto,
              photoLayout: resolvePhotoLayout(Boolean(prevPhoto), overwriteTarget.photoLayout),
              photoPosY: clampPosY(overwriteTarget.photoPosY, 25),
              photoOpacity: clampPhotoOpacity(overwriteTarget.photoOpacity, 88),
              createdAt: overwriteTarget.createdAt || now,
              updatedAt: now,
              deletedAt: null,
            };
            restoreClipFromSnapshot(overwriteTarget, nextOverwritten);
            upsertClipInMemoryState(overwriteTarget);
            closeEditorModal();
            if (state.readerOpen) {
              if (state.readerContext === 'search') syncSearchInspectDiscState();
              else void openReaderModal(overwriteTarget, state.readingList);
            }
            try {
              await putClipDB(overwriteTarget);
              notifier?.success?.('已覆盖更新片段');
            } catch (dbErr) {
              restoreClipFromSnapshot(overwriteTarget, prevTargetSnap);
              upsertClipInMemoryState(overwriteTarget);
              if (state.readerOpen && state.readerContext !== 'search') void openReaderModal(overwriteTarget, state.readingList);
              throw dbErr;
            }
          } else {
            const prevDraftSnap = cloneClipPlainSnapshot(draft);
            const stagedDraft = {
              ...draft,
              title: finalTitle,
              note: finalNote,
              castTags: finalCasts,
              tags: finalTags,
              updatedAt: now,
            };
            if (committedBody?.modified) {
              stagedDraft.messageHtml = committedBody.html;
              stagedDraft.message = committedBody.rawText;
              stagedDraft.previewText = committedBody.plainText.slice(0, PREVIEW_MAX_LEN);
              stagedDraft.editedAt = committedBody.isFullRestored ? null : now;
              stagedDraft.excerptParas = committedBody.excerptParas?.length ? committedBody.excerptParas : initParaList;
              stagedDraft.excerptState = committedBody.excerptState || seedExcerptState;
              if (!String(titleInp.value || '').trim()) {
                stagedDraft.title = suggestDefaultTitle(committedBody.plainText, draft.messageId);
              }
            } else if (!Array.isArray(stagedDraft.excerptParas) && initParaList.length) {
              stagedDraft.excerptParas = initParaList;
              if (seedExcerptState) stagedDraft.excerptState = seedExcerptState;
            }
            Object.assign(draft, stagedDraft);
            upsertClipInMemoryState(draft);
            closeEditorModal();
            if (state.readerOpen) {
              if (state.readerContext === 'search') syncSearchInspectDiscState();
              else void openReaderModal(draft, state.readingList);
            }
            try {
              await putClipDB(stagedDraft);
              notifier?.success?.('片段已更新');
            } catch (dbErr) {
              restoreClipFromSnapshot(draft, prevDraftSnap);
              upsertClipInMemoryState(draft);
              if (state.readerOpen && state.readerContext !== 'search') void openReaderModal(draft, state.readingList);
              throw dbErr;
            }
          }
        } catch (err) {
          logger.error('[JianZouJi] save clip editor failed:', err);
          notifier?.error?.('保存失败，原数据已保留');
        } finally {
          savingEditor = false;
        }
      }
    };
    wrap.__jzjOnWrapClick = onWrapClick;
    wrap.addEventListener('click', onWrapClick);
  }

  // =========================================================================
  // 楼层满框实心黑胶按钮（带请求序号防乱序 · 原生继承美化盒模型 · 触屏/指针无死锁手势）
  // =========================================================================
  function parseValidMesId(el) {
    const mes = el?.hasAttribute?.('mesid') ? el : (el?.closest?.('div.mes[mesid]') || el?.closest?.('[mesid]'));
    if (!mes) return NaN;
    const raw = String(mes.getAttribute('mesid') ?? '').trim();
    if (!/^\d+$/.test(raw)) return NaN;
    const id = Number(raw);
    return Number.isSafeInteger(id) ? id : NaN;
  }

  function syncDiscFallbackFontSize(container, { force = false } = {}) {
    if (!force && state.discFsChecked) return;
    const rootEl = doc.documentElement;
    if (!rootEl || typeof hostWin.getComputedStyle !== 'function') return;
    const sample = (container || locateChatRoot())?.querySelector?.(`div.mes[mesid] .${CLS.mesBtn}`);
    if (!sample) return;
    try {
      if (rootEl.style.getPropertyValue('--jzj-disc-fs')) {
        rootEl.style.removeProperty('--jzj-disc-fs');
      }
      const fs = parseFloat(hostWin.getComputedStyle(sample)?.fontSize);
      if (!Number.isFinite(fs)) return;
      if (fs < 6) {
        const sib = Array.from(sample.parentElement?.children || []).find(
          el => el !== sample && el.classList?.contains('mes_button'),
        );
        const bFs = sib ? parseFloat(hostWin.getComputedStyle(sib, '::before')?.fontSize) : NaN;
        const resolved = Number.isFinite(bFs) && bFs >= 8 ? Math.round(bFs * 0.96 * 10) / 10 : 14;
        rootEl.style.setProperty('--jzj-disc-fs', `${resolved}px`);
      }
      state.discFsChecked = true;
    } catch { /* ignore */ }
  }

  function syncDiscButtons() {
    const container = locateChatRoot();
    if (!container) return;
    container.querySelectorAll(`div.mes[mesid] .${CLS.mesBtn}`).forEach(btn => {
      const id = parseValidMesId(btn);
      const saved = Number.isInteger(id) && state.currentChatClipIds.has(id);
      btn.classList.toggle('is-saved', saved);
      btn.title = saved ? '已收录（单击编辑 · 长按打开间奏集）' : '单击收录片段 · 长按打开间奏集';
    });
    syncDiscFallbackFontSize(container);
  }

  async function refreshCurrentChatMarkers() {
    const seq = ++state.markerSeq;
    try {
      const chatId = readActiveChatId();
      const chatNorm = normalizeChatId(chatId);
      let ids = new Set();
      if (chatNorm) {
        const list = await getClipsByChatIdDB(chatId);
        if (seq !== state.markerSeq || !isBootActive()) return;
        ids = new Set(list.filter(c => c && !c.deletedAt).map(c => Number(c.messageId)));
      }
      if (seq !== state.markerSeq || !isBootActive()) return;
      state.currentChatClipIds = ids;
      syncDiscButtons();
    } catch (err) {
      logger.warn?.('[JianZouJi] refreshCurrentChatMarkers failed:', err);
    }
  }

  function ensureMesDiscButton(mesEl) {
    if (!mesEl || mesEl.nodeType !== 1) return false;
    const extra = mesEl.querySelector('.extraMesButtons');
    if (!extra) return false;
    const existing = extra.querySelector(`.${CLS.mesBtn}`);
    const mesId = parseValidMesId(mesEl);
    const saved = Number.isInteger(mesId) && state.currentChatClipIds.has(mesId);
    if (existing) {
      existing.classList.toggle('is-saved', saved);
      existing.title = saved ? '已收录（单击编辑 · 长按打开间奏集）' : '单击收录片段 · 长按打开间奏集';
      return true;
    }
    const btn = doc.createElement('div');
    btn.className = `mes_button interactable ${CLS.mesBtn}${saved ? ' is-saved' : ''}`;
    btn.innerHTML = SVG.discFill;
    btn.title = saved ? '已收录（单击编辑 · 长按打开间奏集）' : '单击收录片段 · 长按打开间奏集';
    btn.setAttribute('role', 'button');
    btn.setAttribute('tabindex', '0');
    btn.setAttribute('draggable', 'false');
    extra.appendChild(btn);
    return true;
  }

  function bindDiscDelegatedGestures() {
    if (typeof state.discGestureCleanup === 'function') {
      try { state.discGestureCleanup(); } catch { /* ignore */ }
      state.discGestureCleanup = null;
    }

    const LP_HOLD_MS = 320;
    const LP_MOVE_SLOP = 22;
    const hostSetTimeout = (hostWin.setTimeout ?? setTimeout).bind(hostWin);
    const hostClearTimeout = (hostWin.clearTimeout ?? clearTimeout).bind(hostWin);

    let activeBtn = null;
    let lpTimer = 0;
    let touchUpFallbackTimer = 0;
    let lpFired = false;
    let suppressClickUntil = 0;
    let pressing = false;
    let startX = 0;
    let startY = 0;
    let lastTouchTs = 0;
    let touchDownTs = 0;
    let touchMovedOut = false;
    let activePointerId = null;

    const findDiscBtn = ev => {
      const t = ev?.target;
      if (!t) return null;
      if (typeof t.closest === 'function') return t.closest(`.${CLS.mesBtn}`);
      return t.parentElement?.closest?.(`.${CLS.mesBtn}`) ?? null;
    };

    const clearTouchUpFallback = () => {
      if (touchUpFallbackTimer) {
        try { hostClearTimeout(touchUpFallbackTimer); } catch { clearTimeout(touchUpFallbackTimer); }
        state.lpTimers.delete(touchUpFallbackTimer);
        touchUpFallbackTimer = 0;
      }
    };

    const clearLpTimer = () => {
      if (lpTimer) {
        try { hostClearTimeout(lpTimer); } catch { clearTimeout(lpTimer); }
        state.lpTimers.delete(lpTimer);
        lpTimer = 0;
      }
    };

    const cancelLp = () => {
      clearLpTimer();
      clearTouchUpFallback();
      pressing = false;
      activePointerId = null;
      if (activeBtn) {
        activeBtn.removeAttribute('data-jzj-pressing');
        activeBtn = null;
      }
    };

    const resetPostLpGuardsIfFreshDown = isRealTouch => {
      if (state.lpFingerDown) return;
      if (!isRealTouch && Date.now() - state.lpReleaseTs < 120) return;
      lpFired = false;
      suppressClickUntil = 0;
      if (state.lpGhostClickUntil > 0) state.lpGhostClickUntil = 0;
    };

    const fireLongPress = () => {
      clearLpTimer();
      if (!isBootActive()) return;
      pressing = false;
      lpFired = true;
      suppressClickUntil = Date.now() + 1000;
      state.lpFingerDown = true;
      state.lpGhostClickUntil = Date.now() + 1500;
      if (activeBtn) activeBtn.removeAttribute('data-jzj-pressing');
      try { (hostWin.navigator ?? navigator)?.vibrate?.(14); } catch { /* ignore */ }
      runSafeAction(() => showInterludePanel(false), 'longPressOpenPanel');
    };

    let pressTrackingBound = false;
    const touchStartOpts = { capture: true, passive: true };
    const touchMoveOpts = { capture: true, passive: true };
    const touchEndOpts = { capture: true, passive: false };
    const touchCancelOpts = { capture: true, passive: true };

    let attachPressTracking = null;
    let detachPressTrackingIfIdle = null;

    const beginLp = (btn, cx, cy, pid = null) => {
      clearTouchUpFallback();
      attachPressTracking?.();
      if (pressing && activeBtn === btn) return;
      cancelLp();
      activeBtn = btn;
      pressing = true;
      lpFired = false;
      activePointerId = pid;
      startX = cx;
      startY = cy;
      btn.setAttribute('data-jzj-pressing', '1');
      const t = hostSetTimeout(() => {
        state.lpTimers.delete(t);
        if (lpTimer === t) lpTimer = 0;
        if (!pressing) return;
        fireLongPress();
      }, LP_HOLD_MS);
      lpTimer = t;
      state.lpTimers.add(t);
    };

    const trackMove = (cx, cy) => {
      if (Math.hypot(cx - startX, cy - startY) > LP_MOVE_SLOP) {
        touchMovedOut = true;
        if (pressing) cancelLp();
        if (!state.lpFingerDown && !lpFired) {
          touchDownTs = 0;
          detachPressTrackingIfIdle?.();
        }
      }
    };

    const finishHoldRelease = ev => {
      clearTouchUpFallback();
      const wasHolding = state.lpFingerDown || lpFired;
      if (wasHolding) {
        const now = Date.now();
        state.lpFingerDown = false;
        state.lpReleaseTs = now;
        state.lpGhostClickUntil = now + 380;
        suppressClickUntil = now + 600;
        if (ev) {
          if (ev.cancelable) ev.preventDefault();
          ev.stopPropagation();
        }
      }
      if (pressing || activeBtn) cancelLp();
      detachPressTrackingIfIdle?.();
    };

    const onTouchStart = ev => {
      resetPostLpGuardsIfFreshDown(true);
      const btn = findDiscBtn(ev);
      if (!btn) {
        if (pressing || pressTrackingBound) {
          touchDownTs = 0;
          cancelLp();
          detachPressTrackingIfIdle?.();
        }
        return;
      }
      lastTouchTs = Date.now();
      if (!ev.touches || ev.touches.length !== 1) {
        touchDownTs = 0;
        touchMovedOut = true;
        state.lpFingerDown = false;
        cancelLp();
        return;
      }
      touchDownTs = lastTouchTs;
      touchMovedOut = false;
      beginLp(btn, ev.touches[0].clientX, ev.touches[0].clientY, null);
    };

    const onTouchMove = ev => {
      if (!pressing && touchDownTs === 0) return;
      lastTouchTs = Date.now();
      if (!ev.touches || ev.touches.length !== 1) {
        touchMovedOut = true;
        cancelLp();
        return;
      }
      trackMove(ev.touches[0].clientX, ev.touches[0].clientY);
    };

    const onTouchEnd = ev => {
      clearTouchUpFallback();
      const tapBtn = (!state.lpFingerDown && !lpFired && !touchMovedOut && pressing && activeBtn) ? activeBtn : null;
      if (pressing || touchDownTs > 0 || state.lpFingerDown || lpFired) {
        lastTouchTs = Date.now();
        touchDownTs = 0;
      }
      finishHoldRelease(ev);
      if (tapBtn) {
        const id = parseValidMesId(tapBtn);
        if (!Number.isNaN(id)) {
          suppressClickUntil = Date.now() + 450;
          if (ev) {
            if (ev.cancelable) ev.preventDefault();
            ev.stopPropagation();
          }
          runSafeAction(() => openClipEditor({ mode: 'create', messageId: id }), 'openClipEditor');
        }
      }
    };

    const onTouchCancel = () => {
      clearTouchUpFallback();
      touchDownTs = 0;
      if (state.lpFingerDown || lpFired) {
        const now = Date.now();
        lastTouchTs = now;
        state.lpFingerDown = false;
        state.lpReleaseTs = now;
        state.lpGhostClickUntil = now + 380;
      }
      if (pressing || activeBtn) cancelLp();
      detachPressTrackingIfIdle?.();
    };

    const onPointerDown = ev => {
      resetPostLpGuardsIfFreshDown(ev.pointerType === 'touch');
      const btn = findDiscBtn(ev);
      if (!btn) {
        if ((pressing || pressTrackingBound) && ev.pointerType !== 'touch') {
          cancelLp();
          detachPressTrackingIfIdle?.();
        }
        return;
      }
      if (ev.isPrimary === false) { cancelLp(); return; }
      if (ev.pointerType === 'touch') {
        lastTouchTs = Date.now();
        touchDownTs = lastTouchTs;
        touchMovedOut = false;
      } else if (typeof ev.button === 'number' && ev.button !== 0) {
        return;
      }
      beginLp(btn, ev.clientX, ev.clientY, ev.pointerId ?? null);
    };

    const onPointerMove = ev => {
      if (!pressing && touchDownTs === 0) return;
      if (activePointerId !== null && ev.pointerId !== undefined && ev.pointerId !== activePointerId) return;
      trackMove(ev.clientX, ev.clientY);
    };

    const onPointerUp = ev => {
      // 移动端 Chromium 的 pointerup 比 touchend 先触发约 1ms：触屏指针交由紧随其后的 touchend 统一结算单击/长按，避免提前清空 activeBtn
      if (ev.pointerType === 'touch') {
        lastTouchTs = Date.now();
        if (pressing || touchDownTs > 0 || state.lpFingerDown || lpFired) {
          clearTouchUpFallback();
          const ft = hostSetTimeout(() => {
            state.lpTimers.delete(ft);
            if (touchUpFallbackTimer === ft) touchUpFallbackTimer = 0;
            touchDownTs = 0;
            finishHoldRelease(null);
          }, 64);
          touchUpFallbackTimer = ft;
          state.lpTimers.add(ft);
        }
        return;
      }
      finishHoldRelease(ev);
    };

    const onPointerCancel = ev => {
      const isTouch = ev.pointerType === 'touch' || touchDownTs > 0 || (Date.now() - lastTouchTs < 800);
      if (isTouch) return;
      if (state.lpFingerDown) {
        const now = Date.now();
        state.lpFingerDown = false;
        state.lpReleaseTs = now;
        state.lpGhostClickUntil = now + 380;
      }
      if (pressing || activeBtn) cancelLp();
      detachPressTrackingIfIdle?.();
    };

    const onMouseUp = () => {
      if (state.lpFingerDown) {
        const now = Date.now();
        state.lpFingerDown = false;
        state.lpReleaseTs = now;
        state.lpGhostClickUntil = now + 380;
      }
      detachPressTrackingIfIdle?.();
    };

    const onContextMenu = ev => {
      const btn = findDiscBtn(ev);
      if (!btn && !pressing && !lpFired && !state.lpFingerDown) return;
      ev.preventDefault();
      ev.stopPropagation();
      const unmovedTouchHold = touchDownTs > 0 && !touchMovedOut && (Date.now() - touchDownTs < 2500);
      if (btn && !lpFired && (pressing || unmovedTouchHold)) {
        activeBtn = btn;
        fireLongPress();
      }
    };

    const onClick = ev => {
      const now = Date.now();
      if (lpFired || state.lpFingerDown || now < suppressClickUntil || (state.lpGhostClickUntil > 0 && now < state.lpGhostClickUntil)) {
        lpFired = false;
        if (!state.lpFingerDown) {
          suppressClickUntil = 0;
          state.lpGhostClickUntil = 0;
        }
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation?.();
        return;
      }
      const btn = findDiscBtn(ev);
      if (!btn) return;
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation?.();
      const id = parseValidMesId(btn);
      if (!Number.isNaN(id)) {
        runSafeAction(() => openClipEditor({ mode: 'create', messageId: id }), 'openClipEditor');
      }
    };

    const forceDetachPressTracking = () => {
      if (!pressTrackingBound) return;
      pressTrackingBound = false;
      doc.removeEventListener('touchmove', onTouchMove, touchMoveOpts);
      doc.removeEventListener('touchend', onTouchEnd, touchEndOpts);
      doc.removeEventListener('touchcancel', onTouchCancel, touchCancelOpts);
      doc.removeEventListener('pointermove', onPointerMove, true);
      doc.removeEventListener('pointerup', onPointerUp, true);
      doc.removeEventListener('pointercancel', onPointerCancel, true);
      doc.removeEventListener('mouseup', onMouseUp, true);
    };
    attachPressTracking = () => {
      if (pressTrackingBound) return;
      pressTrackingBound = true;
      doc.addEventListener('touchmove', onTouchMove, touchMoveOpts);
      doc.addEventListener('touchend', onTouchEnd, touchEndOpts);
      doc.addEventListener('touchcancel', onTouchCancel, touchCancelOpts);
      doc.addEventListener('pointermove', onPointerMove, true);
      doc.addEventListener('pointerup', onPointerUp, true);
      doc.addEventListener('pointercancel', onPointerCancel, true);
      doc.addEventListener('mouseup', onMouseUp, true);
    };
    detachPressTrackingIfIdle = () => {
      if (!pressing && !state.lpFingerDown && !touchUpFallbackTimer && touchDownTs === 0) {
        forceDetachPressTracking();
      }
    };

    // 平时仅保留 4 个零频按下/点击入口，滑屏与流式输出时 touchmove/pointermove 回调数为绝对的 0
    doc.addEventListener('touchstart', onTouchStart, touchStartOpts);
    doc.addEventListener('pointerdown', onPointerDown, true);
    doc.addEventListener('contextmenu', onContextMenu, true);
    doc.addEventListener('click', onClick, true);

    state.discGestureCleanup = () => {
      touchDownTs = 0;
      cancelLp();
      forceDetachPressTracking();
      doc.removeEventListener('touchstart', onTouchStart, touchStartOpts);
      doc.removeEventListener('pointerdown', onPointerDown, true);
      doc.removeEventListener('contextmenu', onContextMenu, true);
      doc.removeEventListener('click', onClick, true);
    };
  }

  function installMesDiscButtons(retry = 0) {
    if (!isBootActive()) return;
    const container = locateChatRoot();
    if (!container || container === doc.body) {
      if (retry < 30) state.chatMountRetryTimer = setTimeout(() => installMesDiscButtons(retry + 1), 500);
      return;
    }
    state.chatMountRetryTimer = 0;
    container.querySelectorAll('div.mes[mesid]').forEach(m => ensureMesDiscButton(m));
    syncDiscFallbackFontSize(container);
    if (state.chatObserver) { state.chatObserver.disconnect(); state.chatObserver = null; }
    if (state.chatObserverRaf) { hostCaf(state.chatObserverRaf); state.chatObserverRaf = 0; }
    const pendingMesQueue = new Set();
    const flushPendingMes = () => {
      state.chatObserverRaf = 0;
      if (!isBootActive()) { pendingMesQueue.clear(); return; }
      let addedAny = false;
      pendingMesQueue.forEach(m => {
        if (m?.isConnected && ensureMesDiscButton(m)) addedAny = true;
      });
      pendingMesQueue.clear();
      if (addedAny) syncDiscFallbackFontSize(container);
    };
    const queueMesMount = mesEl => {
      if (!mesEl || mesEl.nodeType !== 1) return;
      pendingMesQueue.add(mesEl);
      if (!state.chatObserverRaf) {
        state.chatObserverRaf = hostRaf(flushPendingMes);
      }
    };
    const MO = hostWin.MutationObserver ?? MutationObserver;
    state.chatObserver = new MO(records => {
      for (const rec of records) {
        if (!rec.addedNodes || !rec.addedNodes.length) continue;
        const tgt = rec.target && rec.target.nodeType === 1 ? rec.target : null;
        if (tgt) {
          if (tgt.classList?.contains('mes_text') || tgt.classList?.contains('mes_reasoning') || tgt.classList?.contains(CLS.mesBtn)) continue;
          if (tgt.closest?.('.mes_text, .mes_reasoning')) continue;
          // 若突变发生在某个已挂载黑胶按钮的楼层内部（如外部流式计时器/Token 跳秒/状态栏局部刷新），O(1) 直接跳过，零子树扫描
          const hostMes = tgt.classList?.contains('mes') && tgt.hasAttribute('mesid') ? tgt : tgt.closest?.('div.mes[mesid]');
          if (hostMes) {
            if (!hostMes.querySelector(`.${CLS.mesBtn}`)) queueMesMount(hostMes);
            continue;
          }
        }
        for (const node of rec.addedNodes) {
          if (!node || node.nodeType !== 1) continue;
          if (node.classList?.contains('mes') && node.hasAttribute('mesid')) {
            queueMesMount(node);
            continue;
          }
          if (node.childElementCount > 0) {
            node.querySelectorAll?.('div.mes[mesid]').forEach(m => queueMesMount(m));
          }
        }
      }
    });
    state.chatObserver.observe(container, { childList: true, subtree: true });
  }

  // =========================================================================
  // 删除、全局清理标签/人物、安全去重、全量 JSON 导入导出
  // =========================================================================
  async function removeClip(uid, { skipReload = false } = {}) {
    if (!uid || state.removingClipUids.has(uid)) return;
    state.removingClipUids.add(uid);
    try {
      const clip = state.clips.find(c => c.uid === uid) || state.allClipsCache.find(c => c.uid === uid) || await getClipByUidDB(uid);
      if (!clip) return;
      const prevSnap = cloneClipPlainSnapshot(clip);
      const tomb = { ...clip };
      tomb.deletedAt = Date.now();
      tomb.updatedAt = tomb.deletedAt;
      tomb.hasImages = false;
      tomb.hasCustomImage = false;
      tomb.coverThumbnail = null;
      BODY_FIELDS.forEach(k => { if (propOwned(tomb, k)) delete tomb[k]; });
      delete tomb.customImages;
      delete tomb.__hydrated;

      const memRemoved = !skipReload ? removeClipFromMemoryState(uid, { renderOpenPanel: true, fallbackClip: clip }) : null;
      try {
        await putClipDB(tomb);
        Object.keys(clip).forEach(k => { if (!propOwned(tomb, k)) delete clip[k]; });
        Object.assign(clip, tomb);
        await deleteBodyByUidDB(tomb.uid).catch(err => logger.warn?.('[JianZouJi] delete body failed:', err));
      } catch (dbErr) {
        restoreClipFromSnapshot(clip, prevSnap);
        if (!skipReload) {
          if (memRemoved?.removedAll || memRemoved?.removedCur) upsertClipInMemoryState(clip, { renderOpenPanel: true });
          else if (memRemoved?.hadMesMarker && memRemoved.prevMesId !== null) {
            state.currentChatClipIds.add(memRemoved.prevMesId);
            syncDiscButtons();
          }
        }
        notifier?.error?.('移除失败，已自动恢复原片段');
        throw dbErr;
      }
    } finally {
      state.removingClipUids.delete(uid);
    }
  }

  async function purgeTagGlobally(tagName) {
    const clean = String(tagName || '').trim();
    if (!clean || state.purgingMetaBusy) return false;
    state.purgingMetaBusy = true;
    try {
    const all = (await getAllClipsDB({ includeBody: false })).filter(c => c && !c.deletedAt);
    const affected = all.filter(c => normalizeTagArray(c.tags).includes(clean));
    if (affected.length > 0) {
      const ok = await showConfirmDialog({
        title: `永久移除标签 #${clean}`,
        message: `该标签正被 ${affected.length} 条片段使用，确认后将从预设及这些片段中一并移除。`,
        confirmText: '永久移除',
        danger: true,
      });
      if (!ok) return false;
      const now = Date.now();
      affected.forEach(c => { c.tags = normalizeTagArray(c.tags).filter(x => x !== clean); c.updatedAt = now; });
      await batchPutClipsDB(affected);
    }
    removeGeneralTagName(clean);
    state.clipSelectedTags.delete(clean);
    state.colSelectedTags.delete(clean);
    await reloadClips({ preserveScroll: true });
    notifier?.info?.(`已移除标签 #${clean}`);
    return true;
    } finally {
      state.purgingMetaBusy = false;
    }
  }

  async function purgeCastGlobally(cardKey, castName) {
    const clean = String(castName || '').trim();
    if (!cardKey || !clean || state.purgingMetaBusy) return false;
    state.purgingMetaBusy = true;
    try {
    const all = (await getAllClipsDB({ includeBody: false })).filter(c => c && !c.deletedAt);
    const lkPurge = buildLiveCharacterLookup();
    const affected = all.filter(c => resolveLiveClipCharInfo(c, lkPurge).cardKey === cardKey && normalizeTagArray(c.castTags).includes(clean));
    if (affected.length > 0) {
      const ok = await showConfirmDialog({
        title: `永久移除人物「${clean}」`,
        message: `该人物正被本卡 ${affected.length} 条片段使用，确认后将一并移除。`,
        confirmText: '永久移除',
        danger: true,
      });
      if (!ok) return false;
      const now = Date.now();
      affected.forEach(c => { c.castTags = normalizeTagArray(c.castTags).filter(x => x !== clean); c.updatedAt = now; });
      await batchPutClipsDB(affected);
    }
    removeCardCastName(cardKey, clean);
    state.clipSelectedCasts.delete(clean);
    state.colSelectedCasts.delete(clean);
    await reloadClips({ preserveScroll: true });
    notifier?.info?.(`已移除人物「${clean}」`);
    return true;
    } finally {
      state.purgingMetaBusy = false;
    }
  }

  function buildDedupKey(clip) {
    const clean = extractCleanPlainText(clip?.previewText || '');
    if (clean.length >= 24) return `fp:${clean.slice(0, 72)}|${clean.slice(-48)}|${clean.length}`;
    if (clean) return `fps:${clean}|${clip?.messageId ?? ''}`;
    if (clip?.sourceFp) return `sfp:${clip.sourceFp}|${clip?.messageId ?? ''}`;
    return `loc:${clip?.chatId || ''}::${clip?.messageId ?? ''}|${clip?.uid || ''}`;
  }

  function isGenericDefaultClipTitle(title, messageId) {
    const t = String(title || '').trim();
    if (!t) return true;
    return t === `片段 #${messageId}` || /^片段\s*#\d+$/.test(t);
  }

  async function dedupBranchClips(list) {
    if (!Array.isArray(list) || list.length < 2) return 0;
    const sorted = list.slice().sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    const buckets = new Map();
    for (const c of sorted) {
      if (!c || c.deletedAt) continue;
      const k = buildDedupKey(c);
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(c);
    }

    const dups = [];
    for (const items of buckets.values()) {
      if (items.length < 2) continue;
      const keeper = items[0];
      const others = items.slice(1);
      const anyNeedsBody = items.some(x => Boolean(x.hasCustomImage || x.hasImages || x.customImage || (Array.isArray(x.images) && x.images.length)));
      if (anyNeedsBody) {
        for (const x of items) {
          try { await hydrateClipBody(x); } catch (err) { logger.warn?.('[JianZouJi] dedup hydrate warning:', err); }
        }
      }

      let enriched = false;
      const mergedCasts = normalizeTagArray([...normalizeTagArray(keeper.castTags), ...others.flatMap(o => normalizeTagArray(o.castTags))]);
      if (mergedCasts.length !== normalizeTagArray(keeper.castTags).length) {
        keeper.castTags = mergedCasts;
        enriched = true;
      }

      const mergedTags = normalizeTagArray([...normalizeTagArray(keeper.tags), ...others.flatMap(o => normalizeTagArray(o.tags))]);
      if (mergedTags.length !== normalizeTagArray(keeper.tags).length) {
        keeper.tags = mergedTags;
        enriched = true;
      }

      for (const d of others) {
        if (isGenericDefaultClipTitle(keeper.title, keeper.messageId) && !isGenericDefaultClipTitle(d.title, d.messageId)) {
          keeper.title = String(d.title).trim();
          enriched = true;
        }
        const kNote = String(keeper.note || '').trim();
        const dNote = String(d.note || '').trim();
        if (dNote && !kNote) {
          keeper.note = dNote;
          enriched = true;
        } else if (dNote && kNote && !kNote.includes(dNote) && !dNote.includes(kNote)) {
          keeper.note = `${kNote}\n${dNote}`;
          enriched = true;
        }
        const kPhoto = getClipCustomPhoto(keeper);
        const dPhoto = getClipCustomPhoto(d);
        if (!kPhoto && dPhoto) {
          keeper.customImage = dPhoto;
          keeper.photoLayout = resolvePhotoLayout(true, d.photoLayout);
          keeper.photoPosY = clampPosY(d.photoPosY, 25);
          keeper.photoOpacity = clampPhotoOpacity(d.photoOpacity, 88);
          keeper.hasCustomImage = true;
          keeper.hasImages = true;
          keeper.coverThumbnail = dPhoto;
          enriched = true;
        }
        if ((!Array.isArray(keeper.images) || !keeper.images.length) && Array.isArray(d.images) && d.images.length) {
          keeper.images = d.images;
          keeper.hasImages = true;
          if (!keeper.coverThumbnail) {
            keeper.coverThumbnail = d.images[0]?.thumbnail || d.images[0]?.originalSrc || null;
          }
          enriched = true;
        }
        dups.push(d);
      }

      if (enriched) {
        keeper.updatedAt = Math.max(Date.now(), Number(keeper.updatedAt || 0));
        await putClipDB(keeper);
      }
    }

    for (const d of dups) await removeClip(d.uid, { skipReload: true });
    return dups.length;
  }

  async function exportBackupInteractive() {
    try {
      const all = await getAllClipsDB({ includeBody: true });
      const active = all.filter(c => c && !c.deletedAt);
      const payload = {
        format: 'jianzouji-backup',
        version: VERSION,
        exportedAt: Date.now(),
        uiPrefs,
        customBannerData: bannerCacheDataUrl || '',
        cardCastMap,
        generalTags,
        branchAliasMap,
        maskTermsMap,
        excludeRules,
        clips: active,
      };
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `jianzouji-backup-${stamp}.json`;
      const jsonText = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = doc.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      doc.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      const kb = Math.round((blob.size / 1024) * 10) / 10;

      if (isMobileTouchDevice()) {
        let shareFile = null;
        let canShareFile = false;
        try {
          if (typeof File === 'function' && typeof navigator?.canShare === 'function' && typeof navigator?.share === 'function') {
            shareFile = new File([blob], filename, { type: 'application/json' });
            canShareFile = Boolean(navigator.canShare({ files: [shareFile] }));
          }
        } catch { canShareFile = false; }

        if (canShareFile && shareFile) {
          const wantShare = await showConfirmDialog({
            title: `备份已生成（${active.length} 条 · ${kb} KB）`,
            message: '已触发浏览器下载。若当前客户端未响应下载，可点「系统分享」直接存至手机文件或发送备份：',
            confirmText: '系统分享',
            cancelText: '完成',
          });
          if (wantShare) {
            try {
              await navigator.share({ files: [shareFile], title: filename });
            } catch (sErr) {
              if (sErr?.name !== 'AbortError') notifier?.info?.('分享未完成，可在浏览器下载列表查看');
            }
          }
          return;
        }
        const wantCopy = await showConfirmDialog({
          title: `备份已生成（${active.length} 条 · ${kb} KB）`,
          message: '已触发浏览器下载。若当前内置浏览器不支持下载文件，可复制完整备份文本自行保存为 .json：',
          confirmText: '复制备份文本',
          cancelText: '完成',
        });
        if (wantCopy) {
          const copied = await copyTextWithFallback(jsonText);
          if (copied) notifier?.success?.('已复制完整备份 JSON 文本');
          else notifier?.warning?.('复制受限，请尝试在桌面浏览器导出');
        }
        return;
      }
      notifier?.success?.(`已导出全部备份（共 ${active.length} 条，${kb} KB）`);
    } catch (err) {
      logger.error('[JianZouJi] export failed:', err);
      notifier?.error?.('导出失败，请查看控制台');
    }
  }

  function selectBackupJsonFile() {
    return new Promise(resolve => {
      doc.getElementById(ID.importFile)?.remove();
      const inp = doc.createElement('input');
      inp.id = ID.importFile;
      inp.type = 'file';
      const ua = String(hostWin.navigator?.userAgent || navigator?.userAgent || '');
      inp.accept = /Android/i.test(ua) ? '*/*' : '.json,application/json,text/plain,application/octet-stream';
      inp.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';
      let done = false;
      const fin = f => {
        if (done) return;
        done = true;
        setTimeout(() => { try { inp.remove(); } catch { /* ignore */ } }, 300);
        resolve(isBootActive() ? f : null);
      };
      inp.addEventListener('change', () => fin(inp.files?.[0] ?? null), { once: true });
      inp.addEventListener('cancel', () => fin(null), { once: true });
      doc.body.appendChild(inp);
      inp.click();
    });
  }

  async function importBackupInteractive() {
    try {
      const file = await selectBackupJsonFile();
      if (!file) return;
      if (file.size > 120 * 1024 * 1024) {
        notifier?.warning?.('所选文件过大，请确认选择的是 JSON 备份文件');
        return;
      }
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      const rawList = Array.isArray(parsed)
        ? parsed
        : (Array.isArray(parsed?.clips) ? parsed.clips : null);
      if (!Array.isArray(rawList)) throw new Error('Invalid backup format');

      if (parsed?.uiPrefs && typeof parsed.uiPrefs === 'object') {
        uiPrefs = sanitizePrefs({ ...uiPrefs, ...parsed.uiPrefs });
        savePrefs();
      }
      if (typeof parsed?.customBannerData === 'string' && parsed.customBannerData.startsWith('data:image/')) {
        bannerCacheDataUrl = parsed.customBannerData;
        await saveMetaDB('custom_banner_data', bannerCacheDataUrl).catch(err => logger.warn?.('[JianZouJi] restore banner failed:', err));
      } else if (propOwned(parsed || {}, 'customBannerData') && !parsed.customBannerData && !uiPrefs.bannerUrl) {
        bannerCacheDataUrl = '';
        await deleteMetaDB('custom_banner_data').catch(err => logger.warn?.('[JianZouJi] clear banner failed:', err));
      }
      if (parsed?.cardCastMap && typeof parsed.cardCastMap === 'object') {
        Object.entries(parsed.cardCastMap).forEach(([k, arr]) => { if (Array.isArray(arr)) addCardCastNames(k, arr); });
      }
      if (Array.isArray(parsed?.generalTags)) addGeneralTagNames(parsed.generalTags);
      if (parsed?.branchAliasMap && typeof parsed.branchAliasMap === 'object') {
        Object.entries(parsed.branchAliasMap).forEach(([k, v]) => {
          if (typeof v === 'string' && v.trim() && !branchAliasMap[k]) branchAliasMap[k] = v.trim().slice(0, 40);
        });
        saveBranches();
      }
      if (parsed?.maskTermsMap && typeof parsed.maskTermsMap === 'object') {
        Object.entries(parsed.maskTermsMap).forEach(([k, arr]) => {
          if (typeof k === 'string' && Array.isArray(arr) && !propOwned(maskTermsMap, k)) {
            maskTermsMap[k] = Array.from(new Set(arr.map(x => String(x || '').trim()).filter(Boolean))).slice(0, 20);
          }
        });
        saveMasks();
      }
      if (parsed?.excludeRules && typeof parsed.excludeRules === 'object') {
        excludeRules = sanitizeExcludeRules({
          ...excludeRules,
          ...parsed.excludeRules,
          tags: Array.from(new Set([...(excludeRules.tags || []), ...(Array.isArray(parsed.excludeRules.tags) ? parsed.excludeRules.tags : [])])),
          keywords: Array.from(new Set([...(excludeRules.keywords || []), ...(Array.isArray(parsed.excludeRules.keywords) ? parsed.excludeRules.keywords : [])])),
        });
        saveExcludes();
      }

      const overwrite = await showConfirmDialog({
        title: '导入冲突处理',
        message: `检测到 ${rawList.length} 条记录。\n遇到同条片段时，是否用导入数据覆盖本地？`,
        confirmText: '覆盖本地',
        cancelText: '保留较新（推荐）',
      });

      const allExisting = await getAllClipsDB({ includeBody: false });
      const existingMap = new Map();
      allExisting.forEach(c => { if (c?.uid) existingMap.set(c.uid, c); });

      let imported = 0;
      let skipped = 0;
      const toWrite = [];
      for (const raw of rawList) {
        if (!raw || typeof raw !== 'object' || raw.deletedAt != null) continue;
        const uid = String(raw.uid || createInterludeId());
        const now = Date.now();
        const photo = getClipCustomPhoto(raw);
        const item = {
          ...raw,
          uid,
          note: String(raw.note ?? ''),
          customImage: photo,
          photoLayout: resolvePhotoLayout(Boolean(photo), raw.photoLayout),
          photoPosY: clampPosY(raw.photoPosY, 25),
          photoOpacity: clampPhotoOpacity(raw.photoOpacity, 88),
          tags: normalizeTagArray(raw.tags),
          castTags: normalizeTagArray(raw.castTags),
          createdAt: coerceTs(raw.createdAt, now),
          updatedAt: coerceTs(raw.updatedAt, coerceTs(raw.createdAt, now)),
          deletedAt: null,
        };
        delete item.customImages;
        const existing = existingMap.get(uid);
        if (existing && !overwrite) {
          const it = coerceTs(item.updatedAt, coerceTs(item.createdAt, 0));
          if (existing.deletedAt != null) {
            const delTs = coerceTs(existing.deletedAt, coerceTs(existing.updatedAt, 0));
            if (delTs >= it) { skipped++; continue; }
          } else {
            const lt = coerceTs(existing.updatedAt, coerceTs(existing.createdAt, 0));
            if (lt > it) { skipped++; continue; }
          }
        }
        existingMap.set(uid, item);
        toWrite.push(item);
        imported++;
      }
      if (toWrite.length) await batchPutClipsDB(toWrite);

      ui?.skinBox?.querySelectorAll('[data-skin]').forEach(b => {
        b.setAttribute('data-active', b.getAttribute('data-skin') === uiPrefs.skin ? 'true' : 'false');
      });
      applySkinTokens();
      await reloadClips();
      notifier?.success?.(`导入完成：写入 ${imported} 条，跳过 ${skipped} 条`);
    } catch (err) {
      logger.error('[JianZouJi] import failed:', err);
      notifier?.error?.('导入失败：请选择有效的 JSON 备份文件');
    }
  }

  // =========================================================================
  // 长图预览保存弹窗（移动端 / TT酒馆 / 安卓 WebView 兜底长按保存 + 系统分享）
  // =========================================================================
  function revokeImgPreviewObjUrl() {
    if (state.imgPreviewObjUrl) {
      try { URL.revokeObjectURL(state.imgPreviewObjUrl); } catch { /* ignore */ }
      state.imgPreviewObjUrl = '';
    }
  }

  function closeImgPreviewModal() {
    unbindViewportSync('imgPreview');
    doc.getElementById(ID.imgPreview)?.remove();
    syncBackdropBlurPause();
    revokeImgPreviewObjUrl();
  }

  function triggerBlobDownload(blob, filename) {
    if (!blob) return;
    const blobUrl = URL.createObjectURL(blob);
    const a = doc.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(blobUrl); } catch { /* ignore */ } }, 15000);
  }

  function openImgPreviewModal(blob, filename) {
    closeImgPreviewModal();
    if (!blob) return;
    const objUrl = URL.createObjectURL(blob);
    state.imgPreviewObjUrl = objUrl;
    const wrap = doc.createElement('div');
    wrap.id = ID.imgPreview;
    const canShare = Boolean(typeof navigator?.share === 'function' && typeof navigator?.canShare === 'function');
    wrap.innerHTML = `
      <div class="jzj-dlg" role="dialog" aria-modal="true">
        <div class="jzj-dlg-head">
          <span class="jzj-dlg-title">长图已生成 · 长按图片保存</span>
          <button type="button" class="jzj-dlg-close" data-ip-close>${SVG.close}</button>
        </div>
        <div class="jzj-imgprev-stage">
          <img src="${encodeHtml(objUrl)}" alt="间奏集长图" />
        </div>
        <div class="jzj-dlg-foot">
          <span class="jzj-hint">长按上方图片可存至相册</span>
          <div class="jzj-dlg-foot-r">
            ${canShare ? `<button type="button" class="jzj-btn" data-ip-share>系统分享</button>` : ''}
            <button type="button" class="jzj-btn jzj-btn--pri" data-ip-dl>${SVG.download}<span>下载文件</span></button>
          </div>
        </div>
      </div>
    `;
    primeModalSkinBeforeMount(wrap);
    doc.body.appendChild(wrap);
    syncBackdropBlurPause();
    bindViewportSync(wrap, 'imgPreview');

    wrap.addEventListener('click', async e => {
      e.stopPropagation();
      if (e.target === wrap || e.target.closest('[data-ip-close]')) { closeImgPreviewModal(); return; }
      if (e.target.closest('[data-ip-dl]')) {
        triggerBlobDownload(blob, filename);
        notifier?.info?.('已尝试触发下载，若相册未见请直接长按图片保存');
        return;
      }
      if (e.target.closest('[data-ip-share]')) {
        try {
          const file = new File([blob], filename, { type: blob.type || 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: '间奏集长图' });
            return;
          }
        } catch (err) {
          if (err?.name === 'AbortError') return;
        }
        notifier?.info?.('当前浏览器不支持直接分享图片，请长按上方图片保存');
      }
    });
  }

  // =========================================================================
  // 沉浸阅读弹窗（单图「融底/画幅」+ 自定义字体菜单 + 左右轻滑翻页 + 长图导出）
  // =========================================================================
  function clearReaderImgTimers() {
    state.readerImgTimers.forEach(t => clearTimeout(t));
    state.readerImgTimers.clear();
  }

  function ensureReaderShell(modal) {
    if (!modal) return null;
    let card = modal.querySelector('[data-rd-card]');
    let bannerLayer = card?.querySelector('.jzj-banner-layer');
    let headEl = card?.querySelector('[data-rd-head-slot]');
    let drawersEl = card?.querySelector('[data-rd-drawers-slot]');
    let bodyEl = card?.querySelector('[data-rd-body]');
    let footEl = card?.querySelector('[data-rd-foot-slot]');
    if (!card || !bannerLayer || !headEl || !drawersEl || !bodyEl || !footEl) {
      modal.innerHTML = `
        <div class="jzj-rd-card" role="dialog" aria-modal="true" data-rd-card>
          <div class="jzj-banner-layer" data-suppressed="0"></div>
          <div class="jzj-rd-head" data-rd-head-slot></div>
          <div class="jzj-rd-drawers" data-rd-drawers-slot></div>
          <div class="jzj-rd-body" data-rd-body></div>
          <div class="jzj-rd-foot" data-rd-foot-slot></div>
        </div>
      `;
      card = modal.querySelector('[data-rd-card]');
      bannerLayer = card.querySelector('.jzj-banner-layer');
      headEl = card.querySelector('[data-rd-head-slot]');
      drawersEl = card.querySelector('[data-rd-drawers-slot]');
      bodyEl = card.querySelector('[data-rd-body]');
      footEl = card.querySelector('[data-rd-foot-slot]');
    }
    return { card, bannerLayer, headEl, drawersEl, bodyEl, footEl };
  }

  function closeReaderModal() {
    state.readerOpenSeq++;
    clearReaderImgTimers();
    if (state.maskDebounceTimer) {
      clearTimeout(state.maskDebounceTimer);
      state.maskDebounceTimer = 0;
    }
    if (state.prefetchAdjTimer) {
      clearTimeout(state.prefetchAdjTimer);
      state.prefetchAdjTimer = 0;
    }
    if (state.siPrefetchTimer) {
      clearTimeout(state.siPrefetchTimer);
      state.siPrefetchTimer = 0;
    }
    unbindViewportSync('reader');
    const el = doc.getElementById(ID.reader);
    if (el) {
      el.classList.remove('is-open');
      el.onclick = null;
      const bEl = el.querySelector('[data-rd-body]');
      if (bEl) {
        readerSwipeMap.delete(bEl);
        bEl.innerHTML = '';
      }
      const drEl = el.querySelector('[data-rd-drawers-slot]');
      if (drEl) drEl.innerHTML = '';
    }
    state.readerOpen = false;
    state.readingEditMode = false;
    state.readingEditDirty = false;
    syncBackdropBlurPause();
  }

  function isInsideHorizScrollable(target, stopEl) {
    const el = target && target.nodeType === 1 ? target : target?.parentElement;
    if (!el || typeof el.closest !== 'function') return false;
    if (!el.closest('pre, table, code, iframe, .jzj-chip-box, .jzj-f-scroll, [style*="overflow"]')) return false;
    let cur = el;
    while (cur && cur !== stopEl && cur !== doc.body) {
      if (cur.scrollWidth > cur.clientWidth + 4) {
        const ox = hostWin.getComputedStyle(cur)?.overflowX;
        if (ox === 'auto' || ox === 'scroll' || ox === 'overlay') return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function bindReaderHorizontalSwipe(bodyEl, onPrev, onNext) {
    if (!bodyEl) return;
    readerSwipeMap.set(bodyEl, {
      onPrev: typeof onPrev === 'function' ? onPrev : null,
      onNext: typeof onNext === 'function' ? onNext : null,
    });
    if (bodyEl.dataset.jzjSwipeBound === '1') return;
    bodyEl.dataset.jzjSwipeBound = '1';
    let sx = 0;
    let sy = 0;
    let st = 0;
    let validSwipe = false;
    bodyEl.addEventListener('touchstart', ev => {
      const h = readerSwipeMap.get(bodyEl);
      if ((!h?.onPrev && !h?.onNext) || ev.touches.length !== 1) { validSwipe = false; return; }
      const t = ev.target;
      if (t?.closest?.('input, textarea, button, [contenteditable="true"]') || isInsideHorizScrollable(t, bodyEl)) {
        validSwipe = false;
        return;
      }
      sx = ev.touches[0].clientX;
      sy = ev.touches[0].clientY;
      st = Date.now();
      validSwipe = true;
    }, { passive: true });
    bodyEl.addEventListener('touchend', ev => {
      if (!validSwipe || ev.changedTouches.length !== 1) return;
      validSwipe = false;
      const h = readerSwipeMap.get(bodyEl);
      if (!h?.onPrev && !h?.onNext) return;
      if (Date.now() - st > 650) return;
      const dx = ev.changedTouches[0].clientX - sx;
      const dy = ev.changedTouches[0].clientY - sy;
      if (Math.abs(dx) < 54 || Math.abs(dx) < Math.abs(dy) * 1.65) return;
      const sel = (hostWin.getSelection?.() || doc.getSelection?.())?.toString();
      if (sel && sel.trim()) return;
      if (dx < 0 && h.onNext) h.onNext();
      else if (dx > 0 && h.onPrev) h.onPrev();
    }, { passive: true });
  }

  async function ensureClipHydratedForSave(clip, label) {
    try {
      await hydrateClipBody(clip);
      return true;
    } catch (err) {
      logger.warn?.(`[JianZouJi] hydrateClipBody(${label}) failed:`, err);
      notifier?.warning?.('读取片段正文失败，为防止数据覆盖已取消本次保存');
      return false;
    }
  }

  function restoreMaskedNodes(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('.jzj-mask-node').forEach(el => {
      el.replaceWith(doc.createTextNode(el.getAttribute('data-orig') ?? ''));
    });
    rootEl.normalize();
  }

  function applyMaskInPlace(rootEl, terms, mode) {
    if (!rootEl) return;
    restoreMaskedNodes(rootEl);
    if (!mode || mode === 'none' || !Array.isArray(terms) || !terms.length) return;
    const clean = Array.from(new Set(terms.map(t => String(t || '').trim()).filter(Boolean)))
      .sort((a, b) => b.length - a.length);
    if (!clean.length) return;
    const regex = new RegExp(clean.map(escapeRegexPattern).join('|'), 'g');
    const walker = doc.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p || p.closest('.jzj-exp-brand, .jzj-exp-footer, .jzj-vinyl-prog, .jzj-rd-meta, .jzj-note-q, .jzj-mask-node, style, script')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) {
      regex.lastIndex = 0;
      if (regex.test(n.nodeValue)) nodes.push(n);
    }
    for (const textNode of nodes) {
      const val = textNode.nodeValue || '';
      regex.lastIndex = 0;
      let lastIdx = 0;
      let m;
      const frag = doc.createDocumentFragment();
      while ((m = regex.exec(val)) !== null) {
        if (m.index > lastIdx) frag.appendChild(doc.createTextNode(val.slice(lastIdx, m.index)));
        const matched = m[0];
        const wrap = doc.createElement('span');
        wrap.className = 'jzj-mask-node';
        wrap.setAttribute('data-orig', matched);
        if (mode === 'block') {
          wrap.classList.add('jzj-mask-block');
          const cnt = Math.max(1, Array.from(matched).length);
          for (let i = 0; i < cnt; i++) {
            const sq = doc.createElement('span');
            sq.className = 'jzj-mask-sq';
            wrap.appendChild(sq);
          }
        } else {
          wrap.textContent = '{{user}}';
        }
        frag.appendChild(wrap);
        lastIdx = m.index + matched.length;
      }
      if (lastIdx < val.length) frag.appendChild(doc.createTextNode(val.slice(lastIdx)));
      textNode.replaceWith(frag);
    }
  }

  function resolveExportPalette(key = uiPrefs.exportTheme) {
    const panelSkin = resolveSkinPalette(uiPrefs.skin);
    if (key === 'rosemilk') {
      return {
        outerBg: '#f2ebef',
        cardBg: '#fdfbfc',
        heroSoft: 'rgba(253, 251, 252, 0.28)',
        heroMid: 'rgba(253, 251, 252, 0.74)',
        border: '#eadde4',
        text: '#2d2328',
        muted: '#7e6873',
        accent: '#be869f',
        quote: computeHarmonizedQuoteHex([190, 134, 159], [45, 35, 40], [253, 251, 252], false),
        barAccent: '#be869f',
        barInk: '#ffffff',
        accentSoft: 'rgba(190, 134, 159, 0.16)',
        accentSoft2: 'rgba(190, 134, 159, 0.34)',
        maskBg: 'rgba(45, 35, 40, 0.78)',
        shadow: 'rgba(60, 40, 50, 0.08)',
      };
    }
    if (key === 'white') {
      return {
        outerBg: '#f2f3f5',
        cardBg: '#ffffff',
        heroSoft: 'rgba(255, 255, 255, 0.28)',
        heroMid: 'rgba(255, 255, 255, 0.74)',
        border: '#e7e9ec',
        text: '#222428',
        muted: '#6c7078',
        accent: '#4e525a',
        quote: computeHarmonizedQuoteHex([88, 108, 134], [34, 36, 40], [255, 255, 255], false),
        barAccent: panelSkin.isDark ? '#c8ccd6' : '#585d66',
        barInk: panelSkin.isDark ? '#18191e' : '#ffffff',
        accentSoft: 'rgba(78, 82, 90, 0.10)',
        accentSoft2: 'rgba(78, 82, 90, 0.24)',
        maskBg: 'rgba(34, 36, 40, 0.78)',
        shadow: 'rgba(20, 22, 26, 0.06)',
      };
    }
    if (key === 'paper') {
      return {
        outerBg: '#efe9dc',
        cardBg: '#fcf9f1',
        heroSoft: 'rgba(252, 249, 241, 0.28)',
        heroMid: 'rgba(252, 249, 241, 0.74)',
        border: '#e2d8c3',
        text: '#382f24',
        muted: '#7a6c57',
        accent: '#947750',
        quote: computeHarmonizedQuoteHex([154, 108, 66], [56, 47, 36], [252, 249, 241], false),
        barAccent: '#947750',
        barInk: '#ffffff',
        accentSoft: 'rgba(148, 119, 80, 0.13)',
        accentSoft2: 'rgba(148, 119, 80, 0.30)',
        maskBg: 'rgba(56, 47, 36, 0.76)',
        shadow: 'rgba(54, 40, 20, 0.09)',
      };
    }
    if (key === 'dark') {
      return {
        outerBg: '#131418',
        cardBg: '#1c1d23',
        heroSoft: 'rgba(28, 29, 35, 0.32)',
        heroMid: 'rgba(28, 29, 35, 0.78)',
        border: '#31343f',
        text: '#eceef2',
        muted: '#959aa6',
        accent: '#aeb3bf',
        quote: computeHarmonizedQuoteHex([162, 176, 200], [236, 238, 242], [28, 29, 35], true),
        barAccent: panelSkin.isDark ? '#aeb3bf' : '#3a3d47',
        barInk: panelSkin.isDark ? '#18191e' : '#ffffff',
        accentSoft: 'rgba(174, 179, 191, 0.16)',
        accentSoft2: 'rgba(174, 179, 191, 0.30)',
        maskBg: 'rgba(220, 224, 232, 0.72)',
        shadow: 'rgba(0, 0, 0, 0.38)',
      };
    }
    const autoCardRgb = panelSkin.isDark && Array.isArray(panelSkin.bgRgb)
      ? [Math.min(255, panelSkin.bgRgb[0] + 7), Math.min(255, panelSkin.bgRgb[1] + 7), Math.min(255, panelSkin.bgRgb[2] + 8)]
      : (panelSkin.isDark ? [34, 36, 46] : [255, 255, 255]);
    return {
      outerBg: panelSkin.solidBg,
      cardBg: rgbToHex(autoCardRgb),
      heroSoft: `rgba(${autoCardRgb[0]}, ${autoCardRgb[1]}, ${autoCardRgb[2]}, ${panelSkin.isDark ? 0.32 : 0.28})`,
      heroMid: `rgba(${autoCardRgb[0]}, ${autoCardRgb[1]}, ${autoCardRgb[2]}, ${panelSkin.isDark ? 0.78 : 0.74})`,
      border: panelSkin.divider,
      text: panelSkin.text,
      muted: panelSkin.muted,
      accent: panelSkin.accent,
      quote: panelSkin.quote || panelSkin.accent,
      barAccent: panelSkin.accent,
      barInk: panelSkin.accentInk,
      accentSoft: panelSkin.accentSoft,
      accentSoft2: panelSkin.accentSoft2,
      maskBg: panelSkin.isDark ? 'rgba(220, 226, 240, 0.72)' : 'rgba(42, 46, 56, 0.76)',
      shadow: panelSkin.shadow,
    };
  }

  function applyExportCssVars(el, ep) {
    Object.entries({
      '--exp-outer-bg': ep.outerBg,
      '--exp-card-bg': ep.cardBg,
      '--exp-hero-soft': ep.heroSoft,
      '--exp-hero-mid': ep.heroMid,
      '--exp-border': ep.border,
      '--exp-text': ep.text,
      '--exp-muted': ep.muted,
      '--exp-accent': ep.accent,
      '--exp-quote': ep.quote || ep.accent,
      '--exp-bar-accent': ep.barAccent,
      '--exp-bar-ink': ep.barInk,
      '--exp-accent-soft': ep.accentSoft,
      '--exp-accent-soft2': ep.accentSoft2,
      '--exp-mask-bg': ep.maskBg,
      '--exp-shadow': ep.shadow,
    }).forEach(([k, v]) => el.style.setProperty(k, v));
  }

  function buildEditorialHeaderTagsHtml(castsInput, tagsInput) {
    const casts = Array.isArray(castsInput) ? castsInput.filter(Boolean) : [];
    const tags = Array.isArray(tagsInput) ? tagsInput.filter(Boolean) : [];
    const total = casts.length + tags.length;
    if (!total) return '';
    if (total <= 4) {
      const castSpans = casts.map((c, idx) => {
        const hasDot = idx < casts.length - 1 || tags.length > 0;
        return `<span class="jzj-hdr-cast${hasDot ? ' has-dot' : ''}"><span class="jzj-hdr-txt">${encodeHtml(c)}</span></span>`;
      });
      const tagSpans = tags.map(t => `<span class="jzj-hdr-tag">#${encodeHtml(t)}</span>`);
      return `<div class="jzj-hdr-tags-row jzj-hdr-tags-row--inline">${castSpans.join('')}${tagSpans.join('')}</div>`;
    }
    const rows = [];
    if (casts.length) {
      rows.push(`<div class="jzj-hdr-tags-row jzj-hdr-tags-row--cast">${casts.map((c, idx) => `<span class="jzj-hdr-cast${idx < casts.length - 1 ? ' has-dot' : ''}"><span class="jzj-hdr-txt">${encodeHtml(c)}</span></span>`).join('')}</div>`);
    }
    if (tags.length) {
      rows.push(`<div class="jzj-hdr-tags-row jzj-hdr-tags-row--hash">${tags.map(t => `<span class="jzj-hdr-tag">#${encodeHtml(t)}</span>`).join('')}</div>`);
    }
    return rows.join('');
  }

  function toggleReaderFontMenu(menuEl, forceOpen) {
    if (!menuEl) return;
    const next = typeof forceOpen === 'boolean' ? forceOpen : !menuEl.classList.contains('is-open');
    if (next) {
      doc.querySelectorAll(`#${ID.reader} .jzj-font-menu.is-open`).forEach(m => {
        if (m !== menuEl) m.classList.remove('is-open');
      });
      menuEl.classList.add('is-open');
      const activeOpt = menuEl.querySelector('.jzj-font-opt.is-on');
      if (activeOpt) {
        const targetTop = activeOpt.offsetTop - Math.max(0, Math.round((menuEl.clientHeight - activeOpt.offsetHeight) / 2));
        menuEl.scrollTop = Math.max(0, targetTop);
      }
    } else {
      menuEl.classList.remove('is-open');
    }
  }

  function applyReadingTypographyToDom(bodyEl, paperEl) {
    if (!bodyEl || !paperEl) return;
    const isExp = bodyEl.classList.contains('is-export-preview');
    bodyEl.classList.toggle('is-rd-align-left', !isExp && Boolean(uiPrefs.readingAlignLeft));
    const seq = (fontSwapSeqMap.get(paperEl) || 0) + 1;
    fontSwapSeqMap.set(paperEl, seq);
    if (isExp) {
      paperEl.classList.remove('jzj-has-rd-font');
      paperEl.style.removeProperty('--rd-font');
      return;
    }
    const chosen = getAvailableExportFonts().find(f => f.key === uiPrefs.readingFont);
    if (chosen?.stack) {
      const sample = paperEl.textContent || '';
      if (isExportFontReadySync(chosen, sample)) {
        paperEl.classList.add('jzj-has-rd-font');
        if (paperEl.style.getPropertyValue('--rd-font') !== chosen.stack) {
          paperEl.style.setProperty('--rd-font', chosen.stack);
        }
      } else {
        void ensureExportFontLoaded(chosen, sample).then(() => {
          if (fontSwapSeqMap.get(paperEl) !== seq || !paperEl.isConnected || bodyEl.classList.contains('is-export-preview')) return;
          paperEl.classList.add('jzj-has-rd-font');
          paperEl.style.setProperty('--rd-font', chosen.stack);
        });
      }
    } else {
      paperEl.classList.remove('jzj-has-rd-font');
      paperEl.style.removeProperty('--rd-font');
    }
  }

  function buildEpigraphNoteHtml(noteText, forExportStage = false) {
    const clean = String(noteText ?? '').trim();
    if (!clean) return '';
    if (forExportStage) {
      return `<div class="jzj-exp-note"><span class="jzj-note-q jzj-note-q--l">${SVG.quoteL}</span><span class="jzj-exp-note-txt">${encodeHtml(clean)}</span><span class="jzj-note-q jzj-note-q--r">${SVG.quoteR}</span></div>`;
    }
    return `<div class="jzj-rd-note" data-rd-note-wrap><span class="jzj-note-q jzj-note-q--l">${SVG.quoteL}</span><span class="jzj-rd-note-txt">${encodeHtml(clean)}</span><span class="jzj-note-q jzj-note-q--r">${SVG.quoteR}</span></div>`;
  }

  function buildClipPhotoSectionsHtml(clip) {
    const photo = getClipCustomPhoto(clip);
    const layout = resolvePhotoLayout(Boolean(photo), clip?.photoLayout);
    const posY = clampPosY(clip?.photoPosY, 25);
    const opacityPct = clampPhotoOpacity(clip?.photoOpacity, 88);
    if (!photo) return { heroHtml: '', frameHtml: '', photo: '', layout, posY, opacityPct };
    if (layout === 'header') {
      const opCss = (opacityPct / 100).toFixed(2);
      return {
        photo,
        layout,
        posY,
        opacityPct,
        heroHtml: `
          <div class="jzj-clip-hero" data-clip-hero>
            <img src="${encodeHtml(photo)}" decoding="sync" alt="" data-clip-hero-img style="opacity:${opCss};" />
            <div class="jzj-clip-hero-fade"></div>
          </div>
        `,
        frameHtml: '',
      };
    }
    return {
      photo,
      layout,
      posY,
      opacityPct,
      heroHtml: '',
      frameHtml: `<div class="jzj-photo-wide"><img src="${encodeHtml(photo)}" decoding="sync" alt="" data-clip-wide-img style="object-position:center ${posY}%;" /></div>`,
    };
  }

  function buildVinylProgressHtml(clip) {
    const mId = Math.max(0, Number(clip?.messageId) || 0);
    let totalFloors = 0;
    try {
      if (clip?.chatId && clip.chatId === readActiveChatId()) {
        const last = readFastLastMessageId();
        if (Number.isInteger(last) && last >= mId) totalFloors = last + 1;
      }
    } catch { /* fallback */ }
    if (!totalFloors) {
      totalFloors = Math.max(mId + 15, Math.ceil((mId + 1) / 40) * 40);
    }
    const ratio = Math.max(0.08, Math.min(0.94, (mId + 1) / Math.max(1, totalFloors)));
    const totalSec = 205 + (((mId + 7) * 19) % 72);
    const curSec = Math.max(6, Math.min(totalSec - 5, Math.round(totalSec * ratio)));
    const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    const pct = (ratio * 100).toFixed(1);
    return `
      <div class="jzj-vinyl-prog" data-rd-prog-wrap style="${uiPrefs.exportShowProgress ? '' : 'display:none;'}">
        <span>${fmt(curSec)}</span>
        <div class="jzj-vinyl-track">
          <div class="jzj-vinyl-fill" style="width:${pct}%;"></div>
          <div class="jzj-vinyl-dot" style="left:${pct}%;"></div>
        </div>
        <span>${fmt(totalSec)}</span>
      </div>
    `;
  }

  function isIosWebKitDevice() {
    const nav = hostWin.navigator || navigator;
    const ua = String(nav?.userAgent || '');
    return /iPad|iPhone|iPod/i.test(ua) || (nav?.platform === 'MacIntel' && Number(nav?.maxTouchPoints) > 1);
  }

  function computeSafeExportScale(stageW, stageH) {
    const w = Math.max(280, Number(stageW) || 360);
    const h = Math.max(120, Number(stageH) || 600);
    const ios = isIosWebKitDevice();
    // iOS Safari 单张画布硬件上限 16384px / 16.77MP；安卓与桌面 Chromium 支持 32767px / 64MP+，常规 2000~4000 字长文可全程满跑 3x 视网膜清晰度
    const maxDim = ios ? 16000 : 30720;
    const maxArea = ios ? 16200000 : 48000000;
    const byDim = maxDim / Math.max(w, h);
    const byArea = Math.sqrt(maxArea / (w * h));
    const raw = Math.min(3, byDim, byArea);
    return Math.max(1, Math.min(3, Math.floor(raw * 100) / 100));
  }

  // =========================================================================
  // 零外部依赖原生 Canvas 2D 长图直绘引擎（直连 hostWin.document.fonts，兼容内置网络字体与一切字体管理器）
  // =========================================================================
  const GENERIC_CSS_FONTS = new Set([
    'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy',
    'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace',
    'ui-rounded', 'math', 'emoji', 'fangsong', '-apple-system', 'blinkmacsystemfont',
  ]);

  function isTransparentCssColor(col) {
    const s = String(col || '').trim().toLowerCase();
    if (!s || s === 'transparent' || s === 'none') return true;
    if (s === 'rgba(0, 0, 0, 0)' || s === 'rgba(0,0,0,0)') return true;
    return /^rgba?\([^)]*,\s*0(?:\.0+)?\s*\)$/.test(s);
  }

  function splitCssTopLevelCommas(input) {
    const str = String(input || '');
    const out = [];
    let depth = 0;
    let quote = '';
    let start = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (quote) {
        if (ch === quote && str[i - 1] !== '\\') quote = '';
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; continue; }
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        const part = str.slice(start, i).trim();
        if (part) out.push(part);
        start = i + 1;
      }
    }
    const tail = str.slice(start).trim();
    if (tail) out.push(tail);
    return out;
  }

  function buildSafeCanvasFontSpec(cs, overrideFamilyStack = '') {
    const rawSt = String(cs.fontStyle || 'normal').trim().split(/\s+/)[0].toLowerCase();
    const style = (rawSt === 'italic' || rawSt === 'oblique') ? rawSt : 'normal';
    const rawWt = String(cs.fontWeight || '400').trim().toLowerCase();
    const weight = (/^(?:\d{3}|normal|bold|bolder|lighter)$/.test(rawWt)) ? rawWt : '400';
    const size = (cs.fontSize && /^\d+(?:\.\d+)?px$/i.test(cs.fontSize.trim())) ? cs.fontSize.trim() : `${parseFloat(cs.fontSize) || 15}px`;
    const rawFams = splitCssTopLevelCommas(overrideFamilyStack || cs.fontFamily || 'sans-serif');
    const safeFams = rawFams.map(f => {
      const clean = f.trim().replace(/^["']|["']$/g, '').trim();
      if (!clean) return '';
      if (GENERIC_CSS_FONTS.has(clean.toLowerCase())) return clean;
      return `"${clean.replace(/"/g, '')}"`;
    }).filter(Boolean);
    return `${style} ${weight} ${size} ${safeFams.length ? safeFams.join(', ') : 'sans-serif'}`;
  }

  function parseCssCornerRadii(cs, w, h) {
    if (w <= 0 || h <= 0) return [0, 0, 0, 0];
    const readR = val => {
      const s = String(val || '').trim().split(/\s+/)[0] || '0';
      const n = parseFloat(s);
      if (!Number.isFinite(n) || n <= 0) return 0;
      return s.endsWith('%') ? (Math.min(w, h) * n) / 100 : n;
    };
    const tl = readR(cs.borderTopLeftRadius);
    const tr = readR(cs.borderTopRightRadius);
    const br = readR(cs.borderBottomRightRadius);
    const bl = readR(cs.borderBottomLeftRadius);
    const f = Math.min(
      1,
      w / Math.max(1e-3, tl + tr),
      w / Math.max(1e-3, bl + br),
      h / Math.max(1e-3, tl + bl),
      h / Math.max(1e-3, tr + br),
    );
    return [tl * f, tr * f, br * f, bl * f];
  }

  function traceRoundedRect(ctx, x, y, w, h, radii) {
    const [tl, tr, br, bl] = radii || [0, 0, 0, 0];
    ctx.beginPath();
    if (tl <= 0.05 && tr <= 0.05 && br <= 0.05 && bl <= 0.05) {
      ctx.rect(x, y, w, h);
      return;
    }
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    if (tr > 0) ctx.arcTo(x + w, y, x + w, y + tr, tr);
    ctx.lineTo(x + w, y + h - br);
    if (br > 0) ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
    ctx.lineTo(x + bl, y + h);
    if (bl > 0) ctx.arcTo(x, y + h, x, y + h - bl, bl);
    ctx.lineTo(x, y + tl);
    if (tl > 0) ctx.arcTo(x, y, x + tl, y, tl);
    ctx.closePath();
  }

  function parseCssShadowSpecs(shadowStr) {
    const raw = String(shadowStr || '').trim();
    if (!raw || raw === 'none') return [];
    const items = splitCssTopLevelCommas(raw);
    const parsed = [];
    for (const item of items) {
      let rest = item.trim();
      let inset = false;
      if (/\binset\b/i.test(rest)) {
        inset = true;
        rest = rest.replace(/\binset\b/gi, ' ').trim();
      }
      let color = 'rgba(0, 0, 0, 0.2)';
      const fnCol = rest.match(/(?:rgba?|hsla?|color-mix|oklch|oklab|lab|lch)\([^)]*(?:\([^)]*\)[^)]*)*\)/i);
      if (fnCol) {
        color = fnCol[0];
        rest = (rest.slice(0, fnCol.index) + ' ' + rest.slice(fnCol.index + fnCol[0].length)).trim();
      } else {
        const hexCol = rest.match(/#[0-9a-fA-F]{3,8}\b/);
        if (hexCol) {
          color = hexCol[0];
          rest = (rest.slice(0, hexCol.index) + ' ' + rest.slice(hexCol.index + hexCol[0].length)).trim();
        }
      }
      const nums = (rest.match(/-?\d+(?:\.\d+)?(?:px)?/gi) || []).map(v => parseFloat(v) || 0);
      if (nums.length >= 2) {
        parsed.push({
          inset,
          ox: nums[0] || 0,
          oy: nums[1] || 0,
          blur: Math.max(0, nums[2] || 0),
          spread: nums[3] || 0,
          color,
        });
      }
    }
    return parsed;
  }

  function materializeStagePseudos(stage) {
    const els = Array.from(stage.querySelectorAll('*'));
    let count = 0;
    for (const el of els) {
      const tag = el.tagName?.toLowerCase();
      if (tag === 'svg' || tag === 'img' || tag === 'style' || tag === 'script' || el.closest('svg')) continue;
      if (el.classList?.contains('jzj-mask-sq') || el.classList?.contains('jzj-mask-block')) continue;
      for (const which of ['::before', '::after']) {
        let pcs;
        try { pcs = hostWin.getComputedStyle(el, which); } catch { pcs = null; }
        if (!pcs) continue;
        const rawC = String(pcs.content || '').trim();
        if (!rawC || rawC === 'none' || rawC === 'normal' || pcs.display === 'none' || pcs.visibility === 'hidden') continue;
        let textVal = '';
        if ((rawC.startsWith('"') && rawC.endsWith('"')) || (rawC.startsWith("'") && rawC.endsWith("'"))) {
          textVal = rawC.slice(1, -1);
        }
        const pw = parseFloat(pcs.width) || 0;
        const ph = parseFloat(pcs.height) || 0;
        const hasBg = !isTransparentCssColor(pcs.backgroundColor);
        const hasBd = (parseFloat(pcs.borderTopWidth) || 0) > 0 || (parseFloat(pcs.borderLeftWidth) || 0) > 0;
        if (!textVal && !(pw > 0 && ph > 0) && !hasBg && !hasBd) continue;

        const sp = doc.createElement('span');
        sp.setAttribute('data-jzj-pseudo', '1');
        if (textVal) sp.textContent = textVal;
        const props = [
          'display', 'position', 'top', 'right', 'bottom', 'left',
          'width', 'height', 'margin', 'padding', 'borderRadius',
          'backgroundColor', 'borderTop', 'borderRight', 'borderBottom', 'borderLeft',
          'opacity', 'color', 'fontStyle', 'fontWeight', 'fontSize', 'fontFamily',
          'letterSpacing', 'lineHeight', 'verticalAlign', 'boxShadow',
        ];
        for (const p of props) {
          const val = pcs[p];
          if (val) sp.style[p] = val;
        }
        if (which === '::before') el.insertBefore(sp, el.firstChild);
        else el.appendChild(sp);
        count++;
      }
    }
    if (count > 0) {
      stage.classList.add('is-pseudo-materialized');
    }
  }

  async function loadSafeCanvasImage(imgEl) {
    const src = String(imgEl?.currentSrc || imgEl?.getAttribute('src') || imgEl?.src || '').trim();
    if (!src) return null;
    if ((src.startsWith('data:') || src.startsWith('blob:')) && imgEl.complete && imgEl.naturalWidth > 0) {
      return { drawable: imgEl, nw: imgEl.naturalWidth, nh: imgEl.naturalHeight, cleanup: null };
    }
    try {
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 3600) : 0;
      const resp = await fetch(src, { mode: 'cors', credentials: 'omit', signal: ctrl?.signal });
      if (timer) clearTimeout(timer);
      if (resp.ok) {
        const blob = await resp.blob();
        if (typeof createImageBitmap === 'function') {
          const bmp = await createImageBitmap(blob);
          return { drawable: bmp, nw: bmp.width, nh: bmp.height, cleanup: () => { try { bmp.close(); } catch { /* ignore */ } } };
        }
        const objUrl = URL.createObjectURL(blob);
        const im = new Image();
        await new Promise((res, rej) => {
          im.onload = res;
          im.onerror = rej;
          im.src = objUrl;
        });
        return { drawable: im, nw: im.naturalWidth || im.width, nh: im.naturalHeight || im.height, cleanup: () => { try { URL.revokeObjectURL(objUrl); } catch { /* ignore */ } } };
      }
    } catch { /* fallback below */ }

    try {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      await new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error('img timeout')), 2800);
        im.onload = () => { clearTimeout(t); res(); };
        im.onerror = err => { clearTimeout(t); rej(err); };
        im.src = src;
      });
      return { drawable: im, nw: im.naturalWidth || im.width, nh: im.naturalHeight || im.height, cleanup: null };
    } catch {
      return null;
    }
  }

  async function rasterizeSvgElementForCanvas(svgEl, cs, w, h, sc) {
    if (!svgEl || w <= 0 || h <= 0) return null;
    try {
      const clone = svgEl.cloneNode(true);
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(Math.max(1, Math.round(w * sc))));
      clone.setAttribute('height', String(Math.max(1, Math.round(h * sc))));
      const col = cs.color || '#333333';
      clone.style.color = col;
      let xml = clone.outerHTML.replace(/currentColor/gi, col);
      const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
      const im = new Image();
      await new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error('svg timeout')), 1500);
        im.onload = () => { clearTimeout(t); res(); };
        im.onerror = e => { clearTimeout(t); rej(e); };
        im.src = url;
      });
      return im;
    } catch {
      return null;
    }
  }

  function drawImageWithObjectFit(ctx, loadedImg, rect, cs) {
    const { drawable, nw, nh } = loadedImg;
    if (!drawable || nw <= 0 || nh <= 0 || rect.w <= 0 || rect.h <= 0) return;
    const fit = String(cs.objectFit || 'fill').trim().toLowerCase();
    const posTokens = String(cs.objectPosition || '50% 50%').trim().split(/\s+/);
    const parsePos = (tok, fallback) => {
      if (!tok) return fallback;
      if (tok.endsWith('%')) {
        const p = parseFloat(tok);
        return Number.isFinite(p) ? Math.max(0, Math.min(1, p / 100)) : fallback;
      }
      if (tok === 'left' || tok === 'top') return 0;
      if (tok === 'right' || tok === 'bottom') return 1;
      if (tok === 'center') return 0.5;
      return fallback;
    };
    const px = parsePos(posTokens[0], 0.5);
    const py = parsePos(posTokens[1] ?? posTokens[0], 0.5);

    const radii = parseCssCornerRadii(cs, rect.w, rect.h);
    const hasRadius = radii.some(r => r > 0.2);
    ctx.save();
    if (hasRadius) {
      traceRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, radii);
      ctx.clip();
    }
    if (fit === 'cover') {
      const scale = Math.max(rect.w / nw, rect.h / nh);
      const sw = Math.min(nw, rect.w / scale);
      const sh = Math.min(nh, rect.h / scale);
      const sx = Math.max(0, (nw - sw) * px);
      const sy = Math.max(0, (nh - sh) * py);
      ctx.drawImage(drawable, sx, sy, sw, sh, rect.x, rect.y, rect.w, rect.h);
    } else if (fit === 'contain') {
      const scale = Math.min(rect.w / nw, rect.h / nh);
      const dw = nw * scale;
      const dh = nh * scale;
      const dx = rect.x + (rect.w - dw) * px;
      const dy = rect.y + (rect.h - dh) * py;
      ctx.drawImage(drawable, 0, 0, nw, nh, dx, dy, dw, dh);
    } else {
      ctx.drawImage(drawable, 0, 0, nw, nh, rect.x, rect.y, rect.w, rect.h);
    }
    ctx.restore();
  }

  let sharedGraphemeSegmenter = null;
  function getGraphemeSegments(str) {
    if (!sharedGraphemeSegmenter && typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      try { sharedGraphemeSegmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' }); } catch { /* ignore */ }
    }
    const out = [];
    if (sharedGraphemeSegmenter) {
      for (const part of sharedGraphemeSegmenter.segment(str)) {
        out.push({ text: part.segment, start: part.index, end: part.index + part.segment.length });
      }
      return out;
    }
    let idx = 0;
    for (const ch of str) {
      out.push({ text: ch, start: idx, end: idx + ch.length });
      idx += ch.length;
    }
    return out;
  }

  function tokenizeTextForCanvas(str, allowAsciiRuns) {
    const tokens = [];
    const len = str.length;
    let i = 0;
    while (i < len) {
      const ch = str[i];
      if (/\s/.test(ch)) {
        let j = i + 1;
        while (j < len && /\s/.test(str[j])) j++;
        tokens.push({ text: str.slice(i, j), start: i, end: j, isSpace: true, isAsciiWord: false });
        i = j;
        continue;
      }
      if (allowAsciiRuns && /[A-Za-z0-9_./:#+-]/.test(ch)) {
        let j = i + 1;
        while (j < len && /[A-Za-z0-9_./:#+-]/.test(str[j])) j++;
        if (j - i >= 2) {
          tokens.push({ text: str.slice(i, j), start: i, end: j, isSpace: false, isAsciiWord: true });
          i = j;
          continue;
        }
      }
      // Collect contiguous non-space non-ascii-word chunk and split accurately into graphemes
      let j = i + 1;
      while (j < len && !/\s/.test(str[j]) && !(allowAsciiRuns && /[A-Za-z0-9_./:#+-]/.test(str[j]))) j++;
      const sub = str.slice(i, j);
      for (const g of getGraphemeSegments(sub)) {
        tokens.push({ text: g.text, start: i + g.start, end: i + g.end, isSpace: false, isAsciiWord: false });
      }
      i = j;
    }
    return tokens;
  }

  function resolveCanvasFontMetrics(ctx, cs, metricCache, overrideFamilyStack = '') {
    const fontStr = buildSafeCanvasFontSpec(cs, overrideFamilyStack);
    if (metricCache.has(fontStr)) return metricCache.get(fontStr);
    ctx.font = fontStr;
    const fontSizePx = parseFloat(cs.fontSize) || 15;
    const m = ctx.measureText('国Ag');
    let asc = fontSizePx * 0.80;
    let desc = fontSizePx * 0.20;
    if (
      Number.isFinite(m.fontBoundingBoxAscent)
      && Number.isFinite(m.fontBoundingBoxDescent)
      && (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) > 0
    ) {
      asc = m.fontBoundingBoxAscent;
      desc = m.fontBoundingBoxDescent;
    } else if (Number.isFinite(m.actualBoundingBoxAscent) && m.actualBoundingBoxAscent > 0) {
      asc = m.actualBoundingBoxAscent * 1.05;
      desc = Math.max(fontSizePx * 0.21, m.actualBoundingBoxDescent || 0);
    }
    const info = { fontStr, fontSizePx, asc, desc, total: asc + desc };
    metricCache.set(fontStr, info);
    return info;
  }

  function drawElementBoxDecorations(ctx, el, cs, stageRect, sc, effOpacity, castOff = 900) {
    const bgCol = cs.backgroundColor;
    const hasBg = !isTransparentCssColor(bgCol);
    const shadows = parseCssShadowSpecs(cs.boxShadow).filter(s => !s.inset);
    const bt = (cs.borderTopStyle !== 'none' && !isTransparentCssColor(cs.borderTopColor)) ? (parseFloat(cs.borderTopWidth) || 0) : 0;
    const br = (cs.borderRightStyle !== 'none' && !isTransparentCssColor(cs.borderRightColor)) ? (parseFloat(cs.borderRightWidth) || 0) : 0;
    const bb = (cs.borderBottomStyle !== 'none' && !isTransparentCssColor(cs.borderBottomColor)) ? (parseFloat(cs.borderBottomWidth) || 0) : 0;
    const bl = (cs.borderLeftStyle !== 'none' && !isTransparentCssColor(cs.borderLeftColor)) ? (parseFloat(cs.borderLeftWidth) || 0) : 0;
    if (!hasBg && !shadows.length && bt <= 0 && br <= 0 && bb <= 0 && bl <= 0) return;

    const isInline = cs.display === 'inline';
    const rawRects = isInline ? Array.from(el.getClientRects()) : [el.getBoundingClientRect()];
    for (const rr of rawRects) {
      const x = rr.left - stageRect.left;
      const y = rr.top - stageRect.top;
      const w = rr.width;
      const h = rr.height;
      if (w <= 0.1 && h <= 0.1) continue;
      const radii = parseCssCornerRadii(cs, w, h);

      ctx.save();
      ctx.globalAlpha = effOpacity;

      if (shadows.length) {
        for (let si = shadows.length - 1; si >= 0; si--) {
          const sh = shadows[si];
          const sx = x + sh.ox - sh.spread;
          const sy = y + sh.oy - sh.spread;
          const sw = Math.max(0, w + sh.spread * 2);
          const shH = Math.max(0, h + sh.spread * 2);
          const sRadii = radii.map(r => Math.max(0, r + sh.spread));
          ctx.save();
          if (sh.blur > 0) {
            const safeCast = Math.max(640, castOff + sh.blur + Math.abs(sh.ox) + Math.abs(sh.spread));
            ctx.beginPath();
            ctx.rect(x - sh.blur - Math.abs(sh.ox) - Math.abs(sh.spread) - 64, y - sh.blur - Math.abs(sh.oy) - Math.abs(sh.spread) - 64, w + (sh.blur + Math.abs(sh.ox) + Math.abs(sh.spread) + 64) * 2, h + (sh.blur + Math.abs(sh.oy) + Math.abs(sh.spread) + 64) * 2);
            const [rtl, rtr, rbr, rbl] = radii;
            if (rtl <= 0.05 && rtr <= 0.05 && rbr <= 0.05 && rbl <= 0.05) {
              ctx.rect(x, y, w, h);
            } else {
              ctx.moveTo(x + rtl, y);
              ctx.lineTo(x + w - rtr, y);
              if (rtr > 0) ctx.arcTo(x + w, y, x + w, y + rtr, rtr);
              ctx.lineTo(x + w, y + h - rbr);
              if (rbr > 0) ctx.arcTo(x + w, y + h, x + w - rbr, y + h, rbr);
              ctx.lineTo(x + rbl, y + h);
              if (rbl > 0) ctx.arcTo(x, y + h, x, y + h - rbl, rbl);
              ctx.lineTo(x, y + rtl);
              if (rtl > 0) ctx.arcTo(x, y, x + rtl, y, rtl);
              ctx.closePath();
            }
            try { ctx.clip('evenodd'); } catch { /* ignore */ }
            ctx.shadowColor = sh.color;
            ctx.shadowOffsetX = (sh.ox + safeCast) * sc;
            ctx.shadowOffsetY = sh.oy * sc;
            ctx.shadowBlur = sh.blur * sc;
            traceRoundedRect(ctx, x - sh.spread - safeCast, y - sh.spread, sw, shH, sRadii);
            ctx.fillStyle = '#000000';
            ctx.fill();
          } else {
            traceRoundedRect(ctx, sx, sy, sw, shH, sRadii);
            ctx.fillStyle = sh.color;
            ctx.fill();
          }
          ctx.restore();
        }
      }

      if (hasBg) {
        traceRoundedRect(ctx, x, y, w, h, radii);
        ctx.fillStyle = bgCol;
        ctx.fill();
      }

      const uniformBorder = bt > 0 && bt === br && bt === bb && bt === bl
        && cs.borderTopColor === cs.borderRightColor
        && cs.borderTopColor === cs.borderBottomColor
        && cs.borderTopColor === cs.borderLeftColor;
      if (uniformBorder) {
        const inset = bt * 0.5;
        const bRadii = radii.map(r => Math.max(0, r - inset));
        traceRoundedRect(ctx, x + inset, y + inset, Math.max(0, w - bt), Math.max(0, h - bt), bRadii);
        ctx.strokeStyle = cs.borderTopColor;
        ctx.lineWidth = bt;
        ctx.stroke();
      } else {
        if (bt > 0) { ctx.fillStyle = cs.borderTopColor; ctx.fillRect(x, y, w, bt); }
        if (bb > 0) { ctx.fillStyle = cs.borderBottomColor; ctx.fillRect(x, y + h - bb, w, bb); }
        if (bl > 0) { ctx.fillStyle = cs.borderLeftColor; ctx.fillRect(x, y, bl, h); }
        if (br > 0) { ctx.fillStyle = cs.borderRightColor; ctx.fillRect(x + w - br, y, br, h); }
      }
      ctx.restore();
    }
  }

  async function renderExportStageToCanvasBlob(stage, { backgroundColor, ep, scale, forcedFontStack = '' }) {
    const stageRect = stage.getBoundingClientRect();
    const stageW = Math.max(280, Math.ceil(stageRect.width || stage.offsetWidth || 360));
    const stageH = Math.max(120, Math.ceil(stageRect.height || stage.offsetHeight || 600));
    const sc = Math.max(1, Number(scale) || 2);

    const cvs = doc.createElement('canvas');
    cvs.style.cssText = 'position:fixed!important;left:-99999px!important;top:0!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important;';
    doc.body.appendChild(cvs);

    try {
      cvs.width = Math.round(stageW * sc);
      cvs.height = Math.round(stageH * sc);
      const ctx = cvs.getContext('2d');
      if (!ctx) throw new Error('2D context unavailable');

      ctx.scale(sc, sc);
      ctx.imageSmoothingEnabled = true;
      try { ctx.imageSmoothingQuality = 'high'; } catch { /* ignore */ }

      // 1. 外框/整卡底色
      ctx.fillStyle = backgroundColor || ep.cardBg || '#ffffff';
      ctx.fillRect(0, 0, stageW, stageH);

      const paperEl = stage.querySelector('.jzj-exp-paper');
      if (!paperEl) throw new Error('Export paper missing');
      const pBox = paperEl.getBoundingClientRect();
      const pRect = { x: pBox.left - stageRect.left, y: pBox.top - stageRect.top, w: pBox.width, h: pBox.height };
      const pCs = hostWin.getComputedStyle(paperEl);
      const pRadii = parseCssCornerRadii(pCs, pRect.w, pRect.h);

      const baseCastOff = stageW + 256;
      // 2. 纸张卡片外阴影与圆角底板 + 裁切区
      drawElementBoxDecorations(ctx, paperEl, pCs, stageRect, sc, 1, baseCastOff);
      ctx.save();
      traceRoundedRect(ctx, pRect.x, pRect.y, pRect.w, pRect.h, pRadii);
      ctx.clip();

      // 3. 顶部融底单图与丝滑渐变过渡层 (.jzj-clip-hero)
      const heroWrap = paperEl.querySelector('[data-clip-hero]');
      const heroImgEl = heroWrap?.querySelector('[data-clip-hero-img]');
      if (heroWrap && heroImgEl) {
        const hw = heroWrap.getBoundingClientRect();
        const hRect = { x: hw.left - stageRect.left, y: hw.top - stageRect.top, w: hw.width, h: hw.height };
        if (hRect.w > 0 && hRect.h > 0) {
          const loadedHero = await loadSafeCanvasImage(heroImgEl);
          ctx.save();
          ctx.beginPath();
          ctx.rect(hRect.x, hRect.y, hRect.w, hRect.h);
          ctx.clip();
          if (loadedHero) {
            try {
              const hi = heroImgEl.getBoundingClientRect();
              const imgCs = hostWin.getComputedStyle(heroImgEl);
              ctx.globalAlpha = Math.max(0, Math.min(1, parseFloat(imgCs.opacity || '0.88')));
              ctx.drawImage(
                loadedHero.drawable,
                hi.left - stageRect.left,
                hi.top - stageRect.top,
                hi.width,
                hi.height,
              );
            } finally {
              loadedHero.cleanup?.();
            }
          }
          ctx.globalAlpha = 1;
          const grad = ctx.createLinearGradient(0, hRect.y, 0, hRect.y + hRect.h);
          grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
          grad.addColorStop(0.34, ep.heroSoft || 'rgba(255,255,255,0.2)');
          grad.addColorStop(0.68, ep.heroMid || 'rgba(255,255,255,0.7)');
          grad.addColorStop(1, ep.cardBg || '#ffffff');
          ctx.fillStyle = grad;
          ctx.fillRect(hRect.x, hRect.y, hRect.w, hRect.h);
          ctx.restore();
        }
      }

      // 4. 递归按真实排版坐标绘制所有正文、标点、台词色、打码块、插图、SVG 引号与进度条
      const metricCache = new Map();
      const styleCache = new Map();
      const sharedRange = doc.createRange();
      let drawnGraphemes = 0;

      const getCs = el => {
        let s = styleCache.get(el);
        if (!s) {
          s = hostWin.getComputedStyle(el);
          styleCache.set(el, s);
        }
        return s;
      };

      const paintTextNode = async (textNode, parentEl, effOpacity) => {
        const rawText = textNode.nodeValue || '';
        if (!rawText || !rawText.trim()) return;
        const cs = getCs(parentEl);
        if (cs.visibility === 'hidden' || isTransparentCssColor(cs.color)) return;

        const keepSpecialFont = Boolean(parentEl.closest?.('.jzj-vinyl-prog, code, pre, .katex, [class*="fa-"], [class*="icon"]'));
        const fm = resolveCanvasFontMetrics(ctx, cs, metricCache, keepSpecialFont ? '' : forcedFontStack);
        ctx.font = fm.fontStr;
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        ctx.globalAlpha = effOpacity;
        ctx.fillStyle = cs.color;

        const lsVal = cs.letterSpacing;
        const allowAsciiRuns = !lsVal || lsVal === 'normal' || Math.abs(parseFloat(lsVal) || 0) < 0.05;
        const txMode = cs.textTransform;
        const applyTx = s => {
          if (txMode === 'uppercase') return s.toUpperCase();
          if (txMode === 'lowercase') return s.toLowerCase();
          return s;
        };

        const tokens = tokenizeTextForCanvas(rawText, allowAsciiRuns);
        for (const tok of tokens) {
          if (tok.isSpace) continue;
          sharedRange.setStart(textNode, tok.start);
          sharedRange.setEnd(textNode, tok.end);

          if (tok.isAsciiWord) {
            const rects = sharedRange.getClientRects();
            const r0 = rects[0];
            const dispWord = applyTx(tok.text);
            if (rects.length === 1 && r0 && r0.width > 0 && r0.height > 0) {
              const mw = ctx.measureText(dispWord).width;
              if (Math.abs(r0.width - mw) <= 1.8) {
                const by = (r0.top - stageRect.top) + (r0.height - fm.total) * 0.5 + fm.asc;
                ctx.fillText(dispWord, r0.left - stageRect.left, by);
                drawnGraphemes += tok.text.length;
                continue;
              }
            }
            for (let k = tok.start; k < tok.end; k++) {
              sharedRange.setStart(textNode, k);
              sharedRange.setEnd(textNode, k + 1);
              const cr = sharedRange.getBoundingClientRect();
              if (cr.width > 0 && cr.height > 0) {
                const by = (cr.top - stageRect.top) + (cr.height - fm.total) * 0.5 + fm.asc;
                ctx.fillText(applyTx(rawText[k]), cr.left - stageRect.left, by);
              }
            }
            drawnGraphemes += tok.text.length;
            continue;
          }

          const r = sharedRange.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            const by = (r.top - stageRect.top) + (r.height - fm.total) * 0.5 + fm.asc;
            ctx.fillText(applyTx(tok.text), r.left - stageRect.left, by);
          }
          drawnGraphemes++;
          if (drawnGraphemes % 2600 === 0) {
            await new Promise(res => setTimeout(res, 0));
            ctx.font = fm.fontStr;
            ctx.textBaseline = 'alphabetic';
            ctx.fillStyle = cs.color;
            ctx.textAlign = 'left';
            ctx.globalAlpha = effOpacity;
          }
        }

        const decoLine = String(cs.textDecorationLine || cs.textDecoration || '');
        const hasUnder = decoLine.includes('underline');
        const hasStrike = decoLine.includes('line-through');
        if (hasUnder || hasStrike) {
          sharedRange.selectNodeContents(textNode);
          const lineRects = sharedRange.getClientRects();
          const lw = Math.max(1, fm.fontSizePx * 0.065);
          ctx.save();
          ctx.fillStyle = (!isTransparentCssColor(cs.textDecorationColor) && cs.textDecorationColor) || textCol;
          for (const lr of Array.from(lineRects)) {
            if (lr.width <= 0.5) continue;
            const lx = lr.left - stageRect.left;
            if (hasUnder) {
              ctx.fillRect(lx, lr.bottom - stageRect.top - lw, lr.width, lw);
            }
            if (hasStrike) {
              ctx.fillRect(lx, lr.top - stageRect.top + lr.height * 0.52, lr.width, lw);
            }
          }
          ctx.restore();
        }
      };

      const paintSubtree = async (el, parentOpacity) => {
        if (!el || el === heroWrap) return;
        const tag = el.tagName?.toLowerCase();
        if (tag === 'style' || tag === 'script' || tag === 'noscript' || tag === 'template') return;
        if (el.classList?.contains('katex-mathml')) return;

        const cs = getCs(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        const localOp = parseFloat(cs.opacity ?? '1');
        const effOp = parentOpacity * (Number.isFinite(localOp) ? localOp : 1);
        if (effOp <= 0.004) return;

        const eb = el.getBoundingClientRect();
        const eRect = { x: eb.left - stageRect.left, y: eb.top - stageRect.top, w: eb.width, h: eb.height };
        const ovX = cs.overflowX;
        const ovY = cs.overflowY;
        const clipsChildren = ovX === 'hidden' || ovY === 'hidden' || ovX === 'clip' || ovY === 'clip';
        if (clipsChildren && (eRect.w <= 1.2 || eRect.h <= 1.2)) return;

        if (el !== paperEl) {
          drawElementBoxDecorations(ctx, el, cs, stageRect, sc, effOp, baseCastOff);
        }

        if (tag === 'img') {
          if (eRect.w > 0.5 && eRect.h > 0.5) {
            const loaded = await loadSafeCanvasImage(el);
            if (loaded) {
              try {
                ctx.save();
                ctx.globalAlpha = effOp;
                drawImageWithObjectFit(ctx, loaded, eRect, cs);
                ctx.restore();
              } finally {
                loaded.cleanup?.();
              }
            }
          }
          return;
        }

        if (tag === 'svg') {
          if (eRect.w > 0.5 && eRect.h > 0.5) {
            const svgImg = await rasterizeSvgElementForCanvas(el, cs, eRect.w, eRect.h, sc);
            if (svgImg) {
              ctx.save();
              ctx.globalAlpha = effOp;
              ctx.drawImage(svgImg, eRect.x, eRect.y, eRect.w, eRect.h);
              ctx.restore();
            }
          }
          return;
        }

        let pushedClip = false;
        if (el !== paperEl && clipsChildren && eRect.w > 0 && eRect.h > 0) {
          ctx.save();
          traceRoundedRect(ctx, eRect.x, eRect.y, eRect.w, eRect.h, parseCssCornerRadii(cs, eRect.w, eRect.h));
          ctx.clip();
          pushedClip = true;
        }

        const childNodes = Array.from(el.childNodes);
        for (const child of childNodes) {
          if (child.nodeType === 3) {
            await paintTextNode(child, el, effOp);
          } else if (child.nodeType === 1) {
            await paintSubtree(child, effOp);
          }
        }

        if (pushedClip) ctx.restore();
      };

      await paintSubtree(paperEl, 1);
      ctx.restore();

      const MAX_EXPORT_BYTES = 5 * 1024 * 1024;
      const totalDevicePx = cvs.width * cvs.height;
      const hasRasterPhoto = Boolean(heroWrap || paperEl.querySelector('img'));
      // 含配图或超长视网膜画布（>340万像素）直接一步使用硬件加速 JPEG 0.95 直出，省去移动端数秒 zlib PNG 编码与二次转码耗时
      if (hasRasterPhoto || totalDevicePx > 3_400_000) {
        for (const q of [0.95, 0.90, 0.84, 0.76]) {
          const jpgBlob = await new Promise(res => cvs.toBlob(res, 'image/jpeg', q));
          if (jpgBlob && (jpgBlob.size <= MAX_EXPORT_BYTES || q <= 0.76)) return jpgBlob;
        }
      }
      const pngBlob = await new Promise(res => cvs.toBlob(res, 'image/png'));
      if (pngBlob && pngBlob.size <= MAX_EXPORT_BYTES) return pngBlob;
      for (const q of [0.94, 0.88, 0.80, 0.72]) {
        const fallbackJpg = await new Promise(res => cvs.toBlob(res, 'image/jpeg', q));
        if (fallbackJpg && (fallbackJpg.size <= MAX_EXPORT_BYTES || q <= 0.72)) return fallbackJpg;
      }
      return pngBlob;
    } finally {
      cvs.width = 0;
      cvs.height = 0;
      cvs.remove();
    }
  }

  async function exportClipPng(maskTerms = [], btnEl = null) {
    if (state.exportingPng) return;
    const modal = doc.getElementById(ID.reader);
    const body = modal?.querySelector('.jzj-rd-body');
    const clip = state.currentReadingClip;
    if (!modal || !body || !clip) return;

    state.exportingPng = true;
    const prevHtml = btnEl ? btnEl.innerHTML : '';
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.innerHTML = '<span>生成中…</span>';
    }

    let stage = null;
    try {
      notifier?.info?.('正在生成长图…');
      // 先让浏览器把按钮「生成中…」状态立刻绘制上屏，零假死感
      await new Promise(r => setTimeout(r, 0));

      const ep = resolveExportPalette(uiPrefs.exportTheme);
      const availFonts = getAvailableExportFonts();
      const chosenFont = availFonts.find(f => f.key === uiPrefs.exportFont);
      const fallbackReadFont = (!chosenFont?.stack && uiPrefs.readingFont && uiPrefs.readingFont !== 'inherit')
        ? availFonts.find(f => f.key === uiPrefs.readingFont)
        : null;
      const activeFont = chosenFont?.stack ? chosenFont : fallbackReadFont;

      const msgEl = body.querySelector('.jzj-rd-msg');
      const liveChatPara = doc.querySelector('#chat .mes_text p') || doc.querySelector('#chat .mes_text');
      const inheritedStack = hostWin.getComputedStyle(liveChatPara || msgEl || body).fontFamily;
      const fontStack = activeFont?.stack || inheritedStack;

      const liveBodyWidth = Math.round(body.clientWidth || modal.querySelector('.jzj-rd-card')?.clientWidth || 360);
      const stageWidth = Math.max(280, Math.min(560, liveBodyWidth));

      stage = doc.createElement('div');
      stage.id = ID.expStage;
      stage.className = `jzj-exp-stage jzj-has-exp-font${!uiPrefs.exportFramed ? ' is-unframed' : ''}${uiPrefs.exportAlignLeft ? ' is-align-left' : ''}${uiPrefs.exportShowQuoteColor ? ' is-quote-on' : ''}`;
      stage.dataset.expTheme = uiPrefs.exportTheme || 'rosemilk';
      stage.style.setProperty('width', `${stageWidth}px`, 'important');
      stage.style.setProperty('--exp-font', fontStack);
      stage.style.setProperty('--exp-fs', `${uiPrefs.exportFontSize}px`);
      stage.style.setProperty('font-family', fontStack, 'important');
      applyExportCssVars(stage, ep);

      const casts = normalizeTagArray(clip.castTags);
      const tags = normalizeTagArray(clip.tags);
      const chipsHtml = uiPrefs.exportShowTags
        ? buildEditorialHeaderTagsHtml(casts, tags)
        : '';
      const expNoteHtml = uiPrefs.exportShowNote && clip.note ? buildEpigraphNoteHtml(clip.note, true) : '';
      const { heroHtml, frameHtml, posY } = buildClipPhotoSectionsHtml(clip);

      const clone = msgEl ? msgEl.cloneNode(true) : doc.createElement('div');
      restoreMaskedNodes(clone);
      clone.className = 'jzj-exp-msg';
      clone.removeAttribute('contenteditable');
      clone.style.setProperty('font-size', `${uiPrefs.exportFontSize}px`, 'important');
      clone.querySelectorAll('.th-code-toggle, [class*="code_toggle"], .code-block-header').forEach(el => el.remove());
      if (activeFont?.stack) {
        clone.style.removeProperty('font-family');
        clone.querySelectorAll('[style*="font-family"]').forEach(el => el.style.removeProperty('font-family'));
        clone.querySelectorAll('font[face]').forEach(el => el.removeAttribute('face'));
      }
      if (!uiPrefs.exportShowQuoteColor) {
        clone.querySelectorAll('q[style]').forEach(q => q.style.removeProperty('color'));
      }

      const liveCharInfo = resolveLiveClipCharInfo(clip);
      const dispCharName = liveCharInfo.name || clip.charName || '';
      const sourceParts = [];
      if (dispCharName) sourceParts.push(dispCharName);
      if (clip.chatId && branchAliasMap[clip.chatId]) sourceParts.push(branchAliasMap[clip.chatId]);
      else if (clip.chatName && clip.chatName !== dispCharName && clip.chatName !== clip.charName) sourceParts.push(clip.chatName);

      const dObj = new Date(clip.createdAt || Date.now());
      const ts = `${dObj.getFullYear()}/${String(dObj.getMonth() + 1).padStart(2, '0')}/${String(dObj.getDate()).padStart(2, '0')} ${String(dObj.getHours()).padStart(2, '0')}:${String(dObj.getMinutes()).padStart(2, '0')}`;

      stage.innerHTML = `
        <div class="jzj-exp-paper${heroHtml ? ' is-has-hero' : ''}${frameHtml ? ' is-has-wide' : ''}${!uiPrefs.exportShowHeader ? ' is-no-head' : ''}${chipsHtml ? ' is-has-tags' : ''}${expNoteHtml ? ' is-has-note' : ''}${uiPrefs.exportShowProgress ? ' is-has-prog' : ''}">
          ${heroHtml}
          ${uiPrefs.exportShowHeader ? `
            <div class="jzj-exp-eyebrow">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${encodeHtml(sourceParts.join(' · ') || '间奏片段')}</span>
              <span class="jzj-exp-brand">间奏集 · INTERLUDE</span>
            </div>
          ` : ''}
          <h2 class="jzj-exp-title">${encodeHtml(clip.title || `片段 #${clip.messageId}`)}</h2>
          ${chipsHtml ? `<div class="jzj-exp-tags">${chipsHtml}</div>` : ''}
          ${frameHtml}
          ${expNoteHtml}
          <div data-exp-slot></div>
          ${uiPrefs.exportShowProgress ? buildVinylProgressHtml(clip) : ''}
          <div class="jzj-exp-footer">
            <span>#${clip.messageId}</span>
            <span>${ts}</span>
          </div>
        </div>
      `;
      stage.querySelector('[data-exp-slot]')?.replaceWith(clone);

      if (uiPrefs.exportMaskMode !== 'none' && Array.isArray(maskTerms) && maskTerms.length) {
        applyMaskInPlace(stage, maskTerms, uiPrefs.exportMaskMode);
      }

      const fontGuardStyle = doc.createElement('style');
      fontGuardStyle.textContent = `
        html body #${ID.expStage}#${ID.expStage}#${ID.expStage}#${ID.expStage},
        html body #${ID.expStage}#${ID.expStage}#${ID.expStage}#${ID.expStage} *:not(.jzj-vinyl-prog):not(.jzj-vinyl-prog *):not(code):not(pre):not(.katex):not(.katex *):not([class*="fa-"]):not([class*="icon"]) {
          font-family: var(--exp-font) !important;
        }
      `;
      stage.prepend(fontGuardStyle);
      doc.body.appendChild(stage);

      if (activeFont) {
        await ensureExportFontLoaded(activeFont, stage.textContent || '');
      } else if (fontStack) {
        const primaryInherited = splitCssTopLevelCommas(fontStack)[0]?.trim().replace(/^["']|["']$/g, '') || '';
        if (primaryInherited && !GENERIC_CSS_FONTS.has(primaryInherited.toLowerCase())) {
          await ensureExportFontLoaded({ stack: fontStack, rawFamily: primaryInherited, source: 'font-manager' }, stage.textContent || '');
        }
      }
      if (!isBootActive() || !modal.isConnected) return;

      const stageHeroImg = stage.querySelector('[data-clip-hero-img]');
      const stageHeroWrap = stage.querySelector('[data-clip-hero]');
      if (stageHeroImg && stageHeroWrap) {
        if (!stageHeroImg.complete) {
          await new Promise(r => { stageHeroImg.addEventListener('load', r, { once: true }); stageHeroImg.addEventListener('error', r, { once: true }); setTimeout(r, 800); });
        }
        syncImgVerticalPan(stageHeroImg, stageHeroWrap, posY, 380, true);
      }

      materializeStagePseudos(stage);
      void stage.offsetHeight;

      const stageH = Math.max(120, Math.ceil(stage.getBoundingClientRect().height || stage.offsetHeight || 600));
      const idealScale = computeSafeExportScale(stageWidth, stageH);
      const scaleCandidates = Array.from(
        new Set([idealScale, Math.min(idealScale, 2.5), Math.min(idealScale, 2), 1.5, 1].map(s => Math.max(1, Math.round(s * 100) / 100))),
      );
      const bgCol = uiPrefs.exportFramed ? ep.outerBg : ep.cardBg;
      let outBlob = null;
      let usedScale = idealScale;
      let lastPngErr = null;
      for (const sc of scaleCandidates) {
        try {
          const candidateBlob = await renderExportStageToCanvasBlob(stage, {
            backgroundColor: bgCol,
            ep,
            scale: sc,
            forcedFontStack: fontStack,
          });
          if (candidateBlob && candidateBlob.size > 512) {
            outBlob = candidateBlob;
            usedScale = sc;
            break;
          }
          lastPngErr = new Error(`Canvas output empty at scale ${sc}`);
        } catch (scErr) {
          lastPngErr = scErr;
        }
      }
      if (!outBlob) throw (lastPngErr || new Error('renderExportStageToCanvasBlob empty output'));
      if (usedScale < 2.95) {
        logger.info(`[JianZouJi] long export auto-scaled to ${usedScale}x (${stageWidth}x${stageH}px)`);
      }
      if (!isBootActive()) return;
      const ext = outBlob.type === 'image/jpeg' ? 'jpg' : 'png';
      const filename = `jianzouji-${Date.now()}.${ext}`;
      if (isMobileTouchDevice()) {
        openImgPreviewModal(outBlob, filename);
      } else {
        triggerBlobDownload(outBlob, filename);
        notifier?.success?.('长图已导出');
      }
    } catch (err) {
      logger.error('[JianZouJi] export png failed:', err);
      notifier?.error?.('长图导出失败，请稍后重试');
    } finally {
      stage?.remove();
      state.exportingPng = false;
      if (btnEl && btnEl.isConnected) {
        btnEl.disabled = false;
        btnEl.innerHTML = prevHtml;
      }
    }
  }

  function processReaderFloorImages(modalEl, images) {
    clearReaderImgTimers();
    if (!Array.isArray(images) || !images.length) return;
    modalEl.querySelectorAll('.jzj-rd-msg img').forEach((img, idx) => {
      const data = images[idx];
      if (!data) return;
      img.src = data.originalSrc || data.thumbnail;
      const fb = () => { if (img.isConnected && data.thumbnail && img.src !== data.thumbnail) img.src = data.thumbnail; };
      img.onerror = fb;
      const t = setTimeout(() => { state.readerImgTimers.delete(t); fb(); }, 2000);
      state.readerImgTimers.add(t);
      img.onload = () => { clearTimeout(t); state.readerImgTimers.delete(t); };
    });
  }

  async function confirmDiscardEditIfDirty() {
    if (!state.readingEditMode || !state.readingEditDirty) return true;
    return showConfirmDialog({
      title: '放弃未保存改动？',
      message: '当前阅读页有尚未保存的修改，离开将丢失。',
      confirmText: '放弃',
      cancelText: '继续编辑',
      danger: true,
    });
  }

  function syncSearchInspectDiscState() {
    if (!state.readerOpen || state.readerContext !== 'search') return;
    const modal = doc.getElementById(ID.reader);
    const saveBtn = modal?.querySelector('[data-si-save]');
    const hit = state.searchHits[state.searchInspectIdx];
    if (!saveBtn || !hit) return;
    const floorNum = Number(hit.message_id);
    const saved = Number.isInteger(floorNum) && state.currentChatClipIds.has(floorNum);
    saveBtn.classList.toggle('is-on', saved);
    saveBtn.title = saved ? '已收录（点击编辑随记与标签）' : '收录至间奏集';
  }

  function buildSearchInspectContentHtml(hit, cleanMode) {
    const floorNum = Number(hit?.message_id);
    const rawStr = String(hit?.message ?? '');
    if (cleanMode) {
      const domHtml = Number.isInteger(floorNum) ? getRenderedMessageHtml(floorNum) : null;
      if (!String(domHtml || '').trim() && !rawStr.trim()) return '<em>（空消息）</em>';
      return stripBeautifyHtml(domHtml || rawStr, rawStr);
    }
    const liveDomHtml = Number.isInteger(floorNum)
      ? getRenderedMessageHtml(floorNum, { captureLiveIframes: true })
      : null;
    if (liveDomHtml && liveDomHtml.trim()) {
      return stripFrontendToggleNoise(liveDomHtml, { preserveAllWidgets: true });
    }
    if (!rawStr.trim()) return '<em>（空消息）</em>';
    const cacheKey = `${readActiveChatId() || '_'}:${floorNum}`;
    const cached = state.rawInspectHtmlCache.get(cacheKey);
    if (cached && cached.raw === rawStr) {
      state.rawInspectHtmlCache.delete(cacheKey);
      state.rawInspectHtmlCache.set(cacheKey, cached);
      return cached.html;
    }
    const rendered = renderUnmountedOriginalHtml(hit);
    state.rawInspectHtmlCache.set(cacheKey, { raw: rawStr, html: rendered });
    if (state.rawInspectHtmlCache.size > 28) {
      const oldestKey = state.rawInspectHtmlCache.keys().next().value;
      if (oldestKey !== undefined) state.rawInspectHtmlCache.delete(oldestKey);
    }
    return rendered;
  }

  function scheduleSearchInspectPrefetch(list, idx) {
    if (state.siPrefetchTimer) {
      clearTimeout(state.siPrefetchTimer);
      state.siPrefetchTimer = 0;
    }
    if (state.searchCleanView || !Array.isArray(list) || list.length <= 1) return;
    state.siPrefetchTimer = setTimeout(() => {
      state.siPrefetchTimer = 0;
      if (!isBootActive() || !state.readerOpen || state.readerContext !== 'search' || state.searchCleanView) return;
      if (idx + 1 < list.length) buildSearchInspectContentHtml(list[idx + 1], false);
      if (idx > 0) buildSearchInspectContentHtml(list[idx - 1], false);
    }, 28);
  }

  function openSearchInspectModal(hitIndex) {
    const modal = doc.getElementById(ID.reader);
    const list = state.searchHits;
    if (!modal || !Array.isArray(list) || hitIndex < 0 || hitIndex >= list.length) return;

    state.readerOpenSeq++;
    clearReaderImgTimers();
    const hit = list[hitIndex];
    const floorNum = Number(hit.message_id);
    const hasPrev = hitIndex > 0;
    const hasNext = hitIndex < list.length - 1;
    const saved = Number.isInteger(floorNum) && state.currentChatClipIds.has(floorNum);

    state.readerContext = 'search';
    state.searchInspectIdx = hitIndex;
    state.currentReadingClip = null;
    state.readingEditMode = false;
    state.readingEditDirty = false;

    const speaker = String(hit.name || formatRoleBadge(hit.role) || '消息').trim();
    const roleLabel = formatRoleBadge(hit.role);
    const contentHtml = buildSearchInspectContentHtml(hit, state.searchCleanView);
    const readFonts = getAvailableExportFonts();
    const activeReadFont = readFonts.find(f => f.key === uiPrefs.readingFont) || readFonts[0];

    const shell = ensureReaderShell(modal);
    if (!shell) return;
    const { card, bannerLayer, headEl, drawersEl, bodyEl, footEl } = shell;
    const wasAlreadyOpen = modal.classList.contains('is-open');
    const hadSuppressedBanner = bannerLayer.dataset.suppressed === '1';
    const keepSiDrawer = Boolean(wasAlreadyOpen && drawersEl.querySelector('[data-si-aa-bar]'));
    if (keepSiDrawer) drawersEl.querySelector('[data-si-font-menu]')?.classList.remove('is-open');
    const aaStaysOpen = keepSiDrawer && Boolean(drawersEl.querySelector('[data-si-aa-bar]')?.classList.contains('is-open'));
    card.setAttribute('aria-label', '查找正文速览');
    bannerLayer.dataset.suppressed = '0';

    if (!wasAlreadyOpen) {
      applySkinTokens({ checkFresh: true });
    } else if (hadSuppressedBanner) {
      applyBannerVisuals({ immediatePan: true });
    }

    headEl.innerHTML = `
      <span class="jzj-rd-pos">${hitIndex + 1} / ${list.length} · #${floorNum}</span>
      <div class="jzj-rd-tools">
        <button type="button" class="jzj-rd-btn ${state.searchCleanView ? 'is-on' : ''}" data-si-clean title="切换纯文/原文">${state.searchCleanView ? '纯文' : '原文'}</button>
        <button type="button" class="jzj-rd-btn ${aaStaysOpen ? 'is-on' : ''}" data-si-aa title="阅读排版">Aa</button>
        <button type="button" class="jzj-rd-btn ${saved ? 'is-on' : ''}" data-si-save title="${saved ? '已收录（点击编辑随记与标签）' : '收录至间奏集'}">${SVG.discFill}</button>
        <button type="button" class="jzj-rd-btn" data-si-jump title="定位原楼层">${SVG.arrowUpRight}</button>
        <button type="button" class="jzj-rd-btn" data-rd-close title="关闭">${SVG.close}</button>
      </div>
    `;
    if (!keepSiDrawer) {
      drawersEl.innerHTML = `
        <div class="jzj-aa-bar" data-si-aa-bar>
          <div class="jzj-exp-row">
            <span class="jzj-exp-lbl">字号</span>
            <div class="jzj-fs-ctrl">
              <button type="button" class="jzj-fs-step" data-si-fs="-1" ${uiPrefs.readingFontSize <= 13 ? 'disabled' : ''} title="缩小字号">A-</button>
              <span class="jzj-fs-val" data-si-fs-val>${uiPrefs.readingFontSize}</span>
              <button type="button" class="jzj-fs-step" data-si-fs="1" ${uiPrefs.readingFontSize >= 20 ? 'disabled' : ''} title="放大字号">A+</button>
            </div>
            <div class="jzj-aa-align-grp">
              <span class="jzj-exp-lbl">题头</span>
              <div class="jzj-aa-pills">
                <button type="button" class="jzj-exp-pill ${!uiPrefs.readingAlignLeft ? 'is-on' : ''}" data-si-align="center">居中</button>
                <button type="button" class="jzj-exp-pill ${uiPrefs.readingAlignLeft ? 'is-on' : ''}" data-si-align="left">左齐</button>
              </div>
            </div>
          </div>
          <div class="jzj-exp-row jzj-exp-row--font">
            <span class="jzj-exp-lbl">字体</span>
            <div class="jzj-font-select">
              <button type="button" class="jzj-font-trigger" data-si-font-toggle>
                <span data-si-font-lbl style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${encodeHtml(activeReadFont.label)}</span>
                ${SVG.chevD}
              </button>
              <div class="jzj-font-menu" data-si-font-menu>
                ${readFonts.map(f => `
                  <button type="button" class="jzj-font-opt ${uiPrefs.readingFont === f.key ? 'is-on' : ''}" data-si-font-pick="${encodeHtml(f.key)}">
                    <span>${encodeHtml(f.label)}</span>
                    ${uiPrefs.readingFont === f.key ? SVG.checkSm : ''}
                  </button>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      `;
      drawersEl.querySelectorAll('[data-si-fs], [data-si-align], [data-si-font-toggle]').forEach(b => {
        b.addEventListener('pointerdown', ev => ev.preventDefault());
        b.addEventListener('mousedown', ev => ev.preventDefault());
      });
    }
    headEl.querySelectorAll('[data-si-aa], [data-si-clean]').forEach(b => {
      b.addEventListener('pointerdown', ev => ev.preventDefault());
      b.addEventListener('mousedown', ev => ev.preventDefault());
    });
    bodyEl.className = 'jzj-rd-body';
    bodyEl.removeAttribute('data-exp-theme');
    bodyEl.innerHTML = `
      <div class="jzj-rd-paper" data-rd-paper style="--jzj-fs:${uiPrefs.readingFontSize}px;">
        <h2 class="jzj-rd-title">${encodeHtml(speaker)} · #${floorNum}</h2>
        <div class="jzj-rd-msg mes_text ${state.searchCleanView ? '' : 'is-raw-inspect'}" data-si-msg>${contentHtml}</div>
        <div class="jzj-rd-meta">
          <div>${encodeHtml(roleLabel ? `${speaker}（${roleLabel}）` : speaker)}${hit.is_hidden ? ' · 隐藏楼层' : ''}</div>
          <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:10.5px;">第 #${floorNum} 楼${hasPrev || hasNext ? ' · 左右轻滑翻页' : ''}</div>
        </div>
      </div>
    `;
    footEl.innerHTML = `
      <button type="button" class="jzj-rd-nav" data-si-prev ${!hasPrev ? 'disabled' : ''}>${SVG.chevL}<span>上一条</span></button>
      <button type="button" class="jzj-rd-nav" data-si-next ${!hasNext ? 'disabled' : ''}><span>下一条</span>${SVG.chevR}</button>
    `;

    const paperEl = bodyEl.querySelector('[data-rd-paper]');
    const msgBox = bodyEl.querySelector('[data-si-msg]');
    processReaderFloorImages(modal);
    if (!state.searchCleanView) bindRawFrontendFrames(msgBox);
    if (msgBox) highlightTokensInDom(msgBox, state.queryTokens);
    applyReadingTypographyToDom(bodyEl, paperEl);

    state.readerOpen = true;
    if (!wasAlreadyOpen) {
      modal.classList.add('is-open');
      syncBackdropBlurPause();
      bindViewportSync(modal, 'reader');
      applyBannerVisuals({ immediatePan: true });
    }
    bodyEl.scrollTop = 0;
    scheduleSearchInspectPrefetch(list, hitIndex);

    const siAaBtn = headEl.querySelector('[data-si-aa]');
    const siAaBar = drawersEl.querySelector('[data-si-aa-bar]');
    const siFsVal = drawersEl.querySelector('[data-si-fs-val]');
    const siFontMenu = drawersEl.querySelector('[data-si-font-menu]');
    const siFontLbl = drawersEl.querySelector('[data-si-font-lbl]');

    bindReaderHorizontalSwipe(
      bodyEl,
      hasPrev ? () => openSearchInspectModal(hitIndex - 1) : null,
      hasNext ? () => openSearchInspectModal(hitIndex + 1) : null,
    );

    modal.onclick = async e => {
      e.stopPropagation();
      if (siFontMenu?.classList.contains('is-open') && !e.target.closest('[data-si-font-toggle], [data-si-font-menu]')) {
        siFontMenu.classList.remove('is-open');
      }
      if (e.target === modal || e.target.closest('[data-rd-close]')) {
        closeReaderModal();
        return;
      }
      if (e.target.closest('[data-si-aa]')) {
        const nextOpen = !siAaBar?.classList.contains('is-open');
        siAaBar?.classList.toggle('is-open', Boolean(nextOpen));
        siAaBtn?.classList.toggle('is-on', Boolean(nextOpen));
        if (!nextOpen) siFontMenu?.classList.remove('is-open');
        return;
      }
      const siAlignBtn = e.target.closest('[data-si-align]');
      if (siAlignBtn) {
        uiPrefs.readingAlignLeft = siAlignBtn.getAttribute('data-si-align') === 'left';
        savePrefs();
        modal.querySelectorAll('[data-si-align]').forEach(b => {
          b.classList.toggle('is-on', (b.getAttribute('data-si-align') === 'left') === uiPrefs.readingAlignLeft);
        });
        applyReadingTypographyToDom(bodyEl, paperEl);
        return;
      }
      if (e.target.closest('[data-si-font-toggle]')) {
        toggleReaderFontMenu(siFontMenu);
        return;
      }
      const siFontOpt = e.target.closest('[data-si-font-pick]');
      if (siFontOpt) {
        const nextKey = siFontOpt.getAttribute('data-si-font-pick') || 'inherit';
        uiPrefs.readingFont = nextKey;
        savePrefs();
        const chosen = readFonts.find(f => f.key === nextKey) || readFonts[0];
        if (siFontLbl) siFontLbl.textContent = chosen.label;
        siFontMenu?.querySelectorAll('[data-si-font-pick]').forEach(opt => {
          const on = opt.getAttribute('data-si-font-pick') === nextKey;
          opt.classList.toggle('is-on', on);
          const sp = opt.querySelector('span')?.textContent || '';
          opt.innerHTML = `<span>${encodeHtml(sp)}</span>${on ? SVG.checkSm : ''}`;
        });
        siFontMenu?.classList.remove('is-open');
        applyReadingTypographyToDom(bodyEl, paperEl);
        return;
      }
      const cleanBtn = e.target.closest('[data-si-clean]');
      if (cleanBtn) {
        state.searchCleanView = !state.searchCleanView;
        cleanBtn.classList.toggle('is-on', state.searchCleanView);
        cleanBtn.textContent = state.searchCleanView ? '纯文' : '原文';
        if (msgBox) {
          msgBox.classList.toggle('is-raw-inspect', !state.searchCleanView);
          msgBox.innerHTML = buildSearchInspectContentHtml(hit, state.searchCleanView);
          processReaderFloorImages(modal);
          if (!state.searchCleanView) bindRawFrontendFrames(msgBox);
          highlightTokensInDom(msgBox, state.queryTokens);
          if (bodyEl) bodyEl.scrollTop = 0;
        }
        return;
      }
      const fsBtn = e.target.closest('[data-si-fs]');
      if (fsBtn) {
        uiPrefs.readingFontSize = Math.max(13, Math.min(20, uiPrefs.readingFontSize + (Number(fsBtn.getAttribute('data-si-fs')) || 0)));
        savePrefs();
        modal.querySelector('[data-rd-paper]')?.style.setProperty('--jzj-fs', `${uiPrefs.readingFontSize}px`);
        if (siFsVal) siFsVal.textContent = String(uiPrefs.readingFontSize);
        modal.querySelectorAll('[data-si-fs]').forEach(btn => {
          const d = Number(btn.getAttribute('data-si-fs'));
          btn.disabled = (d < 0 && uiPrefs.readingFontSize <= 13) || (d > 0 && uiPrefs.readingFontSize >= 20);
        });
        return;
      }
      if (e.target.closest('[data-si-save]')) {
        if (Number.isInteger(floorNum)) void openClipEditor({ mode: 'create', messageId: floorNum });
        return;
      }
      if (e.target.closest('[data-si-jump]')) {
        closeReaderModal();
        hideInterludePanel();
        await navigateToChatFloor(floorNum);
        return;
      }
      if (e.target.closest('[data-si-prev]') && hasPrev) {
        openSearchInspectModal(hitIndex - 1);
        return;
      }
      if (e.target.closest('[data-si-next]') && hasNext) {
        openSearchInspectModal(hitIndex + 1);
      }
    };
  }

  function scheduleAdjacentClipsPrefetch(list, idx) {
    if (state.prefetchAdjTimer) {
      clearTimeout(state.prefetchAdjTimer);
      state.prefetchAdjTimer = 0;
    }
    if (!Array.isArray(list) || idx < 0) return;
    state.prefetchAdjTimer = setTimeout(() => {
      state.prefetchAdjTimer = 0;
      if (!isBootActive() || !state.readerOpen) return;
      if (idx + 1 < list.length && !list[idx + 1]?.__hydrated) {
        void hydrateClipBody(list[idx + 1]).catch(() => {});
      }
      if (idx > 0 && !list[idx - 1]?.__hydrated) {
        void hydrateClipBody(list[idx - 1]).catch(() => {});
      }
    }, 36);
  }

  async function openReaderModal(clip, listCtx = null, { editMode = false, openPhotoBar = false, openExpBar = false, preserveScrollTop = null } = {}) {
    if (!isBootActive()) return;
    const modal = doc.getElementById(ID.reader);
    if (!modal || !clip) return;
    const openSeq = ++state.readerOpenSeq;

    if (!clip.__hydrated) {
      try { await hydrateClipBody(clip); } catch (err) { logger.warn?.('[JianZouJi] reader hydrate warning:', err); }
      if (openSeq !== state.readerOpenSeq || !isBootActive() || !modal.isConnected) return;
    }

    const activeList = Array.isArray(listCtx) && listCtx.length ? listCtx : state.clips;
    state.readerContext = 'clip';
    state.searchInspectIdx = -1;
    state.readingList = activeList;
    state.currentReadingClip = clip;
    state.readingEditMode = Boolean(editMode);
    state.readingEditDirty = false;

    const exportFonts = getAvailableExportFonts();
    const activeFontObj = exportFonts.find(f => f.key === uiPrefs.exportFont) || exportFonts[0];
    const activeReadFontObj = exportFonts.find(f => f.key === uiPrefs.readingFont) || exportFonts[0];
    const curIdx = activeList.findIndex(c => c.uid === clip.uid);
    const hasPrev = curIdx > 0;
    const hasNext = curIdx >= 0 && curIdx < activeList.length - 1;

    const dObj = new Date(clip.createdAt || Date.now());
    const ts = `${dObj.getFullYear()}/${String(dObj.getMonth() + 1).padStart(2, '0')}/${String(dObj.getDate()).padStart(2, '0')} ${String(dObj.getHours()).padStart(2, '0')}:${String(dObj.getMinutes()).padStart(2, '0')}`;

    const lkReader = buildLiveCharacterLookup();
    const liveCharInfo = resolveLiveClipCharInfo(clip, lkReader);
    const cardKey = liveCharInfo.cardKey;
    const cardPool = [...state.clips, ...state.allClipsCache].filter(
      c => resolveLiveClipCharInfo(c, lkReader).cardKey === cardKey,
    );
    const selectedCasts = new Set(normalizeTagArray(clip.castTags));
    const selectedTags = new Set(normalizeTagArray(clip.tags));
    let castRoster = getCardCastList(cardKey, cardPool);
    let tagRoster = getAllGeneralTags([clip]);
    selectedTags.forEach(t => { if (!tagRoster.includes(t)) tagRoster.push(t); });

    const chipsHtml = buildEditorialHeaderTagsHtml(Array.from(selectedCasts), Array.from(selectedTags));

    let rawHtml = buildClipContentHtml(clip) || getRenderedMessageHtml(clip.messageId) || clip.message || '';
    if (!rawHtml) {
      const pt = typeof clip.previewText === 'string' ? clip.previewText.trim() : '';
      rawHtml = pt ? `<div>${encodeHtml(pt).replace(/\r\n|\n|\r/g, '<br>')}</div>` : '<em>（暂无正文内容）</em>';
    }
    const uneditedRawMsg = (!clip.editedAt && typeof clip.message === 'string' && clip.message.trim()) ? clip.message : '';
    const cleanRawHtml = stripFrontendToggleNoise(rawHtml);
    const displayHtml = editMode
      ? cleanRawHtml
      : (uiPrefs.hideBeautify ? stripBeautifyHtml(cleanRawHtml, uneditedRawMsg) : cleanRawHtml);

    const isCross = Boolean(normalizeChatId(clip.chatId) && normalizeChatId(clip.chatId) !== normalizeChatId(readActiveChatId()));
    const jumpStatus = getClipJumpStatus(clip, isCross);

    const dispCharName = liveCharInfo.name || clip.charName || '';
    const sourceParts = [];
    if (dispCharName) sourceParts.push(dispCharName);
    if (clip.chatId && branchAliasMap[clip.chatId]) sourceParts.push(branchAliasMap[clip.chatId]);
    else if (clip.chatName && clip.chatName !== dispCharName && clip.chatName !== clip.charName) sourceParts.push(clip.chatName);

    const buildExpSummary = () => {
      const th = EXPORT_THEMES.find(t => t.key === uiPrefs.exportTheme)?.label || '瓷粉';
      const fm = uiPrefs.exportFramed ? '有框' : '无框';
      const al = uiPrefs.exportAlignLeft ? '左齐' : '居中';
      const qc = uiPrefs.exportShowQuoteColor ? ' · 台词色' : '';
      return `· ${th} · ${fm} · ${al}${qc}`;
    };

    const initMaskTerms = getDefaultMaskTerms(clip, cardKey);
    const { heroHtml, frameHtml, photo, layout, posY, opacityPct } = buildClipPhotoSectionsHtml(clip);
    const rdNoteHtml = clip.note ? buildEpigraphNoteHtml(clip.note, false) : '';
    const rdeFallbackParas = editMode ? extractCleanParagraphList(uneditedRawMsg, cleanRawHtml) : [];
    const rdeSeed = editMode ? resolveClipExcerptSeed(clip, rdeFallbackParas, cleanRawHtml) : { paras: [], excerptState: null };
    const rdeInitParas = rdeSeed.paras;
    const rdeSeedPicked = editMode ? deserializePickedParaSet(rdeInitParas.length, rdeSeed.excerptState) : null;
    const rdeCanExcerpt = editMode && rdeInitParas.length >= 2;
    const rdeStartTab = (rdeCanExcerpt && rdeSeed.excerptState?.mode !== 'text' && clip.editedAt) ? 'excerpt' : 'text';
    const rdePreservedImgsHtml = editMode ? extractCleanImgsHtml(cleanRawHtml, clip.images) : '';
    const formatRdeSecSummary = (castTagCnt, noteStr) => {
      const hasNote = Boolean(String(noteStr || '').trim());
      return `人物、标签与随记（已选 ${castTagCnt}${hasNote ? ' · 含随记' : ''}）`;
    };

    const headToolsHtml = editMode
      ? `
        ${rdeCanExcerpt ? `
          <button type="button" class="jzj-rd-btn ${rdeStartTab === 'excerpt' ? 'is-on' : ''}" data-bws-tab="excerpt">段落节选</button>
          <button type="button" class="jzj-rd-btn ${rdeStartTab === 'text' ? 'is-on' : ''}" data-bws-tab="text">文本编辑</button>
        ` : ''}
        <button type="button" class="jzj-rd-btn" data-rd-close>${SVG.close}</button>
      `
      : `
        <button type="button" class="jzj-rd-btn ${uiPrefs.hideBeautify ? 'is-on' : ''}" data-rd-clean title="切换样式/纯文">${uiPrefs.hideBeautify ? '纯文' : '样式'}</button>
        <button type="button" class="jzj-rd-btn" data-rd-aa title="阅读排版">Aa</button>
        <button type="button" class="jzj-rd-btn ${(photo || openPhotoBar) ? 'is-on' : ''}" data-rd-photo title="配图（融底 / 画幅）">${SVG.imagePlus}</button>
        <button type="button" class="jzj-rd-btn ${!jumpStatus.ok ? 'is-disabled' : ''}" data-rd-jump aria-disabled="${!jumpStatus.ok ? 'true' : 'false'}" title="${encodeHtml(jumpStatus.reason)}">${SVG.arrowUpRight}</button>
        <button type="button" class="jzj-rd-btn" data-rd-edit title="原地编辑">${SVG.penLine}</button>
        <button type="button" class="jzj-rd-btn ${openExpBar ? 'is-on' : ''}" data-rd-export title="存图预览"><span>存图</span></button>
        <button type="button" class="jzj-rd-btn" data-rd-close title="关闭">${SVG.close}</button>
      `;

    const bodyInnerHtml = editMode
      ? `
        <input type="text" class="jzj-rde-title" data-rde-title value="${encodeHtml(clip.title || '')}" placeholder="${encodeHtml(suggestDefaultTitle(cleanRawHtml, clip.messageId))}" />
        <button type="button" class="jzj-rde-toggle" data-rde-sec-toggle>
          <span data-rde-sec-lbl>${encodeHtml(formatRdeSecSummary(selectedCasts.size + selectedTags.size, clip.note))}</span>
          ${SVG.chevD}
        </button>
        <div class="jzj-rde-sec is-collapsed" data-rde-sec>
          <div class="jzj-rde-lbl-row">
            <span class="jzj-rde-lbl">随记</span>
          </div>
          <textarea class="jzj-f-area jzj-f-area--note" rows="1" data-rde-note placeholder="随记（批注、梗概或感想，留空不显示）…">${encodeHtml(clip.note || '')}</textarea>

          <div class="jzj-rde-lbl-row" style="margin-top:2px;">
            <span class="jzj-rde-lbl">本卡人物</span>
          </div>
          <div class="jzj-rde-chips ${castRoster.length === 0 ? 'is-empty' : ''}" data-rde-casts></div>
          <div class="jzj-add-row ${castRoster.length === 0 ? '' : 'is-collapsed'}" data-rde-cast-row>
            <input type="text" class="jzj-f-input" data-rde-new-cast placeholder="输入新人物（空格分隔）" />
            <button type="button" class="jzj-btn" data-rde-add-cast>添加</button>
          </div>

          <div class="jzj-rde-lbl-row" style="margin-top:2px;">
            <span class="jzj-rde-lbl">标签</span>
          </div>
          <div class="jzj-rde-chips ${tagRoster.length === 0 ? 'is-empty' : ''}" data-rde-tags></div>
          <div class="jzj-add-row ${tagRoster.length === 0 ? '' : 'is-collapsed'}" data-rde-tag-row>
            <input type="text" class="jzj-f-input" data-rde-new-tag placeholder="输入新标签（空格分隔）" />
            <button type="button" class="jzj-btn" data-rde-add-tag>添加</button>
          </div>
        </div>
        ${buildBodyWorkspaceMarkup({ initialHtml: displayHtml })}
      `
      : `
        <div class="jzj-rd-paper${heroHtml ? ' is-has-hero' : ''}${frameHtml ? ' is-has-wide' : ''}${chipsHtml ? ' is-has-tags' : ''}${rdNoteHtml ? ' is-has-note' : ''}${uiPrefs.exportShowProgress ? ' is-has-prog' : ''}" data-rd-paper style="--jzj-fs:${uiPrefs.readingFontSize}px;--exp-fs:${uiPrefs.exportFontSize}px;">
          ${heroHtml}
          <div class="jzj-exp-eyebrow" data-rd-eyebrow-wrap>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${encodeHtml(sourceParts.join(' · ') || '间奏片段')}</span>
            <span class="jzj-exp-brand">间奏集 · INTERLUDE</span>
          </div>
          <h2 class="jzj-rd-title">${encodeHtml(clip.title || `片段 #${clip.messageId}`)}</h2>
          ${chipsHtml ? `<div class="jzj-rd-tags" data-rd-tags-wrap>${chipsHtml}</div>` : ''}
          ${frameHtml}
          ${rdNoteHtml}
          <div class="jzj-rd-msg mes_text">${displayHtml}</div>
          <div class="jzj-rd-meta">
            <div>${encodeHtml(sourceParts.join(' · ') || '未知来源')}</div>
            <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:10.5px;">#${clip.messageId} · ${ts}${hasPrev || hasNext ? ' · 左右轻滑翻页' : ''}</div>
          </div>
          ${buildVinylProgressHtml(clip)}
          <div class="jzj-exp-footer">
            <span>#${clip.messageId}</span>
            <span>${ts}</span>
          </div>
        </div>
      `;

    const shell = ensureReaderShell(modal);
    if (!shell) return;
    const { card, bannerLayer, headEl, drawersEl, bodyEl, footEl } = shell;
    card.removeAttribute('aria-label');
    bannerLayer.dataset.suppressed = (photo && layout === 'header') ? '1' : '0';

    headEl.innerHTML = `
      <span class="jzj-rd-pos">${editMode ? `编辑 #${clip.messageId}` : (curIdx >= 0 ? `${curIdx + 1} / ${activeList.length}` : `#${clip.messageId}`)}</span>
      <div class="jzj-rd-tools">${headToolsHtml}</div>
    `;

    drawersEl.innerHTML = editMode ? (rdeCanExcerpt ? buildExcerptDockMarkup() : '') : `
      <div class="jzj-aa-bar" data-rd-aa-bar>
        <div class="jzj-exp-row">
          <span class="jzj-exp-lbl">字号</span>
          <div class="jzj-fs-ctrl">
            <button type="button" class="jzj-fs-step" data-rd-fs="-1" ${uiPrefs.readingFontSize <= 13 ? 'disabled' : ''} title="缩小字号">A-</button>
            <span class="jzj-fs-val" data-rd-fs-val>${uiPrefs.readingFontSize}</span>
            <button type="button" class="jzj-fs-step" data-rd-fs="1" ${uiPrefs.readingFontSize >= 20 ? 'disabled' : ''} title="放大字号">A+</button>
          </div>
          <div class="jzj-aa-align-grp">
            <span class="jzj-exp-lbl">题头</span>
            <div class="jzj-aa-pills">
              <button type="button" class="jzj-exp-pill ${!uiPrefs.readingAlignLeft ? 'is-on' : ''}" data-rd-align="center">居中</button>
              <button type="button" class="jzj-exp-pill ${uiPrefs.readingAlignLeft ? 'is-on' : ''}" data-rd-align="left">左齐</button>
            </div>
          </div>
        </div>
        <div class="jzj-exp-row jzj-exp-row--font">
          <span class="jzj-exp-lbl">字体</span>
          <div class="jzj-font-select">
            <button type="button" class="jzj-font-trigger" data-rd-font-toggle>
              <span data-rd-font-lbl style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${encodeHtml(activeReadFontObj.label)}</span>
              ${SVG.chevD}
            </button>
            <div class="jzj-font-menu" data-rd-font-menu>
              ${exportFonts.map(f => `
                <button type="button" class="jzj-font-opt ${uiPrefs.readingFont === f.key ? 'is-on' : ''}" data-rd-font-pick="${encodeHtml(f.key)}">
                  <span>${encodeHtml(f.label)}</span>
                  ${uiPrefs.readingFont === f.key ? SVG.checkSm : ''}
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
      ${photo ? `
        <div class="jzj-photo-bar ${openPhotoBar ? 'is-open' : ''}" data-rd-photo-bar>
          <div class="jzj-pbar-top">
            <div class="jzj-pbar-grp">
              <button type="button" class="jzj-exp-pill ${layout === 'header' ? 'is-on' : ''}" data-ph-layout="header">融底</button>
              <button type="button" class="jzj-exp-pill ${layout === 'wide' ? 'is-on' : ''}" data-ph-layout="wide">画幅</button>
            </div>
            <div class="jzj-pbar-grp">
              <button type="button" class="jzj-exp-pill" data-ph-replace>更换</button>
              <button type="button" class="jzj-exp-pill jzj-exp-pill--danger" data-ph-rm>移除</button>
            </div>
          </div>
          <div class="jzj-pbar-row">
            <span class="jzj-exp-lbl">取景</span>
            <span class="jzj-pbar-end">偏上</span>
            <input type="range" class="jzj-range" min="0" max="100" step="1" value="${posY}" data-ph-pos />
            <span class="jzj-pbar-end">偏下</span>
            <span class="jzj-pbar-val" data-ph-pos-val>${posY}%</span>
          </div>
          <div class="jzj-pbar-row${layout === 'wide' ? ' is-hidden' : ''}" data-ph-op-row>
            <span class="jzj-exp-lbl">浓度</span>
            <span class="jzj-pbar-end">清淡</span>
            <input type="range" class="jzj-range" min="20" max="100" step="1" value="${opacityPct}" data-ph-op />
            <span class="jzj-pbar-end">鲜明</span>
            <span class="jzj-pbar-val" data-ph-op-val>${opacityPct}%</span>
          </div>
        </div>
      ` : ''}
      <div class="jzj-exp-bar ${openExpBar ? 'is-open' : ''}${state.expBarCollapsed ? ' is-collapsed' : ''}" data-rd-exp-bar>
        <div class="jzj-exp-rows">
          <div class="jzj-exp-row">
            <span class="jzj-exp-lbl">风格</span>
            <div class="jzj-exp-pills">
              ${EXPORT_THEMES.map(t => `<button type="button" class="jzj-exp-pill ${uiPrefs.exportTheme === t.key ? 'is-on' : ''}" data-exp-theme="${t.key}">${t.label}</button>`).join('')}
            </div>
            <button type="button" class="jzj-exp-fold-mini" data-exp-fold title="收起设置">${SVG.chevU}<span>收起</span></button>
          </div>
          <div class="jzj-exp-row jzj-exp-row--font">
            <span class="jzj-exp-lbl">字体</span>
            <div class="jzj-font-select">
              <button type="button" class="jzj-font-trigger" data-exp-font-toggle>
                <span data-exp-font-lbl style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${encodeHtml(activeFontObj.label)}</span>
                ${SVG.chevD}
              </button>
              <div class="jzj-font-menu" data-exp-font-menu>
                ${exportFonts.map(f => `
                  <button type="button" class="jzj-font-opt ${uiPrefs.exportFont === f.key ? 'is-on' : ''}" data-exp-font-pick="${encodeHtml(f.key)}">
                    <span>${encodeHtml(f.label)}</span>
                    ${uiPrefs.exportFont === f.key ? SVG.checkSm : ''}
                  </button>
                `).join('')}
              </div>
            </div>
          </div>
          <div class="jzj-exp-row">
            <span class="jzj-exp-lbl">打码</span>
            <div class="jzj-exp-pills">
              ${EXPORT_MASK_MODES.map(m => `<button type="button" class="jzj-exp-pill ${uiPrefs.exportMaskMode === m.key ? 'is-on' : ''}" data-exp-mask="${m.key}">${m.label}</button>`).join('')}
            </div>
          </div>
          <div class="jzj-exp-row jzj-exp-mask-row ${uiPrefs.exportMaskMode !== 'none' ? 'is-show' : ''}" data-exp-mask-row>
            <span class="jzj-exp-lbl">词条</span>
            <input type="text" class="jzj-exp-input" data-exp-mask-input value="${encodeHtml(initMaskTerms.join(' '))}" placeholder="需打码的人名，空格分隔…" />
          </div>
          <div class="jzj-exp-row">
            <span class="jzj-exp-lbl">版式</span>
            <div class="jzj-exp-pills">
              <button type="button" class="jzj-exp-pill ${uiPrefs.exportFramed ? 'is-on' : ''}" data-exp-opt="frame">外框</button>
              <button type="button" class="jzj-exp-pill ${uiPrefs.exportAlignLeft ? 'is-on' : ''}" data-exp-opt="left">左齐</button>
              <button type="button" class="jzj-exp-pill ${uiPrefs.exportShowHeader ? 'is-on' : ''}" data-exp-opt="head">眉标</button>
            </div>
            <div class="jzj-fs-ctrl jzj-fs-ctrl--exp">
              <button type="button" class="jzj-fs-step" data-exp-fs="-1" ${uiPrefs.exportFontSize <= 12 ? 'disabled' : ''} title="缩小存图字号">A-</button>
              <span class="jzj-fs-val" data-exp-fs-val>${uiPrefs.exportFontSize}</span>
              <button type="button" class="jzj-fs-step" data-exp-fs="1" ${uiPrefs.exportFontSize >= 20 ? 'disabled' : ''} title="放大存图字号">A+</button>
            </div>
          </div>
          <div class="jzj-exp-row">
            <span class="jzj-exp-lbl">显示</span>
            <div class="jzj-exp-pills">
              <button type="button" class="jzj-exp-pill ${uiPrefs.exportShowNote ? 'is-on' : ''}" data-exp-opt="note">随记</button>
              <button type="button" class="jzj-exp-pill ${uiPrefs.exportShowTags ? 'is-on' : ''}" data-exp-opt="tags">标签</button>
              <button type="button" class="jzj-exp-pill ${uiPrefs.exportShowProgress ? 'is-on' : ''}" data-exp-opt="prog">进度条</button>
              <button type="button" class="jzj-exp-pill ${uiPrefs.exportShowQuoteColor ? 'is-on' : ''}" data-exp-opt="quote">台词色</button>
            </div>
            <button type="button" class="jzj-rd-btn jzj-rd-btn--pri" data-rd-png>${SVG.download}<span>导出长图</span></button>
          </div>
        </div>
        <div class="jzj-exp-act">
          <button type="button" class="jzj-exp-fold-btn" data-exp-fold title="展开存图设置">
            <span class="jzj-exp-fold-ico">${SVG.chevD}</span>
            <span style="flex-shrink:0;">展开设置</span>
            <span class="jzj-exp-sum" data-exp-sum>${encodeHtml(buildExpSummary())}</span>
          </button>
          <button type="button" class="jzj-rd-btn jzj-rd-btn--pri" data-rd-png>${SVG.download}<span>导出长图</span></button>
        </div>
      </div>
    `;

    bodyEl.className = editMode ? 'jzj-rd-body is-edit-ws' : 'jzj-rd-body';
    bodyEl.removeAttribute('data-exp-theme');
    bodyEl.innerHTML = bodyInnerHtml;
    bodyEl.scrollTop = Number.isFinite(preserveScrollTop) ? preserveScrollTop : 0;

    footEl.innerHTML = editMode ? `
      <button type="button" class="jzj-rd-nav" data-rd-edit-cancel>取消</button>
      <button type="button" class="jzj-rd-nav jzj-rd-nav--pri" data-rd-edit-save>保存修改</button>
    ` : `
      <button type="button" class="jzj-rd-nav" data-rd-prev ${!hasPrev ? 'disabled' : ''}>${SVG.chevL}<span>上一条</span></button>
      <button type="button" class="jzj-rd-nav" data-rd-next ${!hasNext ? 'disabled' : ''}><span>下一条</span>${SVG.chevR}</button>
    `;

    const wasReaderOpen = modal.classList.contains('is-open');
    state.readerOpen = true;
    if (!wasReaderOpen) {
      applySkinTokens({ checkFresh: true });
      modal.classList.add('is-open');
      syncBackdropBlurPause();
      bindViewportSync(modal, 'reader');
      applyBannerVisuals({ immediatePan: true });
    } else {
      applyBannerVisuals();
    }
    processReaderFloorImages(modal, clip.images);
    if (!editMode) scheduleAdjacentClipsPrefetch(activeList, curIdx);
    const expBar = modal.querySelector('[data-rd-exp-bar]');
    const photoBar = modal.querySelector('[data-rd-photo-bar]');
    const expBtn = modal.querySelector('[data-rd-export]');
    const photoBtn = modal.querySelector('[data-rd-photo]');
    const fontMenu = modal.querySelector('[data-exp-font-menu]');
    const fontLbl = modal.querySelector('[data-exp-font-lbl]');
    const maskRow = modal.querySelector('[data-exp-mask-row]');
    const maskInput = modal.querySelector('[data-exp-mask-input]');
    const expSumEl = modal.querySelector('[data-exp-sum]');
    const rdAaBtn = modal.querySelector('[data-rd-aa]');
    const rdAaBar = modal.querySelector('[data-rd-aa-bar]');
    const rdFontMenu = modal.querySelector('[data-rd-font-menu]');
    const rdFontLbl = modal.querySelector('[data-rd-font-lbl]');
    const closeAaBar = () => {
      rdAaBar?.classList.remove('is-open');
      rdAaBtn?.classList.remove('is-on');
      rdFontMenu?.classList.remove('is-open');
    };
    const closePhotoBar = () => {
      photoBar?.classList.remove('is-open');
      photoBtn?.classList.toggle('is-on', Boolean(photo));
    };

    const syncExpFoldUi = () => {
      if (!expBar) return;
      expBar.classList.toggle('is-collapsed', Boolean(state.expBarCollapsed));
      if (state.expBarCollapsed) fontMenu?.classList.remove('is-open');
      if (expSumEl) expSumEl.textContent = buildExpSummary();
    };

    if (Number.isFinite(preserveScrollTop) && bodyEl) {
      bodyEl.scrollTop = preserveScrollTop;
    }

    const getCurMaskTerms = () => (maskInput ? parseMaskTerms(maskInput.value) : initMaskTerms);

    const syncReaderPhotoPan = nextPos => {
      const pVal = clampPosY(nextPos, 25);
      const heroWrap = bodyEl?.querySelector('[data-clip-hero]');
      const heroImg = bodyEl?.querySelector('[data-clip-hero-img]');
      const wideImg = bodyEl?.querySelector('[data-clip-wide-img]');
      if (heroWrap && heroImg) {
        const isPrev = bodyEl?.classList.contains('is-export-preview');
        syncImgVerticalPan(heroImg, heroWrap, pVal, isPrev ? 380 : 360);
      }
      if (wideImg) {
        wideImg.style.objectPosition = `center ${pVal}%`;
      }
    };
    if (photo) syncReaderPhotoPan(posY);

    const syncReaderPhotoOpacity = nextOp => {
      const opVal = clampPhotoOpacity(nextOp, 88);
      const heroImg = bodyEl?.querySelector('[data-clip-hero-img]');
      if (heroImg) heroImg.style.opacity = (opVal / 100).toFixed(2);
    };

    const phPosRange = modal.querySelector('[data-ph-pos]');
    const phPosVal = modal.querySelector('[data-ph-pos-val]');
    if (phPosRange) {
      syncRangeFill(phPosRange);
      phPosRange.addEventListener('input', () => {
        syncRangeFill(phPosRange);
        const v = clampPosY(phPosRange.value, 25);
        if (phPosVal) phPosVal.textContent = `${v}%`;
        clip.photoPosY = v;
        syncReaderPhotoPan(v);
      });
      phPosRange.addEventListener('change', async () => {
        if (!(await ensureClipHydratedForSave(clip, 'photoPosY'))) return;
        clip.photoPosY = clampPosY(phPosRange.value, 25);
        clip.updatedAt = Date.now();
        await putClipDB(clip);
      });
    }

    const phOpRow = modal.querySelector('[data-ph-op-row]');
    const phOpRange = modal.querySelector('[data-ph-op]');
    const phOpVal = modal.querySelector('[data-ph-op-val]');
    if (phOpRange) {
      syncRangeFill(phOpRange);
      phOpRange.addEventListener('input', () => {
        syncRangeFill(phOpRange);
        const v = clampPhotoOpacity(phOpRange.value, 88);
        if (phOpVal) phOpVal.textContent = `${v}%`;
        clip.photoOpacity = v;
        syncReaderPhotoOpacity(v);
      });
      phOpRange.addEventListener('change', async () => {
        if (!(await ensureClipHydratedForSave(clip, 'photoOpacity'))) return;
        clip.photoOpacity = clampPhotoOpacity(phOpRange.value, 88);
        clip.updatedAt = Date.now();
        await putClipDB(clip);
      });
    }

    const applyLivePreview = () => {
      if (!bodyEl || !expBar) return;
      const on = expBar.classList.contains('is-open');
      const paper = bodyEl.querySelector('[data-rd-paper]');
      const eyebrowEl = bodyEl.querySelector('[data-rd-eyebrow-wrap]');
      const tagsEl = bodyEl.querySelector('[data-rd-tags-wrap]');
      const noteEl = bodyEl.querySelector('[data-rd-note-wrap]');
      const progEl = bodyEl.querySelector('[data-rd-prog-wrap]');
      bodyEl.classList.toggle('is-export-preview', on);
      bodyEl.classList.toggle('is-unframed', on && !uiPrefs.exportFramed);
      bodyEl.classList.toggle('is-align-left', on && uiPrefs.exportAlignLeft);
      bodyEl.classList.toggle('is-quote-on', on && Boolean(uiPrefs.exportShowQuoteColor));
      bodyEl.dataset.expTheme = uiPrefs.exportTheme || 'rosemilk';
      expBtn?.classList.toggle('is-on', on);
      if (!on) {
        fontMenu?.classList.remove('is-open');
        expPaletteSigMap.delete(bodyEl);
        if (paper) {
          expMaskSigMap.delete(paper);
          restoreMaskedNodes(paper);
          paper.classList.remove('jzj-has-exp-font', 'is-no-head');
          paper.classList.toggle('is-has-tags', Boolean(chipsHtml));
          paper.classList.toggle('is-has-note', Boolean(rdNoteHtml));
          paper.style.removeProperty('--exp-font');
          applyReadingTypographyToDom(bodyEl, paper);
        }
        if (eyebrowEl) eyebrowEl.style.display = '';
        if (tagsEl) tagsEl.style.display = '';
        if (noteEl) noteEl.style.display = '';
        if (photo) syncReaderPhotoPan(clip.photoPosY);
        return;
      }
      const epCur = resolveExportPalette(uiPrefs.exportTheme);
      const palSig = `${uiPrefs.exportTheme}|${epCur.cardBg}|${epCur.outerBg}|${epCur.text}|${epCur.accent}|${epCur.quote || ''}`;
      if (expPaletteSigMap.get(bodyEl) !== palSig) {
        expPaletteSigMap.set(bodyEl, palSig);
        applyExportCssVars(bodyEl, epCur);
        applyExportCssVars(expBar, epCur);
      }
      const chosenFont = getAvailableExportFonts().find(f => f.key === uiPrefs.exportFont);
      if (paper) {
        applyReadingTypographyToDom(bodyEl, paper);
        const swapSeq = (fontSwapSeqMap.get(paper) || 0) + 1;
        fontSwapSeqMap.set(paper, swapSeq);

        paper.classList.toggle('is-no-head', !uiPrefs.exportShowHeader);
        paper.classList.toggle('is-has-tags', Boolean(chipsHtml && uiPrefs.exportShowTags));
        paper.classList.toggle('is-has-note', Boolean(rdNoteHtml && uiPrefs.exportShowNote));
        paper.classList.toggle('is-has-prog', Boolean(uiPrefs.exportShowProgress));
        const nextFs = `${uiPrefs.exportFontSize}px`;
        if (paper.style.getPropertyValue('--exp-fs') !== nextFs) {
          paper.style.setProperty('--exp-fs', nextFs);
        }

        // 仅在打码模式或词条实际变化时才操作文本节点，切换字体/字号/版式零 DOM 拆建与重绘闪烁
        const curTerms = getCurMaskTerms();
        const nextMaskSig = `${uiPrefs.exportMaskMode || 'none'}\u0000${curTerms.join('\u0001')}`;
        if (expMaskSigMap.get(paper) !== nextMaskSig) {
          expMaskSigMap.set(paper, nextMaskSig);
          applyMaskInPlace(paper, curTerms, uiPrefs.exportMaskMode);
        }

        const fallbackRd = (!chosenFont?.stack && uiPrefs.readingFont && uiPrefs.readingFont !== 'inherit')
          ? getAvailableExportFonts().find(f => f.key === uiPrefs.readingFont)
          : null;
        const effChosen = chosenFont?.stack ? chosenFont : fallbackRd;
        const liveChatP = doc.querySelector('#chat .mes_text p') || doc.querySelector('#chat .mes_text');
        const effPreviewStack = effChosen?.stack || (liveChatP ? hostWin.getComputedStyle(liveChatP).fontFamily : '');
        if (effPreviewStack) {
          const sample = paper.textContent || '';
          if (!effChosen?.stack || isExportFontReadySync(effChosen, sample)) {
            paper.classList.add('jzj-has-exp-font');
            if (paper.style.getPropertyValue('--exp-font') !== effPreviewStack) {
              paper.style.setProperty('--exp-font', effPreviewStack);
            }
          } else {
            // 首次加载未缓存的网络字体时保持原字体显示，等字形分片就绪后再原子替换，彻底消除 FOIT 闪白与二次重排
            void ensureExportFontLoaded(effChosen, sample).then(() => {
              if (fontSwapSeqMap.get(paper) !== swapSeq || !paper.isConnected || !bodyEl.classList.contains('is-export-preview')) return;
              paper.classList.add('jzj-has-exp-font');
              if (paper.style.getPropertyValue('--exp-font') !== effPreviewStack) {
                paper.style.setProperty('--exp-font', effPreviewStack);
              }
            });
          }
        } else {
          paper.classList.remove('jzj-has-exp-font');
          paper.style.removeProperty('--exp-font');
        }
      }
      maskRow?.classList.toggle('is-show', uiPrefs.exportMaskMode !== 'none');
      if (eyebrowEl) eyebrowEl.style.display = uiPrefs.exportShowHeader ? '' : 'none';
      if (tagsEl) tagsEl.style.display = uiPrefs.exportShowTags ? '' : 'none';
      if (noteEl) noteEl.style.display = uiPrefs.exportShowNote ? '' : 'none';
      if (progEl) progEl.style.display = uiPrefs.exportShowProgress ? '' : 'none';
      if (expSumEl) expSumEl.textContent = buildExpSummary();
      if (photo) syncReaderPhotoPan(clip.photoPosY);
    };

    if (expBar) applyExportCssVars(expBar, resolveExportPalette(uiPrefs.exportTheme));
    if (!editMode) {
      const initPaper = bodyEl?.querySelector('[data-rd-paper]');
      if (initPaper) applyReadingTypographyToDom(bodyEl, initPaper);
    }
    if (openExpBar) {
      if (openPhotoBar) {
        state.expBarCollapsed = true;
        syncExpFoldUi();
      }
      applyLivePreview();
    }

    modal.querySelectorAll('[data-rd-aa], [data-rd-fs], [data-exp-fs], [data-rd-clean], [data-exp-fold], [data-rd-align], [data-rd-font-toggle]').forEach(b => {
      b.addEventListener('pointerdown', ev => ev.preventDefault());
      b.addEventListener('mousedown', ev => ev.preventDefault());
    });

    bindReaderHorizontalSwipe(
      bodyEl,
      (!editMode && hasPrev) ? () => { void openReaderModal(activeList[curIdx - 1], activeList); } : null,
      (!editMode && hasNext) ? () => { void openReaderModal(activeList[curIdx + 1], activeList); } : null,
    );

    const handleSetSinglePhoto = async file => {
      if (!file) return;
      if (!(await ensureClipHydratedForSave(clip, 'setSinglePhoto'))) return;
      const prevSnap = cloneClipPlainSnapshot(clip);
      let mutated = false;
      try {
        const comp = await compressImageSource(file, 1080, 0.85);
        const hadPhoto = Boolean(getClipCustomPhoto(clip));
        mutated = true;
        clip.customImage = comp.dataUrl;
        clip.photoLayout = hadPhoto ? resolvePhotoLayout(true, clip.photoLayout) : 'header';
        clip.photoPosY = 25;
        clip.photoOpacity = 88;
        clip.updatedAt = Date.now();
        await putClipDB(clip);
        upsertClipInMemoryState(clip);
        notifier?.success?.(hadPhoto ? '配图已更换' : '已添加配图');
        const wasExp = Boolean(expBar?.classList.contains('is-open'));
        const curScroll = bodyEl ? bodyEl.scrollTop : 0;
        void openReaderModal(clip, activeList, { editMode: false, openPhotoBar: true, openExpBar: wasExp, preserveScrollTop: curScroll });
      } catch (err) {
        if (mutated) restoreClipFromSnapshot(clip, prevSnap);
        logger.error('[JianZouJi] photo save/decode failed:', err);
        notifier?.error?.(mutated ? '配图保存失败，已恢复原状态' : '图片格式暂不支持，请换一张 JPG/PNG/WebP 试试');
      }
    };

    let paintEditCasts = null;
    let paintEditTags = null;
    let commitInlineCast = null;
    let commitInlineTag = null;
    let rdeBws = null;
    let syncRdeNoteHeight = null;
    let savingInlineEdit = false;
    let rdeCastExpanded = false;
    let rdeTagExpanded = false;

    if (editMode) {
      const edTitle = modal.querySelector('[data-rde-title]');
      const edNote = modal.querySelector('[data-rde-note]');
      const edCasts = modal.querySelector('[data-rde-casts]');
      const edTags = modal.querySelector('[data-rde-tags]');
      const edNewCast = modal.querySelector('[data-rde-new-cast]');
      const edNewTag = modal.querySelector('[data-rde-new-tag]');
      const edSecLbl = modal.querySelector('[data-rde-sec-lbl]');
      const edSecToggle = modal.querySelector('[data-rde-sec-toggle]');

      if (edSecToggle) {
        edSecToggle.addEventListener('pointerdown', ev => ev.preventDefault());
        edSecToggle.addEventListener('mousedown', ev => ev.preventDefault());
      }

      syncRdeNoteHeight = bindAutoGrowNote(edNote);

      const markDirty = () => { state.readingEditDirty = true; };
      const syncEdSecCount = () => {
        if (edSecLbl) edSecLbl.textContent = formatRdeSecSummary(selectedCasts.size + selectedTags.size, edNote?.value || '');
      };
      edTitle?.addEventListener('input', markDirty);
      edTitle?.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' && !ev.isComposing && ev.keyCode !== 229) { ev.preventDefault(); edTitle.blur(); }
      });
      edNote?.addEventListener('input', () => { markDirty(); syncEdSecCount(); });

      rdeBws = bindBodyEditWorkspace({
        rootEl: modal,
        initialParas: rdeInitParas,
        initialPickedSet: rdeSeedPicked,
        initialHtml: displayHtml,
        refDomHtml: cleanRawHtml,
        getPreservedImgsHtml: () => rdePreservedImgsHtml,
        initialTab: rdeStartTab,
        protectManualTextOnFirstPick: Boolean(rdeSeed.excerptState?.mode === 'text' && clip.editedAt),
        wasPreviouslyModified: Boolean(clip.editedAt),
        onDirty: markDirty,
        onExcerptTitleChange: plainSel => {
          if (edTitle) edTitle.placeholder = suggestDefaultTitle(plainSel, clip.messageId);
        },
      });

      paintEditCasts = () => {
        syncEdSecCount();
        if (!edCasts) return;
        const cRow = modal.querySelector('[data-rde-cast-row]');
        if (!castRoster.length) {
          edCasts.classList.add('is-empty');
          edCasts.innerHTML = '';
          if (cRow?.classList.contains('is-collapsed')) cRow.classList.remove('is-collapsed');
          return;
        }
        edCasts.classList.remove('is-empty');
        const ordered = orderChipsSelectedFirst(castRoster, selectedCasts);
        const visLimit = Math.max(CHIP_FOLD_LIMIT, selectedCasts.size);
        const needFold = ordered.length > visLimit;
        const shown = (needFold && !rdeCastExpanded) ? ordered.slice(0, visLimit) : ordered;
        const addOpen = Boolean(cRow && !cRow.classList.contains('is-collapsed'));
        let tail = '';
        if (needFold && !rdeCastExpanded) {
          tail = `<button type="button" class="jzj-ed-tail-btn jzj-ed-tail-btn--fold" data-rde-fold-cast><span>展开</span>${SVG.chevD}</button>`;
        } else {
          tail = `<button type="button" class="jzj-ed-tail-btn ${addOpen ? 'is-on' : ''}" data-rde-toggle-cast>${SVG.plusSm}<span>人物</span></button>`;
          if (needFold) tail += `<button type="button" class="jzj-ed-tail-btn jzj-ed-tail-btn--fold" data-rde-fold-cast><span>收起</span>${SVG.chevU}</button>`;
        }
        edCasts.innerHTML = shown.map(n => `<button type="button" class="jzj-rde-chip jzj-rde-chip--cast ${selectedCasts.has(n) ? 'is-on' : ''}" data-rde-cast="${encodeHtml(n)}">${SVG.userSm}<span>${encodeHtml(n)}</span></button>`).join('') + tail;
      };
      paintEditTags = () => {
        syncEdSecCount();
        if (!edTags) return;
        const tRow = modal.querySelector('[data-rde-tag-row]');
        if (!tagRoster.length) {
          edTags.classList.add('is-empty');
          edTags.innerHTML = '';
          if (tRow?.classList.contains('is-collapsed')) tRow.classList.remove('is-collapsed');
          return;
        }
        edTags.classList.remove('is-empty');
        const ordered = orderChipsSelectedFirst(tagRoster, selectedTags);
        const visLimit = Math.max(CHIP_FOLD_LIMIT, selectedTags.size);
        const needFold = ordered.length > visLimit;
        const shown = (needFold && !rdeTagExpanded) ? ordered.slice(0, visLimit) : ordered;
        const addOpen = Boolean(tRow && !tRow.classList.contains('is-collapsed'));
        let tail = '';
        if (needFold && !rdeTagExpanded) {
          tail = `<button type="button" class="jzj-ed-tail-btn jzj-ed-tail-btn--fold" data-rde-fold-tag><span>展开</span>${SVG.chevD}</button>`;
        } else {
          tail = `<button type="button" class="jzj-ed-tail-btn ${addOpen ? 'is-on' : ''}" data-rde-toggle-tag>${SVG.plusSm}<span>标签</span></button>`;
          if (needFold) tail += `<button type="button" class="jzj-ed-tail-btn jzj-ed-tail-btn--fold" data-rde-fold-tag><span>收起</span>${SVG.chevU}</button>`;
        }
        edTags.innerHTML = shown.map(t => `<button type="button" class="jzj-rde-chip ${selectedTags.has(t) ? 'is-on' : ''}" data-rde-tag="${encodeHtml(t)}">#${encodeHtml(t)}</button>`).join('') + tail;
      };
      paintEditCasts();
      paintEditTags();

      commitInlineCast = () => {
        const items = parseTagString(edNewCast?.value || '');
        if (!items.length) return;
        addCardCastNames(cardKey, items);
        items.forEach(n => { if (!castRoster.includes(n)) castRoster.push(n); selectedCasts.add(n); });
        if (edNewCast) edNewCast.value = '';
        markDirty();
        paintEditCasts();
      };
      commitInlineTag = () => {
        const items = parseTagString(edNewTag?.value || '');
        if (!items.length) return;
        addGeneralTagNames(items);
        items.forEach(t => { if (!tagRoster.includes(t)) tagRoster.push(t); selectedTags.add(t); });
        if (edNewTag) edNewTag.value = '';
        markDirty();
        paintEditTags();
      };
      [modal.querySelector('[data-rde-add-cast]'), modal.querySelector('[data-rde-add-tag]')].forEach(b => {
        if (!b) return;
        b.addEventListener('pointerdown', ev => ev.preventDefault());
        b.addEventListener('mousedown', ev => ev.preventDefault());
      });
      edNewCast?.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' && !ev.isComposing && ev.keyCode !== 229) { ev.preventDefault(); commitInlineCast(); }
      });
      edNewTag?.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' && !ev.isComposing && ev.keyCode !== 229) { ev.preventDefault(); commitInlineTag(); }
      });
    }

    modal.onclick = async e => {
      e.stopPropagation();
      if (rdFontMenu?.classList.contains('is-open') && !e.target.closest('[data-rd-font-toggle], [data-rd-font-menu]')) {
        rdFontMenu.classList.remove('is-open');
      }
      if (fontMenu?.classList.contains('is-open') && !e.target.closest('[data-exp-font-toggle], [data-exp-font-menu]')) {
        fontMenu.classList.remove('is-open');
      }
      if (e.target === modal || e.target.closest('[data-rd-close]')) {
        if (editMode) {
          if (await confirmDiscardEditIfDirty()) void openReaderModal(clip, activeList, { editMode: false });
        } else {
          closeReaderModal();
        }
        return;
      }

      if (editMode) {
        if (rdeBws?.handleClick(e.target)) return;
        if (e.target.closest('[data-rde-sec-toggle]')) {
          const sec = modal.querySelector('[data-rde-sec]');
          sec?.classList.toggle('is-collapsed');
          if (sec && !sec.classList.contains('is-collapsed')) syncRdeNoteHeight?.();
          return;
        }
        if (e.target.closest('[data-rde-fold-cast]')) {
          rdeCastExpanded = !rdeCastExpanded;
          const r = modal.querySelector('[data-rde-cast-row]');
          if (!rdeCastExpanded && r && !r.classList.contains('is-collapsed')) r.classList.add('is-collapsed');
          paintEditCasts?.();
          return;
        }
        if (e.target.closest('[data-rde-fold-tag]')) {
          rdeTagExpanded = !rdeTagExpanded;
          const r = modal.querySelector('[data-rde-tag-row]');
          if (!rdeTagExpanded && r && !r.classList.contains('is-collapsed')) r.classList.add('is-collapsed');
          paintEditTags?.();
          return;
        }
        if (e.target.closest('[data-rde-toggle-cast]')) {
          const r = modal.querySelector('[data-rde-cast-row]');
          const open = Boolean(r?.classList.contains('is-collapsed'));
          r?.classList.toggle('is-collapsed', !open);
          paintEditCasts?.();
          if (open) modal.querySelector('[data-rde-new-cast]')?.focus({ preventScroll: true });
          return;
        }
        if (e.target.closest('[data-rde-toggle-tag]')) {
          const r = modal.querySelector('[data-rde-tag-row]');
          const open = Boolean(r?.classList.contains('is-collapsed'));
          r?.classList.toggle('is-collapsed', !open);
          paintEditTags?.();
          if (open) modal.querySelector('[data-rde-new-tag]')?.focus({ preventScroll: true });
          return;
        }
        if (e.target.closest('[data-rd-edit-cancel]')) {
          if (await confirmDiscardEditIfDirty()) void openReaderModal(clip, activeList, { editMode: false });
          return;
        }
        const cb = e.target.closest('[data-rde-cast]');
        if (cb) {
          const v = cb.getAttribute('data-rde-cast');
          if (selectedCasts.has(v)) selectedCasts.delete(v); else selectedCasts.add(v);
          state.readingEditDirty = true;
          paintEditCasts?.();
          return;
        }
        const tb = e.target.closest('[data-rde-tag]');
        if (tb) {
          const v = tb.getAttribute('data-rde-tag');
          if (selectedTags.has(v)) selectedTags.delete(v); else selectedTags.add(v);
          state.readingEditDirty = true;
          paintEditTags?.();
          return;
        }
        if (e.target.closest('[data-rde-add-cast]')) { commitInlineCast?.(); modal.querySelector('[data-rde-new-cast]')?.focus({ preventScroll: true }); return; }
        if (e.target.closest('[data-rde-add-tag]')) { commitInlineTag?.(); modal.querySelector('[data-rde-new-tag]')?.focus({ preventScroll: true }); return; }
        if (e.target.closest('[data-rd-edit-save]')) {
          if (savingInlineEdit) return;
          const res = rdeBws ? rdeBws.resolveResult() : { modified: false };
          if (res.error) {
            notifier?.warning?.(res.error);
            return;
          }
          savingInlineEdit = true;
          const prevInlineSnap = cloneClipPlainSnapshot(clip);
          try {
            commitInlineCast?.();
            commitInlineTag?.();
            const edTitle = modal.querySelector('[data-rde-title]');
            const edNote = modal.querySelector('[data-rde-note]');
            let fallbackPlain = extractCleanPlainText(cleanRawHtml);
            if (res.modified) {
              fallbackPlain = res.plainText;
              clip.messageHtml = res.html;
              clip.message = res.rawText;
              clip.previewText = res.plainText.slice(0, PREVIEW_MAX_LEN);
              clip.editedAt = res.isFullRestored ? null : Date.now();
              if (res.excerptParas?.length) clip.excerptParas = res.excerptParas;
              if (res.excerptState) clip.excerptState = res.excerptState;
            } else if (res.excerptParas?.length && !Array.isArray(clip.excerptParas)) {
              clip.excerptParas = res.excerptParas;
              if (res.excerptState) clip.excerptState = res.excerptState;
            }
            clip.title = String(edTitle?.value || '').trim() || suggestDefaultTitle(fallbackPlain, clip.messageId);
            clip.note = String(edNote?.value || '').trim();
            clip.castTags = Array.from(selectedCasts);
            clip.tags = Array.from(selectedTags);
            clip.updatedAt = Date.now();
            upsertClipInMemoryState(clip);
            state.readingEditDirty = false;
            void openReaderModal(clip, activeList, { editMode: false });
            await putClipDB(clip);
            notifier?.success?.('片段已保存');
          } catch (err) {
            restoreClipFromSnapshot(clip, prevInlineSnap);
            upsertClipInMemoryState(clip);
            void openReaderModal(clip, activeList, { editMode: false });
            logger.error('[JianZouJi] save inline edit failed:', err);
            notifier?.error?.('保存失败，已回滚原内容');
          } finally {
            savingInlineEdit = false;
          }
        }
        return;
      }

      if (e.target.closest('[data-rd-photo]')) {
        if (!photo) {
          const picked = await pickSingleImageFile(ID.photoFile);
          if (picked) await handleSetSinglePhoto(picked);
          return;
        }
        const nextOpen = !photoBar?.classList.contains('is-open');
        if (nextOpen) {
          closeAaBar();
          if (expBar?.classList.contains('is-open') && !state.expBarCollapsed) {
            state.expBarCollapsed = true;
            syncExpFoldUi();
          }
        }
        photoBar?.classList.toggle('is-open', nextOpen);
        photoBtn?.classList.toggle('is-on', nextOpen || Boolean(photo));
        return;
      }

      if (e.target.closest('[data-ph-replace]')) {
        const picked = await pickSingleImageFile(ID.photoFile);
        if (picked) await handleSetSinglePhoto(picked);
        return;
      }

      if (e.target.closest('[data-ph-rm]')) {
        if (!(await ensureClipHydratedForSave(clip, 'removePhoto'))) return;
        const prevSnap = cloneClipPlainSnapshot(clip);
        clip.customImage = '';
        clip.photoLayout = 'header';
        clip.photoPosY = 25;
        clip.photoOpacity = 88;
        clip.updatedAt = Date.now();
        try {
          await putClipDB(clip);
          upsertClipInMemoryState(clip);
          const wasExp = Boolean(expBar?.classList.contains('is-open'));
          const curScroll = bodyEl ? bodyEl.scrollTop : 0;
          notifier?.info?.('已移除配图');
          void openReaderModal(clip, activeList, { editMode: false, openPhotoBar: false, openExpBar: wasExp, preserveScrollTop: curScroll });
        } catch (err) {
          restoreClipFromSnapshot(clip, prevSnap);
          logger.error('[JianZouJi] remove photo failed:', err);
          notifier?.error?.('移除配图失败，已恢复原状态');
        }
        return;
      }

      const phLayoutBtn = e.target.closest('[data-ph-layout]');
      if (phLayoutBtn) {
        if (!(await ensureClipHydratedForSave(clip, 'photoLayout'))) return;
        const curPhoto = getClipCustomPhoto(clip);
        if (!curPhoto) return;
        const resolved = resolvePhotoLayout(true, phLayoutBtn.getAttribute('data-ph-layout') || 'header');
        if (clip.photoLayout === resolved) return;
        clip.photoLayout = resolved;
        clip.updatedAt = Date.now();
        await putClipDB(clip);

        modal.querySelectorAll('[data-ph-layout]').forEach(b => {
          b.classList.toggle('is-on', b.getAttribute('data-ph-layout') === resolved);
        });
        phOpRow?.classList.toggle('is-hidden', resolved === 'wide');
        if (resolved === 'header' && phOpRange) syncRangeFill(phOpRange);
        const bannerLayer = modal.querySelector('.jzj-banner-layer');
        if (bannerLayer) {
          bannerLayer.dataset.suppressed = resolved === 'header' ? '1' : '0';
          applyBannerVisuals();
        }
        const paper = bodyEl?.querySelector('[data-rd-paper]');
        if (paper) {
          paper.querySelector('[data-clip-hero]')?.remove();
          paper.querySelector('.jzj-photo-wide')?.remove();
          const built = buildClipPhotoSectionsHtml(clip);
          paper.classList.toggle('is-has-hero', Boolean(built.heroHtml));
          paper.classList.toggle('is-has-wide', Boolean(built.frameHtml));
          if (built.heroHtml) {
            paper.insertAdjacentHTML('afterbegin', built.heroHtml);
          } else if (built.frameHtml) {
            const anchor = paper.querySelector('[data-rd-tags-wrap]') || paper.querySelector('.jzj-rd-title');
            if (anchor) anchor.insertAdjacentHTML('afterend', built.frameHtml);
          }
          syncReaderPhotoPan(clip.photoPosY);
        }
        return;
      }

      const cleanBtn = e.target.closest('[data-rd-clean]');
      if (cleanBtn) {
        uiPrefs.hideBeautify = !uiPrefs.hideBeautify;
        savePrefs();
        cleanBtn.classList.toggle('is-on', uiPrefs.hideBeautify);
        cleanBtn.textContent = uiPrefs.hideBeautify ? '纯文' : '样式';
        const msgBox = modal.querySelector('.jzj-rd-msg');
        if (msgBox) {
          const st = bodyEl ? bodyEl.scrollTop : 0;
          msgBox.innerHTML = uiPrefs.hideBeautify ? stripBeautifyHtml(cleanRawHtml, uneditedRawMsg) : cleanRawHtml;
          processReaderFloorImages(modal, clip.images);
          applyLivePreview();
          if (bodyEl) bodyEl.scrollTop = st;
        }
        return;
      }

      if (e.target.closest('[data-rd-aa]')) {
        const nextOpen = !rdAaBar?.classList.contains('is-open');
        if (nextOpen) {
          closePhotoBar();
          if (expBar?.classList.contains('is-open')) {
            expBar.classList.remove('is-open');
            applyLivePreview();
          }
        } else {
          rdFontMenu?.classList.remove('is-open');
        }
        rdAaBar?.classList.toggle('is-open', Boolean(nextOpen));
        rdAaBtn?.classList.toggle('is-on', Boolean(nextOpen));
        return;
      }

      const rdAlignBtn = e.target.closest('[data-rd-align]');
      if (rdAlignBtn) {
        uiPrefs.readingAlignLeft = rdAlignBtn.getAttribute('data-rd-align') === 'left';
        savePrefs();
        modal.querySelectorAll('[data-rd-align]').forEach(b => {
          b.classList.toggle('is-on', (b.getAttribute('data-rd-align') === 'left') === uiPrefs.readingAlignLeft);
        });
        const paper = bodyEl?.querySelector('[data-rd-paper]');
        if (paper) applyReadingTypographyToDom(bodyEl, paper);
        return;
      }

      if (e.target.closest('[data-rd-font-toggle]')) {
        toggleReaderFontMenu(rdFontMenu);
        return;
      }

      const rdFontOpt = e.target.closest('[data-rd-font-pick]');
      if (rdFontOpt) {
        const nextKey = rdFontOpt.getAttribute('data-rd-font-pick') || 'inherit';
        uiPrefs.readingFont = nextKey;
        savePrefs();
        const chosen = exportFonts.find(f => f.key === nextKey) || exportFonts[0];
        if (rdFontLbl) rdFontLbl.textContent = chosen.label;
        rdFontMenu?.querySelectorAll('[data-rd-font-pick]').forEach(opt => {
          const on = opt.getAttribute('data-rd-font-pick') === nextKey;
          opt.classList.toggle('is-on', on);
          const sp = opt.querySelector('span')?.textContent || '';
          opt.innerHTML = `<span>${encodeHtml(sp)}</span>${on ? SVG.checkSm : ''}`;
        });
        rdFontMenu?.classList.remove('is-open');
        const paper = bodyEl?.querySelector('[data-rd-paper]');
        if (paper) applyReadingTypographyToDom(bodyEl, paper);
        return;
      }

      const fsBtn = e.target.closest('[data-rd-fs]');
      if (fsBtn) {
        uiPrefs.readingFontSize = Math.max(13, Math.min(20, uiPrefs.readingFontSize + (Number(fsBtn.getAttribute('data-rd-fs')) || 0)));
        savePrefs();
        modal.querySelector('[data-rd-paper]')?.style.setProperty('--jzj-fs', `${uiPrefs.readingFontSize}px`);
        modal.querySelectorAll('[data-rd-fs-val]').forEach(el => { el.textContent = String(uiPrefs.readingFontSize); });
        modal.querySelectorAll('[data-rd-fs]').forEach(btn => {
          const d = Number(btn.getAttribute('data-rd-fs'));
          btn.disabled = (d < 0 && uiPrefs.readingFontSize <= 13) || (d > 0 && uiPrefs.readingFontSize >= 20);
        });
        return;
      }

      const expFsBtn = e.target.closest('[data-exp-fs]');
      if (expFsBtn) {
        uiPrefs.exportFontSize = Math.max(12, Math.min(20, uiPrefs.exportFontSize + (Number(expFsBtn.getAttribute('data-exp-fs')) || 0)));
        savePrefs();
        modal.querySelector('[data-rd-paper]')?.style.setProperty('--exp-fs', `${uiPrefs.exportFontSize}px`);
        modal.querySelectorAll('[data-exp-fs-val]').forEach(el => { el.textContent = String(uiPrefs.exportFontSize); });
        modal.querySelectorAll('[data-exp-fs]').forEach(btn => {
          const d = Number(btn.getAttribute('data-exp-fs'));
          btn.disabled = (d < 0 && uiPrefs.exportFontSize <= 12) || (d > 0 && uiPrefs.exportFontSize >= 20);
        });
        return;
      }

      if (e.target.closest('[data-rd-edit]')) { void openReaderModal(clip, activeList, { editMode: true }); return; }

      if (e.target.closest('[data-exp-font-toggle]')) {
        toggleReaderFontMenu(fontMenu);
        return;
      }

      const fontOpt = e.target.closest('[data-exp-font-pick]');
      if (fontOpt) {
        const nextKey = fontOpt.getAttribute('data-exp-font-pick') || 'inherit';
        uiPrefs.exportFont = nextKey;
        savePrefs();
        const chosen = exportFonts.find(f => f.key === nextKey) || exportFonts[0];
        if (fontLbl) fontLbl.textContent = chosen.label;
        fontMenu?.querySelectorAll('[data-exp-font-pick]').forEach(opt => {
          const on = opt.getAttribute('data-exp-font-pick') === nextKey;
          opt.classList.toggle('is-on', on);
          const sp = opt.querySelector('span')?.textContent || '';
          opt.innerHTML = `<span>${encodeHtml(sp)}</span>${on ? SVG.checkSm : ''}`;
        });
        fontMenu?.classList.remove('is-open');
        applyLivePreview();
        return;
      }

      const expThemeBtn = e.target.closest('[data-exp-theme]');
      if (expThemeBtn) {
        uiPrefs.exportTheme = expThemeBtn.getAttribute('data-exp-theme') || 'rosemilk';
        savePrefs();
        modal.querySelectorAll('[data-exp-theme]').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-exp-theme') === uiPrefs.exportTheme));
        applyLivePreview();
        return;
      }

      const expMaskBtn = e.target.closest('[data-exp-mask]');
      if (expMaskBtn) {
        uiPrefs.exportMaskMode = expMaskBtn.getAttribute('data-exp-mask') || 'none';
        savePrefs();
        modal.querySelectorAll('[data-exp-mask]').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-exp-mask') === uiPrefs.exportMaskMode));
        applyLivePreview();
        return;
      }

      const expOptBtn = e.target.closest('[data-exp-opt]');
      if (expOptBtn) {
        const opt = expOptBtn.getAttribute('data-exp-opt');
        if (opt === 'frame') { uiPrefs.exportFramed = !uiPrefs.exportFramed; expOptBtn.classList.toggle('is-on', uiPrefs.exportFramed); }
        else if (opt === 'left') { uiPrefs.exportAlignLeft = !uiPrefs.exportAlignLeft; expOptBtn.classList.toggle('is-on', uiPrefs.exportAlignLeft); }
        else if (opt === 'head') { uiPrefs.exportShowHeader = !uiPrefs.exportShowHeader; expOptBtn.classList.toggle('is-on', uiPrefs.exportShowHeader); }
        else if (opt === 'note') { uiPrefs.exportShowNote = !uiPrefs.exportShowNote; expOptBtn.classList.toggle('is-on', uiPrefs.exportShowNote); }
        else if (opt === 'tags') { uiPrefs.exportShowTags = !uiPrefs.exportShowTags; expOptBtn.classList.toggle('is-on', uiPrefs.exportShowTags); }
        else if (opt === 'prog') { uiPrefs.exportShowProgress = !uiPrefs.exportShowProgress; expOptBtn.classList.toggle('is-on', uiPrefs.exportShowProgress); }
        else if (opt === 'quote') { uiPrefs.exportShowQuoteColor = !uiPrefs.exportShowQuoteColor; expOptBtn.classList.toggle('is-on', uiPrefs.exportShowQuoteColor); }
        savePrefs();
        applyLivePreview();
        return;
      }

      if (e.target.closest('[data-exp-fold]')) {
        state.expBarCollapsed = !state.expBarCollapsed;
        if (!state.expBarCollapsed) {
          closeAaBar();
          closePhotoBar();
        }
        syncExpFoldUi();
        return;
      }

      if (e.target.closest('[data-rd-export]')) {
        const willOpen = !expBar?.classList.contains('is-open');
        if (willOpen) {
          closeAaBar();
          closePhotoBar();
          state.expBarCollapsed = false;
          syncExpFoldUi();
        }
        expBar?.classList.toggle('is-open', Boolean(willOpen));
        applyLivePreview();
        return;
      }
      const pngBtn = e.target.closest('[data-rd-png]');
      if (pngBtn) {
        if (state.maskDebounceTimer) {
          clearTimeout(state.maskDebounceTimer);
          state.maskDebounceTimer = 0;
          setCardMaskTerms(cardKey, getCurMaskTerms());
          applyLivePreview();
        }
        void exportClipPng(getCurMaskTerms(), pngBtn);
        return;
      }

      if (e.target.closest('[data-rd-jump]')) {
        const curJump = getClipJumpStatus(clip, isCross);
        if (!curJump.ok) {
          notifier?.warning?.(curJump.reason);
          return;
        }
        closeReaderModal();
        hideInterludePanel();
        await navigateToChatFloor(clip.messageId, isCross ? clip.chatId : null, isCross ? (curJump.targetAvatar || clip.characterAvatar) : null, {
          forceWindow: isCross,
          fallbackText: clip.previewText ?? clip.message ?? '',
        });
        return;
      }
      if (e.target.closest('[data-rd-prev]') && hasPrev) { void openReaderModal(activeList[curIdx - 1], activeList); return; }
      if (e.target.closest('[data-rd-next]') && hasNext) { void openReaderModal(activeList[curIdx + 1], activeList); }
    };

    if (maskInput) {
      let maskComposing = false;
      const scheduleMaskUpdate = () => {
        if (state.maskDebounceTimer) clearTimeout(state.maskDebounceTimer);
        state.maskDebounceTimer = setTimeout(() => {
          state.maskDebounceTimer = 0;
          if (!isBootActive() || !maskInput.isConnected) return;
          setCardMaskTerms(cardKey, parseMaskTerms(maskInput.value));
          applyLivePreview();
        }, 120);
      };
      maskInput.addEventListener('compositionstart', () => { maskComposing = true; });
      maskInput.addEventListener('compositionend', () => { maskComposing = false; scheduleMaskUpdate(); });
      maskInput.oninput = () => {
        if (maskComposing) return;
        scheduleMaskUpdate();
      };
      maskInput.onkeydown = ev => { if (ev.key === 'Enter' && !ev.isComposing && ev.keyCode !== 229) { ev.preventDefault(); maskInput.blur(); } };
    }
  }

  // =========================================================================
  // 楼层直达与跨对话局部窗口跳转
  // =========================================================================
  function scrollFloorIntoCenter(floorNum, instant = false) {
    const root = locateChatRoot();
    if (!root) return false;
    const node = root.querySelector(`div.mes[mesid="${floorNum}"]`);
    if (!node) return false;

    if (state.pulseClearTimer) {
      clearTimeout(state.pulseClearTimer);
      state.pulseClearTimer = 0;
    }
    if (state.pulsingFloorEl && state.pulsingFloorEl !== node) {
      state.pulsingFloorEl.classList.remove(CLS.targetPulse);
    }

    const scrollMode = instant ? 'auto' : 'smooth';
    if (typeof root.scrollBy === 'function' && root !== doc.body) {
      const topPad = Math.max(28, Math.min(76, Math.round((root.clientHeight || 400) * 0.12)));
      const offset = node.getBoundingClientRect().top - root.getBoundingClientRect().top - topPad;
      root.scrollBy({ top: offset, behavior: scrollMode });
    } else {
      node.scrollIntoView({ behavior: scrollMode, block: 'center' });
    }

    node.classList.add(CLS.targetPulse);
    state.pulsingFloorEl = node;
    state.pulseClearTimer = setTimeout(() => {
      node.classList.remove(CLS.targetPulse);
      if (state.pulsingFloorEl === node) state.pulsingFloorEl = null;
      state.pulseClearTimer = 0;
    }, 2300);
    return true;
  }

  async function mountChatSliceAround(centerFloor, radius = SLICE_RADIUS) {
    const st = getStContext();
    const log = st?.chat;
    const renderFloor = st?.addOneMessage;
    const floorIdx = Number(centerFloor);
    if (!Array.isArray(log) || typeof renderFloor !== 'function') return false;
    if (!Number.isInteger(floorIdx) || floorIdx < 0 || floorIdx >= log.length) return false;

    const root = locateChatRoot();
    if (!root || root === doc.body) return false;

    const ticket = ++state.sliceTicket;
    const span = Math.max(1, Math.round(radius));
    const low = Math.max(0, floorIdx - span);
    const high = Math.min(log.length - 1, floorIdx + span);

    root.querySelectorAll('div.mes[mesid], #show_more_messages').forEach(el => el.remove());
    if (low > 0) {
      const banner = doc.createElement('div');
      banner.id = 'show_more_messages';
      banner.textContent = 'Show more messages';
      root.appendChild(banner);
    }

    const bus = st?.eventSource;
    const evMap = st?.eventTypes ?? st?.event_types ?? {};
    const renderedHooks = [];
    for (let idx = low; idx <= high; idx++) {
      const entry = log[idx];
      if (!entry) continue;
      try {
        renderFloor(entry, { scroll: false, forceId: idx, showSwipes: false });
        renderedHooks.push({ idx, ev: entry.is_user ? evMap.USER_MESSAGE_RENDERED : evMap.CHARACTER_MESSAGE_RENDERED, isChar: !entry.is_user });
      } catch { /* skip broken floor */ }
    }

    root.scrollTop = 0;

    if (typeof bus?.emit === 'function' && renderedHooks.length) {
      void (async () => {
        for (const h of renderedHooks) {
          if (!isBootActive() || state.sliceTicket !== ticket) return;
          if (!h.ev) continue;
          try {
            if (h.isChar) await bus.emit(h.ev, h.idx, 'normal');
            else await bus.emit(h.ev, h.idx);
          } catch { /* ignore */ }
        }
      })();
    }
    return true;
  }

  async function resetFullChatStream() {
    const st = getStContext();
    if (typeof st?.clearChat !== 'function' || typeof st?.printMessages !== 'function') {
      notifier?.warning?.('当前环境暂不支持重置最新楼层视图');
      return;
    }
    try {
      const prefs = st.powerUserSettings;
      if (state.scrollLockActive && prefs && typeof prefs === 'object') {
        if (typeof state.savedScrollPref === 'boolean' && 'auto_scroll_chat_to_bottom' in prefs) {
          prefs.auto_scroll_chat_to_bottom = state.savedScrollPref;
        }
        state.scrollLockActive = false;
        state.savedScrollPref = null;
      }
      await st.clearChat();
      await st.printMessages();
      const cIdx = st.characterId;
      const cObj = Number.isInteger(cIdx) ? st.characters?.[cIdx] : null;
      if (typeof st.eventSource?.emit === 'function') {
        await st.eventSource.emit('chatLoaded', { detail: { id: cIdx, character: cObj } }).catch(() => {});
      }
      notifier?.info?.('已回到最新楼层');
    } catch (err) {
      logger.error('[JianZouJi] resetFullChatStream error:', err);
      notifier?.error?.('回到最新楼层失败');
    }
  }

  function locateCharSlotByAvatar(characters, avatarFile) {
    if (!characters || !avatarFile) return null;
    if (Array.isArray(characters)) {
      const pos = characters.findIndex(item => item?.avatar === avatarFile);
      return pos >= 0 ? pos : null;
    }
    if (typeof characters === 'object') {
      for (const [slot, item] of Object.entries(characters)) {
        const num = Number(slot);
        if (Number.isInteger(num) && item?.avatar === avatarFile) return num;
      }
    }
    return null;
  }

  function matchFloorBySnippet(chatArr, anchorFloor, snippetHint) {
    if (!Array.isArray(chatArr) || !snippetHint) return null;
    const cleanHint = squishSpaces(snippetHint).toLowerCase();
    const probes = [cleanHint.slice(0, 68), cleanHint.slice(0, 32)].filter(s => s.length >= 10);
    if (!probes.length) return null;
    let chosen = null;
    let minGap = Infinity;
    for (let idx = 0; idx < chatArr.length; idx++) {
      const body = String(chatArr[idx]?.mes ?? '').toLowerCase();
      if (!body || !probes.some(p => body.includes(p))) continue;
      const gap = Math.abs(idx - anchorFloor);
      if (gap < minGap) {
        minGap = gap;
        chosen = idx;
      }
    }
    return chosen;
  }

  async function navigateToChatFloor(floorNum, targetChatId = null, targetAvatar = null, opts = {}) {
    if (state.navBusy) {
      notifier?.info?.('正在定位楼层，请稍候…');
      return;
    }
    cancelJumpRetries();
    const desiredFloor = Number(floorNum);
    if (!Number.isInteger(desiredFloor) || desiredFloor < 0) {
      notifier?.error?.('楼层号无效');
      return;
    }

    state.navBusy = true;
    const cleanChat = typeof targetChatId === 'string' && targetChatId.trim() && targetChatId.trim() !== 'unknown' ? targetChatId.trim() : null;
    const cleanChatNorm = normalizeChatId(cleanChat);
    const cleanAv = typeof targetAvatar === 'string' && targetAvatar.trim() && targetAvatar.trim() !== 'unknown' ? targetAvatar.trim() : null;
    const needSwitch = Boolean(cleanChatNorm && cleanAv && cleanChatNorm !== normalizeChatId(readActiveChatId()));

    const stPrefs = getStContext()?.powerUserSettings;
    let tempLocked = false;
    let priorAutoScroll = null;
    if (needSwitch && !state.scrollLockActive && stPrefs && 'auto_scroll_chat_to_bottom' in stPrefs) {
      priorAutoScroll = Boolean(stPrefs.auto_scroll_chat_to_bottom);
      stPrefs.auto_scroll_chat_to_bottom = false;
      tempLocked = true;
    }

    try {
      if (needSwitch) {
        const st = getStContext();
        if (!st) { notifier?.error?.('未能连接酒馆上下文'); return; }
        const slot = locateCharSlotByAvatar(st.characters, cleanAv);
        if (slot === null) { notifier?.error?.('未找到对应角色卡'); return; }
        if (String(readActiveCharIndex()) !== String(slot)) {
          await st.selectCharacterById(slot);
          await new Promise(r => setTimeout(r, 280));
        }
        if (normalizeChatId(readActiveChatId()) !== cleanChatNorm) {
          await st.openCharacterChat(cleanChatNorm);
          const swDeadline = Date.now() + 1500;
          while (Date.now() < swDeadline && normalizeChatId(readActiveChatId()) !== cleanChatNorm) {
            await new Promise(r => setTimeout(r, 120));
          }
          if (normalizeChatId(readActiveChatId()) !== cleanChatNorm) {
            state.missingChatIds.add(cleanChatNorm);
            if (ui?.panel?.classList.contains('is-open')) {
              if (state.activeTab === 'clips') renderClipsView();
              else if (state.activeTab === 'collections') renderCollectionsView();
            }
            notifier?.warning?.(`未找到原对话分支「${getBranchDisplayName(cleanChat)}」（可能已改名或删除），可在合集「分支管理」中合并`);
            return;
          }
        }
      }

      const root = locateChatRoot();
      if (!root) return;
      const chatArr = getStContext()?.chat;
      let resolvedFloor = desiredFloor;

      if (Array.isArray(chatArr) && resolvedFloor >= chatArr.length) {
        const fallback = matchFloorBySnippet(chatArr, desiredFloor, String(opts?.fallbackText || ''));
        if (fallback !== null) resolvedFloor = fallback;
        else {
          notifier?.warning?.(`第 #${resolvedFloor} 楼超出当前对话范围（共 ${chatArr.length} 楼）`);
          return;
        }
      }

      const forceSlice = Boolean(opts?.forceWindow);
      let domHit = forceSlice ? null : root.querySelector(`div.mes[mesid="${resolvedFloor}"]`);
      let mountedSlice = false;
      if (!domHit) {
        mountedSlice = await mountChatSliceAround(resolvedFloor, SLICE_RADIUS);
        if (mountedSlice) domHit = root.querySelector(`div.mes[mesid="${resolvedFloor}"]`);
      }
      if (!domHit) {
        notifier?.warning?.('未能加载并定位到该楼层');
        return;
      }

      if (mountedSlice) {
        if (tempLocked) {
          state.scrollLockActive = true;
          state.savedScrollPref = priorAutoScroll;
          tempLocked = false;
        }
        if (!state.sliceNoticeShown) {
          state.sliceNoticeShown = true;
          notifier?.info?.('当前为局部楼层切片，点「⋯ → 回到最新楼层」可恢复完整末尾');
        }
      }

      const instantScroll = mountedSlice;
      scrollFloorIntoCenter(resolvedFloor, instantScroll);

      const abortFollowUp = () => cancelJumpRetries();
      root.addEventListener('touchstart', abortFollowUp, { passive: true, once: true });
      root.addEventListener('wheel', abortFollowUp, { passive: true, once: true });
      state.scrollInterruptCleanup = () => {
        root.removeEventListener('touchstart', abortFollowUp);
        root.removeEventListener('wheel', abortFollowUp);
      };

      const settleSteps = needSwitch || mountedSlice ? [160, 660] : [160];
      for (const ms of settleSteps) {
        state.scrollAdjustTimers.push(setTimeout(() => scrollFloorIntoCenter(resolvedFloor, instantScroll), ms));
      }
    } finally {
      if (tempLocked && stPrefs) {
        try { stPrefs.auto_scroll_chat_to_bottom = priorAutoScroll; } catch { /* ignore */ }
      }
      state.navBusy = false;
    }
  }

    // =========================================================================
  // 主面板 UI 构建与三大视图（查找 / 片段 / 合集）
  // =========================================================================
  function mountInterludeDom() {
    const panel = doc.createElement('div');
    panel.id = ID.panel;
    panel.innerHTML = `
      <div class="jzj-shell" role="dialog" aria-modal="true" aria-label="间奏集">
        <div class="jzj-banner-layer"></div>
        <div class="jzj-head">
          <div class="jzj-tabs">
            <button type="button" class="jzj-tab is-active" data-mode="search">查找</button>
            <button type="button" class="jzj-tab" data-mode="clips">片段</button>
            <button type="button" class="jzj-tab" data-mode="collections">合集</button>
          </div>
          <div class="jzj-head-right">
            <div class="jzj-menu-wrap">
              <button type="button" class="jzj-icon-btn" data-act="more" title="主题与设置">${SVG.ellipsis}</button>
              <div class="jzj-popover" data-popover>
                <div class="jzj-pop-lbl"><span>面板主题</span><span style="font-weight:400;">v${VERSION}</span></div>
                <div class="jzj-skin-row" data-skin-box>
                  ${SKINS.map(s => `
                    <button type="button" class="jzj-skin-dot" data-skin="${s.key}" data-active="${uiPrefs.skin === s.key ? 'true' : 'false'}" title="${s.label}" style="background:${s.swatch}!important;"></button>
                  `).join('')}
                </div>
                <button type="button" class="jzj-pop-item" data-act="banner"><span class="jzj-pop-ico">${SVG.imagePlus}</span><span>顶部渐变头图</span></button>
                <button type="button" class="jzj-pop-item" data-act="exclude"><span class="jzj-pop-ico">${SVG.sliders}</span><span>正文净化规则</span></button>
                <button type="button" class="jzj-pop-item" data-act="latest"><span class="jzj-pop-ico">${SVG.restore}</span><span>回到最新楼层</span></button>
                <button type="button" class="jzj-pop-item" data-act="export"><span class="jzj-pop-ico">${SVG.download}</span><span>导出全部备份</span></button>
                <button type="button" class="jzj-pop-item" data-act="import"><span class="jzj-pop-ico">${SVG.upload}</span><span>导入全部备份</span></button>
                <button type="button" class="jzj-pop-item" data-act="diag"><span class="jzj-pop-ico">${SVG.pulse}</span><span>查看检测日志</span></button>
              </div>
            </div>
            <button type="button" class="jzj-icon-btn" data-act="close" title="关闭">${SVG.close}</button>
          </div>
        </div>

        <div class="jzj-toolbar">
          <div class="jzj-search-row">
            <div class="jzj-input-wrap">
              <input id="${ID.input}" type="text" class="jzj-input" placeholder="输入关键词检索，或 #楼层号 直达…" />
              <button type="button" class="jzj-input-clear" data-clear-input title="清空">${SVG.closeSm}</button>
            </div>
            <button type="button" class="jzj-search-go" data-search-go title="查找">${SVG.search}</button>
          </div>
          <div class="jzj-filter-bar" data-filter-bar></div>
        </div>

        <div class="jzj-status">
          <div class="jzj-status-l">
            <button type="button" class="jzj-back-btn" data-col-back title="返回合集列表" aria-label="返回合集列表">${SVG.arrowLeft}</button>
            <span id="${ID.counter}">当前对话检索</span>
          </div>
          <div class="jzj-status-r" data-status-r></div>
        </div>

        <div id="${ID.results}"></div>
        <div id="${ID.empty}">输入关键词检索，或输入 #楼层号 直达</div>
      </div>
    `;
    doc.body.appendChild(panel);

    const reader = doc.createElement('div');
    reader.id = ID.reader;
    doc.body.appendChild(reader);
    ensureReaderShell(reader);

    ui = {
      panel,
      reader,
      input: panel.querySelector(`#${ID.input}`),
      clearBtn: panel.querySelector('[data-clear-input]'),
      searchBtn: panel.querySelector('[data-search-go]'),
      filterBar: panel.querySelector('[data-filter-bar]'),
      counter: panel.querySelector(`#${ID.counter}`),
      statusR: panel.querySelector('[data-status-r]'),
      backBtn: panel.querySelector('[data-col-back]'),
      results: panel.querySelector(`#${ID.results}`),
      empty: panel.querySelector(`#${ID.empty}`),
      popover: panel.querySelector('[data-popover]'),
      menuWrap: panel.querySelector('.jzj-menu-wrap'),
      skinBox: panel.querySelector('[data-skin-box]'),
      tabs: Array.from(panel.querySelectorAll('.jzj-tab')),
    };

    applySkinTokens();
  }

  function setEmptyMsg(msg) {
    if (!ui) return;
    ui.empty.textContent = msg || '';
    ui.empty.style.display = msg ? 'flex' : 'none';
  }

  function setPopoverOpen(open) {
    if (!ui) return;
    const next = Boolean(open);
    if (!next && ui.panel.classList.contains('is-skin-switching')) {
      clearSkinSwitchingLock();
    }
    state.actionsOpen = next;
    ui.popover.classList.toggle('is-open', next);
    if (next && (state.themeDirty || !state.cachedAutoPalette)) {
      if (state.autoPrewarmRaf) hostCaf(state.autoPrewarmRaf);
      state.autoPrewarmRaf = hostRaf(() => {
        state.autoPrewarmRaf = 0;
        if (isBootActive() && (state.themeDirty || !state.cachedAutoPalette)) {
          resolveSkinPalette('auto');
        }
      });
    }
  }

  function updateClearBtn() {
    if (!ui) return;
    ui.clearBtn.classList.toggle('is-show', Boolean(ui.input.value));
  }

  function syncFilterFades(scope = ui?.filterBar) {
    if (!scope) return;
    const rows = scope.querySelectorAll('.jzj-filter-row');
    const apply = row => {
      if (row.clientWidth <= 0) return;
      const line = row.closest('.jzj-filter-line');
      const expBtn = line?.querySelector('[data-f-expand]');
      if (line?.classList.contains('is-expanded')) {
        row.classList.remove('jzj-fade-l', 'jzj-fade-r', 'jzj-fade-lr');
        if (row.scrollHeight > 30) {
          expBtn?.classList.add('is-needed', 'is-on');
        } else {
          const rk = line.getAttribute('data-f-line') || '';
          if (rk && propOwned(state.filterExpanded, rk)) state.filterExpanded[rk] = false;
          line.classList.remove('is-expanded');
          if (expBtn) {
            expBtn.classList.remove('is-needed', 'is-on');
            expBtn.title = '展开全部';
            expBtn.innerHTML = SVG.chevD;
          }
        }
        return;
      }
      const ov = row.scrollWidth - row.clientWidth;
      if (expBtn) {
        const wasShown = expBtn.classList.contains('is-needed');
        if (!wasShown && ov > 2) {
          expBtn.classList.add('is-needed');
        } else if (wasShown && ov <= 29) {
          expBtn.classList.remove('is-needed');
        }
      }
      const ovAfter = row.scrollWidth - row.clientWidth;
      if (ovAfter <= 3) { row.classList.remove('jzj-fade-l', 'jzj-fade-r', 'jzj-fade-lr'); return; }
      const l = row.scrollLeft > 3;
      const r = row.scrollLeft < ovAfter - 3;
      row.classList.toggle('jzj-fade-l', l && !r);
      row.classList.toggle('jzj-fade-r', !l && r);
      row.classList.toggle('jzj-fade-lr', l && r);
    };
    rows.forEach(row => {
      if (!row.dataset.jzjFade) {
        row.dataset.jzjFade = '1';
        row.addEventListener('scroll', () => apply(row), { passive: true });
      }
      apply(row);
    });
    if (state.filterFadeRaf) hostCaf(state.filterFadeRaf);
    state.filterFadeRaf = hostRaf(() => {
      state.filterFadeRaf = 0;
      if (!isBootActive()) return;
      rows.forEach(apply);
    });
  }

  function renderSearchFilters() {
    if (!ui) return;
    const roles = [
      { key: 'all', label: '全部' },
      { key: 'assistant', label: '角色' },
      { key: 'user', label: '用户' },
    ];
    const rows = [
      `<div class="jzj-filter-row">
        ${roles.map(r => `<button type="button" class="jzj-tag-btn ${state.searchRoleFilter === r.key ? 'is-on' : ''}" data-s-role="${r.key}">${r.label}</button>`).join('')}
      </div>`,
    ];
    if (!ui.input.value.trim() && searchHistory.length) {
      rows.push(`
        <div class="jzj-filter-row">
          <span class="jzj-filter-lbl">最近</span>
          ${searchHistory.map(h => `<button type="button" class="jzj-tag-btn" data-s-hist="${encodeHtml(h)}">${encodeHtml(h)}</button>`).join('')}
          <button type="button" class="jzj-tag-btn jzj-tag-btn--clear" data-s-hist-clear>清空</button>
        </div>
      `);
    }
    ui.filterBar.innerHTML = rows.join('');
    syncFilterFades();
  }

  function buildBranchesList(groupClips) {
    const activeNorm = normalizeChatId(readActiveChatId());
    const map = new Map();
    (groupClips || []).forEach(c => {
      const cid = String(c?.chatId || 'unknown').trim() || 'unknown';
      if (!map.has(cid)) map.set(cid, { chatId: cid, count: 0, lastAt: 0, chatName: c?.chatName || '' });
      const it = map.get(cid);
      it.count++;
      const ts = Number(c?.updatedAt || c?.createdAt || 0);
      if (ts > it.lastAt) { it.lastAt = ts; if (c?.chatName) it.chatName = c.chatName; }
    });
    return Array.from(map.values())
      .sort((a, b) => b.lastAt - a.lastAt)
      .map((it, idx) => {
        const norm = normalizeChatId(it.chatId);
        const isActive = Boolean(activeNorm && norm && activeNorm === norm);
        const rawHint = it.chatId && it.chatId !== 'unknown'
          ? String(it.chatId).replace(/\.jsonl$/i, '')
          : (it.chatName || '未记录原存档名');
        const timeStr = it.lastAt > 0 ? formatShortTime(it.lastAt) : '';
        return {
          ...it,
          index: idx + 1,
          isActive,
          rawHint,
          subLabel: timeStr ? `${rawHint} · 最近 ${timeStr}` : rawHint,
          label: getBranchDisplayName(it.chatId, idx + 1),
        };
      });
  }

  function buildExpandableFilterLineHtml({ rowKey, label, itemsHtml }) {
    const exp = Boolean(state.filterExpanded[rowKey]);
    return `
      <div class="jzj-filter-line${exp ? ' is-expanded' : ''}" data-f-line="${encodeHtml(rowKey)}">
        <span class="jzj-filter-lbl">${encodeHtml(label)}</span>
        <div class="jzj-filter-row">${itemsHtml}</div>
        <button type="button" class="jzj-f-exp-btn${exp ? ' is-needed is-on' : ''}" data-f-expand="${encodeHtml(rowKey)}" title="${exp ? '收起单行' : '展开全部'}">${exp ? SVG.chevU : SVG.chevD}</button>
      </div>
    `;
  }

  function renderTagFilters({ cardKey, sourceClips, selectedCasts, selectedTags, allowAddCast = true, allowAddTag = true, branches = null, selectedBranch = '', hasQuery = false }) {
    if (!ui) return;
    const rawCasts = getCardCastList(cardKey, sourceClips);
    const casts = [
      ...rawCasts.filter(c => selectedCasts.has(c)),
      ...rawCasts.filter(c => !selectedCasts.has(c)),
    ];
    const tagSet = new Set();
    sourceClips.forEach(c => normalizeTagArray(c?.tags).forEach(t => tagSet.add(t)));
    selectedTags.forEach(t => tagSet.add(t));
    const rawTags = Array.from(tagSet);
    const tags = [
      ...rawTags.filter(t => selectedTags.has(t)),
      ...rawTags.filter(t => !selectedTags.has(t)),
    ];
    const canClear = selectedCasts.size > 0 || selectedTags.size > 0 || Boolean(selectedBranch) || Boolean(hasQuery);
    const rows = [];

    if (casts.length || allowAddCast) {
      const castItems = [
        ...casts.map(c => `<button type="button" class="jzj-tag-btn jzj-tag-btn--cast ${selectedCasts.has(c) ? 'is-on' : ''}" data-f-cast="${encodeHtml(c)}">${SVG.userSm}<span>${encodeHtml(c)}</span></button>`),
        allowAddCast ? `<button type="button" class="jzj-tag-btn jzj-tag-btn--add" data-f-add-cast="${encodeHtml(cardKey)}">${SVG.plusSm}<span>人物</span></button>` : '',
      ].join('');
      rows.push(buildExpandableFilterLineHtml({
        rowKey: 'cast',
        label: '人物',
        itemsHtml: castItems,
      }));
    }

    if (tags.length || allowAddTag || canClear) {
      const tagItems = [
        ...tags.map(t => `<button type="button" class="jzj-tag-btn ${selectedTags.has(t) ? 'is-on' : ''}" data-f-tag="${encodeHtml(t)}">#${encodeHtml(t)}</button>`),
        allowAddTag ? `<button type="button" class="jzj-tag-btn jzj-tag-btn--add" data-f-add-tag>${SVG.plusSm}<span>标签</span></button>` : '',
        canClear ? `<button type="button" class="jzj-tag-btn jzj-tag-btn--clear" data-f-clear>清空</button>` : '',
      ].join('');
      rows.push(buildExpandableFilterLineHtml({
        rowKey: 'tag',
        label: '标签',
        itemsHtml: tagItems,
      }));
    }

    if (Array.isArray(branches) && branches.length >= 1) {
      if (branches.length >= 2 || Boolean(branchAliasMap[branches[0].chatId])) {
        const orderedBranches = [
          ...branches.filter(b => selectedBranch === b.chatId),
          ...branches.filter(b => selectedBranch !== b.chatId),
        ];
        const brItems = [
          `<button type="button" class="jzj-tag-btn ${!selectedBranch ? 'is-on' : ''}" data-f-branch="">全部 ${sourceClips.length}</button>`,
          ...orderedBranches.map(b => `<button type="button" class="jzj-tag-btn ${selectedBranch === b.chatId ? 'is-on' : ''}" data-f-branch="${encodeHtml(b.chatId)}" title="${encodeHtml(b.chatId)}">${encodeHtml(b.label)} ${b.count}</button>`),
          `<button type="button" class="jzj-tag-btn jzj-tag-btn--add" data-col-branches>管理分支</button>`,
        ].join('');
        rows.push(buildExpandableFilterLineHtml({
          rowKey: 'branch',
          label: '分支',
          itemsHtml: brItems,
        }));
      }
    }

    const savedScroll = new Map();
    ui.filterBar.querySelectorAll('.jzj-filter-line[data-f-line]').forEach(lineEl => {
      const k = lineEl.getAttribute('data-f-line');
      const r = lineEl.querySelector('.jzj-filter-row');
      if (k && r && r.scrollLeft > 0) savedScroll.set(k, r.scrollLeft);
    });
    ui.filterBar.innerHTML = rows.join('');
    if (savedScroll.size) {
      ui.filterBar.querySelectorAll('.jzj-filter-line[data-f-line]').forEach(lineEl => {
        const k = lineEl.getAttribute('data-f-line');
        const r = lineEl.querySelector('.jzj-filter-row');
        if (k && r && savedScroll.has(k)) r.scrollLeft = savedScroll.get(k);
      });
    }
    syncFilterFades();
  }

  function filterClips(list, query, casts, tags, branchId = '') {
    const kws = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const sharedLookup = kws.length ? buildLiveCharacterLookup() : null;
    return list.filter(c => {
      if (branchId && (String(c.chatId || 'unknown').trim() || 'unknown') !== branchId) return false;
      const fc = normalizeTagArray(c.castTags);
      const ft = normalizeTagArray(c.tags);
      for (const x of casts) if (!fc.includes(x)) return false;
      for (const x of tags) if (!ft.includes(x)) return false;
      if (kws.length) {
        const bAlias = c.chatId ? (branchAliasMap[c.chatId] || '') : '';
        const liveNm = resolveLiveClipCharInfo(c, sharedLookup).name;
        const hay = [c.title, c.note, c.previewText, c.charName, liveNm, c.chatName, bAlias, `#${c.messageId}`, ...fc, ...ft].join(' ').toLowerCase();
        if (!kws.every(k => hay.includes(k))) return false;
      }
      return true;
    });
  }

  const searchCardMap = new WeakMap();
  const clipCardMap = new WeakMap();

  function createSearchCard(match, listIdx = 0) {
    const card = doc.createElement('article');
    card.className = 'jzj-card jzj-search-card';
    const plain = getSearchableMessageText(readActiveChatId(), match);
    const clusters = clusterTokenSpans(collectTokenSpans(plain, state.queryTokens));
    const count = clusters.length;
    const saved = state.currentChatClipIds.has(Number(match.message_id));
    searchCardMap.set(card, { match, listIdx, plain, count, idx: 0 });

    card.innerHTML = `
      <div class="jzj-card-top">
        <div class="jzj-card-title-grp">
          <span class="jzj-floor-badge">#${match.message_id}</span>
          <span class="jzj-card-title">${encodeHtml(match.name || '未命名')}</span>
          <span class="jzj-role-badge">${encodeHtml(formatRoleBadge(match.role))}</span>
          ${match.is_hidden ? '<span class="jzj-role-badge">隐藏</span>' : ''}
        </div>
        <div class="jzj-card-btns">
          <button type="button" class="jzj-cbtn ${saved ? 'is-on' : ''}" data-sr-save title="${saved ? '已收录（编辑）' : '收录'}">${SVG.discFill}</button>
          <button type="button" class="jzj-cbtn" data-sr-jump title="跳转">${SVG.arrowUpRight}</button>
        </div>
      </div>
      <div class="jzj-snippet">${composeHitExcerpt(match.message, state.queryTokens, 0, plain)}</div>
      <div class="jzj-match-nav ${count > 1 ? 'is-show' : ''}">
        <span data-m-info>1 / ${count}</span>
        <button type="button" class="jzj-mnav-btn" data-m-prev disabled>${SVG.chevL}</button>
        <button type="button" class="jzj-mnav-btn" data-m-next ${count <= 1 ? 'disabled' : ''}>${SVG.chevR}</button>
      </div>
    `;
    return card;
  }

  function renderSearchResults(matches, rawKw, { preserveScroll = false } = {}) {
    if (!ui) return;
    const prevSt = preserveScroll ? ui.results.scrollTop : 0;
    ui.backBtn?.classList.remove('is-show');
    ui.results.innerHTML = '';
    ui.statusR.innerHTML = `
      <button type="button" class="jzj-mini-btn" data-s-order>
        ${SVG.sort}
        <span>${uiPrefs.searchOrder === 'desc' ? '最新' : '正序'}</span>
      </button>
    `;

    const floorMatch = String(rawKw || '').trim().match(/^#(\d+)$/);
    if (floorMatch) {
      const fNum = Number(floorMatch[1]);
      const jc = doc.createElement('article');
      jc.className = 'jzj-card jzj-floor-jump';
      jc.dataset.floorJump = String(fNum);
      jc.innerHTML = `
        <div class="jzj-card-top">
          <div class="jzj-card-title-grp">
            <span class="jzj-floor-badge">直达</span>
            <span class="jzj-card-title">跳转到第 #${fNum} 楼</span>
          </div>
          <button type="button" class="jzj-cbtn is-on">${SVG.arrowUpRight}</button>
        </div>
      `;
      ui.results.appendChild(jc);
    }

    if (!rawKw && state.searchRoleFilter === 'all') {
      ui.counter.textContent = '当前对话检索';
      setEmptyMsg('输入关键词检索（支持空格多词组合），或 #楼层号 直达');
      return;
    }
    if (!matches.length && !floorMatch) {
      ui.counter.textContent = '未找到匹配结果';
      setEmptyMsg('未找到匹配内容，换个关键词或放宽筛选试试');
      return;
    }
    ui.counter.textContent = `共命中 ${matches.length} 条`;
    setEmptyMsg('');

    const targetBase = preserveScroll ? Math.max(SEARCH_CHUNK, state.searchRenderCount) : SEARCH_CHUNK;
    if (!preserveScroll) state.searchAutoLimit = SEARCH_AUTO_BUDGET;
    else if (state.searchAutoLimit < targetBase) state.searchAutoLimit = Math.ceil(targetBase / SEARCH_AUTO_BUDGET) * SEARCH_AUTO_BUDGET;
    const initCount = Math.min(matches.length, targetBase);
    state.searchRenderList = matches;
    state.searchRenderCount = initCount;
    const frag = doc.createDocumentFragment();
    for (let i = 0; i < initCount; i++) frag.appendChild(createSearchCard(matches[i], i));
    ui.results.appendChild(frag);
    syncSearchLoadMoreFooter();
    ui.results.scrollTop = prevSt;
  }

  function syncSearchLoadMoreFooter() {
    if (!ui?.results) return;
    ui.results.querySelector('[data-s-more-wrap]')?.remove();
    const list = state.searchRenderList;
    if (!Array.isArray(list)) return;
    const rendered = state.searchRenderCount;
    if (rendered >= list.length || rendered < state.searchAutoLimit) return;
    const remain = list.length - rendered;
    const wrapEl = doc.createElement('div');
    wrapEl.className = 'jzj-load-more-wrap';
    wrapEl.setAttribute('data-s-more-wrap', '1');
    wrapEl.innerHTML = `<button type="button" class="jzj-load-more-btn" data-s-load-more>继续加载后续结果（剩余 ${remain} 条）</button>`;
    ui.results.appendChild(wrapEl);
  }

  function appendMoreSearchCards(manualUnlock = false) {
    if (!ui || state.activeTab !== 'search') return;
    const list = state.searchRenderList;
    const start = state.searchRenderCount;
    if (!Array.isArray(list) || start >= list.length) return;
    if (manualUnlock) {
      state.searchAutoLimit = Math.max(state.searchAutoLimit, start) + SEARCH_AUTO_BUDGET;
    } else if (start >= state.searchAutoLimit) {
      syncSearchLoadMoreFooter();
      return;
    }
    ui.results.querySelector('[data-s-more-wrap]')?.remove();
    const end = Math.min(list.length, state.searchAutoLimit, start + SEARCH_CHUNK);
    if (end <= start) {
      syncSearchLoadMoreFooter();
      return;
    }
    const frag = doc.createDocumentFragment();
    for (let i = start; i < end; i++) frag.appendChild(createSearchCard(list[i], i));
    ui.results.appendChild(frag);
    state.searchRenderCount = end;
    syncSearchLoadMoreFooter();
  }

  function createClipCard(clip, listCtx, { crossChat = false, branchLabel = '' } = {}) {
    const card = doc.createElement('article');
    card.className = 'jzj-card jzj-clip-card';
    const rawCasts = normalizeTagArray(clip.castTags);
    const rawTags = normalizeTagArray(clip.tags);
    const actCasts = state.activeTab === 'clips' ? state.clipSelectedCasts : state.colSelectedCasts;
    const actTags = state.activeTab === 'clips' ? state.clipSelectedTags : state.colSelectedTags;
    const casts = [...rawCasts.filter(c => actCasts.has(c)), ...rawCasts.filter(c => !actCasts.has(c))];
    const tags = [...rawTags.filter(t => actTags.has(t)), ...rawTags.filter(t => !actTags.has(t))];
    const allCardChips = [
      ...casts.map(c => `<span class="jzj-chip-cast">${SVG.userSm}<span>${encodeHtml(c)}</span></span>`),
      ...tags.map(t => `<span class="jzj-chip-tag">#${encodeHtml(t)}</span>`),
    ];
    const MAX_CARD_CHIPS = 6;
    const visibleChipsHtml = allCardChips.slice(0, MAX_CARD_CHIPS).join('');
    const restChipCnt = allCardChips.length - MAX_CARD_CHIPS;
    const preview = isPollutedPreview(clip.previewText) ? '' : String(clip.previewText || '').slice(0, 96);
    const jumpStatus = getClipJumpStatus(clip, crossChat);
    clipCardMap.set(card, { clip, listCtx, crossChat, jumpStatus });

    card.innerHTML = `
      <div class="jzj-card-top">
        <div class="jzj-card-title-grp">
          <span class="jzj-floor-badge">#${clip.messageId}</span>
          <span class="jzj-card-title">${encodeHtml(clip.title || `片段 #${clip.messageId}`)}</span>
        </div>
        <div class="jzj-card-btns">
          <button type="button" class="jzj-cbtn" data-cl-edit title="编辑">${SVG.penLine}</button>
          <button type="button" class="jzj-cbtn ${!jumpStatus.ok ? 'is-disabled' : ''}" data-cl-jump aria-disabled="${!jumpStatus.ok ? 'true' : 'false'}" title="${encodeHtml(jumpStatus.reason)}">${SVG.arrowUpRight}</button>
          <button type="button" class="jzj-cbtn is-danger" data-cl-del title="移除">${SVG.trash2}</button>
        </div>
      </div>
      <div class="jzj-clip-body">
        <div class="jzj-clip-main">
          ${clip.note ? `<div class="jzj-note-line">${encodeHtml(clip.note)}</div>` : ''}
          ${preview ? `<div class="jzj-snippet">${encodeHtml(preview)}</div>` : ''}
        </div>
        ${clip.coverThumbnail ? `<img class="jzj-clip-thumb" src="${encodeHtml(clip.coverThumbnail)}" decoding="sync" alt="" />` : ''}
      </div>
      <div class="jzj-card-foot">
        ${branchLabel ? `<span class="jzj-chip-branch">${encodeHtml(branchLabel)}</span>` : ''}
        ${visibleChipsHtml}
        ${restChipCnt > 0 ? `<span class="jzj-chip-more" title="共 ${allCardChips.length} 个标签，点进阅读页查看全部">+${restChipCnt}</span>` : ''}
        <span class="jzj-card-time">${formatShortTime(clip.createdAt)}</span>
      </div>
    `;
    return card;
  }

  function renderClipsView({ skipFilters = false, preserveScroll = false } = {}) {
    if (!ui) return;
    const prevSt = preserveScroll ? ui.results.scrollTop : 0;
    const minRenderCount = preserveScroll ? Math.max(CLIP_RENDER_CHUNK, state.clipRenderCount) : CLIP_RENDER_CHUNK;
    if (!skipFilters) {
      renderTagFilters({
        cardKey: getCardKeyForCurrentChat(),
        sourceClips: state.clips,
        selectedCasts: state.clipSelectedCasts,
        selectedTags: state.clipSelectedTags,
        allowAddCast: true,
        hasQuery: Boolean(state.clipQuery.trim()),
      });
    }
    ui.backBtn?.classList.remove('is-show');
    ui.results.innerHTML = '';
    ui.statusR.innerHTML = `
      <button type="button" class="jzj-mini-btn" data-clip-order>
        ${SVG.sort}
        <span>${uiPrefs.clipOrder === 'floor_asc' ? '正序' : '最新'}</span>
      </button>
    `;

    const sorted = sortClipsByPref(state.clips);
    if (!sorted.length) {
      ui.counter.textContent = '当前对话暂无片段';
      setEmptyMsg('暂无片段 · 点击消息右上角黑胶碟片即可收录');
      return;
    }
    const filtered = filterClips(sorted, state.clipQuery, state.clipSelectedCasts, state.clipSelectedTags);
    const hasFilter = Boolean(state.clipQuery.trim()) || state.clipSelectedCasts.size > 0 || state.clipSelectedTags.size > 0;
    ui.counter.textContent = hasFilter ? `筛选出 ${filtered.length} / ${sorted.length} 条` : `当前对话共 ${sorted.length} 条`;
    if (!filtered.length) { setEmptyMsg('没有符合当前筛选条件的片段'); return; }
    setEmptyMsg('');
    mountChunkedClipCards(filtered, { crossChat: false, labelMap: null, showBranch: false }, minRenderCount);
    if (preserveScroll && prevSt > 0) ui.results.scrollTop = prevSt;
  }

  const CLIP_RENDER_CHUNK = 40;

  function mountChunkedClipCards(list, opts, minChunk = CLIP_RENDER_CHUNK) {
    if (!ui) return;
    const initCount = Math.min(list.length, Math.max(CLIP_RENDER_CHUNK, Number(minChunk) || CLIP_RENDER_CHUNK));
    state.clipRenderList = list;
    state.clipRenderCount = initCount;
    state.clipRenderOpts = opts;
    const frag = doc.createDocumentFragment();
    for (let i = 0; i < initCount; i++) {
      const c = list[i];
      const cid = String(c.chatId || 'unknown').trim() || 'unknown';
      const brLbl = opts?.showBranch && opts?.labelMap ? (opts.labelMap.get(cid) || '') : '';
      frag.appendChild(createClipCard(c, list, { crossChat: Boolean(opts?.crossChat), branchLabel: brLbl }));
    }
    ui.results.appendChild(frag);
  }

  function appendMoreClipCards() {
    if (!ui || (state.activeTab !== 'clips' && state.activeTab !== 'collections')) return;
    const list = state.clipRenderList;
    const start = state.clipRenderCount;
    const opts = state.clipRenderOpts;
    if (!Array.isArray(list) || start >= list.length) return;
    const end = Math.min(list.length, start + CLIP_RENDER_CHUNK);
    const frag = doc.createDocumentFragment();
    for (let i = start; i < end; i++) {
      const c = list[i];
      const cid = String(c.chatId || 'unknown').trim() || 'unknown';
      const brLbl = opts?.showBranch && opts?.labelMap ? (opts.labelMap.get(cid) || '') : '';
      frag.appendChild(createClipCard(c, list, { crossChat: Boolean(opts?.crossChat), branchLabel: brLbl }));
    }
    ui.results.appendChild(frag);
    state.clipRenderCount = end;
  }

  function groupCollections(list) {
    const lookup = buildLiveCharacterLookup();
    const map = {};
    list.forEach(c => {
      const info = resolveLiveClipCharInfo(c, lookup);
      const cardKey = info.cardKey;
      const key = `col::${cardKey}`;
      if (!map[key]) {
        map[key] = {
          key,
          name: info.name,
          cardKey,
          isUnlinked: !info.isLinked,
          clips: [],
          chatIds: new Set(),
          oldNames: new Set(),
          lastDate: 0,
          latestQuote: '',
          coverImage: null,
          characterAvatar: info.avatar || c.characterAvatar || '',
          casts: new Set(Array.isArray(cardCastMap[cardKey]) ? cardCastMap[cardKey] : []),
        };
      }
      const grp = map[key];
      grp.clips.push(c);
      const rawNm = String(c.charName || '').trim();
      if (rawNm && rawNm !== '未知' && rawNm !== grp.name) grp.oldNames.add(rawNm);
      if (c.chatId && c.chatId !== 'unknown') grp.chatIds.add(c.chatId);
      if ((c.createdAt || 0) >= grp.lastDate) {
        grp.lastDate = c.createdAt || 0;
        const q = c.note || (isPollutedPreview(c.previewText) ? '' : c.previewText) || c.title || '';
        if (q) grp.latestQuote = q.slice(0, 72);
        if (info.avatar) grp.characterAvatar = info.avatar;
      }
      if (c.coverThumbnail) grp.coverImage = c.coverThumbnail;
      normalizeTagArray(c.castTags).forEach(x => grp.casts.add(x));
    });
    return Object.values(map).sort((a, b) => b.lastDate - a.lastDate);
  }

  function getCachedCollections() {
    if (!state.colGroupsCache) state.colGroupsCache = groupCollections(state.allClipsCache);
    return state.colGroupsCache;
  }

  function closeRelinkModal() {
    unbindViewportSync('relink');
    doc.getElementById(ID.relink)?.remove();
    syncBackdropBlurPause();
  }

  function openRelinkModal(group) {
    if (!group) return;
    closeRelinkModal();
    const lookup = buildLiveCharacterLookup();
    if (!lookup.list.length) {
      notifier?.warning?.('当前未读取到酒馆角色卡列表，请先进入任意角色对话后再试');
      return;
    }

    const allGroups = getCachedCollections();
    const siblingUnlinked = allGroups.filter(g => g.isUnlinked && g.key !== group.key);
    const extraGroupKeys = new Set();
    const existingCounts = new Map();
    allGroups.forEach(g => {
      if (!g.isUnlinked && g.characterAvatar) {
        existingCounts.set(g.characterAvatar, (existingCounts.get(g.characterAvatar) || 0) + g.clips.length);
      }
    });

    let pickedAvatar = (lookup.list.find(ch => ch.isActive) || lookup.list[0])?.avatar || '';
    let adoptActiveChat = false;
    let kw = '';
    let relinkBusy = false;
    const activeChatId = readActiveChatId();
    const activeChatNorm = normalizeChatId(activeChatId);

    const wrap = doc.createElement('div');
    wrap.id = ID.relink;
    wrap.innerHTML = `
      <div class="jzj-dlg" role="dialog" aria-modal="true" aria-label="关联角色">
        <div class="jzj-dlg-head">
          <span class="jzj-dlg-title">${SVG.linkSm}<span>${group.isUnlinked ? '关联角色' : '归并合集'} · ${encodeHtml(group.name)}</span></span>
          <button type="button" class="jzj-dlg-close" data-rl-close>${SVG.close}</button>
        </div>
        <div class="jzj-dlg-body">
          <div class="jzj-hint" style="line-height:1.5;">选择目标角色卡后，本合集的片段、本卡人物标签与打码词条将一并合并至该角色名下。</div>
          <input type="text" class="jzj-f-input" data-rl-search placeholder="搜索当前酒馆角色名…" />
          <div class="jzj-rl-list" data-rl-list></div>
          ${siblingUnlinked.length ? `
            <div class="jzj-br-sec">
              <div class="jzj-field-lbl"><span>其他未关联记录（可勾选一并归入）</span></div>
              <div style="display:flex;flex-direction:column;gap:5px;" data-rl-siblings></div>
            </div>
          ` : ''}
          <div class="jzj-br-sec" data-rl-chat-opt-wrap style="display:none;">
            <button type="button" role="checkbox" aria-checked="false" class="jzj-br-pick-btn" data-rl-adopt-chat>
              <span class="jzj-chk-box" data-rl-adopt-chk></span>
              <span style="line-height:1.45;">同时将旧分支归入当前打开的对话（仅在原聊天文件已被改名或删除时勾选）</span>
            </button>
          </div>
        </div>
        <div class="jzj-dlg-foot">
          <span class="jzj-hint" data-rl-summary></span>
          <div class="jzj-dlg-foot-r">
            <button type="button" class="jzj-btn" data-rl-close>取消</button>
            <button type="button" class="jzj-btn jzj-btn--pri" data-rl-confirm>确认归并</button>
          </div>
        </div>
      </div>
    `;
    primeModalSkinBeforeMount(wrap);
    doc.body.appendChild(wrap);
    syncBackdropBlurPause();
    bindViewportSync(wrap, 'relink');

    const listBox = wrap.querySelector('[data-rl-list]');
    const sibBox = wrap.querySelector('[data-rl-siblings]');
    const searchInp = wrap.querySelector('[data-rl-search]');
    const chatOptWrap = wrap.querySelector('[data-rl-chat-opt-wrap]');
    const adoptBtn = wrap.querySelector('[data-rl-adopt-chat]');
    const adoptChk = wrap.querySelector('[data-rl-adopt-chk]');
    const sumEl = wrap.querySelector('[data-rl-summary]');

    const paintSummaryAndOpts = () => {
      const targetChar = lookup.byAvatar.get(pickedAvatar);
      let totalClips = group.clips.length;
      siblingUnlinked.forEach(sg => { if (extraGroupKeys.has(sg.key)) totalClips += sg.clips.length; });
      if (sumEl) {
        sumEl.textContent = targetChar ? `将归并 ${totalClips} 条至「${targetChar.name}」` : '';
      }
      const canAdopt = Boolean(targetChar?.isActive && activeChatNorm);
      if (chatOptWrap) {
        chatOptWrap.style.display = canAdopt ? '' : 'none';
        if (!canAdopt) adoptActiveChat = false;
      }
      if (adoptBtn) adoptBtn.setAttribute('aria-checked', adoptActiveChat ? 'true' : 'false');
      if (adoptChk) {
        adoptChk.classList.toggle('is-on', adoptActiveChat);
        adoptChk.innerHTML = adoptActiveChat ? SVG.checkSm : '';
      }
    };

    const paintCharList = () => {
      if (!listBox) return;
      const q = kw.trim().toLowerCase();
      const items = lookup.list.filter(ch => {
        if (ch.avatar === group.characterAvatar && !group.isUnlinked) return false;
        if (!q) return true;
        return ch.name.toLowerCase().includes(q) || ch.avatar.toLowerCase().includes(q);
      });
      if (!items.length) {
        listBox.innerHTML = '<div class="jzj-hint" style="padding:12px 4px;text-align:center;">未找到匹配的角色卡</div>';
        return;
      }
      if (!items.some(x => x.avatar === pickedAvatar)) pickedAvatar = items[0].avatar;
      listBox.innerHTML = items.map(ch => {
        const on = ch.avatar === pickedAvatar;
        const cnt = existingCounts.get(ch.avatar) || 0;
        return `
          <button type="button" class="jzj-rl-item ${on ? 'is-picked' : ''}" data-rl-pick="${encodeHtml(ch.avatar)}">
            <img class="jzj-rl-av" src="/characters/${encodeHtml(ch.avatar)}" alt="" data-rl-img="${encodeHtml(ch.name.slice(0, 1) || '?')}" />
            <div class="jzj-rl-main">
              <div class="jzj-rl-name-row">
                <span class="jzj-rl-name">${encodeHtml(ch.name)}</span>
                ${ch.isActive ? '<span class="jzj-rl-badge">当前对话</span>' : ''}
              </div>
              <span class="jzj-rl-sub">${cnt > 0 ? `已有 ${cnt} 条片段` : '暂无已归档片段'}</span>
            </div>
            <span class="jzj-chk-box ${on ? 'is-on' : ''}">${on ? SVG.checkSm : ''}</span>
          </button>
        `;
      }).join('');
      listBox.querySelectorAll('img[data-rl-img]').forEach(img => {
        img.onerror = () => {
          const fb = doc.createElement('span');
          fb.className = 'jzj-rl-fb';
          fb.textContent = img.getAttribute('data-rl-img') || '?';
          img.replaceWith(fb);
        };
      });
      paintSummaryAndOpts();
    };

    const paintSiblings = () => {
      if (!sibBox) return;
      sibBox.innerHTML = siblingUnlinked.map(sg => {
        const chk = extraGroupKeys.has(sg.key);
        return `
          <div class="jzj-br-merge-row ${chk ? 'is-target' : ''}">
            <button type="button" role="checkbox" aria-checked="${chk ? 'true' : 'false'}" class="jzj-br-pick-btn" data-rl-sib="${encodeHtml(sg.key)}">
              <span class="jzj-chk-box ${chk ? 'is-on' : ''}">${chk ? SVG.checkSm : ''}</span>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${encodeHtml(sg.name)}</span>
              <span class="jzj-br-count">${sg.clips.length}</span>
            </button>
          </div>
        `;
      }).join('');
      paintSummaryAndOpts();
    };

    paintCharList();
    paintSiblings();

    let rlComposing = false;
    searchInp?.addEventListener('compositionstart', () => { rlComposing = true; });
    searchInp?.addEventListener('compositionend', () => {
      rlComposing = false;
      kw = searchInp.value || '';
      paintCharList();
    });
    searchInp?.addEventListener('input', () => {
      if (rlComposing) return;
      kw = searchInp.value || '';
      paintCharList();
    });
    searchInp?.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && !ev.isComposing && ev.keyCode !== 229) {
        ev.preventDefault();
        searchInp.blur();
      }
    });

    wrap.addEventListener('click', async e => {
      e.stopPropagation();
      if (e.target === wrap || e.target.closest('[data-rl-close]')) {
        closeRelinkModal();
        return;
      }
      const pickEl = e.target.closest('[data-rl-pick]');
      if (pickEl) {
        pickedAvatar = pickEl.getAttribute('data-rl-pick') || '';
        paintCharList();
        return;
      }
      const sibEl = e.target.closest('[data-rl-sib]');
      if (sibEl) {
        const sk = sibEl.getAttribute('data-rl-sib') || '';
        if (sk) {
          if (extraGroupKeys.has(sk)) extraGroupKeys.delete(sk);
          else extraGroupKeys.add(sk);
          paintSiblings();
        }
        return;
      }
      if (e.target.closest('[data-rl-adopt-chat]')) {
        adoptActiveChat = !adoptActiveChat;
        paintSummaryAndOpts();
        return;
      }
      const confirmBtn = e.target.closest('[data-rl-confirm]');
      if (confirmBtn) {
        const targetChar = lookup.byAvatar.get(pickedAvatar);
        if (!targetChar) {
          notifier?.warning?.('请先选择一个目标角色卡');
          return;
        }
        const groupsToMerge = [group, ...siblingUnlinked.filter(sg => extraGroupKeys.has(sg.key))];
        const clipsToUpdate = [];
        const oldCardKeys = new Set();
        const now = Date.now();
        const newCardKey = resolveCardKey(targetChar.avatar, targetChar.name);
        const ctx = getStContext();
        const activeChatDisplayName = ctx?.chatMetadata?.name || targetChar.name;

        groupsToMerge.forEach(g => {
          if (g.cardKey && g.cardKey !== newCardKey) oldCardKeys.add(g.cardKey);
          g.clips.forEach(c => {
            if (!c || c.deletedAt) return;
            const cOldKey = resolveCardKey(c.characterAvatar, c.charName);
            if (cOldKey && cOldKey !== newCardKey) oldCardKeys.add(cOldKey);
            const nextC = {
              ...c,
              characterAvatar: targetChar.avatar,
              charName: targetChar.name,
              characterId: targetChar.slot,
              updatedAt: now,
            };
            if (adoptActiveChat && targetChar.isActive && activeChatId) {
              nextC.chatId = activeChatId;
              nextC.chatName = activeChatDisplayName;
            }
            clipsToUpdate.push(nextC);
          });
        });

        if (!clipsToUpdate.length) {
          closeRelinkModal();
          return;
        }
        if (relinkBusy) return;
        relinkBusy = true;
        confirmBtn.disabled = true;
        confirmBtn.textContent = '归并中…';
        try {
          await batchPutClipsDB(clipsToUpdate);
          oldCardKeys.forEach(ok => migrateCardScopedMetadata(ok, newCardKey, true));
          let removedDups = 0;
          if (adoptActiveChat && targetChar.isActive && activeChatId) {
            const allAfter = (await getAllClipsDB({ includeBody: false })).filter(
              c => c && !c.deletedAt && normalizeChatId(c.chatId) === activeChatNorm,
            );
            removedDups = await dedupBranchClips(allAfter);
          }
          state.missingChatIds.clear();
          const newGroupKey = `col::${newCardKey}`;
          if (state.selectedCollectionKey && groupsToMerge.some(g => g.key === state.selectedCollectionKey)) {
            state.selectedCollectionKey = newGroupKey;
          }
          await reloadClips();
          closeRelinkModal();
          notifier?.success?.(
            removedDups > 0
              ? `已归并 ${clipsToUpdate.length} 条至「${targetChar.name}」（去重 ${removedDups} 条）`
              : `已将 ${clipsToUpdate.length} 条片段关联至「${targetChar.name}」`,
          );
        } catch (err) {
          logger.error('[JianZouJi] relink character failed:', err);
          notifier?.error?.('关联角色失败，请查看检测日志');
          confirmBtn.disabled = false;
          confirmBtn.textContent = '确认归并';
        } finally {
          relinkBusy = false;
        }
      }
    });
  }

  function closeBranchModal() {
    unbindViewportSync('branch');
    doc.getElementById(ID.branch)?.remove();
    syncBackdropBlurPause();
  }

  function openBranchModal(group) {
    if (!group) return;
    closeBranchModal();
    const branches = buildBranchesList(group.clips);
    if (!branches.length) return;

    const pickBestDefaultTarget = ids => {
      const cands = branches.filter(b => ids.has(b.chatId));
      if (!cands.length) return '';
      const activeHit = cands.find(b => b.isActive);
      if (activeHit) return activeHit.chatId;
      return cands.slice().sort((a, b) => b.lastAt - a.lastAt)[0].chatId;
    };

    // >= 3 个分支时默认全不勾选，防止 4 合 1 误合并；仅 2 个分支时默认预选并自动以当前/较新存档为主分支
    const picked = branches.length === 2 ? new Set(branches.map(b => b.chatId)) : new Set();
    let targetId = pickBestDefaultTarget(picked);
    let manualTargetLocked = false;
    let mergingBusy = false;

    const wrap = doc.createElement('div');
    wrap.id = ID.branch;
    wrap.innerHTML = `
      <div class="jzj-dlg" role="dialog" aria-modal="true">
        <div class="jzj-dlg-head">
          <strong style="font-size:13.5px;">分支管理 · ${encodeHtml(group.name)}</strong>
          <button type="button" class="jzj-dlg-close" data-br-close>${SVG.close}</button>
        </div>
        <div class="jzj-dlg-body">
          <div class="jzj-br-sec">
            <div class="jzj-field-lbl"><span>自定义分支名称</span><span class="jzj-hint">区分主线 / 支线</span></div>
            ${branches.map(b => `
              <div class="jzj-br-item">
                <div class="jzj-br-meta-line">
                  <span class="jzj-rl-sub" title="${encodeHtml(b.rawHint)}">${encodeHtml(b.subLabel)}</span>
                  <span class="jzj-br-badges">
                    ${b.isActive ? '<span class="jzj-rl-badge">当前对话</span>' : ''}
                    <span class="jzj-br-count">${b.count} 条</span>
                  </span>
                </div>
                <input type="text" class="jzj-f-input" data-br-alias="${encodeHtml(b.chatId)}" value="${encodeHtml(branchAliasMap[b.chatId] || '')}" placeholder="${encodeHtml(formatDefaultBranchLabel(b.chatId, b.index))}" />
              </div>
            `).join('')}
            <div style="display:flex;justify-content:flex-end;">
              <button type="button" class="jzj-btn jzj-btn--pri" data-br-save-names>保存名称</button>
            </div>
          </div>
          ${branches.length >= 2 ? `
            <div class="jzj-br-sec">
              <div class="jzj-field-lbl"><span>合并分支（仅整理片段，不改原对话）</span><span class="jzj-hint" data-br-pick-hint></span></div>
              <div class="jzj-hint" style="line-height:1.45;">勾选要配对整合的分支，建议将当前在玩的新存档设为「主分支」（便于跳转楼层）；重合片段会自动互补保留随记、配图与标签后去重。</div>
              <div style="display:flex;flex-direction:column;gap:5px;" data-br-merge-list></div>
              <div style="display:flex;justify-content:flex-end;margin-top:3px;">
                <button type="button" class="jzj-btn jzj-btn--pri" data-br-merge>合并所选分支</button>
              </div>
            </div>
          ` : ''}
        </div>
        <div class="jzj-dlg-foot">
          <span></span>
          <button type="button" class="jzj-btn" data-br-close>完成</button>
        </div>
      </div>
    `;
    primeModalSkinBeforeMount(wrap);
    doc.body.appendChild(wrap);
    syncBackdropBlurPause();
    bindViewportSync(wrap, 'branch');

    const mergeBox = wrap.querySelector('[data-br-merge-list]');
    const pickHintEl = wrap.querySelector('[data-br-pick-hint]');
    const mergeSubmitBtn = wrap.querySelector('[data-br-merge]');

    const paintMerge = () => {
      if (!mergeBox) return;
      if (!picked.has(targetId) || !manualTargetLocked) {
        targetId = pickBestDefaultTarget(picked);
        if (!picked.has(targetId)) manualTargetLocked = false;
      }
      if (pickHintEl) {
        pickHintEl.textContent = picked.size ? `已选 ${picked.size} 个` : '请勾选要合并的分支';
      }
      if (mergeSubmitBtn) {
        mergeSubmitBtn.disabled = picked.size < 2;
      }
      mergeBox.innerHTML = branches.map(b => {
        const chk = picked.has(b.chatId);
        const isT = chk && targetId === b.chatId;
        return `
          <div class="jzj-br-merge-row ${isT ? 'is-target' : ''}">
            <button type="button" role="checkbox" aria-checked="${chk ? 'true' : 'false'}" class="jzj-br-pick-btn" data-br-pick="${encodeHtml(b.chatId)}">
              <span class="jzj-chk-box ${chk ? 'is-on' : ''}">${chk ? SVG.checkSm : ''}</span>
              <span class="jzj-rl-main">
                <span class="jzj-rl-name-row">
                  <span style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${encodeHtml(b.label)}</span>
                  ${b.isActive ? '<span class="jzj-rl-badge">当前对话</span>' : ''}
                  <span class="jzj-br-count">${b.count}</span>
                </span>
                <span class="jzj-rl-sub" title="${encodeHtml(b.rawHint)}">${encodeHtml(b.subLabel)}</span>
              </span>
            </button>
            <button type="button" class="jzj-br-target-btn ${isT ? 'is-on' : ''}" data-br-target="${encodeHtml(b.chatId)}">${isT ? '主分支' : '设为主'}</button>
          </div>
        `;
      }).join('');
    };
    paintMerge();

    wrap.addEventListener('keydown', ev => {
      const aliasInp = ev.target?.closest?.('[data-br-alias]');
      if (aliasInp && ev.key === 'Enter' && !ev.isComposing && ev.keyCode !== 229) {
        ev.preventDefault();
        aliasInp.blur();
      }
    });

    wrap.addEventListener('click', async e => {
      e.stopPropagation();
      if (e.target === wrap || e.target.closest('[data-br-close]')) { closeBranchModal(); return; }
      const pk = e.target.closest('[data-br-pick]');
      if (pk) {
        const cid = pk.getAttribute('data-br-pick');
        if (cid) {
          if (picked.has(cid)) {
            picked.delete(cid);
            if (targetId === cid) manualTargetLocked = false;
          } else {
            picked.add(cid);
          }
          paintMerge();
        }
        return;
      }
      const tb = e.target.closest('[data-br-target]');
      if (tb) {
        const cid = tb.getAttribute('data-br-target');
        if (cid) {
          picked.add(cid);
          targetId = cid;
          manualTargetLocked = true;
          paintMerge();
        }
        return;
      }
      if (e.target.closest('[data-br-save-names]')) {
        wrap.querySelectorAll('[data-br-alias]').forEach(inp => setBranchDisplayName(inp.getAttribute('data-br-alias'), inp.value));
        notifier?.success?.('分支名称已更新');
        renderCollectionDetail(group.key);
        closeBranchModal();
        return;
      }
      if (e.target.closest('[data-br-merge]')) {
        if (mergingBusy) return;
        const arr = Array.from(picked);
        const srcIds = arr.filter(id => id && id !== targetId);
        if (!targetId || arr.length < 2 || !srcIds.length) {
          notifier?.warning?.('请至少勾选 2 个要合并的分支');
          return;
        }
        // 先同步当前输入框中已填写但尚未点保存的分支别名
        wrap.querySelectorAll('[data-br-alias]').forEach(inp => {
          const aid = inp.getAttribute('data-br-alias');
          const aval = String(inp.value || '').trim();
          if (aid && aval) setBranchDisplayName(aid, aval);
        });

        const targetSample = group.clips.find(c => (String(c.chatId || 'unknown').trim() || 'unknown') === targetId);
        const targetChatName = targetSample?.chatName || group.name;
        const srcSet = new Set(srcIds);
        const toMove = group.clips.filter(c => srcSet.has(String(c.chatId || 'unknown').trim() || 'unknown'));
        if (!toMove.length) return;
        const btn = e.target.closest('[data-br-merge]');
        mergingBusy = true;
        btn.disabled = true;
        btn.textContent = '合并中…';
        try {
          const now = Date.now();
          const stagedMoves = toMove.map(c => ({
            ...c,
            chatId: targetId,
            ...(targetChatName ? { chatName: targetChatName } : {}),
            updatedAt: now,
          }));
          await batchPutClipsDB(stagedMoves);
          toMove.forEach((c, idx) => Object.assign(c, stagedMoves[idx]));
          // 若主分支尚未设置自定义别名，而被合并的旧分支已有别名（如「校园线」），自动继承该别名
          if (!String(branchAliasMap[targetId] || '').trim()) {
            const inherited = srcIds.map(sid => String(branchAliasMap[sid] || '').trim()).find(Boolean);
            if (inherited) branchAliasMap[targetId] = inherited;
          }
          srcIds.forEach(sid => { if (branchAliasMap[sid]) delete branchAliasMap[sid]; });
          saveBranches();
          const targetClips = group.clips.filter(c => !c.deletedAt && (String(c.chatId || 'unknown').trim() || 'unknown') === targetId);
          const removed = await dedupBranchClips(targetClips);
          if (srcSet.has(state.colSelectedBranch)) state.colSelectedBranch = targetId;
          await reloadClips();
          notifier?.success?.(removed > 0 ? `已合并 ${toMove.length} 条，无损去重 ${removed} 条` : `已合并 ${toMove.length} 条片段`);
          const refreshedGroup = getCachedCollections().find(g => g.key === group.key);
          const remainBranches = refreshedGroup ? buildBranchesList(refreshedGroup.clips) : [];
          if (refreshedGroup && remainBranches.length >= 2) {
            openBranchModal(refreshedGroup);
          } else {
            closeBranchModal();
          }
        } catch (err) {
          logger.error('[JianZouJi] merge branches failed:', err);
          notifier?.error?.('合并失败');
          btn.disabled = false;
          btn.textContent = '合并所选分支';
        } finally {
          mergingBusy = false;
        }
      }
    });
  }

  function renderCollectionsView({ skipFilters = false, preserveScroll = false } = {}) {
    if (!ui) return;
    if (state.selectedCollectionKey) {
      renderCollectionDetail(state.selectedCollectionKey, { skipFilters, preserveScroll });
      return;
    }
    const prevSt = preserveScroll ? ui.results.scrollTop : 0;

    const hasColQuery = Boolean(state.colQuery.trim());
    if (!skipFilters) {
      const allTags = new Set();
      state.allClipsCache.forEach(c => normalizeTagArray(c?.tags).forEach(t => allTags.add(t)));
      state.colSelectedTags.forEach(t => allTags.add(t));
      const rawTagArr = Array.from(allTags);
      const tagArr = [
        ...rawTagArr.filter(t => state.colSelectedTags.has(t)),
        ...rawTagArr.filter(t => !state.colSelectedTags.has(t)),
      ];
      ui.filterBar.innerHTML = (tagArr.length || state.allClipsCache.length || hasColQuery)
        ? buildExpandableFilterLineHtml({
            rowKey: 'colTag',
            label: '标签',
            itemsHtml: [
              ...tagArr.map(t => `<button type="button" class="jzj-tag-btn ${state.colSelectedTags.has(t) ? 'is-on' : ''}" data-f-tag="${encodeHtml(t)}">#${encodeHtml(t)}</button>`),
              `<button type="button" class="jzj-tag-btn jzj-tag-btn--add" data-f-add-tag>${SVG.plusSm}<span>标签</span></button>`,
              (state.colSelectedTags.size > 0 || hasColQuery) ? '<button type="button" class="jzj-tag-btn jzj-tag-btn--clear" data-f-clear>清空</button>' : '',
            ].join(''),
          })
        : '';
      syncFilterFades();
    }

    state.clipRenderList = [];
    state.clipRenderCount = 0;
    state.clipRenderOpts = null;
    ui.backBtn?.classList.remove('is-show');
    ui.results.innerHTML = '';
    ui.statusR.innerHTML = '';

    const hasFilter = Boolean(state.colQuery.trim()) || state.colSelectedTags.size > 0;
    const matched = hasFilter ? filterClips(state.allClipsCache, state.colQuery, new Set(), state.colSelectedTags) : state.allClipsCache;
    const groups = hasFilter ? groupCollections(matched) : getCachedCollections();

    if (!groups.length) {
      ui.counter.textContent = '暂无合集';
      setEmptyMsg(state.allClipsCache.length ? '未找到匹配的角色或片段' : '暂无合集 · 收录的片段会按角色自动归档于此');
      return;
    }

    ui.counter.textContent = hasFilter
      ? `匹配 ${groups.length} 位角色 · ${matched.length} 条片段`
      : `共 ${groups.length} 位角色 · ${matched.length} 条片段`;
    setEmptyMsg('');
    hostRaf(() => {
      if (preserveScroll && prevSt > 0 && ui?.results && !state.selectedCollectionKey) {
        ui.results.scrollTop = prevSt;
      }
    });

    const frag = doc.createDocumentFragment();
    groups.forEach(g => {
      const card = doc.createElement('div');
      card.className = 'jzj-col-card';
      card.dataset.colOpen = g.key;
      const castArr = Array.from(g.casts).slice(0, 3);
      const charAvatarSrc = !g.isUnlinked && g.characterAvatar && g.characterAvatar !== 'unknown' ? `/characters/${g.characterAvatar}` : '';
      const imgSrc = charAvatarSrc || g.coverImage || '';
      const branchChip = g.chatIds.size > 1 ? `<span class="jzj-chip-branch">${g.chatIds.size} 分支</span>` : '';
      const unlinkedBtn = g.isUnlinked
        ? `<button type="button" class="jzj-col-unlinked-btn" data-col-relink="${encodeHtml(g.key)}" title="找不到对应角色卡，点击关联到现有角色">${SVG.linkSm}<span>未关联</span></button>`
        : '';

      card.innerHTML = `
        ${imgSrc
          ? `<img class="jzj-col-avatar" src="${encodeHtml(imgSrc)}" decoding="sync" alt="" />`
          : `<div class="jzj-col-fallback">${encodeHtml(g.name.slice(0, 1))}</div>`}
        <div class="jzj-col-body">
          <div class="jzj-col-head">
            <span class="jzj-col-name">${encodeHtml(g.name)}</span>
            <span class="jzj-col-num">${g.clips.length}</span>
            ${unlinkedBtn}
            <span class="jzj-col-date">${formatShortDate(g.lastDate)}</span>
          </div>
          ${g.latestQuote ? `<div class="jzj-col-quote">${encodeHtml(g.latestQuote)}</div>` : ''}
          ${(castArr.length || branchChip) ? `
            <div class="jzj-col-meta">
              ${branchChip}
              ${castArr.map(c => `<span class="jzj-chip-cast">${SVG.userSm}<span>${encodeHtml(c)}</span></span>`).join('')}
            </div>
          ` : ''}
        </div>
      `;

      const img = card.querySelector('.jzj-col-avatar');
      if (img) {
        img.onerror = () => {
          if (charAvatarSrc && g.coverImage && img.dataset.triedFallback !== '1') {
            img.dataset.triedFallback = '1';
            img.src = g.coverImage;
            return;
          }
          const fb = doc.createElement('div');
          fb.className = 'jzj-col-fallback';
          fb.textContent = g.name.slice(0, 1) || '?';
          img.replaceWith(fb);
        };
      }
      frag.appendChild(card);
    });
    ui.results.appendChild(frag);
  }

  function renderCollectionDetail(groupKey, { skipFilters = false, preserveScroll = false } = {}) {
    if (!ui) return;
    const prevSt = preserveScroll ? ui.results.scrollTop : 0;
    const minRenderCount = preserveScroll ? Math.max(CLIP_RENDER_CHUNK, state.clipRenderCount) : CLIP_RENDER_CHUNK;
    const group = getCachedCollections().find(g => g.key === groupKey);
    if (!group) {
      state.selectedCollectionKey = null;
      state.colSelectedBranch = '';
      renderCollectionsView();
      return;
    }

    const branches = buildBranchesList(group.clips);
    const labelMap = new Map(branches.map(b => [b.chatId, b.label]));
    if (state.colSelectedBranch && !labelMap.has(state.colSelectedBranch)) state.colSelectedBranch = '';

    if (!skipFilters) {
      renderTagFilters({
        cardKey: group.cardKey,
        sourceClips: group.clips,
        selectedCasts: state.colSelectedCasts,
        selectedTags: state.colSelectedTags,
        allowAddCast: true,
        branches,
        selectedBranch: state.colSelectedBranch,
        hasQuery: Boolean(state.colQuery.trim()),
      });
    }

    ui.backBtn?.classList.add('is-show');
    ui.results.innerHTML = '';
    ui.statusR.innerHTML = `
      <button type="button" class="jzj-mini-btn ${group.isUnlinked ? 'is-warn' : ''}" data-col-relink="${encodeHtml(group.key)}" title="关联或归并到其他角色卡">${SVG.linkSm}<span>${group.isUnlinked ? '关联角色' : '归并'}</span></button>
      ${branches.length >= 1 ? `<button type="button" class="jzj-mini-btn" data-col-branches>${SVG.branch}<span>分支</span></button>` : ''}
      <button type="button" class="jzj-mini-btn" data-clip-order>
        ${SVG.sort}
        <span>${uiPrefs.clipOrder === 'floor_asc' ? '正序' : '最新'}</span>
      </button>
    `;

    const sorted = sortClipsByPref(group.clips);
    const filtered = filterClips(sorted, state.colQuery, state.colSelectedCasts, state.colSelectedTags, state.colSelectedBranch);
    const hasFilter = Boolean(state.colQuery.trim()) || state.colSelectedCasts.size > 0 || state.colSelectedTags.size > 0 || Boolean(state.colSelectedBranch);
    const countBadge = hasFilter ? `${filtered.length}/${sorted.length}` : String(sorted.length);
    ui.counter.innerHTML = `<span class="jzj-cnt-row"><span class="jzj-cnt-name" title="${encodeHtml(group.name)}">${encodeHtml(group.name)}</span><span class="jzj-col-num">${countBadge}</span></span>`;

    if (!filtered.length) { setEmptyMsg('当前筛选条件下暂无片段'); return; }
    setEmptyMsg('');
    const showBranch = branches.length >= 2 && !state.colSelectedBranch;
    mountChunkedClipCards(filtered, { crossChat: true, labelMap, showBranch }, minRenderCount);
    if (preserveScroll && prevSt > 0) ui.results.scrollTop = prevSt;
  }

  async function reconcileClipsWithLiveCharacters(activeClips) {
    if (!Array.isArray(activeClips) || !activeClips.length) return;
    const lookup = buildLiveCharacterLookup();
    if (!lookup.hasHostChars) return;
    const toSave = [];
    const migrations = [];
    const now = Date.now();
    for (const c of activeClips) {
      if (!c || c.deletedAt) continue;
      const rawAv = String(c.characterAvatar || '').trim();
      const byAv = rawAv && rawAv !== 'unknown' ? lookup.byAvatar.get(rawAv) : null;
      if (byAv) {
        if (c.charName !== byAv.name) {
          c.charName = byAv.name;
          c.updatedAt = now;
          toSave.push(c);
        }
        continue;
      }
      const chatNorm = normalizeChatId(c.chatId);
      const byCh = chatNorm ? lookup.byChat.get(chatNorm) : null;
      if (byCh) {
        const oldKey = resolveCardKey(c.characterAvatar, c.charName);
        const newKey = resolveCardKey(byCh.avatar, byCh.name);
        c.characterAvatar = byCh.avatar;
        c.charName = byCh.name;
        c.characterId = byCh.slot;
        c.updatedAt = now;
        toSave.push(c);
        if (oldKey !== newKey) migrations.push([oldKey, newKey]);
      }
    }
    if (toSave.length) {
      try {
        await batchPutClipsDB(toSave);
        migrations.forEach(([ok, nk]) => {
          const stillUsed = activeClips.some(x => !x.deletedAt && resolveCardKey(x.characterAvatar, x.charName) === ok);
          migrateCardScopedMetadata(ok, nk, !stillUsed);
          if (!stillUsed && state.selectedCollectionKey === `col::${ok}`) {
            state.selectedCollectionKey = `col::${nk}`;
          }
        });
      } catch (err) {
        logger.warn?.('[JianZouJi] auto reconcile character warning:', err);
      }
    }
  }

  async function reloadClips({ preserveScroll = true } = {}) {
    const seq = ++state.reloadSeq;
    const chatId = readActiveChatId();
    const chatNorm = normalizeChatId(chatId);
    const allList = await getAllClipsDB({ includeBody: false });
    if (seq !== state.reloadSeq || !isBootActive()) return;
    const validAll = allList.filter(c => c && !c.deletedAt);
    await reconcileClipsWithLiveCharacters(validAll);
    if (seq !== state.reloadSeq || !isBootActive()) return;
    state.allClipsCache = validAll;
    state.clipsLoaded = true;
    state.clipsChatNorm = chatNorm;
    state.clips = chatNorm ? validAll.filter(c => normalizeChatId(c.chatId) === chatNorm) : [];
    state.colGroupsCache = null;
    state.currentChatClipIds = new Set(state.clips.map(c => Number(c.messageId)));
    syncDiscButtons();
    if (ui?.panel?.classList.contains('is-open')) {
      if (state.activeTab === 'clips') renderClipsView({ preserveScroll });
      else if (state.activeTab === 'collections') renderCollectionsView({ preserveScroll });
    }
  }

  function executeChatSearch({ reuseBase = false, preserveScroll = false } = {}) {
    if (!state.tavernBridge || !ui) return;
    const raw = ui.input.value.trim();
    const floorOnlyMatch = raw.match(/^#(\d+)$/);
    const kws = floorOnlyMatch ? [] : raw.toLowerCase().split(/\s+/).filter(Boolean);
    state.queryTokens = kws;

    if (!raw && state.searchRoleFilter === 'all') {
      state.searchHits = [];
      state.totalHitCount = 0;
      renderSearchFilters();
      renderSearchResults([], '');
      return;
    }

    if (raw && !floorOnlyMatch) pushSearchHistory(raw);
    renderSearchFilters();

    if (floorOnlyMatch) {
      state.searchHits = [];
      state.totalHitCount = 0;
      renderSearchResults([], raw);
      return;
    }

    const maxFloor = readFastLastMessageId();
    if (!Number.isInteger(maxFloor) || maxFloor < 0) {
      state.searchHits = [];
      state.totalHitCount = 0;
      renderSearchResults([], raw);
      setEmptyMsg('当前对话暂无消息');
      return;
    }

    const cid = readActiveChatId() || '_';
    const chatHash = computeFastChatChecksum(maxFloor);
    const baseSig = `${cid}|${maxFloor}|${chatHash}|${kws.join('\x1f')}`;
    let baseMatches = null;
    if (reuseBase && state.searchBaseCache.sig === baseSig) {
      baseMatches = state.searchBaseCache.matches;
    } else {
      let msgs = [];
      try { msgs = readFastAllChatMessages(maxFloor); }
      catch (sErr) { logger.error('[JianZouJi] readFastAllChatMessages search error:', sErr); notifier?.error?.('检索失败'); return; }
      baseMatches = msgs.filter(item => {
        if (!kws.length) return Boolean(getSearchableMessageText(cid, item).trim());
        const text = getSearchableMessageText(cid, item).toLowerCase();
        return kws.every(term => text.includes(term));
      });
      state.searchBaseCache = { sig: baseSig, chatHash, matches: baseMatches };
    }

    const filtered = state.searchRoleFilter === 'all'
      ? baseMatches.slice()
      : baseMatches.filter(item => item.role === state.searchRoleFilter);

    if (uiPrefs.searchOrder === 'desc') filtered.reverse();
    state.totalHitCount = filtered.length;
    state.searchHits = filtered;
    renderSearchResults(state.searchHits, raw, { preserveScroll });
  }

  function activatePanelTab(mode) {
    if (!ui) return;
    clearTimeout(state.liveFilterTimer);
    state.activeTab = mode;
    if ((mode === 'search' || mode === 'clips' || mode === 'collections') && uiPrefs.lastTab !== mode) {
      uiPrefs.lastTab = mode;
      savePrefs();
    }
    ui.tabs.forEach(t => t.classList.toggle('is-active', t.dataset.mode === mode));
    if (mode === 'search') {
      ui.input.placeholder = '输入关键词检索，或 #楼层号 直达…';
      ui.input.value = state.queryTokens.join(' ');
      ui.searchBtn.classList.remove('is-hidden');
      updateClearBtn();
      renderSearchFilters();
      renderSearchResults(state.searchHits, ui.input.value.trim());
    } else if (mode === 'clips') {
      ui.input.placeholder = '筛选当前对话的标题、随记、正文或标签…';
      ui.input.value = state.clipQuery;
      ui.searchBtn.classList.add('is-hidden');
      updateClearBtn();
      state.selectedCollectionKey = null;
      state.searchRenderList = [];
      state.searchRenderCount = 0;
      if (!ui.panel.classList.contains('is-open')) return;
      const curNorm = normalizeChatId(readActiveChatId());
      if (state.clipsLoaded && state.clipsChatNorm === curNorm) {
        renderClipsView();
      } else {
        void reloadClips();
      }
    } else {
      ui.input.placeholder = '筛选全部角色、标题、随记或标签…';
      ui.input.value = state.colQuery;
      ui.searchBtn.classList.add('is-hidden');
      updateClearBtn();
      state.selectedCollectionKey = null;
      state.colSelectedBranch = '';
      state.searchRenderList = [];
      state.searchRenderCount = 0;
      if (!ui.panel.classList.contains('is-open')) return;
      const curNorm = normalizeChatId(readActiveChatId());
      if (state.clipsLoaded && state.clipsChatNorm === curNorm) {
        renderCollectionsView();
      } else {
        void reloadClips();
      }
    }
  }

  function setPanelVisibility(force, focusInput = false) {
    if (!ui) return;
    const isOpen = ui.panel.classList.contains('is-open');
    const next = typeof force === 'boolean' ? force : !isOpen;
    setPopoverOpen(false);
    if (next) {
      applySkinTokens({ checkFresh: true });
      ui.panel.classList.add('is-open');
      syncBackdropBlurPause();
      bindViewportSync(ui.panel, 'panel');
      applyBannerVisuals({ immediatePan: true });
      try {
        const curNorm = normalizeChatId(readActiveChatId());
        if (state.activeTab === 'clips' || state.activeTab === 'collections') {
          if (state.clipsLoaded && state.clipsChatNorm === curNorm) {
            if (state.activeTab === 'clips') renderClipsView();
            else if (state.selectedCollectionKey) renderCollectionDetail(state.selectedCollectionKey);
            else renderCollectionsView();
          } else {
            void reloadClips();
          }
        } else {
          renderSearchFilters();
          if (ui.input.value.trim() || state.searchRoleFilter !== 'all') {
            const curHash = computeFastChatChecksum(readFastLastMessageId());
            if (!state.searchHits.length || state.searchBaseCache.chatHash !== curHash) {
              executeChatSearch({ preserveScroll: state.searchHits.length > 0 });
            }
          }
        }
      } catch (err) {
        logger.error('[JianZouJi] setPanelVisibility render error:', err);
      }
      if (focusInput && state.activeTab === 'search' && !isMobileTouchDevice()) {
        hostRaf(() => {
          try { ui.input.focus({ preventScroll: true }); } catch { ui.input.focus(); }
          ui.input.select();
        });
      }
    } else {
      ui.panel.classList.remove('is-open');
      unbindViewportSync('panel');
      syncBackdropBlurPause();
    }
  }

  function showInterludePanel(focusInput = false) { setPanelVisibility(true, focusInput); }
  function hideInterludePanel() { setPanelVisibility(false); }

  // =========================================================================
  // 交互绑定、双入口挂载与事件监听
  // =========================================================================
  function bindPanelInteractions() {
    if (!ui) return;

    [ui.clearBtn, ui.searchBtn].forEach(b => {
      if (!b) return;
      b.addEventListener('pointerdown', e => e.preventDefault());
      b.addEventListener('mousedown', e => e.preventDefault());
    });

    ui.results.addEventListener('scroll', () => {
      const hasPendingSearch = state.activeTab === 'search'
        && state.searchRenderCount < state.searchRenderList.length
        && state.searchRenderCount < state.searchAutoLimit;
      const hasPendingClips = (state.activeTab === 'clips' || (state.activeTab === 'collections' && state.selectedCollectionKey))
        && state.clipRenderCount < state.clipRenderList.length;
      if (!hasPendingSearch && !hasPendingClips) return;
      if (state.resultsScrollRaf) return;
      state.resultsScrollRaf = hostRaf(() => {
        state.resultsScrollRaf = 0;
        if (!ui?.results || !isBootActive()) return;
        if (ui.results.scrollTop + ui.results.clientHeight < ui.results.scrollHeight - 320) return;
        if (state.activeTab === 'search') {
          if (state.searchRenderCount < state.searchRenderList.length) appendMoreSearchCards();
        } else if (state.activeTab === 'clips' || (state.activeTab === 'collections' && state.selectedCollectionKey)) {
          if (state.clipRenderCount < state.clipRenderList.length) appendMoreClipCards();
        }
      });
    }, { passive: true });

    ui.results.addEventListener('click', async e => {
      if (e.target.closest('[data-s-load-more]')) {
        e.stopPropagation();
        appendMoreSearchCards(true);
        return;
      }
      const fj = e.target.closest('.jzj-floor-jump');
      if (fj) {
        const n = Number(fj.dataset.floorJump);
        if (Number.isInteger(n)) { hideInterludePanel(); void navigateToChatFloor(n); }
        return;
      }

      const sr = e.target.closest('.jzj-search-card');
      if (sr) {
        const m = searchCardMap.get(sr);
        if (!m) return;
        if (e.target.closest('[data-sr-save]')) { e.stopPropagation(); void openClipEditor({ mode: 'create', messageId: Number(m.match.message_id) }); return; }
        if (e.target.closest('[data-sr-jump]')) { e.stopPropagation(); hideInterludePanel(); void navigateToChatFloor(m.match.message_id); return; }
        const sn = sr.querySelector('.jzj-snippet');
        const updateHit = () => {
          const info = sr.querySelector('[data-m-info]');
          const pb = sr.querySelector('[data-m-prev]');
          const nb = sr.querySelector('[data-m-next]');
          if (sn) sn.innerHTML = composeHitExcerpt(m.match.message, state.queryTokens, m.idx, m.plain);
          if (info) info.textContent = `${m.idx + 1} / ${m.count}`;
          if (pb) pb.disabled = m.idx === 0;
          if (nb) nb.disabled = m.idx >= m.count - 1;
        };
        if (e.target.closest('[data-m-prev]')) { e.stopPropagation(); if (m.idx > 0) { m.idx--; updateHit(); } return; }
        if (e.target.closest('[data-m-next]')) { e.stopPropagation(); if (m.idx < m.count - 1) { m.idx++; updateHit(); } return; }
        openSearchInspectModal(m.listIdx);
        return;
      }

      const relinkCardBtn = e.target.closest('[data-col-relink]');
      if (relinkCardBtn) {
        e.stopPropagation();
        const gKey = relinkCardBtn.getAttribute('data-col-relink');
        const gObj = getCachedCollections().find(x => x.key === gKey) || groupCollections(state.allClipsCache).find(x => x.key === gKey);
        if (gObj) openRelinkModal(gObj);
        return;
      }

      const col = e.target.closest('[data-col-open]');
      if (col) {
        e.stopPropagation();
        state.selectedCollectionKey = col.getAttribute('data-col-open');
        state.colSelectedCasts.clear();
        state.colSelectedBranch = '';
        state.filterExpanded.cast = false;
        state.filterExpanded.tag = false;
        state.filterExpanded.branch = false;
        renderCollectionDetail(state.selectedCollectionKey);
        return;
      }

      const cc = e.target.closest('.jzj-clip-card');
      if (cc) {
        const meta = clipCardMap.get(cc);
        if (!meta) return;
        const { clip, listCtx, crossChat } = meta;
        if (e.target.closest('[data-cl-edit]')) { e.stopPropagation(); void openClipEditor({ mode: 'edit', clip }); return; }
        if (e.target.closest('[data-cl-jump]')) {
          e.stopPropagation();
          const curJump = getClipJumpStatus(clip, crossChat);
          if (!curJump.ok) {
            notifier?.warning?.(curJump.reason);
            return;
          }
          hideInterludePanel();
          const needCross = curJump.mode === 'branch';
          void navigateToChatFloor(clip.messageId, needCross ? clip.chatId : null, needCross ? (curJump.targetAvatar || clip.characterAvatar) : null, {
            forceWindow: needCross,
            fallbackText: clip.previewText ?? '',
          });
          return;
        }
        const delBtn = e.target.closest('[data-cl-del]');
        if (delBtn) {
          e.stopPropagation();
          if (delBtn.dataset.armed !== '1') {
            delBtn.dataset.armed = '1';
            delBtn.classList.add('is-danger-armed');
            delBtn.textContent = '确认移除';
            const prevT = Number(delBtn.dataset.armTimer || 0);
            if (prevT) { clearTimeout(prevT); state.cardArmTimers.delete(prevT); }
            const tId = setTimeout(() => {
              state.cardArmTimers.delete(tId);
              if (delBtn.isConnected) {
                delete delBtn.dataset.armed;
                delBtn.classList.remove('is-danger-armed');
                delBtn.innerHTML = SVG.trash2;
              }
            }, 2600);
            state.cardArmTimers.add(tId);
            delBtn.dataset.armTimer = String(tId);
            return;
          }
          const prevT = Number(delBtn.dataset.armTimer || 0);
          if (prevT) { clearTimeout(prevT); state.cardArmTimers.delete(prevT); }
          await removeClip(clip.uid);
          notifier?.info?.('已移除片段');
          return;
        }
        void openReaderModal(clip, listCtx);
      }
    });

    ui.panel.addEventListener('click', async e => {
      e.stopPropagation();
      if (e.target === ui.panel) { hideInterludePanel(); return; }

      const tab = e.target.closest('.jzj-tab');
      if (tab?.dataset.mode) {
        setPopoverOpen(false);
        const targetMode = tab.dataset.mode;
        if (targetMode === state.activeTab) {
          if (ui.results && ui.results.scrollTop > 4) {
            try { ui.results.scrollTo({ top: 0, behavior: 'smooth' }); } catch { ui.results.scrollTop = 0; }
            return;
          }
          if (targetMode === 'collections' && state.selectedCollectionKey) {
            activatePanelTab('collections');
          }
          return;
        }
        activatePanelTab(targetMode);
        return;
      }

      const actEl = e.target.closest('[data-act]');
      if (actEl) {
        const act = actEl.getAttribute('data-act');
        if (act === 'close') { hideInterludePanel(); return; }
        if (act === 'more') { setPopoverOpen(!state.actionsOpen); return; }
        setPopoverOpen(false);
        if (act === 'banner') openBannerModal();
        else if (act === 'exclude') openExcludeModal();
        else if (act === 'latest') void resetFullChatStream();
        else if (act === 'export') void exportBackupInteractive();
        else if (act === 'import') void importBackupInteractive();
        else if (act === 'diag') {
          void openDiagModal();
        }
        return;
      }

      const skinBtn = e.target.closest('[data-skin]');
      if (skinBtn) {
        const nextSkin = skinBtn.getAttribute('data-skin') || 'auto';
        if (uiPrefs.skin === nextSkin) return;
        uiPrefs.skin = nextSkin;
        ui.skinBox.querySelectorAll('[data-skin]').forEach(b => b.setAttribute('data-active', b.getAttribute('data-skin') === nextSkin ? 'true' : 'false'));
        applySkinTokens({ atomic: true });
        if (state.skinPrefsSaveTimer) clearTimeout(state.skinPrefsSaveTimer);
        state.skinPrefsSaveTimer = setTimeout(() => {
          state.skinPrefsSaveTimer = 0;
          if (isBootActive()) savePrefs();
        }, 0);
        return;
      }

      if (e.target.closest('[data-clear-input]')) {
        clearTimeout(state.liveFilterTimer);
        ui.input.value = '';
        updateClearBtn();
        if (state.activeTab === 'search') executeChatSearch();
        else if (state.activeTab === 'clips') { state.clipQuery = ''; renderClipsView(); }
        else { state.colQuery = ''; renderCollectionsView(); }
        try { ui.input.focus({ preventScroll: true }); } catch { ui.input.focus(); }
        return;
      }

      if (e.target.closest('[data-search-go]')) { if (state.activeTab === 'search') runSafeAction(() => executeChatSearch(), 'executeChatSearch'); return; }

      const histBtn = e.target.closest('[data-s-hist]');
      if (histBtn) { ui.input.value = histBtn.getAttribute('data-s-hist') || ''; updateClearBtn(); executeChatSearch(); return; }
      if (e.target.closest('[data-s-hist-clear]')) { clearSearchHistory(); renderSearchFilters(); return; }

      const roleBtn = e.target.closest('[data-s-role]');
      if (roleBtn) { state.searchRoleFilter = roleBtn.getAttribute('data-s-role') || 'all'; executeChatSearch({ reuseBase: true }); return; }

      if (e.target.closest('[data-s-order]')) {
        uiPrefs.searchOrder = uiPrefs.searchOrder === 'desc' ? 'asc' : 'desc';
        savePrefs();
        executeChatSearch({ reuseBase: true });
        return;
      }

      if (e.target.closest('[data-clip-order]')) {
        uiPrefs.clipOrder = uiPrefs.clipOrder === 'floor_asc' ? 'time_desc' : 'floor_asc';
        savePrefs();
        if (state.activeTab === 'clips') renderClipsView();
        else if (state.activeTab === 'collections') renderCollectionsView();
        return;
      }

      if (e.target.closest('[data-col-back]')) {
        state.selectedCollectionKey = null;
        state.colSelectedCasts.clear();
        state.colSelectedBranch = '';
        state.filterExpanded.cast = false;
        state.filterExpanded.tag = false;
        state.filterExpanded.branch = false;
        renderCollectionsView();
        return;
      }

      const relinkTopBtn = e.target.closest('[data-col-relink]');
      if (relinkTopBtn) {
        const gKey = relinkTopBtn.getAttribute('data-col-relink') || state.selectedCollectionKey;
        const g = getCachedCollections().find(x => x.key === gKey);
        if (g) openRelinkModal(g);
        return;
      }

      if (e.target.closest('[data-col-branches]') && state.selectedCollectionKey) {
        const g = getCachedCollections().find(x => x.key === state.selectedCollectionKey);
        if (g) openBranchModal(g);
        return;
      }

      const brBtn = e.target.closest('[data-f-branch]');
      if (brBtn && state.selectedCollectionKey) {
        const v = brBtn.getAttribute('data-f-branch') || '';
        state.colSelectedBranch = state.colSelectedBranch === v ? '' : v;
        renderCollectionDetail(state.selectedCollectionKey);
        return;
      }

      const castBtn = e.target.closest('[data-f-cast]');
      if (castBtn) {
        const v = castBtn.getAttribute('data-f-cast');
        const set = state.activeTab === 'clips' ? state.clipSelectedCasts : state.colSelectedCasts;
        if (set.has(v)) set.delete(v); else set.add(v);
        if (state.activeTab === 'clips') renderClipsView(); else renderCollectionsView();
        return;
      }

      const tagBtn = e.target.closest('[data-f-tag]');
      if (tagBtn) {
        const v = tagBtn.getAttribute('data-f-tag');
        const set = state.activeTab === 'clips' ? state.clipSelectedTags : state.colSelectedTags;
        if (set.has(v)) set.delete(v); else set.add(v);
        if (state.activeTab === 'clips') renderClipsView(); else renderCollectionsView();
        return;
      }

      const expLineBtn = e.target.closest('[data-f-expand]');
      if (expLineBtn) {
        const rk = expLineBtn.getAttribute('data-f-expand') || '';
        if (rk && propOwned(state.filterExpanded, rk)) {
          state.filterExpanded[rk] = !state.filterExpanded[rk];
          const lineEl = expLineBtn.closest('.jzj-filter-line');
          if (lineEl) {
            const nextExp = state.filterExpanded[rk];
            lineEl.classList.toggle('is-expanded', nextExp);
            expLineBtn.classList.toggle('is-on', nextExp);
            expLineBtn.title = nextExp ? '收起单行' : '展开全部';
            expLineBtn.innerHTML = nextExp ? SVG.chevU : SVG.chevD;
            syncFilterFades();
          }
        }
        return;
      }

      const addCast = e.target.closest('[data-f-add-cast]');
      if (addCast) { openCastModal(addCast.getAttribute('data-f-add-cast')); return; }

      if (e.target.closest('[data-f-add-tag]')) { openTagModal(); return; }

      if (e.target.closest('[data-f-clear]')) {
        clearTimeout(state.liveFilterTimer);
        if (ui?.input) {
          ui.input.value = '';
          updateClearBtn();
        }
        if (state.activeTab === 'clips') {
          state.clipQuery = '';
          state.clipSelectedCasts.clear();
          state.clipSelectedTags.clear();
          renderClipsView();
        } else {
          state.colQuery = '';
          state.colSelectedCasts.clear();
          state.colSelectedTags.clear();
          state.colSelectedBranch = '';
          renderCollectionsView();
        }
        return;
      }

    });

    let mainInputComposing = false;
    const handleMainInputLive = () => {
      updateClearBtn();
      if (mainInputComposing) return;
      if (state.activeTab === 'search' && !ui.input.value.trim()) {
        executeChatSearch();
      } else if (state.activeTab === 'clips') {
        const hadQ = Boolean(state.clipQuery.trim());
        state.clipQuery = ui.input.value;
        const hasQ = Boolean(state.clipQuery.trim());
        const skipF = hadQ === hasQ;
        clearTimeout(state.liveFilterTimer);
        state.liveFilterTimer = setTimeout(() => { if (isBootActive()) renderClipsView({ skipFilters: skipF }); }, 120);
      } else if (state.activeTab === 'collections') {
        const hadQ = Boolean(state.colQuery.trim());
        state.colQuery = ui.input.value;
        const hasQ = Boolean(state.colQuery.trim());
        const skipF = hadQ === hasQ;
        clearTimeout(state.liveFilterTimer);
        state.liveFilterTimer = setTimeout(() => { if (isBootActive()) renderCollectionsView({ skipFilters: skipF }); }, 120);
      }
    };
    ui.input.addEventListener('compositionstart', () => { mainInputComposing = true; });
    ui.input.addEventListener('compositionend', () => { mainInputComposing = false; handleMainInputLive(); });
    ui.input.addEventListener('input', handleMainInputLive);

    ui.input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        if (e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        if (state.activeTab === 'search') runSafeAction(() => executeChatSearch(), 'executeChatSearch');
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        hideInterludePanel();
      }
    });

    state.filterResizeHandler = () => {
      syncFilterFades();
      if (isAnyUiOpen()) applyBannerVisuals();
      if (state.readerOpen && state.currentReadingClip) {
        const rdBody = doc.querySelector(`#${ID.reader} [data-rd-body]`);
        const hWrap = rdBody?.querySelector('[data-clip-hero]');
        const hImg = rdBody?.querySelector('[data-clip-hero-img]');
        if (hWrap && hImg) syncImgVerticalPan(hImg, hWrap, state.currentReadingClip.photoPosY, rdBody.classList.contains('is-export-preview') ? 380 : 360);
      }
    };
    hostWin.addEventListener('resize', state.filterResizeHandler);

    state.outsideClickListener = ev => {
      if (state.actionsOpen && ui?.menuWrap && !ui.menuWrap.contains(ev.target)) setPopoverOpen(false);
    };
    doc.addEventListener('click', state.outsideClickListener, true);

    // 拦截插件按钮/胶囊/角标长按菜单与安卓点按搜索，仅放行正文、摘要、日志、长图预览与输入框
    state.uiContextMenuGuard = ev => {
      const t = ev?.target;
      if (!t || typeof t.closest !== 'function') return;
      const inPlugin = t.closest(`#${ID.panel}, #${ID.reader}, #${ID.editor}, #${ID.cast}, #${ID.branch}, #${ID.relink}, #${ID.exclude}, #${ID.banner}, #${ID.diag}, #${ID.confirm}`);
      if (!inPlugin) return;
      if (t.closest('input, textarea, [contenteditable="true"], .jzj-imgprev-stage, .jzj-rd-msg:not(.is-editing), .jzj-rd-title, .jzj-rd-note-txt, .jzj-snippet, .jzj-note-line, .jzj-diag-pre')) {
        return;
      }
      if (ev.cancelable) ev.preventDefault();
    };
    doc.addEventListener('contextmenu', state.uiContextMenuGuard, true);

    bindDiscDelegatedGestures();

    state.escKeyListener = ev => {
      if (ev.key === 'Escape') {
        if (doc.getElementById(ID.confirm)) { closeConfirmDialog(false); return; }
        if (doc.getElementById(ID.imgPreview)) { closeImgPreviewModal(); return; }
        if (doc.getElementById(ID.relink)) { closeRelinkModal(); return; }
        if (doc.getElementById(ID.diag)) { closeDiagModal(); return; }
        if (doc.getElementById(ID.exclude)) { closeExcludeModal(); return; }
        if (doc.getElementById(ID.banner)) { closeBannerModal(); return; }
        if (doc.getElementById(ID.branch)) { closeBranchModal(); return; }
        if (doc.getElementById(ID.cast)) { closeCastModal(); return; }
        const openEditorEl = doc.getElementById(ID.editor);
        if (openEditorEl) {
          if (openEditorEl.classList.contains('is-body-step')) {
            openEditorEl.querySelector('[data-ed-body-cancel]')?.click();
            return;
          }
          closeEditorModal();
          return;
        }
        if (state.readerOpen) {
          const openFontMenu = doc.querySelector(`#${ID.reader} .jzj-font-menu.is-open`);
          if (openFontMenu) {
            openFontMenu.classList.remove('is-open');
            return;
          }
          const openAa = doc.querySelector(`#${ID.reader} .jzj-aa-bar.is-open`);
          if (openAa) {
            const aaBtn = doc.querySelector(`#${ID.reader} [data-rd-aa], #${ID.reader} [data-si-aa]`);
            if (aaBtn) aaBtn.click();
            else openAa.classList.remove('is-open');
            return;
          }
          const openPhoto = doc.querySelector(`#${ID.reader} .jzj-photo-bar.is-open`);
          if (openPhoto) {
            const phBtn = doc.querySelector(`#${ID.reader} [data-rd-photo]`);
            if (phBtn) phBtn.click();
            else openPhoto.classList.remove('is-open');
            return;
          }
          const openExp = doc.querySelector(`#${ID.reader} .jzj-exp-bar.is-open`);
          if (openExp) {
            const exBtn = doc.querySelector(`#${ID.reader} [data-rd-export]`);
            if (exBtn) exBtn.click();
            else openExp.classList.remove('is-open');
            return;
          }
          if (state.readingEditMode) {
            void confirmDiscardEditIfDirty().then(ok => {
              if (ok && state.currentReadingClip) void openReaderModal(state.currentReadingClip, state.readingList, { editMode: false });
            });
          } else {
            closeReaderModal();
          }
          return;
        }
        if (ui?.panel.classList.contains('is-open')) {
          if (state.actionsOpen) { setPopoverOpen(false); return; }
          hideInterludePanel();
          return;
        }
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && ev.code === 'KeyF') {
        ev.preventDefault();
        showInterludePanel(true);
      }
    };
    doc.addEventListener('keydown', state.escKeyListener, true);

    installMesDiscButtons();
  }

  function syncExtMenuAlignment(menu, btnEl, icoEl) {
    if (!menu || !btnEl || !icoEl) return;
    const sampleItem = Array.from(menu.querySelectorAll('.list-group-item'))
      .find(el => el !== btnEl && !btnEl.contains(el));
    if (!sampleItem) return;
    try {
      if (sampleItem.classList?.contains('flexGap5')) btnEl.classList.add('flexGap5');
      const siblingWrapped = Boolean(
        sampleItem.parentElement
        && sampleItem.parentElement !== menu
        && sampleItem.parentElement.classList.contains('extension_container'),
      );
      if (siblingWrapped && btnEl.parentElement === menu) {
        const wrap = doc.createElement('div');
        wrap.id = ID.extMenuWrap;
        wrap.className = 'extension_container';
        btnEl.replaceWith(wrap);
        wrap.appendChild(btnEl);
      }
      const itemCs = hostWin.getComputedStyle(sampleItem);
      if (itemCs) {
        for (const prop of ['paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom', 'columnGap', 'gap', 'fontSize']) {
          const val = itemCs[prop];
          if (val && val !== 'normal') btnEl.style[prop] = val;
        }
      }
      const sampleIco = sampleItem.querySelector('.extensionsMenuExtensionButton, .fa-fw, i, svg');
      if (sampleIco && sampleIco !== icoEl) {
        const icoCs = hostWin.getComputedStyle(sampleIco);
        if (icoCs) {
          for (const prop of ['width', 'marginLeft', 'marginRight', 'paddingLeft', 'paddingRight', 'fontSize']) {
            const val = icoCs[prop];
            if (val && val !== 'auto') icoEl.style[prop] = val;
          }
        }
      }
    } catch { /* ignore */ }
  }

  function mountExtMenuButton(retry = 0) {
    if (!isBootActive() || doc.getElementById(ID.menuBtn)) return;
    const menu = doc.getElementById('extensions_menu') || doc.getElementById('extensionsMenu');
    if (menu) {
      const sampleItem = menu.querySelector('.list-group-item');
      const useWrap = Boolean(
        sampleItem?.parentElement
        && sampleItem.parentElement !== menu
        && sampleItem.parentElement.classList.contains('extension_container'),
      );
      const hasFlexGap5 = Boolean(sampleItem?.classList?.contains('flexGap5'));

      const btn = doc.createElement('div');
      btn.id = ID.menuBtn;
      btn.className = `list-group-item flex-container${hasFlexGap5 ? ' flexGap5' : ''} interactable`;
      btn.setAttribute('tabindex', '0');
      btn.title = '间奏集';
      btn.innerHTML = `<div class="fa-solid fa-fw extensionsMenuExtensionButton jzj-ext-ico">${SVG.discFill}</div><span>间奏集</span>`;
      btn.addEventListener('click', () => showInterludePanel(false));

      const icoEl = btn.querySelector('.jzj-ext-ico');
      if (useWrap) {
        const wrap = doc.createElement('div');
        wrap.id = ID.extMenuWrap;
        wrap.className = 'extension_container';
        wrap.appendChild(btn);
        menu.prepend(wrap);
      } else {
        menu.prepend(btn);
      }

      syncExtMenuAlignment(menu, btn, icoEl);
      const wandBtn = doc.getElementById('extensionsMenuButton');
      if (wandBtn) {
        const onWandClick = () => {
          hostRaf(() => {
            if (isBootActive() && btn.isConnected) syncExtMenuAlignment(menu, btn, icoEl);
          });
        };
        wandBtn.addEventListener('click', onWandClick, { passive: true });
        state.extMenuSyncCleanup = () => wandBtn.removeEventListener('click', onWandClick);
      }
    } else if (retry < 40) {
      state.menuRetryTimer = setTimeout(() => mountExtMenuButton(retry + 1), 500);
    }
  }

  function locateHostMethod(methodName) {
    const scopes = [window, hostWin, state.tavernBridge, state.tavernBridge?.scriptButtons];
    for (const sc of scopes) {
      if (sc && typeof sc[methodName] === 'function') {
        return sc[methodName].bind(sc);
      }
    }
    const rawBind = state.tavernBridge?._bind;
    if (rawBind && typeof rawBind[methodName] === 'function') {
      return rawBind[methodName].bind(window);
    }
    return null;
  }

  function connectTavernToolbarButton() {
    const registerBtns = locateHostMethod('appendInexistentScriptButtons') || locateHostMethod('replaceScriptButtons');
    const resolveTopic = locateHostMethod('getButtonEvent');
    if (!registerBtns || !resolveTopic) return;

    try {
      registerBtns([{ name: QR_NAME, visible: false }]);
      const topic = resolveTopic(QR_NAME);
      if (!topic) return;

      const onTrigger = () => setPanelVisibility(undefined, false);
      const subEvent = locateHostMethod('eventOn') || locateHostMethod('eventOnButton');
      const unsubEvent = locateHostMethod('eventRemoveListener');

      state.qrTopic = topic;

      if (subEvent) {
        subEvent(topic, onTrigger);
        state.qrBound = true;
        state.qrUnsubscribe = unsubEvent ? () => unsubEvent(topic, onTrigger) : null;
        return;
      }

      const pollDomBtn = (tries = 0) => {
        if (!isBootActive()) return;
        const domBtn = doc.getElementById(topic);
        if (!domBtn) {
          if (tries < 10) state.qrRetryTimer = setTimeout(() => pollDomBtn(tries + 1), 220);
          return;
        }
        domBtn.addEventListener('click', onTrigger);
        state.qrFallbackBinding = { el: domBtn, fn: onTrigger };
        state.qrBound = true;
      };
      pollDomBtn();
    } catch (err) {
      logger.error('[JianZouJi] connectTavernToolbarButton error:', err);
    }
  }

  function subscribeHostLifecycleEvents() {
    const queueThemeRefresh = () => {
      if (!isBootActive()) return;
      state.discFsChecked = false;
      if (uiPrefs.skin !== 'auto' && uiPrefs.exportTheme !== 'auto') return;
      state.themeDirty = true;
      state.cachedAutoPalette = null;
      state.cachedAutoHostSig = '';
      if (!isAnyUiOpen()) {
        if (state.hostAccentTimer) { clearTimeout(state.hostAccentTimer); state.hostAccentTimer = 0; }
        state.lastAppliedHostAccent = '';
        doc.documentElement?.style?.removeProperty('--jzj-host-accent');
        return;
      }
      state.themeSyncTimers.forEach(t => clearTimeout(t));
      state.themeSyncTimers = [
        setTimeout(() => { if (isBootActive() && isAnyUiOpen()) applySkinTokens(); }, 140),
        setTimeout(() => { if (isBootActive() && isAnyUiOpen()) applySkinTokens(); }, 460),
      ];
    };
    state.themeChangeHandler = e => {
      if (e?.target?.id === 'themes') {
        queueThemeRefresh();
        const t = setTimeout(() => { if (isBootActive()) syncDiscFallbackFontSize(null, { force: true }); }, 160);
        state.themeSyncTimers.push(t);
      }
    };
    doc.addEventListener('change', state.themeChangeHandler, true);

    if (!state.rootThemeObserver && doc.documentElement) {
      const MO = hostWin.MutationObserver || MutationObserver;
      const snapshotRootAttrs = () => {
        const rootEl = doc.documentElement;
        return `${rootEl.className || ''}|${rootEl.getAttribute('data-sf-mode') || ''}|${rootEl.getAttribute('data-theme') || ''}`;
      };
      let prevSnap = snapshotRootAttrs();
      state.rootThemeObserver = new MO(() => {
        if (!isBootActive()) return;
        const nextSnap = snapshotRootAttrs();
        if (nextSnap !== prevSnap) {
          prevSnap = nextSnap;
          queueThemeRefresh();
        }
      });
      state.rootThemeObserver.observe(doc.documentElement, { attributes: true, attributeFilter: ['class', 'data-sf-mode', 'data-theme'] });
    }

    try {
      const st = getStContext();
      const bus = st?.eventSource;
      const settingsUpdatedEv = st?.eventTypes?.SETTINGS_UPDATED;
      if (bus && settingsUpdatedEv && typeof bus.on === 'function') {
        const onHostSettingsUpdated = () => {
          const extTs = Number(getStContext()?.extensionSettings?.[EXT_SETTINGS_KEY]?.updatedAt || 0);
          if (Date.now() < state.selfSettingsSaveUntil || (state.lastSelfBackupTs > 0 && extTs === state.lastSelfBackupTs)) {
            if (!checkAutoThemeFreshness()) return;
          }
          queueThemeRefresh();
        };
        bus.on(settingsUpdatedEv, onHostSettingsUpdated);
        state.stUnsubs.push(() => {
          if (typeof bus.removeListener === 'function') bus.removeListener(settingsUpdatedEv, onHostSettingsUpdated);
          else if (typeof bus.off === 'function') bus.off(settingsUpdatedEv, onHostSettingsUpdated);
        });
      }
    } catch (err) {
      logger.warn?.('[JianZouJi] SETTINGS_UPDATED hook warning:', err);
    }

    let subEvent = hostWin !== window ? locateHostMethod('eventOn') : null;
    let unsubEvent = hostWin !== window ? locateHostMethod('eventRemoveListener') : null;
    if (!subEvent) {
      const nativeBus = getStContext()?.eventSource;
      if (nativeBus && typeof nativeBus.on === 'function') {
        const mapNativeTopic = topic => {
          const et = getStContext()?.eventTypes || {};
          if (topic === 'chat_id_changed') return et.CHAT_CHANGED || 'chat_id_changed';
          if (topic === 'character_selected') return et.CHARACTER_SELECTED || 'character_selected';
          if (topic === 'more_messages_loaded') return et.MORE_MESSAGES_LOADED || 'more_messages_loaded';
          return topic;
        };
        subEvent = (topic, fn) => nativeBus.on(mapNativeTopic(topic), fn);
        unsubEvent = (topic, fn) => {
          const evName = mapNativeTopic(topic);
          if (typeof nativeBus.removeListener === 'function') nativeBus.removeListener(evName, fn);
          else if (typeof nativeBus.off === 'function') nativeBus.off(evName, fn);
        };
      } else {
        subEvent = locateHostMethod('eventOn');
        unsubEvent = locateHostMethod('eventRemoveListener');
      }
    }
    if (!subEvent) return;

    for (const topic of ['chat_id_changed', 'character_selected', 'more_messages_loaded']) {
      try {
        const listener = () => {
          if (!isBootActive()) return;
          if (topic !== 'more_messages_loaded') {
            state.searchPlainCache.clear();
            state.rawInspectHtmlCache.clear();
            state.searchBaseCache = { sig: '', chatHash: 0, matches: [] };
            state.missingChatIds.clear();
            state.filterExpanded.cast = false;
            state.filterExpanded.tag = false;
            state.clipSelectedCasts.clear();
            state.clipSelectedTags.clear();
            state.searchHits = [];
            state.totalHitCount = 0;
            state.searchRenderList = [];
            state.searchRenderCount = 0;
            state.queryTokens = [];
            if (ui && state.activeTab === 'search') {
              ui.input.value = '';
              updateClearBtn();
              if (ui.panel.classList.contains('is-open')) {
                renderSearchFilters();
                renderSearchResults([], '');
              }
            }
          }
          void refreshCurrentChatMarkers();
          if (ui?.panel.classList.contains('is-open') && (state.activeTab === 'clips' || state.activeTab === 'collections')) {
            void reloadClips({ preserveScroll: topic === 'more_messages_loaded' });
          }
        };
        subEvent(topic, listener);
        if (unsubEvent) state.stUnsubs.push(() => unsubEvent(topic, listener));
      } catch (err) {
        logger.warn?.(`[JianZouJi] event hook (${topic}) warning:`, err);
      }
    }
  }

  function buildNativeStBridgeFallback() {
    const ctx = getStContext();
    if (!ctx || !Array.isArray(ctx.chat)) return null;
    const mapTopic = topic => {
      const et = ctx.eventTypes || {};
      if (topic === 'chat_id_changed') return et.CHAT_CHANGED || 'chat_id_changed';
      if (topic === 'character_selected') return et.CHARACTER_SELECTED || 'character_selected';
      if (topic === 'more_messages_loaded') return et.MORE_MESSAGES_LOADED || 'more_messages_loaded';
      return topic;
    };
    return {
      __isNativeFallback: true,
      getLastMessageId() {
        const c = getStContext()?.chat;
        return Array.isArray(c) && c.length ? c.length - 1 : -1;
      },
      getChatMessages(rangeStr) {
        const c = getStContext()?.chat;
        if (!Array.isArray(c) || !c.length) return [];
        const s = String(rangeStr ?? '').trim();
        let start = 0;
        let end = c.length - 1;
        const mRange = s.match(/^(\d+)\s*-\s*(\d+)$/);
        if (mRange) {
          start = Math.max(0, Number(mRange[1]));
          end = Math.min(c.length - 1, Number(mRange[2]));
        } else if (/^\d+$/.test(s)) {
          start = Number(s);
          end = start;
        } else {
          return [];
        }
        if (start > end || start >= c.length) return [];
        const out = [];
        for (let i = start; i <= end; i++) {
          const item = c[i];
          if (!item) continue;
          const rawEntry = {
            message_id: i,
            name: item.name || '',
            role: item.is_system ? 'system' : (item.is_user ? 'user' : 'assistant'),
            is_hidden: Boolean(item.is_system),
            message: String(item.mes ?? ''),
          };
          out.push(normalizeBridgeChatMessage(rawEntry, getStContext()));
        }
        return out;
      },
      eventOn(topic, fn) {
        const bus = getStContext()?.eventSource;
        if (bus && typeof bus.on === 'function') bus.on(mapTopic(topic), fn);
      },
      eventRemoveListener(topic, fn) {
        const bus = getStContext()?.eventSource;
        const evName = mapTopic(topic);
        if (bus && typeof bus.removeListener === 'function') bus.removeListener(evName, fn);
        else if (bus && typeof bus.off === 'function') bus.off(evName, fn);
      },
    };
  }

  async function bootstrapInterlude() {
    state.tavernBridge = await pollHostReady(() => (window.TavernHelper ?? hostWin.TavernHelper) || buildNativeStBridgeFallback());
    if (!state.tavernBridge || !isBootActive()) return;

    await openVaultDatabase();
    if (!isBootActive()) return;

    await reconcileConfigBackup();
    if (!isBootActive()) return;

    await loadBannerFromVault();
    if (!isBootActive()) return;

    mountCoreStylesheet();
    mountInterludeDom();
    bindPanelInteractions();
    mountExtMenuButton();
    connectTavernToolbarButton();
    subscribeHostLifecycleEvents();
    renderSearchFilters();
    renderSearchResults([], '');
    if (uiPrefs.lastTab === 'clips' || uiPrefs.lastTab === 'collections') {
      activatePanelTab(uiPrefs.lastTab);
    }
    try { await refreshCurrentChatMarkers(); } catch (err) { logger.warn?.('[JianZouJi] boot marker sync warning:', err); }
    if (!isBootActive()) return;
    scheduleIdleTombstoneMaintenance();

    state.visibilityHandler = () => {
      if (doc.visibilityState === 'hidden') flushPendingConfigSync();
    };
    doc.addEventListener('visibilitychange', state.visibilityHandler);

    state.hostPagehideHandler = () => { flushPendingConfigSync(); };
    if (hostWin !== window) hostWin.addEventListener('pagehide', state.hostPagehideHandler);

    state.pagehideHandler = e => {
      flushPendingConfigSync();
      if (e && e.persisted) return;
      destroy();
    };
    window.addEventListener('pagehide', state.pagehideHandler);

    const apiObj = {
      token: BOOT_TOKEN,
      open: showInterludePanel,
      close: hideInterludePanel,
      toggle: () => setPanelVisibility(),
      openClips: () => { activatePanelTab('clips'); showInterludePanel(); },
      openCollections: () => { activatePanelTab('collections'); showInterludePanel(); },
      destroy,
      version: VERSION,
      isNativeHost: IS_NATIVE_HOST,
    };
    hostWin[INSTANCE_KEY] = apiObj;
    window.JianZouJi = apiObj;
    pushDiagLog('INFO', [`JianZouJi v${VERSION} initialized.`]);
  }

  bootstrapInterlude().catch(err => logger.error('[JianZouJi] bootstrap failed:', err));
})();
