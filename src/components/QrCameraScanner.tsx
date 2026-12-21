'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Camera, CameraOff } from 'lucide-react';

interface QrCameraScannerProps {
  onScan: (decodedText: string) => void;
}

export function QrCameraScanner({ onScan }: QrCameraScannerProps) {
  const rawId = useId();
  const containerId = `qr-reader-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const onScanRef = useRef(onScan);
  const handledRef = useRef(false);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  async function stopScanner() {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (inst) {
      try {
        await inst.stop();
        inst.clear();
      } catch {
        // Ignore stop errors if camera was already closed
      }
    }
    setScanning(false);
  }

  async function startScanner() {
    setError(null);
    handledRef.current = false;
    setScanning(true);
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const qr = new Html5Qrcode(containerId);
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 12, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          if (handledRef.current) return;
          const cleaned = decodedText.trim();
          if (!cleaned) return;
          handledRef.current = true;
          void stopScanner();
          onScanRef.current(cleaned);
        },
        () => {
          // Per-frame decode misses are expected
        }
      );
    } catch (err) {
      setScanning(false);
      scannerRef.current = null;
      const msg =
        err instanceof Error ? err.message : 'Camera permission denied or no camera found.';
      setError(`Camera unavailable: ${msg}. You can type or scan the QR code / mobile below.`);
    }
  }

  useEffect(() => {
    return () => {
      void stopScanner();
    };
  }, []);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        {!scanning ? (
          <button
            type="button"
            onClick={startScanner}
            className="inline-flex items-center gap-2 rounded-lg border border-sky-700 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100"
          >
            <Camera className="h-4 w-4" />
            Scan QR with Camera
          </button>
        ) : (
          <button
            type="button"
            onClick={stopScanner}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
          >
            <CameraOff className="h-4 w-4" />
            Stop Camera
          </button>
        )}
        <span className="text-xs text-slate-500">Auto-opens customer on scan</span>
      </div>

      <div
        id={containerId}
        className={
          scanning ? 'overflow-hidden rounded-xl border border-sky-200 bg-black' : 'hidden'
        }
      />

      {error && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {error}
        </p>
      )}
    </div>
  );
}
