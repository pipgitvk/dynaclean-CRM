"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  Camera,
  CameraOff,
  Upload,
  ScanLine,
  ArrowRight,
  AlertCircle,
} from "lucide-react";

function extractSpareIdFromScan(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return null;

  // Match /spare-qr/<id> from full URLs or relative paths
  const urlMatch = text.match(/\/spare-qr\/(\d+)(?:[/?#]|$)/i);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  // Fallback: plain numeric spare_id
  if (/^\d+$/.test(text)) {
    return text;
  }

  return null;
}

export default function SpareQrScannerModal({ open, onClose }) {
  const router = useRouter();
  const rawId = useId();
  const readerId = `spare-qr-reader-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const scannerRef = useRef(null);
  const fileInputRef = useRef(null);
  const handledRef = useRef(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [manualInput, setManualInput] = useState("");

  const stopScanner = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch {
        // ignore stop errors
      }
      try {
        instance.clear();
      } catch {
        // ignore clear errors
      }
    }
    setCameraActive(false);
  };

  const handleDecoded = async (decodedText) => {
    if (handledRef.current) return;
    const spareId = extractSpareIdFromScan(decodedText);
    if (!spareId) {
      setError(`Invalid Spare QR: "${String(decodedText).slice(0, 80)}"`);
      return;
    }
    handledRef.current = true;
    setError("");
    await stopScanner();
    onClose?.();
    router.push(`/spare-qr/${spareId}`);
  };

  const startCamera = async () => {
    if (starting || scannerRef.current?.isScanning) return;
    setStarting(true);
    setError("");
    handledRef.current = false;

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const el = document.getElementById(readerId);
      if (!el) return;

      const html5QrCode = new Html5Qrcode(readerId);
      scannerRef.current = html5QrCode;

      const config = {
        fps: 10,
        qrbox: { width: 240, height: 240 },
        aspectRatio: 1,
      };

      try {
        await html5QrCode.start(
          { facingMode: "environment" },
          config,
          (text) => void handleDecoded(text),
          () => {}
        );
      } catch {
        // Fallback for desktop webcams without facingMode: environment
        const cameras = await Html5Qrcode.getCameras();
        if (!cameras || cameras.length === 0) {
          throw new Error("No camera found on this device.");
        }
        await html5QrCode.start(
          cameras[0].id,
          config,
          (text) => void handleDecoded(text),
          () => {}
        );
      }

      setCameraActive(true);
    } catch (err) {
      const msg = String(err?.message || err || "");
      if (msg.toLowerCase().includes("permission") || msg.toLowerCase().includes("notallowed")) {
        setError("Camera permission denied. Allow camera access or upload a QR image below.");
      } else if (msg.toLowerCase().includes("secure") || msg.toLowerCase().includes("https")) {
        setError("Camera requires HTTPS or localhost. Use 'Upload QR Image' or enter Spare ID below.");
      } else {
        setError(msg || "Could not start camera. Try uploading a QR image instead.");
      }
      await stopScanner();
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => {
    if (!open) {
      void stopScanner();
      setError("");
      setManualInput("");
      handledRef.current = false;
      return;
    }

    const timer = setTimeout(() => {
      void startCamera();
    }, 120);

    return () => {
      clearTimeout(timer);
      void stopScanner();
    };
  }, [open]);

  if (!open) return null;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError("");
    await stopScanner();

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const tempId = `${readerId}-file`;
      let holder = document.getElementById(tempId);
      if (!holder) {
        holder = document.createElement("div");
        holder.id = tempId;
        holder.style.display = "none";
        document.body.appendChild(holder);
      }
      const scanner = new Html5Qrcode(tempId);
      const decodedText = await scanner.scanFile(file, false);
      try {
        scanner.clear();
      } catch {
        // ignore
      }
      await handleDecoded(decodedText);
    } catch {
      setError("Could not read a QR code from this image. Please try a clearer image.");
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    const spareId = extractSpareIdFromScan(manualInput);
    if (!spareId) {
      setError("Enter a valid Spare ID (e.g. 556) or spare QR URL.");
      return;
    }
    setError("");
    await stopScanner();
    onClose?.();
    router.push(`/spare-qr/${spareId}`);
  };

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black/70 flex items-center justify-center p-4"
      onClick={async () => {
        await stopScanner();
        onClose?.();
      }}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#3D1298] text-white px-4 py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ScanLine className="w-5 h-5 text-[#F7D969] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">Scan Spare QR</h3>
              <p className="text-[11px] text-white/80 truncate">
                Point camera at a spare QR code to view live details
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await stopScanner();
              onClose?.();
            }}
            className="text-white/80 hover:text-white p-1"
            aria-label="Close scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          {/* Camera viewport */}
          <div className="relative rounded-xl overflow-hidden bg-slate-900 border border-slate-200 min-h-[260px] flex items-center justify-center">
            <div id={readerId} className="w-full" />
            {!cameraActive && !starting && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300 gap-2 p-4 text-center">
                <CameraOff className="w-8 h-8 text-slate-400" />
                <p className="text-xs">Camera is off</p>
              </div>
            )}
            {starting && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white gap-2 bg-slate-900/80">
                <Camera className="w-7 h-7 animate-pulse text-[#F7D969]" />
                <p className="text-xs font-medium">Starting camera…</p>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Camera & Upload controls */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => (cameraActive ? void stopScanner() : void startCamera())}
              disabled={starting}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition disabled:opacity-50 ${
                cameraActive
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "bg-[#3D1298] text-white hover:bg-[#320f7e]"
              }`}
            >
              {cameraActive ? (
                <>
                  <CameraOff className="w-4 h-4" />
                  Stop Camera
                </>
              ) : (
                <>
                  <Camera className="w-4 h-4" />
                  Start Camera
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              <Upload className="w-4 h-4" />
              Upload QR Image
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          {/* Manual Spare ID / URL fallback */}
          <form onSubmit={handleManualSubmit} className="pt-2 border-t border-slate-100">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Or enter Spare ID / paste QR URL
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="e.g. 556"
                className="flex-1 min-w-0 border border-slate-300 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#3D1298]/40"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shrink-0"
              >
                Open
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
