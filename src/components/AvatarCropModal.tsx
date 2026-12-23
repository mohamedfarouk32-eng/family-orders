import React, { useState, useRef, useEffect, useCallback } from 'react';
import { X, Check, ZoomIn, ZoomOut, RotateCw, RotateCcw } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';

interface AvatarCropModalProps {
  imageSrc: string | null;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void | Promise<void>;
}

const VIEWPORT = 248;
const OUTPUT_SIZE = 256;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3.5;

export const AvatarCropModal: React.FC<AvatarCropModalProps> = ({
  imageSrc,
  onCancel,
  onConfirm,
}) => {
  const { dir, isRTL } = useI18n();
  const [sourceCanvas, setSourceCanvas] = useState<HTMLCanvasElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [natSize, setNatSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [rotation, setRotation] = useState<number>(0);
  const [saving, setSaving] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<boolean>(false);

  const rawImgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });

  // Build rotated working canvas from the raw loaded image
  const rebuildRotatedSource = useCallback((img: HTMLImageElement, deg: number) => {
    const normalized = ((deg % 360) + 360) % 360;
    const swap = normalized === 90 || normalized === 270;
    const rawW = img.naturalWidth || img.width;
    const rawH = img.naturalHeight || img.height;

    // Limit working canvas to 1200px max side for silky performance on mobile
    const maxWork = 1200;
    const workScale = Math.min(1, maxWork / Math.max(rawW, rawH));
    const w = Math.max(1, Math.round(rawW * workScale));
    const h = Math.max(1, Math.round(rawH * workScale));

    const canvas = document.createElement('canvas');
    canvas.width = swap ? h : w;
    canvas.height = swap ? w : h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((normalized * Math.PI) / 180);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);

    setSourceCanvas(canvas);
    setPreviewUrl(canvas.toDataURL('image/jpeg', 0.9));
    setNatSize({ w: canvas.width, h: canvas.height });
    setOffset({ x: 0, y: 0 });
    setZoom(1);
  }, []);

  useEffect(() => {
    if (!imageSrc) {
      rawImgRef.current = null;
      setSourceCanvas(null);
      setPreviewUrl(null);
      setRotation(0);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setLoadError(false);
      return;
    }

    const img = new Image();
    img.onload = () => {
      rawImgRef.current = img;
      setLoadError(false);
      setRotation(0);
      rebuildRotatedSource(img, 0);
    };
    img.onerror = () => {
      setLoadError(true);
    };
    img.src = imageSrc;
  }, [imageSrc, rebuildRotatedSource]);

  const baseScale = Math.max(VIEWPORT / natSize.w, VIEWPORT / natSize.h);
  const drawW = natSize.w * baseScale * zoom;
  const drawH = natSize.h * baseScale * zoom;

  const clampOffset = useCallback(
    (x: number, y: number, z: number) => {
      const bs = Math.max(VIEWPORT / natSize.w, VIEWPORT / natSize.h);
      const dw = natSize.w * bs * z;
      const dh = natSize.h * bs * z;
      const maxX = Math.max(0, (dw - VIEWPORT) / 2);
      const maxY = Math.max(0, (dh - VIEWPORT) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, x)),
        y: Math.min(maxY, Math.max(-maxY, y)),
      };
    },
    [natSize]
  );

  const handleZoomChange = (nextZoom: number) => {
    const clampedZ = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
    setZoom(clampedZ);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZ));
  };

  const handleRotate = () => {
    if (!rawImgRef.current) return;
    const nextRot = (rotation + 90) % 360;
    setRotation(nextRot);
    rebuildRotatedSource(rawImgRef.current, nextRot);
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.originX + dx, dragRef.current.originY + dy, zoom));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleConfirmCrop = async () => {
    if (!sourceCanvas || saving) return;
    setSaving(true);
    try {
      const out = document.createElement('canvas');
      out.width = OUTPUT_SIZE;
      out.height = OUTPUT_SIZE;
      const ctx = out.getContext('2d');
      if (!ctx) return;

      // Clean warm cream backdrop for transparent images
      ctx.fillStyle = '#FAF7F2';
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

      const ratio = OUTPUT_SIZE / VIEWPORT;
      const outW = drawW * ratio;
      const outH = drawH * ratio;
      const outX = OUTPUT_SIZE / 2 + offset.x * ratio - outW / 2;
      const outY = OUTPUT_SIZE / 2 + offset.y * ratio - outH / 2;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sourceCanvas, outX, outY, outW, outH);

      const croppedDataUrl = out.toDataURL('image/jpeg', 0.82);
      await onConfirm(croppedDataUrl);
    } finally {
      setSaving(false);
    }
  };

  if (!imageSrc) return null;

  return (
    <div
      id="avatar-crop-modal-backdrop"
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-[#232824]/60 backdrop-blur-md animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onCancel();
      }}
      dir={dir}
    >
      <div
        id="avatar-crop-modal"
        className={`w-full max-w-sm bg-[#FAF7F2] rounded-[28px] border border-[#E5DDD0] shadow-[0_24px_64px_rgba(35,40,36,0.34)] overflow-hidden flex flex-col text-[#232824] ${
          isRTL ? 'text-right' : 'text-left'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 bg-white border-b border-[#E5DDD0]">
          <div>
            <h3 className="text-sm sm:text-base font-black text-[#232824]">
              قص الصورة الشخصية
            </h3>
            <p className="text-[11px] text-[#767E76] font-medium">
              اسحب الصورة وحدد الجزء المناسب للدائرة
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="btn-rim-circle w-8 h-8 rounded-full flex items-center justify-center text-[#565E57] hover:text-[#232824] cursor-pointer disabled:opacity-50"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Crop Canvas Area */}
        <div className="p-5 flex flex-col items-center gap-4 bg-[#F6F2EB]">
          {loadError ? (
            <div className="w-[248px] h-[248px] rounded-3xl bg-[#FBECE9] border border-[#EBC6BF] flex items-center justify-center p-4 text-center text-xs font-bold text-[#A24035]">
              تعذر قراءة ملف الصورة، يرجى اختيار صورة أخرى.
            </div>
          ) : (
            <div
              className="relative rounded-3xl overflow-hidden bg-[#232824] shadow-[inset_0_2px_12px_rgba(0,0,0,0.35)] touch-none select-none cursor-grab active:cursor-grabbing"
              style={{ width: VIEWPORT, height: VIEWPORT }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="crop-preview"
                  draggable={false}
                  className="pointer-events-none select-none max-w-none max-h-none absolute"
                  style={{
                    width: drawW,
                    height: drawH,
                    left: VIEWPORT / 2 + offset.x - drawW / 2,
                    top: VIEWPORT / 2 + offset.y - drawH / 2,
                  }}
                />
              )}

              {/* Circular avatar mask cutout */}
              <div
                className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/90"
                style={{
                  boxShadow: '0 0 0 9999px rgba(35, 40, 36, 0.52)',
                }}
              />
            </div>
          )}

          {/* Controls */}
          {!loadError && (
            <div className="w-full space-y-3">
              {/* Zoom Slider */}
              <div className="flex items-center gap-2.5 px-1">
                <button
                  type="button"
                  onClick={() => handleZoomChange(zoom - 0.2)}
                  disabled={zoom <= MIN_ZOOM}
                  className="w-8 h-8 rounded-full bg-white border border-[#E5DDD0] text-[#465E4F] flex items-center justify-center cursor-pointer disabled:opacity-40 hover:bg-[#E7EFE9] transition shrink-0"
                  aria-label="تصغير"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <input
                  id="avatar-crop-zoom-slider"
                  type="range"
                  min={MIN_ZOOM}
                  max={MAX_ZOOM}
                  step={0.01}
                  value={zoom}
                  onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
                  className="flex-1 accent-[#5D7A68] h-2 rounded-full cursor-pointer"
                  aria-label="تكبير وتصغير الصورة"
                />
                <button
                  type="button"
                  onClick={() => handleZoomChange(zoom + 0.2)}
                  disabled={zoom >= MAX_ZOOM}
                  className="w-8 h-8 rounded-full bg-white border border-[#E5DDD0] text-[#465E4F] flex items-center justify-center cursor-pointer disabled:opacity-40 hover:bg-[#E7EFE9] transition shrink-0"
                  aria-label="تكبير"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>

              {/* Rotate & Reset Quick Buttons */}
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleRotate}
                  className="px-3 py-1.5 rounded-full bg-white border border-[#E5DDD0] text-[#565E57] hover:text-[#232824] hover:bg-[#E7EFE9] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5 text-[#5D7A68]" />
                  <span>تدوير</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-3 py-1.5 rounded-full bg-white border border-[#E5DDD0] text-[#565E57] hover:text-[#232824] hover:bg-[#E7EFE9] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#D1835A]" />
                  <span>إعادة ضبط</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 bg-white border-t border-[#E5DDD0] flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="flex-1 py-2.5 rounded-full bg-[#EFE9DF] hover:bg-[#E5DDD0] text-[#565E57] text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            إلغاء
          </button>
          <button
            id="avatar-crop-save-btn"
            type="button"
            onClick={handleConfirmCrop}
            disabled={saving || loadError || !sourceCanvas}
            className="btn-primary-blue flex-1 py-2.5 rounded-full text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'جارٍ الحفظ...' : 'قص وحفظ'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
