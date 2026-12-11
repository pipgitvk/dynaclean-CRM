"use client";

import { useState } from "react";
import {
  CREDIT_NOTE_LOGO_FALLBACKS,
  CREDIT_NOTE_SIGNATURE_FALLBACKS,
} from "@/lib/creditNoteAssets";

export function CreditNoteLogoImg({ className = "cn-logo-img", width = 110, height = 64 }) {
  const [step, setStep] = useState(0);
  const src = CREDIT_NOTE_LOGO_FALLBACKS[step] || CREDIT_NOTE_LOGO_FALLBACKS[0] || "";

  if (!src) return null;

  return (
    <img
      src={src}
      alt="Dynaclean Logo"
      width={width}
      height={height}
      className={className}
      onError={() => {
        setStep((s) => (s + 1 < CREDIT_NOTE_LOGO_FALLBACKS.length ? s + 1 : s));
      }}
    />
  );
}

export function CreditNoteSignatureImg({
  className = "mb-1 h-16 w-20 object-contain",
  width = 80,
  height = 64,
}) {
  const [step, setStep] = useState(0);
  const src = CREDIT_NOTE_SIGNATURE_FALLBACKS[step] || "";

  if (!src) return null;

  return (
    <img
      src={src}
      alt="Authorized Signature"
      width={width}
      height={height}
      className={className}
      onError={() => {
        setStep((s) => (s + 1 < CREDIT_NOTE_SIGNATURE_FALLBACKS.length ? s + 1 : s));
      }}
    />
  );
}