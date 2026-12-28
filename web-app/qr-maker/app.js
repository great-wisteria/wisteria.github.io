/**
 * Multi-Layer QR Maker Studio
 * - Collapsible "^ QRコード設定" & "^ 中央イラスト設定" in both Creation Modal and Right Properties Panel
 * - Colored Outer QR Perimeter Border + 0-100% Margin & Bevel Sliders (up to Circle)
 * - Independent Non-Destructive Center Illustration Margin, Bevel, Border Thickness/Color, and Background Color
 */
(function () {
  'use strict';

  const LOGICAL_STAGE_W = 1920;
  const LOGICAL_STAGE_H = 1080;
  const FIXED_DOT_HEX = '#111111';
  const GIZMO_DARK_HEX = '#27272A';
  const GIZMO_LIGHT_HEX = '#F4F4F5';
  const MAX_MARGIN_BODY_RATIO = 0.24;
  const INV_SQRT2_COMP = 1 - Math.SQRT1_2; // 1 - 1/sqrt(2) ≈ 0.292893 for exact rounded-rect circumscription

  // ---- Studio State ----
  const state = {
    workspaceZoom: 1.0,
    workspacePanX: 0,
    workspacePanY: 0,

    baseImg: null,
    baseImgName: '',
    canvasW: LOGICAL_STAGE_W,
    canvasH: LOGICAL_STAGE_H,

    qrLayers: [],
    nextLayerNum: 1,
    selectedLayerId: null,
    gizmoVisible: false,
    hoveredLayerId: null
  };

  // ---- Creation Wizard Draft State (Modals 1 & 2) ----
  const modalDraft = {
    activeModal: 0,
    text: '',
    version: 1,
    qr: null,
    cutoutM: 5,
    modulePx: 40,

    // QRコード設定
    qrBgMarginPct: 25,
    qrBgBevelPct: 10,
    qrFrameWidthPx: 12,
    qrFrameColor: '#0A95FF',
    qrBgColor: '#FFFFFF',
    qrBgTransparent: false,

    // 中央イラスト設定
    centerBgMarginPct: 0,
    centerBgBevelPct: 25,
    centerFrameWidthPx: 2,
    centerFrameColor: '#111111',
    centerBgColor: '#FFFFFF',
    centerBgTransparent: false,

    rawCenterImg: null,
    rawCenterName: '',
    crop: { zoom: 1, panX: 0, panY: 0 }
  };

  // ---- Modal 3 Cropper Session ----
  const cropperSession = {
    returnTo: 'modal2', // 'modal2' | 'inspector'
    targetLayerId: null,
    img: null,
    name: '',
    crop: { zoom: 1, panX: 0, panY: 0 },
    cutoutPx: 125,
    centerBevelPct: 25
  };

  // ---- DOM Elements ----
  const el = {
    canvasStage: document.getElementById('canvas-stage'),
    editorCanvas: document.getElementById('editor-canvas'),
    canvasResBadge: document.getElementById('canvas-res-badge'),
    zoomResetBtn: document.getElementById('zoom-reset-btn'),
    canvasHint: document.getElementById('canvas-hint'),

    previewInfoTag: document.getElementById('preview-info-tag'),
    qrPreviewCanvas: document.getElementById('qr-preview-canvas'),
    previewEmptyLabel: document.getElementById('preview-empty-label'),

    downloadMainBtn: document.getElementById('download-main-btn'),
    downloadMainLabel: document.getElementById('download-main-label'),

    layerAddQrBtn: document.getElementById('layer-add-qr-btn'),
    layerAddBgBtn: document.getElementById('layer-add-bg-btn'),
    layerAddBgLabel: document.getElementById('layer-add-bg-label'),
    uploadBaseInput: document.getElementById('upload-base-input'),
    layerList: document.getElementById('layer-list'),

    // Right-bottom Properties Panel
    propTargetBadge: document.getElementById('prop-target-badge'),
    propEmptyState: document.getElementById('prop-empty-state'),
    propQrForm: document.getElementById('prop-qr-form'),
    propLinkInput: document.getElementById('prop-link-input'),
    propAutoVerLabel: document.getElementById('prop-auto-ver-label'),

    // Properties -> QRコード設定
    propQrMarginRange: document.getElementById('prop-qr-margin-range'),
    propQrMarginVal: document.getElementById('prop-qr-margin-val'),
    propQrBevelRange: document.getElementById('prop-qr-bevel-range'),
    propQrBevelVal: document.getElementById('prop-qr-bevel-val'),
    propQrFrameWidthRange: document.getElementById('prop-qr-frame-width-range'),
    propQrFrameWidthVal: document.getElementById('prop-qr-frame-width-val'),
    propQrFrameColorPicker: document.getElementById('prop-qr-frame-color-picker'),
    propQrFrameHexInput: document.getElementById('prop-qr-frame-hex-input'),
    propQrBgColorPicker: document.getElementById('prop-qr-bg-color-picker'),
    propQrBgHexInput: document.getElementById('prop-qr-bg-hex-input'),
    propQrBgTransparentChk: document.getElementById('prop-qr-bg-transparent-chk'),

    // Properties -> 中央イラスト設定
    propUploadBtn: document.getElementById('prop-upload-btn'),
    propRecropBtn: document.getElementById('prop-recrop-btn'),
    propClearImgBtn: document.getElementById('prop-clear-img-btn'),
    propFileInput: document.getElementById('prop-file-input'),
    propCenterMarginRange: document.getElementById('prop-center-margin-range'),
    propCenterMarginVal: document.getElementById('prop-center-margin-val'),
    propCenterBevelRange: document.getElementById('prop-center-bevel-range'),
    propCenterBevelVal: document.getElementById('prop-center-bevel-val'),
    propCenterFrameWidthRange: document.getElementById('prop-center-frame-width-range'),
    propCenterFrameWidthVal: document.getElementById('prop-center-frame-width-val'),
    propCenterFrameColorPicker: document.getElementById('prop-center-frame-color-picker'),
    propCenterFrameHexInput: document.getElementById('prop-center-frame-hex-input'),
    propCenterBgColorPicker: document.getElementById('prop-center-bg-color-picker'),
    propCenterBgHexInput: document.getElementById('prop-center-bg-hex-input'),
    propCenterBgTransparentChk: document.getElementById('prop-center-bg-transparent-chk'),

    // Modal 1
    modal1: document.getElementById('qr-modal-1'),
    modal1QrCanvas: document.getElementById('modal1-qr-canvas'),
    modal1QrInfo: document.getElementById('modal1-qr-info'),
    modalLinkInput: document.getElementById('modal-link-input'),
    modal1BackBtn: document.getElementById('modal1-back-btn'),
    modal1NextBtn: document.getElementById('modal1-next-btn'),

    // Modal 2 -> QRコード設定
    modal2: document.getElementById('qr-modal-2'),
    modal2QrCanvas: document.getElementById('modal2-qr-canvas'),
    modal2QrInfo: document.getElementById('modal2-qr-info'),
    modalQrMarginRange: document.getElementById('modal-qr-margin-range'),
    modalQrMarginVal: document.getElementById('modal-qr-margin-val'),
    modalQrBevelRange: document.getElementById('modal-qr-bevel-range'),
    modalQrBevelVal: document.getElementById('modal-qr-bevel-val'),
    modalQrFrameWidthRange: document.getElementById('modal-qr-frame-width-range'),
    modalQrFrameWidthVal: document.getElementById('modal-qr-frame-width-val'),
    modalQrFrameColorPicker: document.getElementById('modal-qr-frame-color-picker'),
    modalQrBgColorPicker: document.getElementById('modal-qr-bg-color-picker'),
    modalQrBgHexInput: document.getElementById('modal-qr-bg-hex-input'),
    modalQrBgTransparentChk: document.getElementById('modal-qr-bg-transparent-chk'),

    // Modal 2 -> 中央イラスト設定
    modalUploadBtn: document.getElementById('modal-upload-btn'),
    modalRecropBtn: document.getElementById('modal-recrop-btn'),
    modalClearImgBtn: document.getElementById('modal-clear-img-btn'),
    modalImgStatus: document.getElementById('modal-img-status'),
    modalFileInput: document.getElementById('modal-file-input'),
    modalCenterMarginRange: document.getElementById('modal-center-margin-range'),
    modalCenterMarginVal: document.getElementById('modal-center-margin-val'),
    modalCenterBevelRange: document.getElementById('modal-center-bevel-range'),
    modalCenterBevelVal: document.getElementById('modal-center-bevel-val'),
    modalCenterFrameWidthRange: document.getElementById('modal-center-frame-width-range'),
    modalCenterFrameWidthVal: document.getElementById('modal-center-frame-width-val'),
    modalCenterFrameColorPicker: document.getElementById('modal-center-frame-color-picker'),
    modalCenterBgColorPicker: document.getElementById('modal-center-bg-color-picker'),
    modalCenterBgHexInput: document.getElementById('modal-center-bg-hex-input'),
    modalCenterBgTransparentChk: document.getElementById('modal-center-bg-transparent-chk'),

    modal2BackBtn: document.getElementById('modal2-back-btn'),
    modal2CreateBtn: document.getElementById('modal2-create-btn'),

    // Modal 3
    modal3: document.getElementById('qr-modal-3'),
    cropperSizeBadge: document.getElementById('cropper-size-badge'),
    cropperCanvas: document.getElementById('cropper-canvas'),
    cropperZoomRange: document.getElementById('cropper-zoom-range'),
    cropperCancelBtn: document.getElementById('cropper-cancel-btn'),
    cropperApplyBtn: document.getElementById('cropper-apply-btn')
  };

  let viewGeom = {
    stageRect: null,
    layerRects: new Map()
  };

  // ---- Helpers ----
  function normalizeHex(hex) {
    const clean = (hex || '').replace(/[^0-9a-fA-F]/g, '');
    if (clean.length === 3) {
      return '#' + clean.split('').map((c) => c + c).join('').toUpperCase();
    }
    if (clean.length === 6) {
      return '#' + clean.toUpperCase();
    }
    return null;
  }

  function truncateName(name) {
    return name.length > 14 ? name.slice(0, 12) + '…' : name;
  }

  function traceRoundedRect(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, Math.min(w, h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  // High-res base pixel target (~840px QR body) so central illustration is always sharp even at minimum V1
  function computeModulePx(qrSize) {
    return Math.max(8, Math.round(840 / qrSize));
  }

  function setupCollapsibleSections() {
    const headers = document.querySelectorAll('.fold-header[data-fold-target]');
    headers.forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-fold-target');
        const body = document.getElementById(targetId);
        if (!body) return;
        const nextExpanded = body.hidden;
        body.hidden = !nextExpanded;
        btn.setAttribute('aria-expanded', String(nextExpanded));
      });
    });
  }

  function findMinVersionForText(text) {
    const content = text && text.length > 0 ? text : ' ';
    const byteLen = new TextEncoder().encode(content).length;
    return QREngine.findMinVersionH(byteLen);
  }

  /**
   * Minimum signed distance from an axis-aligned module square [mx, mx+ms]x[my, my+ms]
   * to a centered rounded rectangle (cx, cy, cSize, cSize) with corner radius rad.
   * Returns <= 0 when the module touches or overlaps the rounded rectangle.
   */
  function moduleDistToRoundedRect(mx, my, ms, cx, cy, cSize, rad) {
    const x0 = cx + cSize / 2;
    const y0 = cy + cSize / 2;
    const half = cSize / 2;
    const r = Math.max(0, Math.min(half, rad));
    const core = half - r;

    const dx = Math.max(0, Math.abs(mx + ms / 2 - x0) - ms / 2);
    const dy = Math.max(0, Math.abs(my + ms / 2 - y0) - ms / 2);

    const qx = Math.max(0, dx - core);
    const qy = Math.max(0, dy - core);
    return Math.hypot(qx, qy) - r;
  }

  // ---- Non-Destructive QR + Outer Frame + Central Illustration Renderer ----
  function renderQRSpecToCanvas(spec, targetCanvas) {
    const qr = spec.qr;
    if (!qr) return;

    const modPx = spec.modulePx || computeModulePx(qr.size);
    const bodyPx = qr.size * modPx;

    // 1. QRコード設定 parameters
    const qrMarginPct = Math.max(0, Math.min(100, Number(spec.qrBgMarginPct) || 0));
    const qrBevelPct = Math.max(0, Math.min(100, Number(spec.qrBgBevelPct) || 0));
    const qrFramePx = Math.max(0, Number(spec.qrFrameWidthPx) || 0);

    // 2. 中央イラスト設定 parameters
    const centerMarginPct = Math.max(0, Math.min(100, Number(spec.centerBgMarginPct) || 0));
    const centerBevelPct = Math.max(0, Math.min(100, Number(spec.centerBgBevelPct) || 0));
    const centerFramePx = Math.max(0, Number(spec.centerFrameWidthPx) || 0);

    // Base desired margin outside QR body + exact rounded-bevel circumscribing expansion!
    // Guarantees that even when qrBevelPct = 100% (true circle) and qrMarginPct = 0%,
    // all 4 outer corners of the QR code sit completely inside the circle with a clean quiet gap!
    const beta = qrBevelPct / 100;
    const minCornerGap = beta > 0 ? modPx * 0.6 * beta : 0;
    const baseMarginPx = (qrMarginPct / 100) * (bodyPx * MAX_MARGIN_BODY_RATIO) + minCornerGap;
    const innerSquareHalf = bodyPx / 2 + baseMarginPx;
    const circumscribedInnerHalf = Math.ceil(innerSquareHalf / (1 - INV_SQRT2_COMP * beta));

    const innerBgRad = beta * circumscribedInnerHalf;
    const totalHalf = circumscribedInnerHalf + qrFramePx;
    const totalPx = totalHalf * 2;
    const offsetPx = Math.round(totalHalf - bodyPx / 2);
    // Concentric outer corner radius: at beta = 1 (100%), innerBgRad + qrFramePx === totalHalf -> true circle!
    const bgRadiusPx = beta > 0 ? (innerBgRad + qrFramePx) : 0;

    targetCanvas.width = totalPx;
    targetCanvas.height = totalPx;

    const ctx = targetCanvas.getContext('2d');
    ctx.clearRect(0, 0, totalPx, totalPx);

    ctx.save();
    if (bgRadiusPx > 0) {
      traceRoundedRect(ctx, 0, 0, totalPx, totalPx, bgRadiusPx);
      ctx.clip();
    }

    if (!spec.qrBgTransparent) {
      ctx.fillStyle = spec.qrBgColor || '#FFFFFF';
      ctx.fillRect(0, 0, totalPx, totalPx);
    }

    const ev = QREngine.evaluateCutout(qr, spec.cutoutM);
    const zoneX = offsetPx + ev.start * modPx;
    const zoneY = offsetPx + ev.start * modPx;
    const zoneSize = ev.cutoutM * modPx;
    const zoneRadiusPx = (centerBevelPct / 100) * (zoneSize / 2);

    // Inset the drawn central frame slightly inside the cleared zone so adjacent QR dots never touch its border
    const centerGap = ev.cutoutM > 0 ? Math.min(modPx * 0.24, zoneSize * 0.04) : 0;
    const cx = zoneX + centerGap;
    const cy = zoneY + centerGap;
    const cSize = Math.max(4, zoneSize - centerGap * 2);
    const centerRadiusPx = (centerBevelPct / 100) * (cSize / 2);
    const cStroke = Math.min(cSize * 0.35, centerFramePx);

    ctx.fillStyle = FIXED_DOT_HEX;
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (!qr.modules[r][c]) continue;
        const mx = offsetPx + c * modPx;
        const my = offsetPx + r * modPx;

        // Clear only modules inside [ev.start..ev.end] that overlap the rounded/circular central zone
        if (ev.cutoutM > 0 && r >= ev.start && r <= ev.end && c >= ev.start && c <= ev.end) {
          const dist = moduleDistToRoundedRect(mx, my, modPx, zoneX, zoneY, zoneSize, zoneRadiusPx);
          if (dist < -0.01) continue;
        }
        ctx.fillRect(mx, my, modPx, modPx);
      }
    }

    // Draw Central Illustration Area (Background + Padded Non-Destructive Image + Border)
    if (ev.cutoutM > 0) {
      if (spec.centerBgTransparent) {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        traceRoundedRect(ctx, cx, cy, cSize, cSize, centerRadiusPx);
        ctx.fillStyle = '#000000';
        ctx.fill();
        ctx.restore();
      } else {
        ctx.save();
        traceRoundedRect(ctx, cx, cy, cSize, cSize, centerRadiusPx);
        ctx.fillStyle = spec.centerBgColor || '#FFFFFF';
        ctx.fill();
        ctx.restore();
      }

      const availInner = Math.max(4, cSize - cStroke * 2);
      const cMarginPx = (centerMarginPct / 100) * (availInner * 0.38);
      const inset = cStroke + cMarginPx;

      if (spec.rawCenterImg) {
        const ix = cx + inset;
        const iy = cy + inset;
        const iSize = Math.max(2, cSize - inset * 2);
        const innerRad = (centerBevelPct / 100) * (iSize / 2);

        const rawImg = spec.rawCenterImg;
        const crop = spec.crop || { zoom: 1, panX: 0, panY: 0 };
        ctx.save();
        traceRoundedRect(ctx, ix, iy, iSize, iSize, innerRad);
        ctx.clip();

        const baseScale = Math.max(iSize / rawImg.width, iSize / rawImg.height);
        const drawW = rawImg.width * baseScale * crop.zoom;
        const drawH = rawImg.height * baseScale * crop.zoom;
        const drawX = ix + (iSize - drawW) / 2 + crop.panX * iSize;
        const drawY = iy + (iSize - drawH) / 2 + crop.panY * iSize;

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(rawImg, drawX, drawY, drawW, drawH);
        ctx.restore();
      }

      if (cStroke > 0) {
        ctx.save();
        traceRoundedRect(
          ctx,
          cx + cStroke / 2,
          cy + cStroke / 2,
          cSize - cStroke,
          cSize - cStroke,
          Math.max(0, centerRadiusPx - cStroke / 2)
        );
        ctx.strokeStyle = spec.centerFrameColor || '#111111';
        ctx.lineWidth = cStroke;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw Outer QR Perimeter Frame Border
    if (qrFramePx > 0) {
      ctx.save();
      const sw = Math.min(totalPx / 2, qrFramePx);
      traceRoundedRect(
        ctx,
        sw / 2,
        sw / 2,
        totalPx - sw,
        totalPx - sw,
        Math.max(0, bgRadiusPx - sw / 2)
      );
      ctx.strokeStyle = spec.qrFrameColor || '#111111';
      ctx.lineWidth = sw;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // ---- Layer Management ----
  function getSelectedQrLayer() {
    if (!state.selectedLayerId || state.selectedLayerId === 'background') return null;
    return state.qrLayers.find((l) => l.id === state.selectedLayerId) || null;
  }

  function getVisibleQrLayers() {
    return state.qrLayers.filter((l) => l.visible);
  }

  // Always encodes at the minimum valid QR version (0 = auto minVer in QREngine.encode)
  function recomputeAndRenderLayer(layer) {
    const qr = QREngine.encode(layer.text || ' ', 0);
    layer.qr = qr;
    layer.version = qr.version;
    layer.cutoutM = QREngine.getCutoutBounds(qr).recommendedOdd;
    layer.modulePx = computeModulePx(qr.size);
    renderQRSpecToCanvas(layer, layer.renderedCanvas);
  }

  function createLayerObject(params) {
    const id = `qr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const num = state.nextLayerNum++;
    const existingAtCenter = state.qrLayers.filter(
      (l) => Math.hypot(l.cx - 0.5, l.cy - 0.5) < 0.08
    ).length;
    const offsetStep = existingAtCenter * 0.05;
    const shortSide = Math.min(state.canvasW, state.canvasH);

    const layer = {
      id,
      name: `QRコード ${num}`,
      visible: true,
      text: params.text ?? '',
      version: 1,
      qr: null,
      cutoutM: 5,
      modulePx: 40,

      // QRコード設定
      qrBgMarginPct: params.qrBgMarginPct ?? 25,
      qrBgBevelPct: params.qrBgBevelPct ?? 10,
      qrFrameWidthPx: params.qrFrameWidthPx ?? 12,
      qrFrameColor: params.qrFrameColor || '#0A95FF',
      qrBgColor: params.qrBgColor || '#FFFFFF',
      qrBgTransparent: Boolean(params.qrBgTransparent),

      // 中央イラスト設定
      centerBgMarginPct: params.centerBgMarginPct ?? 0,
      centerBgBevelPct: params.centerBgBevelPct ?? 25,
      centerFrameWidthPx: params.centerFrameWidthPx ?? 2,
      centerFrameColor: params.centerFrameColor || '#111111',
      centerBgColor: params.centerBgColor || '#FFFFFF',
      centerBgTransparent: Boolean(params.centerBgTransparent),

      rawCenterImg: params.rawCenterImg || null,
      rawCenterName: params.rawCenterName || '',
      crop: params.crop ? { ...params.crop } : { zoom: 1, panX: 0, panY: 0 },
      renderedCanvas: document.createElement('canvas'),
      cx: Math.min(0.85, 0.5 + offsetStep),
      cy: Math.min(0.85, 0.5 + offsetStep),
      sizePx: Math.round(shortSide * 0.45)
    };

    recomputeAndRenderLayer(layer);
    return layer;
  }

  function renderLayerListUI() {
    el.layerAddBgLabel.textContent = state.baseImg ? '背景変更' : '背景';

    if (state.qrLayers.length === 0 && !state.baseImg) {
      el.layerList.innerHTML = '<div class="layer-empty">レイヤーなし（「+QRコード」または「背景」から追加）</div>';
      return;
    }

    const frag = document.createDocumentFragment();

    for (let i = state.qrLayers.length - 1; i >= 0; i--) {
      const layer = state.qrLayers[i];
      const isSelected = state.selectedLayerId === layer.id;

      const row = document.createElement('div');
      row.className = `layer-item${isSelected ? ' active' : ''}`;

      const info = document.createElement('div');
      info.className = 'layer-info';

      const thumb = document.createElement('canvas');
      thumb.width = 48;
      thumb.height = 48;
      thumb.className = 'layer-thumb';
      thumb.getContext('2d').drawImage(layer.renderedCanvas, 0, 0, 48, 48);

      const titleWrap = document.createElement('div');
      titleWrap.className = 'layer-title-wrap';
      const title = document.createElement('span');
      title.className = 'layer-title';
      title.textContent = layer.name;
      const sub = document.createElement('span');
      sub.className = 'layer-sub';
      sub.textContent = `V${layer.qr.version} (${layer.qr.size}×${layer.qr.size}) · ${layer.text || '(空)'}`;
      titleWrap.appendChild(title);
      titleWrap.appendChild(sub);

      info.appendChild(thumb);
      info.appendChild(titleWrap);

      const actions = document.createElement('div');
      actions.className = 'layer-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'layer-icon-btn';
      upBtn.title = '前面へ';
      upBtn.disabled = i === state.qrLayers.length - 1;
      upBtn.innerHTML = '<i class="bi bi-chevron-up"></i>';
      upBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (i < state.qrLayers.length - 1) {
          [state.qrLayers[i], state.qrLayers[i + 1]] = [state.qrLayers[i + 1], state.qrLayers[i]];
          refreshStudio();
        }
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'layer-icon-btn';
      downBtn.title = '背面へ';
      downBtn.disabled = i === 0;
      downBtn.innerHTML = '<i class="bi bi-chevron-down"></i>';
      downBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (i > 0) {
          [state.qrLayers[i], state.qrLayers[i - 1]] = [state.qrLayers[i - 1], state.qrLayers[i]];
          refreshStudio();
        }
      });

      const visBtn = document.createElement('button');
      visBtn.type = 'button';
      visBtn.className = 'layer-icon-btn';
      visBtn.title = layer.visible ? '非表示' : '表示';
      visBtn.innerHTML = layer.visible ? '<i class="bi bi-eye"></i>' : '<i class="bi bi-eye-slash"></i>';
      visBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        layer.visible = !layer.visible;
        if (!layer.visible && state.selectedLayerId === layer.id) state.gizmoVisible = false;
        refreshStudio();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'layer-icon-btn';
      delBtn.title = '削除';
      delBtn.innerHTML = '<i class="bi bi-trash"></i>';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.qrLayers.splice(i, 1);
        if (state.selectedLayerId === layer.id) {
          state.selectedLayerId = state.qrLayers.length
            ? state.qrLayers[state.qrLayers.length - 1].id
            : (state.baseImg ? 'background' : null);
          state.gizmoVisible = false;
        }
        syncInspectorToSelectedLayer();
        refreshStudio();
      });

      actions.appendChild(upBtn);
      actions.appendChild(downBtn);
      actions.appendChild(visBtn);
      actions.appendChild(delBtn);

      row.appendChild(info);
      row.appendChild(actions);

      row.addEventListener('click', () => {
        state.selectedLayerId = layer.id;
        state.gizmoVisible = layer.visible;
        syncInspectorToSelectedLayer();
        refreshStudio();
      });

      frag.appendChild(row);
    }

    if (state.baseImg) {
      const bgSelected = state.selectedLayerId === 'background';
      const bgRow = document.createElement('div');
      bgRow.className = `layer-item layer-bg-fixed${bgSelected ? ' active' : ''}`;

      const bgInfo = document.createElement('div');
      bgInfo.className = 'layer-info';

      const bgThumb = document.createElement('div');
      bgThumb.className = 'layer-thumb';
      bgThumb.style.backgroundImage = `url(${state.baseImg.src})`;
      bgThumb.style.backgroundSize = 'cover';
      bgThumb.style.backgroundPosition = 'center';

      const bgTitleWrap = document.createElement('div');
      bgTitleWrap.className = 'layer-title-wrap';
      const bgTitle = document.createElement('span');
      bgTitle.className = 'layer-title';
      bgTitle.textContent = '背景（最背面固定）';
      const bgSub = document.createElement('span');
      bgSub.className = 'layer-sub';
      bgSub.textContent = `${state.baseImgName} (${state.canvasW}×${state.canvasH})`;
      bgTitleWrap.appendChild(bgTitle);
      bgTitleWrap.appendChild(bgSub);

      bgInfo.appendChild(bgThumb);
      bgInfo.appendChild(bgTitleWrap);

      const bgActions = document.createElement('div');
      bgActions.className = 'layer-actions';

      const replaceBtn = document.createElement('button');
      replaceBtn.type = 'button';
      replaceBtn.className = 'layer-icon-btn';
      replaceBtn.title = '背景画像を差し替え';
      replaceBtn.innerHTML = '<i class="bi bi-folder2-open"></i>';
      replaceBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        el.uploadBaseInput.click();
      });

      const removeBgBtn = document.createElement('button');
      removeBgBtn.type = 'button';
      removeBgBtn.className = 'layer-icon-btn';
      removeBgBtn.title = '背景を削除';
      removeBgBtn.innerHTML = '<i class="bi bi-trash"></i>';
      removeBgBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeBackgroundLayer();
      });

      bgActions.appendChild(replaceBtn);
      bgActions.appendChild(removeBgBtn);

      bgRow.appendChild(bgInfo);
      bgRow.appendChild(bgActions);

      bgRow.addEventListener('click', () => {
        state.selectedLayerId = 'background';
        state.gizmoVisible = false;
        syncInspectorToSelectedLayer();
        refreshStudio();
      });

      frag.appendChild(bgRow);
    }

    el.layerList.innerHTML = '';
    el.layerList.appendChild(frag);
  }

  // ---- Right-Bottom Properties Panel Sync & Live Non-Destructive Editing ----
  function syncInspectorToSelectedLayer() {
    const layer = getSelectedQrLayer();
    if (!layer) {
      el.propQrForm.hidden = true;
      el.propEmptyState.hidden = false;
      if (state.selectedLayerId === 'background' && state.baseImg) {
        el.propTargetBadge.textContent = '背景';
        el.propEmptyState.textContent = `背景画像: ${state.baseImgName} (${state.canvasW}×${state.canvasH} px)`;
      } else {
        el.propTargetBadge.textContent = '未選択';
        el.propEmptyState.textContent = 'QRコードレイヤーを選択するとプロパティを編集できます';
      }
      return;
    }

    el.propEmptyState.hidden = true;
    el.propQrForm.hidden = false;
    el.propTargetBadge.textContent = layer.name;

    const activeEl = document.activeElement;
    if (activeEl !== el.propLinkInput) el.propLinkInput.value = layer.text;
    el.propAutoVerLabel.textContent = `V${layer.qr.version} (${layer.qr.size}×${layer.qr.size})`;

    // QRコード設定
    el.propQrMarginRange.value = String(layer.qrBgMarginPct);
    el.propQrMarginVal.textContent = `${layer.qrBgMarginPct}%`;

    el.propQrBevelRange.value = String(layer.qrBgBevelPct);
    el.propQrBevelVal.textContent = `${layer.qrBgBevelPct}%`;

    el.propQrFrameWidthRange.value = String(layer.qrFrameWidthPx);
    el.propQrFrameWidthVal.textContent = `${layer.qrFrameWidthPx}px`;
    el.propQrFrameColorPicker.value = layer.qrFrameColor;
    if (activeEl !== el.propQrFrameHexInput) el.propQrFrameHexInput.value = layer.qrFrameColor;

    el.propQrBgColorPicker.value = layer.qrBgColor;
    if (activeEl !== el.propQrBgHexInput) el.propQrBgHexInput.value = layer.qrBgColor;
    el.propQrBgTransparentChk.checked = layer.qrBgTransparent;

    // 中央イラスト設定
    const hasImg = Boolean(layer.rawCenterImg);
    el.propRecropBtn.disabled = !hasImg;
    el.propClearImgBtn.hidden = !hasImg;

    el.propCenterMarginRange.value = String(layer.centerBgMarginPct);
    el.propCenterMarginVal.textContent = `${layer.centerBgMarginPct}%`;

    el.propCenterBevelRange.value = String(layer.centerBgBevelPct);
    el.propCenterBevelVal.textContent = `${layer.centerBgBevelPct}%`;

    el.propCenterFrameWidthRange.value = String(layer.centerFrameWidthPx);
    el.propCenterFrameWidthVal.textContent = `${layer.centerFrameWidthPx}px`;
    el.propCenterFrameColorPicker.value = layer.centerFrameColor;
    if (activeEl !== el.propCenterFrameHexInput) el.propCenterFrameHexInput.value = layer.centerFrameColor;

    el.propCenterBgColorPicker.value = layer.centerBgColor;
    if (activeEl !== el.propCenterBgHexInput) el.propCenterBgHexInput.value = layer.centerBgColor;
    el.propCenterBgTransparentChk.checked = layer.centerBgTransparent;
  }

  function bindInspectorEvents() {
    el.propLinkInput.addEventListener('input', () => {
      const layer = getSelectedQrLayer();
      if (!layer) return;
      const newText = el.propLinkInput.value;
      if (findMinVersionForText(newText) < 0) return;

      layer.text = newText;
      recomputeAndRenderLayer(layer);
      syncInspectorToSelectedLayer();
      refreshStudio();
    });

    const bindPropSlider = (rangeEl, valEl, propKey, unit) => {
      rangeEl.addEventListener('input', () => {
        const layer = getSelectedQrLayer();
        if (!layer) return;
        const v = Number(rangeEl.value);
        layer[propKey] = v;
        valEl.textContent = `${v}${unit}`;
        renderQRSpecToCanvas(layer, layer.renderedCanvas);
        refreshStudio();
      });
    };

    bindPropSlider(el.propQrMarginRange, el.propQrMarginVal, 'qrBgMarginPct', '%');
    bindPropSlider(el.propQrBevelRange, el.propQrBevelVal, 'qrBgBevelPct', '%');
    bindPropSlider(el.propQrFrameWidthRange, el.propQrFrameWidthVal, 'qrFrameWidthPx', 'px');

    bindPropSlider(el.propCenterMarginRange, el.propCenterMarginVal, 'centerBgMarginPct', '%');
    bindPropSlider(el.propCenterBevelRange, el.propCenterBevelVal, 'centerBgBevelPct', '%');
    bindPropSlider(el.propCenterFrameWidthRange, el.propCenterFrameWidthVal, 'centerFrameWidthPx', 'px');

    const bindPropColorPair = (pickerEl, hexEl, colorPropKey, transparentKey, transparentChkEl) => {
      pickerEl.addEventListener('input', () => {
        const layer = getSelectedQrLayer();
        if (!layer) return;
        layer[colorPropKey] = pickerEl.value.toUpperCase();
        hexEl.value = layer[colorPropKey];
        if (transparentKey && layer[transparentKey]) {
          layer[transparentKey] = false;
          if (transparentChkEl) transparentChkEl.checked = false;
        }
        renderQRSpecToCanvas(layer, layer.renderedCanvas);
        refreshStudio();
      });

      hexEl.addEventListener('input', () => {
        const layer = getSelectedQrLayer();
        if (!layer) return;
        const norm = normalizeHex(hexEl.value);
        if (norm && hexEl.value.replace('#', '').length === 6) {
          layer[colorPropKey] = norm;
          pickerEl.value = norm;
          if (transparentKey && layer[transparentKey]) {
            layer[transparentKey] = false;
            if (transparentChkEl) transparentChkEl.checked = false;
          }
          renderQRSpecToCanvas(layer, layer.renderedCanvas);
          refreshStudio();
        }
      });
    };

    bindPropColorPair(el.propQrFrameColorPicker, el.propQrFrameHexInput, 'qrFrameColor', null, null);
    bindPropColorPair(el.propQrBgColorPicker, el.propQrBgHexInput, 'qrBgColor', 'qrBgTransparent', el.propQrBgTransparentChk);
    bindPropColorPair(el.propCenterFrameColorPicker, el.propCenterFrameHexInput, 'centerFrameColor', null, null);
    bindPropColorPair(el.propCenterBgColorPicker, el.propCenterBgHexInput, 'centerBgColor', 'centerBgTransparent', el.propCenterBgTransparentChk);

    el.propQrBgTransparentChk.addEventListener('change', () => {
      const layer = getSelectedQrLayer();
      if (!layer) return;
      layer.qrBgTransparent = el.propQrBgTransparentChk.checked;
      renderQRSpecToCanvas(layer, layer.renderedCanvas);
      refreshStudio();
    });

    el.propCenterBgTransparentChk.addEventListener('change', () => {
      const layer = getSelectedQrLayer();
      if (!layer) return;
      layer.centerBgTransparent = el.propCenterBgTransparentChk.checked;
      renderQRSpecToCanvas(layer, layer.renderedCanvas);
      refreshStudio();
    });

    // Center Illustration Upload / Re-crop / Clear
    el.propUploadBtn.addEventListener('click', () => el.propFileInput.click());
    el.propFileInput.addEventListener('change', (e) => {
      const layer = getSelectedQrLayer();
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!layer || !file || !file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          openModal3Cropper({
            returnTo: 'inspector',
            targetLayerId: layer.id,
            img,
            name: file.name,
            initialCrop: { zoom: 1, panX: 0, panY: 0 },
            cutoutPx: layer.cutoutM * layer.modulePx,
            centerBevelPct: layer.centerBgBevelPct
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });

    el.propRecropBtn.addEventListener('click', () => {
      const layer = getSelectedQrLayer();
      if (!layer || !layer.rawCenterImg) return;
      openModal3Cropper({
        returnTo: 'inspector',
        targetLayerId: layer.id,
        img: layer.rawCenterImg,
        name: layer.rawCenterName,
        initialCrop: layer.crop,
        cutoutPx: layer.cutoutM * layer.modulePx,
        centerBevelPct: layer.centerBgBevelPct
      });
    });

    el.propClearImgBtn.addEventListener('click', () => {
      const layer = getSelectedQrLayer();
      if (!layer) return;
      layer.rawCenterImg = null;
      layer.rawCenterName = '';
      layer.crop = { zoom: 1, panX: 0, panY: 0 };
      renderQRSpecToCanvas(layer, layer.renderedCanvas);
      syncInspectorToSelectedLayer();
      refreshStudio();
    });
  }

  // ---- Main Workspace Rendering ----
  function renderEditorWorkspace() {
    const rect = el.canvasStage.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(200, Math.floor(rect.width));
    const cssH = Math.max(200, Math.floor(rect.height));

    if (el.editorCanvas.width !== Math.floor(cssW * dpr) || el.editorCanvas.height !== Math.floor(cssH * dpr)) {
      el.editorCanvas.width = Math.floor(cssW * dpr);
      el.editorCanvas.height = Math.floor(cssH * dpr);
    }

    const ctx = el.editorCanvas.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const baseW = state.canvasW;
    const baseH = state.canvasH;
    const pad = 28;
    const baseFitScale = Math.min((cssW - pad * 2) / baseW, (cssH - pad * 2) / baseH);
    const fitScale = baseFitScale * state.workspaceZoom;
    const drawW = baseW * fitScale;
    const drawH = baseH * fitScale;
    const stageX = (cssW - drawW) / 2 + state.workspacePanX;
    const stageY = (cssH - drawH) / 2 + state.workspacePanY;

    viewGeom.stageRect = { x: stageX, y: stageY, w: drawW, h: drawH, scale: fitScale, nativeW: baseW, nativeH: baseH };
    viewGeom.layerRects.clear();

    if (state.baseImg) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#000000';
      ctx.fillRect(stageX, stageY, drawW, drawH);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(stageX, stageY, drawW, drawH);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(state.baseImg, stageX, stageY, drawW, drawH);

      for (let i = 0; i < state.qrLayers.length; i++) {
        const layer = state.qrLayers[i];
        if (!layer.visible) continue;
        const qrSideCss = layer.sizePx * fitScale;
        const qrX = stageX + layer.cx * drawW - qrSideCss / 2;
        const qrY = stageY + layer.cy * drawH - qrSideCss / 2;
        viewGeom.layerRects.set(layer.id, { x: qrX, y: qrY, size: qrSideCss });

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(layer.renderedCanvas, qrX, qrY, qrSideCss, qrSideCss);
      }
      ctx.restore();
    } else {
      for (let i = 0; i < state.qrLayers.length; i++) {
        const layer = state.qrLayers[i];
        if (!layer.visible) continue;
        const qrSideCss = layer.sizePx * fitScale;
        const qrX = stageX + layer.cx * drawW - qrSideCss / 2;
        const qrY = stageY + layer.cy * drawH - qrSideCss / 2;
        viewGeom.layerRects.set(layer.id, { x: qrX, y: qrY, size: qrSideCss });

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 4;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(layer.renderedCanvas, qrX, qrY, qrSideCss, qrSideCss);
        ctx.restore();
      }
    }

    if (state.hoveredLayerId && (!state.gizmoVisible || state.hoveredLayerId !== state.selectedLayerId)) {
      const hr = viewGeom.layerRects.get(state.hoveredLayerId);
      if (hr) {
        ctx.save();
        ctx.strokeStyle = 'rgba(161, 161, 170, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(hr.x, hr.y, hr.size, hr.size);
        ctx.restore();
      }
    }

    const selLayer = getSelectedQrLayer();
    if (selLayer && selLayer.visible && state.gizmoVisible) {
      const qrRect = viewGeom.layerRects.get(selLayer.id);
      if (qrRect) {
        const { x: qrX, y: qrY, size: qrSideCss } = qrRect;
        ctx.save();

        if (state.baseImg && Math.abs(selLayer.cx - 0.5) < 0.008) {
          ctx.strokeStyle = 'rgba(161, 161, 170, 0.65)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(stageX + drawW / 2, stageY);
          ctx.lineTo(stageX + drawW / 2, stageY + drawH);
          ctx.stroke();
        }
        if (state.baseImg && Math.abs(selLayer.cy - 0.5) < 0.008) {
          ctx.strokeStyle = 'rgba(161, 161, 170, 0.65)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(stageX, stageY + drawH / 2);
          ctx.lineTo(stageX + drawW, stageY + drawH / 2);
          ctx.stroke();
        }
        ctx.setLineDash([]);

        ctx.strokeStyle = GIZMO_LIGHT_HEX;
        ctx.lineWidth = 3.5;
        ctx.strokeRect(qrX, qrY, qrSideCss, qrSideCss);

        ctx.strokeStyle = GIZMO_DARK_HEX;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(qrX, qrY, qrSideCss, qrSideCss);

        const arm = Math.max(11, Math.min(22, qrSideCss * 0.18));
        const corners = [
          { x: qrX, y: qrY, dx: 1, dy: 1 },
          { x: qrX + qrSideCss, y: qrY, dx: -1, dy: 1 },
          { x: qrX, y: qrY + qrSideCss, dx: 1, dy: -1 },
          { x: qrX + qrSideCss, y: qrY + qrSideCss, dx: -1, dy: -1 }
        ];

        for (const c of corners) {
          ctx.beginPath();
          ctx.moveTo(c.x, c.y + c.dy * arm);
          ctx.lineTo(c.x, c.y);
          ctx.lineTo(c.x + c.dx * arm, c.y);
          ctx.strokeStyle = GIZMO_LIGHT_HEX;
          ctx.lineWidth = 6.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();

          ctx.strokeStyle = GIZMO_DARK_HEX;
          ctx.lineWidth = 3.5;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(c.x, c.y, 6, 0, Math.PI * 2);
          ctx.fillStyle = GIZMO_LIGHT_HEX;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = GIZMO_DARK_HEX;
          ctx.stroke();
        }

        const pxSize = Math.round(selLayer.sizePx);
        const tag = `${selLayer.name} · ${pxSize}×${pxSize} px`;
        ctx.font = '600 11.5px sans-serif';
        const tw = ctx.measureText(tag).width + 14;
        const tx = qrX + (qrSideCss - tw) / 2;
        const ty = Math.min(cssH - 28, qrY + qrSideCss + 10);
        traceRoundedRect(ctx, tx, ty, tw, 20, 6);
        ctx.fillStyle = '#232326';
        ctx.fill();
        ctx.strokeStyle = 'rgba(244, 244, 245, 0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#F4F4F5';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, tx + tw / 2, ty + 10);

        ctx.restore();
      }
    }

    ctx.restore();
  }

  // ---- Build Output Canvas & Right Preview ----
  function buildOutputCanvas() {
    const visQrs = getVisibleQrLayers();

    if (state.baseImg) {
      const out = document.createElement('canvas');
      out.width = state.canvasW;
      out.height = state.canvasH;
      const ctx = out.getContext('2d');
      ctx.drawImage(state.baseImg, 0, 0, out.width, out.height);

      for (const layer of visQrs) {
        const qrSide = Math.max(16, Math.round(layer.sizePx));
        const qrX = Math.round(layer.cx * out.width - qrSide / 2);
        const qrY = Math.round(layer.cy * out.height - qrSide / 2);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(layer.renderedCanvas, qrX, qrY, qrSide, qrSide);
      }
      return out;
    }

    if (visQrs.length === 0) return null;
    if (visQrs.length === 1) return visQrs[0].renderedCanvas;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const layer of visQrs) {
      const half = layer.sizePx / 2;
      const cx = layer.cx * state.canvasW;
      const cy = layer.cy * state.canvasH;
      minX = Math.min(minX, cx - half);
      minY = Math.min(minY, cy - half);
      maxX = Math.max(maxX, cx + half);
      maxY = Math.max(maxY, cy + half);
    }
    const outW = Math.max(32, Math.ceil(maxX - minX));
    const outH = Math.max(32, Math.ceil(maxY - minY));
    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const ctx = out.getContext('2d');

    for (const layer of visQrs) {
      const qrSide = Math.max(16, Math.round(layer.sizePx));
      const qrX = Math.round(layer.cx * state.canvasW - qrSide / 2 - minX);
      const qrY = Math.round(layer.cy * state.canvasH - qrSide / 2 - minY);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(layer.renderedCanvas, qrX, qrY, qrSide, qrSide);
    }
    return out;
  }

  function renderRightPreview() {
    const out = buildOutputCanvas();
    const pCanvas = el.qrPreviewCanvas;

    if (!out) {
      pCanvas.hidden = true;
      el.previewEmptyLabel.hidden = false;
      el.previewInfoTag.textContent = '未作成';
      el.downloadMainBtn.disabled = true;
      el.downloadMainLabel.textContent = '画像をダウンロード (PNG)';
      return;
    }

    pCanvas.hidden = false;
    el.previewEmptyLabel.hidden = true;
    el.downloadMainBtn.disabled = false;

    const maxDim = 360;
    const ratio = Math.min(maxDim / out.width, maxDim / out.height, 1);
    const w = Math.max(40, Math.round(out.width * ratio));
    const h = Math.max(40, Math.round(out.height * ratio));
    pCanvas.width = w;
    pCanvas.height = h;

    const pCtx = pCanvas.getContext('2d');
    pCtx.clearRect(0, 0, w, h);
    pCtx.imageSmoothingEnabled = true;
    pCtx.imageSmoothingQuality = 'high';
    pCtx.drawImage(out, 0, 0, w, h);

    if (state.baseImg) {
      el.previewInfoTag.textContent = `全体 (${out.width}×${out.height})`;
      el.downloadMainLabel.textContent = `全体を保存 (${out.width}×${out.height} PNG)`;
    } else {
      el.previewInfoTag.textContent = `QRのみ (${out.width}×${out.height})`;
      el.downloadMainLabel.textContent = `QRコードを保存 (${out.width}×${out.height} PNG)`;
    }
  }

  function updateStatusBadges() {
    if (state.baseImg) {
      el.canvasResBadge.textContent = `背景: ${state.canvasW} × ${state.canvasH}`;
    } else {
      el.canvasResBadge.textContent = state.qrLayers.length > 0 ? '背景なし（QRのみ表示）' : '背景なし';
    }

    const isInitialEmpty = state.qrLayers.length === 0 && !state.baseImg;
    el.layerAddQrBtn.classList.toggle('pulse-yellow-guide', isInitialEmpty);

    if (isInitialEmpty) {
      el.canvasHint.textContent = '右側の「レイヤー」から「+QRコード」または「背景」を追加してください';
    } else {
      el.canvasHint.textContent = 'QRクリックで四つ角リサイズ・移動 ／ 右下の「プロパティ」でQR設定・中央イラスト設定を編集';
    }
  }

  function updateZoomLabel() {
    el.zoomResetBtn.textContent = `${Math.round(state.workspaceZoom * 100)}%`;
  }

  function refreshStudio() {
    updateStatusBadges();
    renderLayerListUI();
    renderRightPreview();
    renderEditorWorkspace();
  }

  // ---- 3 Separate Modals (Creation Flow) ----
  function showOnlyModal(num) {
    modalDraft.activeModal = num;
    el.modal1.hidden = num !== 1;
    el.modal2.hidden = num !== 2;
    el.modal3.hidden = num !== 3;
  }

  function openNewQrModal() {
    modalDraft.text = '';
    modalDraft.version = 1;

    modalDraft.qrBgMarginPct = 25;
    modalDraft.qrBgBevelPct = 10;
    modalDraft.qrFrameWidthPx = 12;
    modalDraft.qrFrameColor = '#0A95FF';
    modalDraft.qrBgColor = '#FFFFFF';
    modalDraft.qrBgTransparent = false;

    modalDraft.centerBgMarginPct = 0;
    modalDraft.centerBgBevelPct = 25;
    modalDraft.centerFrameWidthPx = 2;
    modalDraft.centerFrameColor = '#111111';
    modalDraft.centerBgColor = '#FFFFFF';
    modalDraft.centerBgTransparent = false;

    modalDraft.rawCenterImg = null;
    modalDraft.rawCenterName = '';
    modalDraft.crop = { zoom: 1, panX: 0, panY: 0 };

    el.modalLinkInput.value = '';

    // Sync Modal 2 controls
    el.modalQrMarginRange.value = '25';
    el.modalQrMarginVal.textContent = '25%';
    el.modalQrBevelRange.value = '10';
    el.modalQrBevelVal.textContent = '10%';
    el.modalQrFrameWidthRange.value = '12';
    el.modalQrFrameWidthVal.textContent = '12px';
    el.modalQrFrameColorPicker.value = '#0A95FF';
    el.modalQrBgColorPicker.value = '#FFFFFF';
    el.modalQrBgHexInput.value = '#FFFFFF';
    el.modalQrBgTransparentChk.checked = false;

    el.modalCenterMarginRange.value = '0';
    el.modalCenterMarginVal.textContent = '0%';
    el.modalCenterBevelRange.value = '25';
    el.modalCenterBevelVal.textContent = '25%';
    el.modalCenterFrameWidthRange.value = '2';
    el.modalCenterFrameWidthVal.textContent = '2px';
    el.modalCenterFrameColorPicker.value = '#111111';
    el.modalCenterBgColorPicker.value = '#FFFFFF';
    el.modalCenterBgHexInput.value = '#FFFFFF';
    el.modalCenterBgTransparentChk.checked = false;

    syncModalDraftImgControls();
    recomputeModalDraft();
    showOnlyModal(1);
    setTimeout(() => el.modalLinkInput.focus(), 30);
  }

  function syncModalDraftImgControls() {
    const hasImg = Boolean(modalDraft.rawCenterImg);
    el.modalRecropBtn.disabled = !hasImg;
    el.modalClearImgBtn.hidden = !hasImg;
    el.modalImgStatus.textContent = hasImg
      ? truncateName(modalDraft.rawCenterName || '選択済み')
      : '未選択';
  }

  function recomputeModalDraft() {
    const minVer = findMinVersionForText(modalDraft.text);
    if (minVer < 0) {
      modalDraft.qr = null;
      const msg = '文字数が上限（最大1273バイト）を超えています';
      el.modal1QrInfo.textContent = msg;
      el.modal2QrInfo.textContent = msg;
      el.modal1NextBtn.disabled = true;
      el.modal2CreateBtn.disabled = true;
      return;
    }

    modalDraft.version = minVer;

    try {
      const qr = QREngine.encode(modalDraft.text || ' ', 0);
      modalDraft.qr = qr;
      modalDraft.cutoutM = QREngine.getCutoutBounds(qr).recommendedOdd;
      modalDraft.modulePx = computeModulePx(qr.size);

      const off = document.createElement('canvas');
      renderQRSpecToCanvas(modalDraft, off);

      for (const pCanvas of [el.modal1QrCanvas, el.modal2QrCanvas]) {
        const pCtx = pCanvas.getContext('2d');
        pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
        pCtx.imageSmoothingEnabled = true;
        pCtx.imageSmoothingQuality = 'high';
        pCtx.drawImage(off, 0, 0, pCanvas.width, pCanvas.height);
      }

      const infoText = `V${qr.version}-H (${qr.size}×${qr.size} マス) / 出力 ${off.width}×${off.height} px`;
      el.modal1QrInfo.textContent = infoText;
      el.modal2QrInfo.textContent = infoText;
      el.modal1NextBtn.disabled = false;
      el.modal2CreateBtn.disabled = false;
    } catch (err) {
      el.modal1QrInfo.textContent = err.message;
      el.modal2QrInfo.textContent = err.message;
      el.modal1NextBtn.disabled = true;
      el.modal2CreateBtn.disabled = true;
    }
  }

  // ---- Modal 3: Non-Destructive Central Illustration Cropper ----
  const CROP_STAGE_SIZE = 340;
  const CROP_WINDOW_SIZE = 236;

  function openModal3Cropper(opts) {
    cropperSession.returnTo = opts.returnTo;
    cropperSession.targetLayerId = opts.targetLayerId || null;
    cropperSession.img = opts.img;
    cropperSession.name = opts.name || '';
    cropperSession.crop = opts.initialCrop ? { ...opts.initialCrop } : { zoom: 1, panX: 0, panY: 0 };
    cropperSession.cutoutPx = Math.max(16, opts.cutoutPx || 125);
    cropperSession.centerBevelPct = Math.max(0, Math.min(100, opts.centerBevelPct ?? 25));

    el.cropperSizeBadge.textContent = `${cropperSession.cutoutPx}×${cropperSession.cutoutPx} px`;
    el.cropperZoomRange.value = String(cropperSession.crop.zoom);

    showOnlyModal(3);
    renderCropperCanvas();
  }

  function renderCropperCanvas() {
    const img = cropperSession.img;
    if (!img) return;

    const dpr = window.devicePixelRatio || 1;
    const canvas = el.cropperCanvas;
    if (canvas.width !== CROP_STAGE_SIZE * dpr || canvas.height !== CROP_STAGE_SIZE * dpr) {
      canvas.width = CROP_STAGE_SIZE * dpr;
      canvas.height = CROP_STAGE_SIZE * dpr;
    }

    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#0D0D10';
    ctx.fillRect(0, 0, CROP_STAGE_SIZE, CROP_STAGE_SIZE);

    const boxX = (CROP_STAGE_SIZE - CROP_WINDOW_SIZE) / 2;
    const boxY = (CROP_STAGE_SIZE - CROP_WINDOW_SIZE) / 2;

    const baseScale = Math.max(CROP_WINDOW_SIZE / img.width, CROP_WINDOW_SIZE / img.height);
    const drawW = img.width * baseScale * cropperSession.crop.zoom;
    const drawH = img.height * baseScale * cropperSession.crop.zoom;
    const drawX = boxX + (CROP_WINDOW_SIZE - drawW) / 2 + cropperSession.crop.panX * CROP_WINDOW_SIZE;
    const drawY = boxY + (CROP_WINDOW_SIZE - drawH) / 2 + cropperSession.crop.panY * CROP_WINDOW_SIZE;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    const windowRad = (cropperSession.centerBevelPct / 100) * (CROP_WINDOW_SIZE / 2);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, CROP_STAGE_SIZE, CROP_STAGE_SIZE);
    const r = Math.max(0, Math.min(CROP_WINDOW_SIZE / 2, windowRad));
    ctx.moveTo(boxX + r, boxY);
    ctx.arcTo(boxX + CROP_WINDOW_SIZE, boxY, boxX + CROP_WINDOW_SIZE, boxY + CROP_WINDOW_SIZE, r);
    ctx.arcTo(boxX + CROP_WINDOW_SIZE, boxY + CROP_WINDOW_SIZE, boxX, boxY + CROP_WINDOW_SIZE, r);
    ctx.arcTo(boxX, boxY + CROP_WINDOW_SIZE, boxX, boxY, r);
    ctx.arcTo(boxX, boxY, boxX + CROP_WINDOW_SIZE, boxY, r);
    ctx.closePath();
    ctx.fillStyle = 'rgba(10, 10, 14, 0.74)';
    ctx.fill('evenodd');
    ctx.restore();

    ctx.save();
    traceRoundedRect(ctx, boxX, boxY, CROP_WINDOW_SIZE, CROP_WINDOW_SIZE, windowRad);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1;
    for (let k = 1; k <= 2; k++) {
      const gx = boxX + (CROP_WINDOW_SIZE * k) / 3;
      const gy = boxY + (CROP_WINDOW_SIZE * k) / 3;
      ctx.beginPath(); ctx.moveTo(gx, boxY); ctx.lineTo(gx, boxY + CROP_WINDOW_SIZE); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(boxX, gy); ctx.lineTo(boxX + CROP_WINDOW_SIZE, gy); ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    traceRoundedRect(ctx, boxX, boxY, CROP_WINDOW_SIZE, CROP_WINDOW_SIZE, windowRad);
    ctx.strokeStyle = '#F4F4F5';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function setupCropperInteractions() {
    let dragging = null;

    el.cropperCanvas.addEventListener('pointerdown', (e) => {
      if (!cropperSession.img) return;
      const rect = el.cropperCanvas.getBoundingClientRect();
      dragging = {
        startX: e.clientX - rect.left,
        startY: e.clientY - rect.top,
        origPanX: cropperSession.crop.panX,
        origPanY: cropperSession.crop.panY,
        cssScale: CROP_STAGE_SIZE / Math.max(100, rect.width)
      };
      el.cropperCanvas.setPointerCapture(e.pointerId);
    });

    el.cropperCanvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const rect = el.cropperCanvas.getBoundingClientRect();
      const dx = (e.clientX - rect.left - dragging.startX) * dragging.cssScale;
      const dy = (e.clientY - rect.top - dragging.startY) * dragging.cssScale;
      cropperSession.crop.panX = Math.max(-2, Math.min(2, dragging.origPanX + dx / CROP_WINDOW_SIZE));
      cropperSession.crop.panY = Math.max(-2, Math.min(2, dragging.origPanY + dy / CROP_WINDOW_SIZE));
      renderCropperCanvas();
    });

    const stop = () => { dragging = null; };
    el.cropperCanvas.addEventListener('pointerup', stop);
    el.cropperCanvas.addEventListener('pointercancel', stop);

    el.cropperCanvas.addEventListener('wheel', (e) => {
      if (!cropperSession.img) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.07 : 0.93;
      const nextZoom = Math.max(0.5, Math.min(5, Number((cropperSession.crop.zoom * factor).toFixed(3))));
      cropperSession.crop.zoom = nextZoom;
      el.cropperZoomRange.value = String(nextZoom);
      renderCropperCanvas();
    }, { passive: false });

    el.cropperZoomRange.addEventListener('input', () => {
      cropperSession.crop.zoom = Number(el.cropperZoomRange.value);
      renderCropperCanvas();
    });

    el.cropperCancelBtn.addEventListener('click', () => {
      if (cropperSession.returnTo === 'modal2') showOnlyModal(2);
      else showOnlyModal(0);
    });

    el.cropperApplyBtn.addEventListener('click', () => {
      if (cropperSession.returnTo === 'modal2') {
        modalDraft.rawCenterImg = cropperSession.img;
        modalDraft.rawCenterName = cropperSession.name;
        modalDraft.crop = { ...cropperSession.crop };
        syncModalDraftImgControls();
        recomputeModalDraft();
        showOnlyModal(2);
      } else {
        const layer = state.qrLayers.find((l) => l.id === cropperSession.targetLayerId);
        if (layer) {
          layer.rawCenterImg = cropperSession.img;
          layer.rawCenterName = cropperSession.name;
          layer.crop = { ...cropperSession.crop };
          renderQRSpecToCanvas(layer, layer.renderedCanvas);
          syncInspectorToSelectedLayer();
          refreshStudio();
        }
        showOnlyModal(0);
      }
    });
  }

  // ---- Workspace Canvas Interactions ----
  function setupCanvasInteractions() {
    let dragState = null;

    const getLocalPos = (e) => {
      const r = el.editorCanvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const hitCornerHandle = (pos, qrRect) => {
      if (!qrRect) return null;
      const tol = 18;
      const corners = [
        { id: 'nw', x: qrRect.x, y: qrRect.y, oppX: qrRect.x + qrRect.size, oppY: qrRect.y + qrRect.size },
        { id: 'ne', x: qrRect.x + qrRect.size, y: qrRect.y, oppX: qrRect.x, oppY: qrRect.y + qrRect.size },
        { id: 'sw', x: qrRect.x, y: qrRect.y + qrRect.size, oppX: qrRect.x + qrRect.size, oppY: qrRect.y },
        { id: 'se', x: qrRect.x + qrRect.size, y: qrRect.y + qrRect.size, oppX: qrRect.x, oppY: qrRect.y }
      ];
      for (const c of corners) {
        if (Math.hypot(pos.x - c.x, pos.y - c.y) <= tol) return c;
      }
      return null;
    };

    const findTopmostHitQrLayer = (pos) => {
      for (let i = state.qrLayers.length - 1; i >= 0; i--) {
        const layer = state.qrLayers[i];
        if (!layer.visible) continue;
        const r = viewGeom.layerRects.get(layer.id);
        if (r && pos.x >= r.x && pos.x <= r.x + r.size && pos.y >= r.y && pos.y <= r.y + r.size) {
          return layer;
        }
      }
      return null;
    };

    el.editorCanvas.addEventListener('pointerdown', (e) => {
      const pos = getLocalPos(e);

      if (e.button === 1) {
        e.preventDefault();
        dragState = {
          type: 'pan-workspace',
          startX: pos.x,
          startY: pos.y,
          origPanX: state.workspacePanX,
          origPanY: state.workspacePanY
        };
        el.editorCanvas.setPointerCapture(e.pointerId);
        return;
      }

      const stageRect = viewGeom.stageRect;
      if (!stageRect) return;

      const activeQr = getSelectedQrLayer();
      if (activeQr && activeQr.visible && state.gizmoVisible) {
        const activeRect = viewGeom.layerRects.get(activeQr.id);
        const corner = hitCornerHandle(pos, activeRect);
        if (corner) {
          dragState = {
            type: 'resize-corner',
            layer: activeQr,
            cornerId: corner.id,
            anchorX: corner.oppX,
            anchorY: corner.oppY,
            stageRect
          };
          el.editorCanvas.setPointerCapture(e.pointerId);
          return;
        }
      }

      const hitLayer = findTopmostHitQrLayer(pos);
      if (hitLayer) {
        state.selectedLayerId = hitLayer.id;
        state.gizmoVisible = true;
        syncInspectorToSelectedLayer();
        refreshStudio();

        dragState = {
          type: 'move-qr',
          layer: hitLayer,
          startX: pos.x,
          startY: pos.y,
          origCx: hitLayer.cx,
          origCy: hitLayer.cy,
          stageW: stageRect.w,
          stageH: stageRect.h
        };
        el.editorCanvas.setPointerCapture(e.pointerId);
        return;
      }

      if (state.gizmoVisible) {
        state.gizmoVisible = false;
        renderEditorWorkspace();
      }
    });

    el.editorCanvas.addEventListener('pointermove', (e) => {
      const pos = getLocalPos(e);

      if (!dragState) {
        const activeQr = getSelectedQrLayer();
        const activeRect = (activeQr && activeQr.visible && state.gizmoVisible)
          ? viewGeom.layerRects.get(activeQr.id)
          : null;
        const corner = hitCornerHandle(pos, activeRect);
        const hitLayer = findTopmostHitQrLayer(pos);
        const nextHoverId = hitLayer ? hitLayer.id : null;

        if (nextHoverId !== state.hoveredLayerId) {
          state.hoveredLayerId = nextHoverId;
          renderEditorWorkspace();
        }

        if (corner) {
          el.editorCanvas.style.cursor = (corner.id === 'nw' || corner.id === 'se') ? 'nwse-resize' : 'nesw-resize';
        } else if (hitLayer) {
          el.editorCanvas.style.cursor = (state.gizmoVisible && state.selectedLayerId === hitLayer.id) ? 'move' : 'pointer';
        } else {
          el.editorCanvas.style.cursor = 'default';
        }
        return;
      }

      if (dragState.type === 'pan-workspace') {
        state.workspacePanX = dragState.origPanX + (pos.x - dragState.startX);
        state.workspacePanY = dragState.origPanY + (pos.y - dragState.startY);
        renderEditorWorkspace();
      } else if (dragState.type === 'move-qr') {
        const layer = dragState.layer;
        let nx = dragState.origCx + (pos.x - dragState.startX) / dragState.stageW;
        let ny = dragState.origCy + (pos.y - dragState.startY) / dragState.stageH;
        if (Math.abs(nx - 0.5) < 0.012) nx = 0.5;
        if (Math.abs(ny - 0.5) < 0.012) ny = 0.5;
        layer.cx = Math.max(-0.5, Math.min(1.5, nx));
        layer.cy = Math.max(-0.5, Math.min(1.5, ny));
        renderRightPreview();
        renderEditorWorkspace();
      } else if (dragState.type === 'resize-corner') {
        const { layer, anchorX, anchorY, cornerId, stageRect } = dragState;
        const signX = (cornerId === 'ne' || cornerId === 'se') ? 1 : -1;
        const signY = (cornerId === 'sw' || cornerId === 'se') ? 1 : -1;

        const spanX = (pos.x - anchorX) * signX;
        const spanY = (pos.y - anchorY) * signY;
        const minCss = Math.max(16, 48 * stageRect.scale);
        const maxCss = Math.min(stageRect.w, stageRect.h) * 1.5;
        const newSizeCss = Math.max(minCss, Math.min(maxCss, Math.max(spanX, spanY)));

        const newCenterX = anchorX + signX * (newSizeCss / 2);
        const newCenterY = anchorY + signY * (newSizeCss / 2);

        layer.sizePx = newSizeCss / stageRect.scale;
        layer.cx = (newCenterX - stageRect.x) / stageRect.w;
        layer.cy = (newCenterY - stageRect.y) / stageRect.h;
        renderRightPreview();
        renderEditorWorkspace();
      }
    });

    const endDrag = () => { dragState = null; };
    el.editorCanvas.addEventListener('pointerup', endDrag);
    el.editorCanvas.addEventListener('pointercancel', endDrag);

    el.editorCanvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.09 : 0.91;
      const prevZoom = state.workspaceZoom;
      const nextZoom = Math.max(0.15, Math.min(3.5, Number((prevZoom * factor).toFixed(3))));
      if (nextZoom === prevZoom) return;

      const rect = el.editorCanvas.getBoundingClientRect();
      const mx = e.clientX - rect.left - rect.width / 2;
      const my = e.clientY - rect.top - rect.height / 2;
      const ratio = nextZoom / prevZoom;

      state.workspacePanX = mx - (mx - state.workspacePanX) * ratio;
      state.workspacePanY = my - (my - state.workspacePanY) * ratio;
      if (nextZoom <= 1.0) {
        state.workspacePanX *= 0.65;
        state.workspacePanY *= 0.65;
      }
      state.workspaceZoom = nextZoom;
      updateZoomLabel();
      renderEditorWorkspace();
    }, { passive: false });

    el.canvasStage.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.canvasStage.classList.add('drag-over');
    });
    el.canvasStage.addEventListener('dragleave', () => {
      el.canvasStage.classList.remove('drag-over');
    });
    el.canvasStage.addEventListener('drop', (e) => {
      e.preventDefault();
      el.canvasStage.classList.remove('drag-over');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) loadBaseBackgroundImage(file);
    });
  }

  // ---- Background Upload / Remove & Download ----
  function loadBaseBackgroundImage(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const prevShort = Math.min(state.canvasW, state.canvasH);
        const newW = img.naturalWidth || img.width;
        const newH = img.naturalHeight || img.height;
        const newShort = Math.min(newW, newH);
        const scaleRatio = newShort / prevShort;

        state.baseImg = img;
        state.baseImgName = file.name;
        state.canvasW = newW;
        state.canvasH = newH;

        for (const layer of state.qrLayers) {
          layer.sizePx = Math.max(48, Math.round(layer.sizePx * scaleRatio));
        }

        if (!state.selectedLayerId) state.selectedLayerId = 'background';
        syncInspectorToSelectedLayer();
        refreshStudio();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function removeBackgroundLayer() {
    const prevShort = Math.min(state.canvasW, state.canvasH);
    state.baseImg = null;
    state.baseImgName = '';
    state.canvasW = LOGICAL_STAGE_W;
    state.canvasH = LOGICAL_STAGE_H;
    const newShort = Math.min(state.canvasW, state.canvasH);
    for (const layer of state.qrLayers) {
      layer.sizePx = Math.max(48, Math.round(layer.sizePx * (newShort / prevShort)));
    }
    if (state.selectedLayerId === 'background') {
      state.selectedLayerId = state.qrLayers.length
        ? state.qrLayers[state.qrLayers.length - 1].id
        : null;
    }
    syncInspectorToSelectedLayer();
    refreshStudio();
  }

  function downloadCurrentOutputPNG() {
    const out = buildOutputCanvas();
    if (!out) return;
    const name = state.baseImg
      ? `qr-composite-${out.width}x${out.height}.png`
      : `qr-${out.width}x${out.height}.png`;
    out.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, 'image/png');
  }

  // ---- Wire Up Modal & Main Events ----
  function bindEvents() {
    el.zoomResetBtn.addEventListener('click', () => {
      state.workspaceZoom = 1.0;
      state.workspacePanX = 0;
      state.workspacePanY = 0;
      updateZoomLabel();
      renderEditorWorkspace();
    });

    el.layerAddQrBtn.addEventListener('click', openNewQrModal);
    el.layerAddBgBtn.addEventListener('click', () => el.uploadBaseInput.click());
    el.uploadBaseInput.addEventListener('change', (e) => {
      if (e.target.files[0]) loadBaseBackgroundImage(e.target.files[0]);
      e.target.value = '';
    });

    // Modal 1 (Always auto-resolves minimum QR version for Link)
    el.modalLinkInput.addEventListener('input', () => {
      modalDraft.text = el.modalLinkInput.value;
      recomputeModalDraft();
    });
    el.modal1BackBtn.addEventListener('click', () => showOnlyModal(0));
    el.modal1NextBtn.addEventListener('click', () => showOnlyModal(2));

    // Modal 2 Sliders & Colors
    const bindDraftSlider = (rangeEl, valEl, key, unit) => {
      rangeEl.addEventListener('input', () => {
        const v = Number(rangeEl.value);
        modalDraft[key] = v;
        valEl.textContent = `${v}${unit}`;
        recomputeModalDraft();
      });
    };

    bindDraftSlider(el.modalQrMarginRange, el.modalQrMarginVal, 'qrBgMarginPct', '%');
    bindDraftSlider(el.modalQrBevelRange, el.modalQrBevelVal, 'qrBgBevelPct', '%');
    bindDraftSlider(el.modalQrFrameWidthRange, el.modalQrFrameWidthVal, 'qrFrameWidthPx', 'px');

    bindDraftSlider(el.modalCenterMarginRange, el.modalCenterMarginVal, 'centerBgMarginPct', '%');
    bindDraftSlider(el.modalCenterBevelRange, el.modalCenterBevelVal, 'centerBgBevelPct', '%');
    bindDraftSlider(el.modalCenterFrameWidthRange, el.modalCenterFrameWidthVal, 'centerFrameWidthPx', 'px');

    el.modalQrFrameColorPicker.addEventListener('input', () => {
      modalDraft.qrFrameColor = el.modalQrFrameColorPicker.value.toUpperCase();
      recomputeModalDraft();
    });
    el.modalCenterFrameColorPicker.addEventListener('input', () => {
      modalDraft.centerFrameColor = el.modalCenterFrameColorPicker.value.toUpperCase();
      recomputeModalDraft();
    });

    const bindDraftBgColor = (pickerEl, hexEl, colorKey, transKey, chkEl) => {
      pickerEl.addEventListener('input', () => {
        modalDraft[colorKey] = pickerEl.value.toUpperCase();
        hexEl.value = modalDraft[colorKey];
        if (modalDraft[transKey]) {
          modalDraft[transKey] = false;
          chkEl.checked = false;
        }
        recomputeModalDraft();
      });
      hexEl.addEventListener('input', () => {
        const norm = normalizeHex(hexEl.value);
        if (norm && hexEl.value.replace('#', '').length === 6) {
          modalDraft[colorKey] = norm;
          pickerEl.value = norm;
          if (modalDraft[transKey]) {
            modalDraft[transKey] = false;
            chkEl.checked = false;
          }
          recomputeModalDraft();
        }
      });
      chkEl.addEventListener('change', () => {
        modalDraft[transKey] = chkEl.checked;
        recomputeModalDraft();
      });
    };

    bindDraftBgColor(el.modalQrBgColorPicker, el.modalQrBgHexInput, 'qrBgColor', 'qrBgTransparent', el.modalQrBgTransparentChk);
    bindDraftBgColor(el.modalCenterBgColorPicker, el.modalCenterBgHexInput, 'centerBgColor', 'centerBgTransparent', el.modalCenterBgTransparentChk);

    el.modalUploadBtn.addEventListener('click', () => el.modalFileInput.click());
    el.modalFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file || !file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => openModal3Cropper({
          returnTo: 'modal2',
          img,
          name: file.name,
          initialCrop: { zoom: 1, panX: 0, panY: 0 },
          cutoutPx: modalDraft.cutoutM * modalDraft.modulePx,
          centerBevelPct: modalDraft.centerBgBevelPct
        });
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });

    el.modalRecropBtn.addEventListener('click', () => {
      if (modalDraft.rawCenterImg) {
        openModal3Cropper({
          returnTo: 'modal2',
          img: modalDraft.rawCenterImg,
          name: modalDraft.rawCenterName,
          initialCrop: modalDraft.crop,
          cutoutPx: modalDraft.cutoutM * modalDraft.modulePx,
          centerBevelPct: modalDraft.centerBgBevelPct
        });
      }
    });

    el.modalClearImgBtn.addEventListener('click', () => {
      modalDraft.rawCenterImg = null;
      modalDraft.rawCenterName = '';
      syncModalDraftImgControls();
      recomputeModalDraft();
    });

    el.modal2BackBtn.addEventListener('click', () => showOnlyModal(1));
    el.modal2CreateBtn.addEventListener('click', () => {
      if (!modalDraft.qr) return;
      const newLayer = createLayerObject({
        text: modalDraft.text,
        qrBgMarginPct: modalDraft.qrBgMarginPct,
        qrBgBevelPct: modalDraft.qrBgBevelPct,
        qrFrameWidthPx: modalDraft.qrFrameWidthPx,
        qrFrameColor: modalDraft.qrFrameColor,
        qrBgColor: modalDraft.qrBgColor,
        qrBgTransparent: modalDraft.qrBgTransparent,
        centerBgMarginPct: modalDraft.centerBgMarginPct,
        centerBgBevelPct: modalDraft.centerBgBevelPct,
        centerFrameWidthPx: modalDraft.centerFrameWidthPx,
        centerFrameColor: modalDraft.centerFrameColor,
        centerBgColor: modalDraft.centerBgColor,
        centerBgTransparent: modalDraft.centerBgTransparent,
        rawCenterImg: modalDraft.rawCenterImg,
        rawCenterName: modalDraft.rawCenterName,
        crop: { ...modalDraft.crop }
      });
      state.qrLayers.push(newLayer);
      state.selectedLayerId = newLayer.id;
      state.gizmoVisible = true;

      showOnlyModal(0);
      syncInspectorToSelectedLayer();
      refreshStudio();
    });

    window.addEventListener('keydown', (e) => {
      if (modalDraft.activeModal === 0) return;
      if (e.key === 'Escape') {
        if (modalDraft.activeModal === 3) {
          if (cropperSession.returnTo === 'modal2') showOnlyModal(2);
          else showOnlyModal(0);
        } else {
          showOnlyModal(0);
        }
      }
    });

    el.downloadMainBtn.addEventListener('click', downloadCurrentOutputPNG);
    window.addEventListener('resize', () => renderEditorWorkspace());
  }

  // ---- Boot ----
  setupCollapsibleSections();
  setupCropperInteractions();
  setupCanvasInteractions();
  bindInspectorEvents();
  bindEvents();

  showOnlyModal(0);
  updateZoomLabel();
  syncInspectorToSelectedLayer();
  refreshStudio();
})();
