/**
 * Client-side Image Sprite / Grid Atlas Packer for PulseChat.
 *
 * When a user selects 2+ images in chat, packs them into a single grid image
 * with explicit pixel padding (`gap`) between cells so only ONE upload request
 * is made to the server/storage provider.
 *
 * Stores exact per-tile source rectangles (`sx, sy, sw, sh`) so:
 *  - Chat bubbles render each tile with strict CSS clipping (zero neighbor bleed)
 *  - Lightbox extracts only the clicked tile onto a canvas (zero bleed at any zoom/resize/rotate)
 */

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });

const computeGridDimensions = (count) => {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count === 2) return { cols: 2, rows: 1 };
  if (count <= 4) return { cols: 2, rows: 2 };
  if (count <= 6) return { cols: 3, rows: 2 };
  if (count <= 9) return { cols: 3, rows: 3 };
  return { cols: 4, rows: Math.ceil(count / 4) };
};

/**
 * Pack multiple image File objects into one single grid image File + spriteGrid metadata.
 * @param {File[]} files
 * @param {Object} options
 * @returns {Promise<{ file: File, spriteGrid: Object }>}
 */
export const packImagesIntoSprite = async (files, options = {}) => {
  const maxAtlasSide = options.maxAtlasSide || 2048;
  const gap = options.gap ?? 12; // px gap prevents sub-pixel / compression bleed between cells
  const quality = options.quality ?? 0.86;
  const limited = files.slice(0, 12);

  const objectUrls = limited.map((f) => URL.createObjectURL(f));
  let loaded = [];
  try {
    loaded = await Promise.all(objectUrls.map((url) => loadImage(url)));
  } finally {
    objectUrls.forEach((url) => URL.revokeObjectURL(url));
  }

  const { cols, rows } = computeGridDimensions(loaded.length);
  const maxCellW = Math.floor((maxAtlasSide - gap * (cols + 1)) / cols);
  const maxCellH = Math.floor((maxAtlasSide - gap * (rows + 1)) / rows);
  const cellSize = Math.max(240, Math.min(720, maxCellW, maxCellH));

  const atlasWidth = cols * cellSize + gap * (cols + 1);
  const atlasHeight = rows * cellSize + gap * (rows + 1);

  const canvas = document.createElement('canvas');
  canvas.width = atlasWidth;
  canvas.height = atlasHeight;
  const ctx = canvas.getContext('2d');

  // Clear transparent canvas (clean separation between tiles)
  ctx.clearRect(0, 0, atlasWidth, atlasHeight);

  const tiles = [];
  loaded.forEach((img, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const cellX = gap + col * (cellSize + gap);
    const cellY = gap + row * (cellSize + gap);

    // Fit full image inside cell without cropping (preserve aspect ratio)
    const ratio = Math.min(cellSize / img.naturalWidth, cellSize / img.naturalHeight, 1);
    const drawW = Math.max(1, Math.round(img.naturalWidth * ratio));
    const drawH = Math.max(1, Math.round(img.naturalHeight * ratio));
    const drawX = cellX + Math.floor((cellSize - drawW) / 2);
    const drawY = cellY + Math.floor((cellSize - drawH) / 2);

    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    tiles.push({
      index,
      col,
      row,
      name: limited[index].name || `image-${index + 1}`,
      sx: drawX,
      sy: drawY,
      sw: drawW,
      sh: drawH,
      origW: img.naturalWidth,
      origH: img.naturalHeight
    });
  });

  // Prefer WebP for crisp edges and smallest file size; fallback to JPEG
  const exportBlob = () =>
    new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve({ blob, mime: 'image/webp', ext: 'webp' });
          } else {
            canvas.toBlob(
              (jpgBlob) => resolve({ blob: jpgBlob, mime: 'image/jpeg', ext: 'jpg' }),
              'image/jpeg',
              quality
            );
          }
        },
        'image/webp',
        quality
      );
    });

  const { blob, mime, ext } = await exportBlob();
  const packedFile = new File(
    [blob],
    `pulsechat-grid-${loaded.length}-${Date.now()}.${ext}`,
    { type: mime }
  );

  const spriteGrid = {
    version: 1,
    cols,
    rows,
    gap,
    cellSize,
    atlasWidth,
    atlasHeight,
    count: tiles.length,
    tiles
  };

  return { file: packedFile, spriteGrid };
};

/**
 * Extract a single tile from a packed sprite URL as a clean isolated data URL.
 * Guarantees zero neighboring-image bleed when zooming, rotating, panning, or downloading.
 */
const tileCache = new Map();

export const extractSpriteTileDataUrl = async (spriteUrl, tile) => {
  if (!spriteUrl || !tile) return null;
  const cacheKey = `${spriteUrl}#${tile.index}`;
  if (tileCache.has(cacheKey)) return tileCache.get(cacheKey);

  try {
    const img = await loadImage(spriteUrl);
    const canvas = document.createElement('canvas');
    canvas.width = tile.sw;
    canvas.height = tile.sh;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, tile.sx, tile.sy, tile.sw, tile.sh, 0, 0, tile.sw, tile.sh);
    const dataUrl = canvas.toDataURL('image/png');
    if (tileCache.size > 60) {
      const oldest = tileCache.keys().next().value;
      tileCache.delete(oldest);
    }
    tileCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch (err) {
    console.warn('[SpritePacker] Failed to extract isolated tile:', err?.message);
    return null;
  }
};

/**
 * Returns an alternate public IPFS gateway URL when a Pinata/IPFS image fails to load,
 * or null if no alternate fallback is available.
 */
export const getImageFallbackUrl = (url = '') => {
  if (!url || typeof url !== 'string') return null;
  const clean = url.split('#')[0];
  const match = clean.match(/\/ipfs\/([a-zA-Z0-9]+)/);
  if (!match) return null;
  const cid = match[1];
  if (clean.includes('gateway.pinata.cloud')) return `https://ipfs.io/ipfs/${cid}`;
  if (clean.includes('ipfs.io')) return `https://dweb.link/ipfs/${cid}`;
  return null;
};

/**
 * Compute CSS style for rendering a single sprite tile inside an overflow-hidden frame
 * so zero neighboring pixels are ever visible at any screen size or resize.
 */
export const getSpriteTileFrameStyle = (spriteUrl, spriteGrid, tile) => {
  if (!spriteUrl || !spriteGrid || !tile) return {};
  const { atlasWidth, atlasHeight } = spriteGrid;
  if (!atlasWidth || !atlasHeight || !tile.sw || !tile.sh) return {};
  // Use percentage-based SVG-free exact scaling inside an aspect-ratio container
  const pctW = (atlasWidth / tile.sw) * 100;
  const pctH = (atlasHeight / tile.sh) * 100;
  const pctLeft = -(tile.sx / tile.sw) * 100;
  const pctTop = -(tile.sy / tile.sh) * 100;
  return {
    width: `${pctW}%`,
    height: `${pctH}%`,
    left: `${pctLeft}%`,
    top: `${pctTop}%`,
    maxWidth: 'none',
    maxHeight: 'none',
    position: 'absolute',
    pointerEvents: 'none',
    userSelect: 'none'
  };
};
