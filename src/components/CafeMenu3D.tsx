'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Layers,
  Minus,
  Pause,
  Play,
  Plus,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { CATEGORY_FALLBACK_IMAGES, DEFAULT_FOOD_IMAGE } from '@/lib/menu-catalog';
import type { MenuDietary, MenuItem, MenuTheme } from '@/lib/types';

interface CafeMenu3DProps {
  cafeName: string;
  rupeesPerPoint?: number;
  items: MenuItem[];
  theme?: MenuTheme;
  onThemeChange?: (theme: MenuTheme) => void;
  cart?: Record<string, number>;
  onAddToCart?: (item: MenuItem) => void;
  onRemoveFromCart?: (item: MenuItem) => void;
}

const THEME_STYLES: Record<
  MenuTheme,
  {
    name: string;
    stageBg: string;
    cardBg: string;
    cardBorder: string;
    pageBg: string;
    pageText: string;
    pageSubtle: string;
    accentText: string;
    accentPill: string;
    glowColor: string;
  }
> = {
  espresso_gold: {
    name: 'Espresso & Gold',
    stageBg: 'bg-gradient-to-br from-[#130c08] via-[#1f140d] to-[#120b07] text-[#fdf6ec]',
    cardBg: 'bg-gradient-to-b from-[#261810]/95 to-[#170e09]/95 text-[#fdf6ec]',
    cardBorder: 'border-amber-400/35',
    pageBg: 'bg-gradient-to-br from-[#23160e] via-[#1c110b] to-[#150c08] text-[#fdf6ec]',
    pageText: 'text-[#fdf6ec]',
    pageSubtle: 'text-amber-200/70',
    accentText: 'text-amber-300',
    accentPill: 'bg-amber-400 text-[#1b1008]',
    glowColor: 'rgba(245, 158, 11, 0.22)',
  },
  marble_copper: {
    name: 'Midnight & Copper',
    stageBg: 'bg-gradient-to-br from-[#0d1015] via-[#171c24] to-[#0b0e12] text-[#f5f3f0]',
    cardBg: 'bg-gradient-to-b from-[#1e242e]/95 to-[#12161d]/95 text-[#f5f3f0]',
    cardBorder: 'border-orange-300/35',
    pageBg: 'bg-gradient-to-br from-[#1c222b] via-[#151a22] to-[#10141b] text-[#f5f3f0]',
    pageText: 'text-[#f5f3f0]',
    pageSubtle: 'text-orange-200/70',
    accentText: 'text-orange-300',
    accentPill: 'bg-orange-300 text-[#13171e]',
    glowColor: 'rgba(251, 146, 60, 0.2)',
  },
  terracotta_cream: {
    name: 'Bistro Cream',
    stageBg: 'bg-gradient-to-br from-[#2b1710] via-[#3c2117] to-[#22110b] text-[#fdf6ec]',
    cardBg: 'bg-gradient-to-b from-[#fbf3e6] to-[#f3e4ce] text-[#26150d]',
    cardBorder: 'border-amber-700/30',
    pageBg: 'bg-gradient-to-br from-[#fcf5ea] via-[#f7ead7] to-[#efe0c6] text-[#26150d]',
    pageText: 'text-[#26150d]',
    pageSubtle: 'text-[#6e4b3a]',
    accentText: 'text-amber-900',
    accentPill: 'bg-[#8c3b1f] text-[#fff8f0]',
    glowColor: 'rgba(217, 119, 6, 0.24)',
  },
};

function DietaryDot({ dietary }: { dietary: MenuDietary }) {
  const color =
    dietary === 'non_veg'
      ? 'border-rose-500 text-rose-500'
      : dietary === 'egg'
        ? 'border-amber-500 text-amber-500'
        : 'border-emerald-500 text-emerald-500';
  const fill =
    dietary === 'non_veg'
      ? 'bg-rose-500'
      : dietary === 'egg'
        ? 'bg-amber-500'
        : 'bg-emerald-500';
  const label = dietary === 'non_veg' ? 'Non-Veg' : dietary === 'egg' ? 'Contains Egg' : 'Pure Veg';

  return (
    <span
      title={label}
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border bg-white/95 ${color}`}
    >
      <span className={`h-2 w-2 rounded-full ${fill}`} />
    </span>
  );
}

function FoodPhoto({
  src,
  category,
  alt,
  className,
}: {
  src: string;
  category: string;
  alt: string;
  className?: string;
}) {
  const fallback1 = CATEGORY_FALLBACK_IMAGES[category] || DEFAULT_FOOD_IMAGE;
  const [imgSrc, setImgSrc] = useState(src || fallback1);

  useEffect(() => {
    setImgSrc(src || fallback1);
  }, [src, fallback1]);

  return (
    <img
      src={imgSrc}
      alt={alt}
      loading="lazy"
      onError={() => {
        if (imgSrc !== fallback1) setImgSrc(fallback1);
        else if (imgSrc !== DEFAULT_FOOD_IMAGE) setImgSrc(DEFAULT_FOOD_IMAGE);
      }}
      className={`object-cover contrast-[1.06] saturate-[1.12] ${className || ''}`}
    />
  );
}

export function CafeMenu3D({
  cafeName,
  rupeesPerPoint = 10,
  items,
  theme = 'espresso_gold',
  onThemeChange,
  cart,
  onAddToCart,
  onRemoveFromCart,
}: CafeMenu3DProps) {
  const orderingEnabled = Boolean(onAddToCart && onRemoveFromCart);
  const [viewMode, setViewMode] = useState<'carousel' | 'flipbook'>('carousel');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 30 });

  // Flipbook page index (0 = cover + first spread, etc.)
  const [pageIndex, setPageIndex] = useState(0);
  const [flippingDir, setFlippingDir] = useState<'next' | 'prev' | null>(null);

  const t = THEME_STYLES[theme];

  const categories = useMemo(() => {
    const uniq = Array.from(new Set(items.map((i) => i.category)));
    return ['All', ...uniq];
  }, [items]);

  const filtered = useMemo(() => {
    if (selectedCategory === 'All') return items;
    return items.filter((i) => i.category === selectedCategory);
  }, [items, selectedCategory]);

  useEffect(() => {
    setActiveIndex(0);
    setPageIndex(0);
  }, [selectedCategory, items.length]);

  // Pages of 3 items each for the 3D Flipbook
  const pages = useMemo(() => {
    const perPage = 3;
    const chunks: MenuItem[][] = [];
    for (let i = 0; i < filtered.length; i += perPage) {
      chunks.push(filtered.slice(i, i + perPage));
    }
    return chunks.length > 0 ? chunks : [[]];
  }, [filtered]);

  // Gentle 3D auto-tour
  useEffect(() => {
    if (!autoPlay) return;
    if (viewMode === 'carousel' && filtered.length > 1) {
      const id = setInterval(() => {
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      }, 3600);
      return () => clearInterval(id);
    }
    if (viewMode === 'flipbook' && pages.length > 1) {
      const id = setInterval(() => {
        triggerPageTurn('next');
      }, 4500);
      return () => clearInterval(id);
    }
  }, [autoPlay, viewMode, filtered.length, pages.length]);

  function triggerPageTurn(dir: 'next' | 'prev') {
    setFlippingDir(dir);
    setTimeout(() => {
      setPageIndex((prev) => {
        if (dir === 'next') return (prev + 1) % pages.length;
        return (prev - 1 + pages.length) % pages.length;
      });
      setFlippingDir(null);
    }, 340);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    // Skip interactive tilt on touch devices so taps on buttons always register cleanly.
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 20;
    const rx = (0.5 - py) * 16;
    setTilt({ rx, ry, gx: Math.round(px * 100), gy: Math.round(py * 100) });
  }

  function resetTilt() {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 30 });
  }

  if (items.length === 0) {
    return (
      <div className={`rounded-3xl p-10 text-center shadow-xl ${t.stageBg}`}>
        <Sparkles className="mx-auto h-10 w-10 text-amber-400" />
        <h3 className="mt-3 text-xl font-bold">Your 3D Cafe Menu Stage is Ready</h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-amber-100/75">
          Enter your cafe&apos;s item names above and click &ldquo;Convert to 3D Animated
          Menu&rdquo; to watch them come alive with real food photography.
        </p>
      </div>
    );
  }

  const safeActive = Math.min(activeIndex, Math.max(0, filtered.length - 1));
  const currentDish = filtered[safeActive];

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border border-amber-500/20 p-4 shadow-2xl sm:p-7 ${t.stageBg}`}
    >
      {/* Warm Ambient Studio Spotlight */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-28 left-1/2 h-80 w-[34rem] -translate-x-1/2 rounded-full blur-3xl"
        style={{ background: t.glowColor }}
      />

      {/* Top Controls Bar */}
      <div className="relative z-10 flex flex-col gap-3 border-b border-white/10 pb-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-300/90">
            <Sparkles className="h-3.5 w-3.5" />
            Interactive 3D Artisanal Menu
          </div>
          <h2 className="mt-0.5 font-serif text-2xl font-bold tracking-wide text-white sm:text-3xl">
            {cafeName}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 3D Mode Switcher */}
          <div className="inline-flex rounded-xl border border-white/15 bg-black/30 p-1 backdrop-blur">
            <button
              type="button"
              onClick={() => setViewMode('carousel')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                viewMode === 'carousel'
                  ? t.accentPill
                  : 'text-white/75 hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              3D Dish Stage
            </button>
            <button
              type="button"
              onClick={() => setViewMode('flipbook')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                viewMode === 'flipbook'
                  ? t.accentPill
                  : 'text-white/75 hover:text-white'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              3D Flipbook
            </button>
          </div>

          {/* Auto-Play Toggle */}
          <button
            type="button"
            onClick={() => setAutoPlay((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur hover:bg-white/20"
          >
            {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {autoPlay ? 'Pause 3D' : 'Auto-Animate'}
          </button>

          {/* Optional Aesthetic Switcher */}
          {onThemeChange && (
            <select
              aria-label="Menu aesthetic theme"
              value={theme}
              onChange={(e) => onThemeChange(e.target.value as MenuTheme)}
              className="rounded-xl border border-white/20 bg-black/40 px-2.5 py-2 text-xs font-semibold text-amber-100 backdrop-blur"
            >
              {Object.entries(THEME_STYLES).map(([k, val]) => (
                <option key={k} value={k} className="bg-stone-900 text-white">
                  {val.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="relative z-10 mt-4 flex gap-2 overflow-x-auto pb-1">
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? `${t.accentPill} shadow-md`
                  : 'border border-white/15 bg-white/5 text-white/80 hover:bg-white/15'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* VIEW 1: 3D SPATIAL COVERFLOW & PARALLAX TILT DISH STAGE               */}
      {/* ===================================================================== */}
      {viewMode === 'carousel' && currentDish && (
        <div className="relative z-10 mt-6">
          <div
            className="relative mx-auto flex min-h-[420px] w-full max-w-4xl items-center justify-center py-6 sm:min-h-[505px]"
            style={{ perspective: '1400px' }}
          >
            {filtered.map((item, idx) => {
              // Compute circular signed offset from safeActive
              let offset = idx - safeActive;
              const half = Math.floor(filtered.length / 2);
              if (filtered.length > 2) {
                if (offset > half) offset -= filtered.length;
                if (offset < -half) offset += filtered.length;
              }

              if (Math.abs(offset) > 2) return null;
              const isCenter = offset === 0;
              const ptsEarned = Math.max(1, Math.floor(item.priceRupees / rupeesPerPoint));

              const tx = offset * 215;
              const tz = isCenter ? 0 : -Math.abs(offset) * 115;
              const ry = isCenter ? tilt.ry : offset * -34;
              const rx = isCenter ? tilt.rx : 2;
              const scale = isCenter ? 1 : Math.abs(offset) === 1 ? 0.82 : 0.66;
              const opacity = isCenter ? 1 : Math.abs(offset) === 1 ? 0.58 : 0.25;

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (!isCenter) {
                      setAutoPlay(false);
                      setActiveIndex(idx);
                    }
                  }}
                  onPointerMove={isCenter ? handlePointerMove : undefined}
                  onPointerLeave={isCenter ? resetTilt : undefined}
                  style={{
                    transform: isCenter
                      ? tilt.rx !== 0 || tilt.ry !== 0
                        ? `rotateY(${ry}deg) rotateX(${rx}deg)`
                        : undefined
                      : `translate3d(${tx}px, 0px, ${tz}px) rotateY(${ry}deg) rotateX(${rx}deg) scale(${scale})`,
                    zIndex: 30 - Math.abs(offset) * 10,
                    opacity,
                    transition: isCenter && (tilt.rx !== 0 || tilt.ry !== 0)
                      ? 'transform 90ms ease-out, opacity 400ms ease'
                      : 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1), opacity 500ms ease',
                  }}
                  className={`rounded-3xl border p-4 shadow-2xl sm:p-5 ${t.cardBg} ${t.cardBorder} ${
                    isCenter
                      ? 'relative mx-auto w-full max-w-[300px] sm:max-w-[330px]'
                      : 'absolute hidden w-[330px] cursor-pointer sm:block'
                  }`}
                >
                  {/* Specular 3D Light Sheen */}
                  {isCenter && (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-0 rounded-3xl opacity-35"
                      style={{
                        background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,245,220,0.38), transparent 60%)`,
                      }}
                    />
                  )}

                  {/* Top Row: Category + Dietary + Signature Badge */}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className={`truncate text-[11px] font-bold uppercase tracking-wider ${t.pageSubtle}`}>
                      {item.category}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {item.badge && (
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${t.accentPill}`}>
                          {item.badge}
                        </span>
                      )}
                      <DietaryDot dietary={item.dietary} />
                    </div>
                  </div>

                  {/* Floating 3D Food Plate Image */}
                  <div
                    className={`relative z-10 mx-auto my-4 h-44 w-44 sm:h-52 sm:w-52 ${
                      isCenter && autoPlay ? 'animate-cafe-float' : ''
                    }`}
                  >
                    {/* Subtle Rising Aroma / Steam Wisps */}
                    {isCenter && (
                      <div aria-hidden className="pointer-events-none absolute -top-3 left-1/2 flex -translate-x-1/2 gap-3">
                        <span className="animate-cafe-steam h-5 w-1.5 rounded-full bg-amber-200/30 blur-[2px]" />
                        <span
                          className="animate-cafe-steam h-6 w-1.5 rounded-full bg-amber-100/25 blur-[2px]"
                          style={{ animationDelay: '1.1s' }}
                        />
                      </div>
                    )}

                    {/* Deep Plate Contact Shadow */}
                    <div
                      aria-hidden
                      className="pointer-events-none absolute -bottom-3 left-1/2 h-6 w-40 -translate-x-1/2 rounded-full bg-black/55 blur-md"
                    />

                    {/* Circular Artisanal Dish Frame */}
                    <div className="relative h-full w-full overflow-hidden rounded-full border-4 border-amber-300/50 shadow-[0_18px_38px_rgba(0,0,0,0.55)] ring-4 ring-black/20">
                      <FoodPhoto
                        src={item.imageUrl}
                        category={item.category}
                        alt={item.name}
                        className="h-full w-full transition-transform duration-700 hover:scale-110"
                      />
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0 rounded-full shadow-[inset_0_0_24px_rgba(18,10,5,0.45)]"
                      />
                    </div>

                    {/* Floating 3D Price Medallion */}
                    <div
                      className={`tabular-nums pointer-events-none absolute -bottom-1 -right-2 rounded-2xl px-3.5 py-1.5 text-base font-black shadow-xl ring-2 ring-white/25 ${t.accentPill}`}
                    >
                      ₹{item.priceRupees}
                    </div>
                  </div>

                  {/* Dish Title, Tasting Notes & Loyalty Points */}
                  <div className="relative z-20 mt-3 text-center">
                    <h3 className={`font-serif text-xl font-bold leading-snug ${t.pageText}`}>
                      {item.name}
                    </h3>
                    <p className={`mt-1.5 line-clamp-2 text-xs leading-relaxed ${t.pageSubtle}`}>
                      {item.description}
                    </p>
                    <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-0.5 text-[11px] font-semibold text-amber-300">
                      Earn +{ptsEarned} loyalty {ptsEarned === 1 ? 'point' : 'points'}
                    </div>

                    {orderingEnabled && isCenter && (
                      <div
                        className="relative z-30 mt-3.5 flex items-center justify-center"
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        {(cart?.[item.id] || 0) > 0 ? (
                          <div className="inline-flex items-center gap-3 rounded-xl border border-amber-300/60 bg-black/35 px-2.5 py-1.5 shadow-lg">
                            <button
                              type="button"
                              onClick={() => onRemoveFromCart?.(item)}
                              aria-label={`Remove one ${item.name}`}
                              className="flex h-8 w-8 cursor-pointer touch-manipulation items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="tabular-nums min-w-[20px] text-center text-sm font-black text-amber-200">
                              {cart?.[item.id]}
                            </span>
                            <button
                              type="button"
                              onClick={() => onAddToCart?.(item)}
                              aria-label={`Add one more ${item.name}`}
                              className={`flex h-8 w-8 cursor-pointer touch-manipulation items-center justify-center rounded-lg ${t.accentPill}`}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setAutoPlay(false);
                              onAddToCart?.(item);
                            }}
                            className={`inline-flex cursor-pointer touch-manipulation items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-extrabold shadow-lg transition hover:scale-105 ${t.accentPill}`}
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            Add to Order
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Stage Navigation Arrows & Dish Thumbnail Strip */}
          <div className="relative z-40 mt-3 flex items-center justify-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setAutoPlay(false);
                setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
              }}
              aria-label="Previous dish"
              className="flex h-10 w-10 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur hover:bg-white/20"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 max-w-[210px] items-center gap-1.5 overflow-x-auto px-2 py-1 sm:max-w-md">
              {filtered.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setAutoPlay(false);
                    setActiveIndex(idx);
                  }}
                  title={item.name}
                  className={`relative h-10 w-10 shrink-0 cursor-pointer touch-manipulation overflow-hidden rounded-full border-2 transition ${
                    idx === safeActive
                      ? 'scale-110 border-amber-300 ring-2 ring-amber-400/50'
                      : 'border-white/20 opacity-55 hover:opacity-90'
                  }`}
                >
                  <FoodPhoto
                    src={item.imageUrl}
                    category={item.category}
                    alt={item.name}
                    className="h-full w-full"
                  />
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setAutoPlay(false);
                setActiveIndex((prev) => (prev + 1) % filtered.length);
              }}
              aria-label="Next dish"
              className="flex h-10 w-10 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur hover:bg-white/20"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: 3D PAGE-TURNING FLIPBOOK CAFE MENU                            */}
      {/* ===================================================================== */}
      {viewMode === 'flipbook' && (
        <div className="relative z-10 mt-6 overflow-hidden pr-2 pb-1">
          <div
            className="mx-auto max-w-3xl"
            style={{ perspective: '2000px' }}
          >
            <div
              style={{
                transformStyle: 'preserve-3d',
                transformOrigin: 'left center',
                transform:
                  flippingDir === 'next'
                    ? 'rotateY(-28deg) scale(0.98)'
                    : flippingDir === 'prev'
                      ? 'rotateY(22deg) scale(0.98)'
                      : 'rotateY(0deg) scale(1)',
                transition: 'transform 340ms cubic-bezier(0.645, 0.045, 0.355, 1)',
              }}
              className={`relative rounded-r-3xl rounded-l-xl border-2 p-5 shadow-[16px_22px_48px_rgba(0,0,0,0.65)] sm:p-8 ${t.pageBg} ${t.cardBorder}`}
            >
              {/* Realistic Book Spine Crease */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-0 w-7 rounded-l-xl bg-gradient-to-r from-black/45 via-black/15 to-transparent"
              />

              {/* Stacked Paper Page Edges on Right */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-3 -right-1.5 w-1.5 rounded-r bg-amber-100/35"
              />

              {/* Page Header */}
              <div className="flex items-center justify-between border-b border-amber-500/25 pb-3 pl-2">
                <div>
                  <div className={`text-[10px] font-bold uppercase tracking-[0.22em] ${t.pageSubtle}`}>
                    {cafeName} · Artisanal Selection
                  </div>
                  <h3 className={`font-serif text-lg font-bold sm:text-xl ${t.pageText}`}>
                    {selectedCategory === 'All' ? 'House Menu' : selectedCategory}
                  </h3>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${t.accentPill}`}>
                  Page {pageIndex + 1} of {pages.length}
                </span>
              </div>

              {/* Dishes on Current 3D Book Page */}
              <div className="mt-5 space-y-4 pl-2">
                {(pages[pageIndex] || []).map((item) => {
                  const ptsEarned = Math.max(1, Math.floor(item.priceRupees / rupeesPerPoint));
                  return (
                    <div
                      key={item.id}
                      className="group flex items-center gap-3.5 rounded-2xl border border-amber-500/15 bg-black/10 p-3 transition hover:border-amber-400/40 sm:gap-5 sm:p-3.5"
                    >
                      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-amber-300/45 shadow-lg sm:h-24 sm:w-24">
                        <FoodPhoto
                          src={item.imageUrl}
                          category={item.category}
                          alt={item.name}
                          className="h-full w-full transition-transform duration-500 group-hover:scale-110"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <DietaryDot dietary={item.dietary} />
                            <h4 className={`truncate font-serif text-base font-bold sm:text-lg ${t.pageText}`}>
                              {item.name}
                            </h4>
                          </div>
                          <span className={`tabular-nums text-base font-black sm:text-lg ${t.accentText}`}>
                            ₹{item.priceRupees}
                          </span>
                        </div>

                        <p className={`mt-1 line-clamp-2 text-xs leading-relaxed ${t.pageSubtle}`}>
                          {item.description}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {item.badge && (
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${t.accentPill}`}>
                                {item.badge}
                              </span>
                            )}
                            <span className={`text-[11px] font-medium ${t.pageSubtle}`}>
                              +{ptsEarned} loyalty pts
                            </span>
                          </div>

                          {orderingEnabled &&
                            ((cart?.[item.id] || 0) > 0 ? (
                              <div className="inline-flex items-center gap-2 rounded-lg border border-amber-300/60 bg-black/30 px-2 py-1">
                                <button
                                  type="button"
                                  onClick={() => onRemoveFromCart?.(item)}
                                  aria-label={`Remove one ${item.name}`}
                                  className="flex h-6 w-6 items-center justify-center rounded bg-white/15 text-white hover:bg-white/25"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="tabular-nums min-w-[16px] text-center text-xs font-black text-amber-200">
                                  {cart?.[item.id]}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onAddToCart?.(item)}
                                  aria-label={`Add one more ${item.name}`}
                                  className={`flex h-6 w-6 items-center justify-center rounded ${t.accentPill}`}
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onAddToCart?.(item)}
                                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-bold shadow ${t.accentPill}`}
                              >
                                <Plus className="h-3 w-3" />
                                Add
                              </button>
                            ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Book Footer Page Turn Controls */}
              <div className="mt-6 flex items-center justify-between border-t border-amber-500/20 pt-4 pl-2">
                <button
                  type="button"
                  disabled={pages.length <= 1}
                  onClick={() => {
                    setAutoPlay(false);
                    triggerPageTurn('prev');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-black/20 px-3.5 py-2 text-xs font-bold text-amber-100 hover:bg-black/35 disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Turn Back
                </button>

                <span className={`hidden text-[11px] italic sm:inline ${t.pageSubtle}`}>
                  1 loyalty point earned per ₹{rupeesPerPoint} spent
                </span>

                <button
                  type="button"
                  disabled={pages.length <= 1}
                  onClick={() => {
                    setAutoPlay(false);
                    triggerPageTurn('next');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shadow-md disabled:opacity-35 ${t.accentPill}`}
                >
                  Turn Page
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
