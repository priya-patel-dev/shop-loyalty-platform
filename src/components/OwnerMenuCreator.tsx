'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { CafeMenu3D } from '@/components/CafeMenu3D';
import { QrCodeDisplay } from '@/components/QrCodeDisplay';
import {
  CURATED_PHOTO_GALLERY,
  matchFoodAesthetic,
  parseQuickMenuInput,
} from '@/lib/menu-catalog';
import { escapeHtml, isSafeHttpUrl } from '@/lib/security/sanitize';
import type { MenuDietary, MenuItem, MenuTheme, Shop } from '@/lib/types';

interface OwnerMenuCreatorProps {
  shop: Shop | null;
  menuItems: MenuItem[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const QUICK_SUGGESTIONS = [
  'Masala Chai 45',
  'Cappuccino 150',
  'Matcha Latte 190',
  'Cold Coffee 165',
  'Butter Croissant 140',
  'Punjabi Samosa 55',
  'Avocado Toast 210',
  'Margherita Pizza 285',
  'Alfredo Pasta 245',
  'Gourmet Burger 195',
  'Sizzling Brownie 180',
  'Belgian Waffle 185',
  'Biscoff Cheesecake 220',
  'Virgin Mojito 145',
];

const CATEGORY_OPTIONS = [
  'Chai & Artisanal Teas',
  'Specialty Hot Coffees',
  'Cold Brews & Shakes',
  'Artisanal Bakery',
  'Savory Bites & Snacks',
  'Sandwiches & Burgers',
  'Pizzas & Pastas',
  'Desserts & Waffles',
  'Signature Specials',
];

interface ItemFormState {
  name: string;
  category: string;
  priceRupees: string;
  description: string;
  dietary: MenuDietary;
  badge: string;
  imageUrl: string;
}

const EMPTY_FORM: ItemFormState = {
  name: '',
  category: 'Signature Specials',
  priceRupees: '120',
  description: '',
  dietary: 'veg',
  badge: '',
  imageUrl: '',
};

export function OwnerMenuCreator({
  shop,
  menuItems,
  onRefresh,
  onNotify,
}: OwnerMenuCreatorProps) {
  const [rawInput, setRawInput] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [theme, setTheme] = useState<MenuTheme>('espresso_gold');
  const [copied, setCopied] = useState(false);
  const [publicMenuUrl, setPublicMenuUrl] = useState('');
  const [photoPickerItemId, setPhotoPickerItemId] = useState<string | null>(null);
  const [editingPrice, setEditingPrice] = useState<Record<string, string>>({});

  // Add / Edit single menu item modal state
  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemForm, setItemForm] = useState<ItemFormState>(EMPTY_FORM);
  const [savingItem, setSavingItem] = useState(false);
  const [showModalGallery, setShowModalGallery] = useState(false);

  const liveDrafts = useMemo(() => parseQuickMenuInput(rawInput), [rawInput]);
  const availableItems = useMemo(
    () => menuItems.filter((i) => i.available),
    [menuItems]
  );

  const publicMenuPath = shop ? `/menu/${shop.id}` : '/menu/shop-chai';

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setPublicMenuUrl(`${window.location.origin}${publicMenuPath}`);
    } else {
      setPublicMenuUrl(publicMenuPath);
    }
  }, [publicMenuPath]);

  function openAddModal() {
    setModalMode('add');
    setEditingItemId(null);
    setItemForm(EMPTY_FORM);
    setShowModalGallery(false);
  }

  function openEditModal(item: MenuItem) {
    setModalMode('edit');
    setEditingItemId(item.id);
    setItemForm({
      name: item.name,
      category: item.category,
      priceRupees: String(item.priceRupees),
      description: item.description,
      dietary: item.dietary,
      badge: item.badge || '',
      imageUrl: item.imageUrl,
    });
    setShowModalGallery(false);
  }

  function closeModal() {
    setModalMode(null);
    setEditingItemId(null);
    setShowModalGallery(false);
  }

  function handleAutoMatchForm() {
    if (!itemForm.name.trim()) return;
    const preset = matchFoodAesthetic(itemForm.name);
    setItemForm((prev) => ({
      ...prev,
      category: preset.category,
      description: preset.description,
      priceRupees: prev.priceRupees || String(preset.defaultPriceRupees),
      dietary: preset.dietary,
      badge: preset.badge || '',
      imageUrl: preset.imageUrl,
    }));
  }

  async function handleSaveModalItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemForm.name.trim()) return;
    setSavingItem(true);
    try {
      const payload = {
        name: itemForm.name.trim(),
        category: itemForm.category.trim() || 'Signature Specials',
        priceRupees: Number(itemForm.priceRupees),
        description: itemForm.description.trim() || undefined,
        dietary: itemForm.dietary,
        badge: itemForm.badge.trim() ? itemForm.badge.trim() : null,
        imageUrl: itemForm.imageUrl.trim() || undefined,
      };

      const isEdit = modalMode === 'edit' && editingItemId;
      const res = await fetch(
        isEdit ? `/api/owner/menu/${editingItemId}` : '/api/owner/menu',
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        onNotify('error', data.error || 'Could not save menu item.');
        return;
      }

      onNotify(
        'success',
        isEdit
          ? `Updated menu item "${payload.name}" (₹${payload.priceRupees}).`
          : `Added "${payload.name}" (₹${payload.priceRupees}) to your 3D Digital Menu!`
      );
      closeModal();
      await onRefresh();
    } finally {
      setSavingItem(false);
    }
  }

  function appendSuggestion(chip: string) {
    setRawInput((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chip;
      return `${trimmed}, ${chip}`;
    });
  }

  async function handleGenerate3DMenu(e: React.FormEvent) {
    e.preventDefault();
    if (!rawInput.trim()) return;
    setGenerating(true);
    try {
      const res = await fetch('/api/owner/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawInput,
          replaceExisting,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify('error', data.error || 'Could not generate 3D menu.');
        return;
      }
      setRawInput('');
      setReplaceExisting(false);
      onNotify(
        'success',
        `Converted ${data.addedCount} item(s) into your 3D Animated Cafe Menu with matching food photography!`
      );
      await onRefresh();
    } finally {
      setGenerating(false);
    }
  }

  async function handleToggleAvailable(item: MenuItem) {
    const res = await fetch(`/api/owner/menu/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ available: !item.available }),
    });
    if (res.ok) {
      onNotify(
        'success',
        `"${item.name}" marked as ${item.available ? 'Sold Out (hidden)' : 'Available'}.`
      );
      await onRefresh();
    }
  }

  async function handleSavePrice(item: MenuItem) {
    const raw = editingPrice[item.id];
    const nextPrice = Number(raw);
    if (!raw || Number.isNaN(nextPrice) || nextPrice < 1) return;

    const res = await fetch(`/api/owner/menu/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ priceRupees: nextPrice }),
    });
    if (res.ok) {
      setEditingPrice((prev) => {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      });
      onNotify('success', `Updated "${item.name}" price to ₹${nextPrice}.`);
      await onRefresh();
    }
  }

  async function handleSwapPhoto(item: MenuItem, nextUrl: string) {
    const res = await fetch(`/api/owner/menu/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageUrl: nextUrl }),
    });
    if (res.ok) {
      setPhotoPickerItemId(null);
      onNotify('success', `Updated food photography for "${item.name}".`);
      await onRefresh();
    }
  }

  async function handleDeleteItem(item: MenuItem) {
    const res = await fetch(`/api/owner/menu/${item.id}`, { method: 'DELETE' });
    if (res.ok) {
      onNotify('success', `Removed "${item.name}" from 3D menu.`);
      await onRefresh();
    }
  }

  function handleCopyLink() {
    if (typeof navigator !== 'undefined' && navigator.clipboard && publicMenuUrl) {
      void navigator.clipboard.writeText(publicMenuUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  async function handleDownloadQrPng() {
    if (!publicMenuUrl) return;
    try {
      const dataUrl = await QRCode.toDataURL(publicMenuUrl, {
        width: 800,
        margin: 3,
        errorCorrectionLevel: 'M',
        color: { dark: '#1a0f0a', light: '#ffffff' },
      });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${(shop?.name || 'cafe').toLowerCase().replace(/\s+/g, '-')}-menu-qr.png`;
      a.click();
    } catch {
      onNotify('error', 'Could not generate QR download.');
    }
  }

  function handlePrintQrCard() {
    if (!publicMenuUrl) return;
    void QRCode.toDataURL(publicMenuUrl, { width: 520, margin: 2 }).then((dataUrl) => {
      const win = window.open('', '_blank', 'width=480,height=640');
      if (!win) {
        onNotify('error', 'Allow pop-ups to print the table QR card.');
        return;
      }
      const safeTitle = escapeHtml(shop?.name || 'Our Cafe');
      const safeUrl = isSafeHttpUrl(publicMenuUrl) ? escapeHtml(publicMenuUrl) : '';
      const safeQrDataUrl = dataUrl.startsWith('data:image/png;base64,') ? dataUrl : '';
      win.opener = null;
      win.document.write(`
        <!doctype html>
        <html>
          <head>
            <title>${safeTitle} — Table Menu QR</title>
            <style>
              body { font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #faf5ee; }
              .card { background: #1d120c; color: #fdf6ec; padding: 36px 32px; border-radius: 24px; text-align: center; width: 320px; box-shadow: 0 20px 50px rgba(0,0,0,0.2); }
              .eyebrow { font-size: 11px; letter-spacing: 0.2em; text-transform: uppercase; color: #fbbf24; font-weight: 700; }
              h1 { font-family: Georgia, serif; font-size: 28px; margin: 8px 0 4px; }
              p { font-size: 13px; color: #fde68a; margin: 0 0 20px; opacity: 0.85; }
              .qr { background: #fff; padding: 14px; border-radius: 16px; display: inline-block; }
              .qr img { width: 220px; height: 220px; display: block; }
              .url { margin-top: 16px; font-size: 11px; word-break: break-all; color: #d6c5b3; }
            </style>
          </head>
          <body onload="window.print()">
            <div class="card">
              <div class="eyebrow">Scan · Browse 3D Menu · Order</div>
              <h1>${safeTitle}</h1>
              <p>No login required — scan to view our menu &amp; place your order from your table.</p>
              <div class="qr"><img src="${safeQrDataUrl}" alt="Cafe Menu QR" /></div>
              <div class="url">${safeUrl}</div>
            </div>
          </body>
        </html>
      `);
      win.document.close();
    });
  }

  return (
    <div className="space-y-6">
      {/* 1. QUICK MAGIC GENERATOR + ALWAYS-VISIBLE PRINTABLE TABLE MENU QR */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="min-w-0 rounded-2xl border border-amber-300/80 bg-gradient-to-br from-white via-amber-50/40 to-stone-50 p-5 shadow-sm sm:p-6 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                <Wand2 className="h-3.5 w-3.5" />
                Add / Convert Menu Instantly
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-slate-900">
                Digital 3D Cafe Menu Creator
              </h2>
              <p className="text-xs text-slate-600">
                Paste dish names to auto-generate a 3D animated menu with matching food photos, or
                add/edit individual items with full details.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" />
              Add Menu Item
            </button>
          </div>

          <form onSubmit={handleGenerate3DMenu} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Quick-Add Multiple Items (comma or new-line separated; optional ₹ price)
              </label>
              <textarea
                rows={3}
                required
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
                placeholder="e.g. Masala Chai 45, Cold Coffee 160, Margherita Pizza 280, Paneer Tikka Sandwich, Sizzling Brownie"
                className="mt-1.5 w-full rounded-xl border border-amber-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-inner focus:border-amber-700 focus:outline-none"
              />
            </div>

            <div>
              <div className="text-[11px] font-semibold text-slate-500">
                Quick-add popular cafe items:
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {QUICK_SUGGESTIONS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => appendSuggestion(chip)}
                    className="rounded-full border border-amber-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:border-amber-400 hover:bg-amber-50"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            {liveDrafts.length > 0 && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <div className="text-[11px] font-bold text-emerald-900">
                  Ready to convert {liveDrafts.length} item{liveDrafts.length > 1 ? 's' : ''} into
                  3D cards:
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {liveDrafts.map((d) => (
                    <div
                      key={d.name}
                      className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white py-1 pl-1 pr-2.5 text-xs shadow-sm"
                    >
                      <img
                        src={d.imageUrl}
                        alt={d.name}
                        className="h-6 w-6 rounded-full object-cover"
                      />
                      <span className="font-semibold text-slate-800">{d.name}</span>
                      <span className="font-bold text-emerald-700">₹{d.priceRupees}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-amber-800"
                />
                Replace existing menu items (start fresh)
              </label>

              <button
                type="submit"
                disabled={generating || liveDrafts.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-800 to-stone-900 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:from-amber-900 hover:to-black disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                {generating
                  ? 'Creating 3D Menu…'
                  : `Convert ${liveDrafts.length > 0 ? `${liveDrafts.length} Item(s) ` : ''}to 3D Animated Menu`}
              </button>
            </div>
          </form>
        </section>

        {/* ALWAYS-VISIBLE Public Table Menu QR (No login needed!) */}
        <section className="min-w-0 flex flex-col justify-between rounded-2xl border border-amber-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800">
              <QrCode className="h-4 w-4" />
              Direct Menu QR · No Login
            </div>
            <h3 className="mt-1 text-base font-bold text-slate-900">
              Scan to Open {shop?.name || 'Cafe'} Menu
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Any guest can scan this QR to view your 3D menu and place an order without signing in.
            </p>

            <div className="mt-4 flex justify-center">
              {publicMenuUrl && <QrCodeDisplay value={publicMenuUrl} size={156} />}
            </div>

            <div className="mt-2 truncate rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-[10px] text-slate-500">
              {publicMenuUrl}
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadQrPng()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                Save QR
              </button>
              <button
                type="button"
                onClick={handlePrintQrCard}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Card
              </button>
            </div>
            <div className="flex gap-2">
              <Link
                href={publicMenuPath}
                target="_blank"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-800 px-3 py-2 text-xs font-bold text-white hover:bg-amber-900"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Live Guest Menu
              </Link>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="text-center text-[11px] text-slate-400">
              {availableItems.length} active dish{availableItems.length === 1 ? '' : 'es'} live
            </div>
          </div>
        </section>
      </div>

      {/* 2. LIVE INTERACTIVE 3D ANIMATED CAFE MENU PREVIEW */}
      <CafeMenu3D
        cafeName={shop?.name || 'Artisanal Cafe'}
        rupeesPerPoint={shop?.rupeesPerPoint || 10}
        items={availableItems}
        theme={theme}
        onThemeChange={setTheme}
      />

      {/* 3. MANAGE, ADD & EDIT MENU ITEMS */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Add &amp; Edit Menu Items ({menuItems.length})
            </h3>
            <p className="text-xs text-slate-500">
              Click <strong>Edit</strong> to update dish name, description, category, dietary tag,
              badge, price, or photo.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-900"
          >
            <Plus className="h-4 w-4" />
            Add Menu Item
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {menuItems.map((item) => {
            const draftPrice = editingPrice[item.id];
            const isPickingPhoto = photoPickerItemId === item.id;
            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between rounded-2xl border p-3.5 transition ${
                  item.available
                    ? 'border-slate-200 bg-slate-50/50'
                    : 'border-slate-200 bg-slate-100 opacity-60'
                }`}
              >
                <div className="flex items-start gap-3">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="h-16 w-16 shrink-0 rounded-xl border border-amber-200 object-cover shadow-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[10px] font-bold uppercase tracking-wider text-amber-800">
                        {item.category}
                      </span>
                      {item.badge && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-900">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-sm font-bold text-slate-900">{item.name}</div>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-500">₹</span>
                      <input
                        type="number"
                        min={1}
                        aria-label={`Price for ${item.name}`}
                        value={draftPrice !== undefined ? draftPrice : String(item.priceRupees)}
                        onChange={(e) =>
                          setEditingPrice((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900"
                      />
                      {draftPrice !== undefined && Number(draftPrice) !== item.priceRupees && (
                        <button
                          type="button"
                          onClick={() => void handleSavePrice(item)}
                          className="rounded-lg bg-emerald-700 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-800"
                        >
                          Save
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {isPickingPhoto && (
                  <div className="mt-3 rounded-xl border border-amber-200 bg-white p-2.5">
                    <div className="mb-1.5 text-[11px] font-bold text-slate-700">
                      Pick Matching Aesthetic Photo:
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {CURATED_PHOTO_GALLERY.map((g) => (
                        <button
                          key={g.label}
                          type="button"
                          title={g.label}
                          onClick={() => void handleSwapPhoto(item, g.url)}
                          className="overflow-hidden rounded-lg border border-slate-200 hover:border-amber-500"
                        >
                          <img src={g.url} alt={g.label} className="h-10 w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-200/70 pt-2.5 text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-950 hover:bg-amber-100"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoPickerItemId(isPickingPhoto ? null : item.id)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <ImageIcon className="h-3 w-3" />
                      Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleAvailable(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {item.available ? (
                        <>
                          <EyeOff className="h-3 w-3" /> Sold Out
                        </>
                      ) : (
                        <>
                          <Eye className="h-3 w-3" /> Enable
                        </>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDeleteItem(item)}
                    className="inline-flex items-center rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                    title="Delete item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ADD / EDIT MENU ITEM MODAL */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {modalMode === 'edit' ? 'Edit Menu Item' : 'Add New Menu Item'}
                </h3>
                <p className="text-xs text-slate-500">
                  Fill in the details or use Auto-Match Photo for instant cafe aesthetics.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveModalItem} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Item Name *</label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    required
                    value={itemForm.name}
                    onChange={(e) => setItemForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Caramel Cold Brew"
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAutoMatchForm}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100"
                    title="Auto-fill category, photo & description from item name"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    Auto-Fill
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Category</label>
                  <select
                    value={itemForm.category}
                    onChange={(e) => setItemForm((p) => ({ ...p, category: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Price (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    step="0.01"
                    required
                    value={itemForm.priceRupees}
                    onChange={(e) => setItemForm((p) => ({ ...p, priceRupees: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Dietary</label>
                  <select
                    value={itemForm.dietary}
                    onChange={(e) =>
                      setItemForm((p) => ({ ...p, dietary: e.target.value as MenuDietary }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="veg">Pure Veg</option>
                    <option value="egg">Contains Egg</option>
                    <option value="non_veg">Non-Veg</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Badge (optional)
                  </label>
                  <input
                    type="text"
                    value={itemForm.badge}
                    onChange={(e) => setItemForm((p) => ({ ...p, badge: e.target.value }))}
                    placeholder="e.g. Bestseller, New"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={itemForm.description}
                  onChange={(e) => setItemForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Short tasting note (leave blank to auto-generate)"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700">
                    Food Photo URL (blank = auto-match)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowModalGallery((p) => !p)}
                    className="text-[11px] font-bold text-amber-800 hover:underline"
                  >
                    {showModalGallery ? 'Hide Gallery' : 'Pick from Gallery'}
                  </button>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  {itemForm.imageUrl && (
                    <img
                      src={itemForm.imageUrl}
                      alt="Preview"
                      className="h-10 w-10 shrink-0 rounded-lg border border-amber-200 object-cover"
                    />
                  )}
                  <input
                    type="url"
                    value={itemForm.imageUrl}
                    onChange={(e) => setItemForm((p) => ({ ...p, imageUrl: e.target.value }))}
                    placeholder="https://images.unsplash.com/..."
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                {showModalGallery && (
                  <div className="mt-2 grid grid-cols-5 gap-1.5 rounded-xl border border-amber-200 bg-amber-50/40 p-2">
                    {CURATED_PHOTO_GALLERY.map((g) => (
                      <button
                        key={g.label}
                        type="button"
                        title={g.label}
                        onClick={() => {
                          setItemForm((p) => ({ ...p, imageUrl: g.url }));
                          setShowModalGallery(false);
                        }}
                        className="overflow-hidden rounded-lg border border-slate-200 hover:border-amber-500"
                      >
                        <img src={g.url} alt={g.label} className="h-10 w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="rounded-xl bg-amber-800 px-5 py-2 text-xs font-bold text-white hover:bg-amber-900 disabled:opacity-60"
                >
                  {savingItem
                    ? 'Saving…'
                    : modalMode === 'edit'
                      ? 'Save Changes'
                      : 'Add to 3D Menu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
