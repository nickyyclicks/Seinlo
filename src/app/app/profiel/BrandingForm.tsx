"use client";

import { useActionState, useState } from "react";
import { ImageUp, Trash2 } from "lucide-react";
import { brandColor, MAX_LOGO_BYTES } from "@/lib/audit/brand";
import { saveBranding, type BrandState } from "./actions";

type Props = { color: string | null; logo: string | null; email: string; phone: string; website: string; agencyName: string };

export function BrandingForm({ color, logo, email, phone, website, agencyName }: Props) {
  const [state, action, pending] = useActionState<BrandState, FormData>(saveBranding, {});
  const [hex, setHex] = useState(brandColor(color));
  const [logoData, setLogoData] = useState<string | null>(logo);
  const [logoField, setLogoField] = useState("keep");
  const [logoError, setLogoError] = useState<string | null>(null);

  const pick = (file: File | undefined) => {
    setLogoError(null);
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return setLogoError("Kies een PNG, JPG of WebP.");
    if (file.size > MAX_LOGO_BYTES) return setLogoError("Het logo mag maximaal 300 kB zijn.");
    const reader = new FileReader();
    reader.onload = () => {
      const data = String(reader.result);
      setLogoData(data);
      setLogoField(data);
    };
    reader.readAsDataURL(file);
  };

  return (
    <form action={action} className="sn-card sn-stack sn-stack--s">
      {state.error && <p className="sn-notice sn-notice--error" role="alert">{state.error}</p>}
      {state.saved && !pending && <p className="sn-notice sn-notice--ok" role="status">Je huisstijl is opgeslagen.</p>}

      <div className="sn-field">
        <span className="sn-field__label">Logo</span>
        <div className="sn-brandlogo">
          <div className="sn-brandlogo__preview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logoData ? <img src={logoData} alt={`Logo van ${agencyName}`} /> : <span className="sn-body-s sn-muted">Nog geen logo</span>}
          </div>
          <label className="sn-btn sn-btn--secondary sn-btn--small sn-brandlogo__pick">
            <ImageUp aria-hidden="true" />
            {logoData ? "Ander logo" : "Kies een logo"}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sn-visually-hidden" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          {logoData && (
            <button type="button" className="sn-btn sn-btn--ghost sn-btn--small" onClick={() => { setLogoData(null); setLogoField(""); }}>
              <Trash2 aria-hidden="true" />Verwijder
            </button>
          )}
        </div>
        <input type="hidden" name="logo_data" value={logoField} />
        <span className={`sn-field__hint${logoError ? " sn-field__hint--error" : ""}`} role={logoError ? "alert" : undefined}>
          {logoError ?? "PNG, JPG of WebP, maximaal 300 kB. Een liggend logo op een lichte achtergrond werkt het best."}
        </span>
      </div>

      <div className="sn-field">
        <label className="sn-field__label" htmlFor="brand_color">Huiskleur</label>
        <div className="sn-brandcolor">
          <input type="color" aria-label="Kies de huiskleur" value={hex} onChange={(e) => setHex(e.target.value.toUpperCase())} className="sn-brandcolor__swatch" />
          <input id="brand_color" name="brand_color" className="sn-input" value={hex} maxLength={7} onChange={(e) => setHex(e.target.value)} pattern="#[0-9a-fA-F]{6}" />
        </div>
      </div>

      <div className="sn-field">
        <label className="sn-field__label" htmlFor="website">Website van je bureau</label>
        <input id="website" name="website" className="sn-input" defaultValue={website} maxLength={300} placeholder="jouwbureau.nl" />
      </div>
      <div className="sn-field">
        <label className="sn-field__label" htmlFor="contact_email">E-mailadres voor vragen</label>
        <input id="contact_email" name="contact_email" type="email" className="sn-input" defaultValue={email} maxLength={200} placeholder="hallo@jouwbureau.nl" />
      </div>
      <div className="sn-field">
        <label className="sn-field__label" htmlFor="contact_phone">Telefoonnummer</label>
        <input id="contact_phone" name="contact_phone" type="tel" className="sn-input" defaultValue={phone} maxLength={40} placeholder="050 123 45 67" />
        <span className="sn-field__hint">Deze gegevens staan onderaan elke websitecheck, zodat de ontvanger je kan bereiken.</span>
      </div>
      <div>
        <button className="sn-btn sn-btn--secondary sn-btn--small" disabled={pending}>{pending ? "Opslaan…" : "Huisstijl opslaan"}</button>
      </div>
    </form>
  );
}
