/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';
import React, { useId, useState } from 'react';
import {
  Building2, Mail, Phone, MapPin, ShieldCheck, Hash, Globe, Loader2, Save, Lock, UserCheck, AlignLeft, Trash2,
} from 'lucide-react';
import {
  orgService, PHONE_HINTS, PHONE_PLACEHOLDER, cleanPhoneInput, formatPhone, phoneTypingError, validatePhone,
} from '@pwa-easy-rental/shared-services';
import { LogoUpload } from '../components/LogoUpload';

type Props = {
  orgData: any;
  /** Recharge l'organisation après enregistrement (fetchProfile de la console). */
  onSaved: () => void | Promise<unknown>;
  t: any;
};

/** Mêmes règles que le serveur (OrganizationRequestValidator) : message immédiat, le serveur reste juge. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NIU_RE = /^[A-Z]\d{12}[A-Z]$/;
const RCCM_RE = /^[A-Za-z0-9/ .-]+$/;

const compactUpper = (v: unknown) => String(v ?? '').replace(/\s/g, '').toUpperCase();

type FormState = {
  name: string;
  logoUrl: string;
  description: string;
  website: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  region: string;
  isDriverBookingRequired: boolean;
  registrationNumber: string;
  taxNumber: string;
};

function initialForm(org: any): FormState {
  return {
    name: org?.name ?? '',
    logoUrl: org?.logoUrl ?? '',
    description: org?.description ?? '',
    website: org?.website ?? '',
    email: org?.email ?? '',
    phone: formatPhone(org?.phone),
    address: org?.address ?? '',
    city: org?.city ?? '',
    region: org?.region ?? '',
    isDriverBookingRequired: Boolean(org?.isDriverBookingRequired),
    registrationNumber: org?.registrationNumber ?? '',
    taxNumber: org?.taxNumber ?? '',
  };
}

/**
 * « Paramètres de l'organisation » : modification, après l'inscription, du contact (email, téléphone),
 * du logo, de l'adresse, du réglage « chauffeur obligatoire » et des identifiants légaux (RCCM, NIU).
 * Remplace l'ancien assistant (OnboardingStepper) pour l'édition. Envoi : PUT /api/org/{id} (snake_case
 * via toApiOrgPayload). Une organisation liée à Yowyob garde son nom sur Yowyob : affiché en lecture seule.
 */
export const OrganizationSettingsView = ({ orgData, onSaved, t }: Props) => {
  // Initialisé une fois : un rechargement de l'organisation pendant la saisie ne l'efface pas.
  const [initial] = useState(() => initialForm(orgData));
  const [form, setForm] = useState<FormState>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const managedByYowyob = Boolean(orgData?.kernelOrganizationId);

  if (!orgData?.id) return null;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setMessage(null);
  };

  const validate = (): Partial<Record<keyof FormState, string>> => {
    const next: Partial<Record<keyof FormState, string>> = {};
    if (!managedByYowyob && !form.name.trim()) next.name = "Saisissez le nom de l'organisation.";
    if (!form.email.trim()) next.email = "Saisissez l'email de contact.";
    else if (!EMAIL_RE.test(form.email.trim())) next.email = 'Email invalide (ex. contact@entreprise.cm).';
    // Une ancienne valeur non modifiée ne bloque pas l'enregistrement (même règle que le serveur).
    const phoneChanged = form.phone !== initial.phone;
    const phoneError = phoneChanged || !form.phone.trim() ? validatePhone(form.phone, 'CM') : null;
    if (phoneError) next.phone = phoneError;
    if (!form.city.trim()) next.city = 'Saisissez la ville du siège.';
    if (form.website.trim() && /\s/.test(form.website.trim())) {
      next.website = 'Adresse sans espace attendue (ex. www.entreprise.cm).';
    }
    const rccm = form.registrationNumber.trim();
    if (rccm && compactUpper(rccm) !== compactUpper(initial.registrationNumber) && !RCCM_RE.test(rccm)) {
      next.registrationNumber = 'Lettres, chiffres, « / », « - », points et espaces seulement (ex. RC/DLA/2020/B/1234).';
    }
    const niu = compactUpper(form.taxNumber);
    if (niu && niu !== compactUpper(initial.taxNumber) && !NIU_RE.test(niu)) {
      next.taxNumber = 'NIU : 14 caractères, une lettre, 12 chiffres puis une lettre (ex. M012345678901A).';
    }
    return next;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      setMessage({ kind: 'error', text: 'Corrigez les champs signalés.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      // Champs facultatifs vidés : envoyés vides, le serveur les efface. Nom : seulement hors Yowyob.
      const payload: Record<string, unknown> = {
        logoUrl: form.logoUrl.trim(),
        description: form.description.trim(),
        website: form.website.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        region: form.region.trim(),
        isDriverBookingRequired: form.isDriverBookingRequired,
        registrationNumber: form.registrationNumber.trim(),
        taxNumber: form.taxNumber.trim(),
      };
      if (!managedByYowyob) payload.name = form.name.trim();
      const res = await orgService.updateOrg(orgData.id, payload);
      if (res.ok) {
        setMessage({ kind: 'success', text: 'Paramètres de l’organisation enregistrés.' });
        await onSaved();
        return;
      }
      const apiMessage = (res.data as { message?: string } | null)?.message;
      setMessage({ kind: 'error', text: apiMessage || 'Enregistrement impossible. Vérifiez les informations saisies.' });
    } catch {
      setMessage({ kind: 'error', text: 'Erreur réseau ou serveur indisponible.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-5xl mx-auto space-y-6 animate-in fade-in duration-500 pb-20 text-left">
      <header className="space-y-1">
        <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">Paramètres de l’organisation</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Coordonnées, logo, règles de location et informations légales. Les champs sans mention sont obligatoires.
        </p>
      </header>

      <Card icon={<Building2 size={18} />} title="Identité">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-2">
            <LogoUpload
              value={form.logoUrl}
              onUploadSuccess={(url) => set('logoUrl', url)}
              t={t}
              label="Logo (facultatif)"
              required={false}
            />
            {form.logoUrl && (
              <button
                type="button"
                onClick={() => set('logoUrl', '')}
                className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-red-600 focus:outline-none focus-visible:ring-4 focus-visible:ring-red-200 rounded-lg px-1"
              >
                <Trash2 size={14} aria-hidden="true" /> Retirer le logo
              </button>
            )}
          </div>
          <div className="md:col-span-2 space-y-5">
            {managedByYowyob ? (
              <ReadOnlyField label="Nom de l’organisation" value={orgData.name} note="Géré sur Yowyob : modifiez-le depuis votre espace Yowyob." />
            ) : (
              <Field label="Nom de l’organisation" value={form.name} onChange={(v) => set('name', v)} error={errors.name} required maxLength={255} icon={<Building2 size={14} />} autoComplete="organization" />
            )}
            <Field label="Site web (facultatif)" value={form.website} onChange={(v) => set('website', v)} error={errors.website} maxLength={255} icon={<Globe size={14} />} placeholder="www.entreprise.cm" inputMode="url" autoComplete="url" />
            <TextArea label="Description (facultatif)" value={form.description} onChange={(v) => set('description', v)} icon={<AlignLeft size={14} />} />
          </div>
        </div>
      </Card>

      <Card icon={<Mail size={18} />} title="Contact">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field
            label="Email de contact"
            type="email"
            value={form.email}
            onChange={(v) => set('email', v)}
            error={errors.email}
            required
            maxLength={255}
            icon={<Mail size={14} />}
            autoComplete="email"
            hint="Affiché aux clients quand une agence n’a pas d’email propre."
          />
          <Field
            label="Téléphone"
            type="tel"
            value={form.phone}
            onChange={(v) => {
              const phone = cleanPhoneInput(v);
              set('phone', phone);
              const typingError = phoneTypingError(phone, 'CM');
              if (typingError) setErrors((prev) => ({ ...prev, phone: typingError }));
            }}
            error={errors.phone}
            required
            icon={<Phone size={14} />}
            inputMode="tel"
            autoComplete="tel"
            placeholder={PHONE_PLACEHOLDER}
            hint={`${PHONE_HINTS.CM} Prérempli dans chaque nouvelle agence.`}
          />
        </div>
      </Card>

      <Card icon={<MapPin size={18} />} title="Adresse du siège">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="md:col-span-2">
            <Field label="Adresse (facultatif)" value={form.address} onChange={(v) => set('address', v)} maxLength={255} icon={<MapPin size={14} />} autoComplete="street-address" />
          </div>
          <Field label="Ville" value={form.city} onChange={(v) => set('city', v)} error={errors.city} required maxLength={100} autoComplete="address-level2" />
          <Field label="Région (facultatif)" value={form.region} onChange={(v) => set('region', v)} maxLength={100} autoComplete="address-level1" />
        </div>
      </Card>

      <Card icon={<UserCheck size={18} />} title="Règles de location">
        <label className="flex items-start gap-4 cursor-pointer p-4 rounded-2xl border-2 border-slate-100 dark:border-slate-800 hover:border-[#0528d6] transition-colors">
          <input
            type="checkbox"
            checked={form.isDriverBookingRequired}
            onChange={(e) => set('isDriverBookingRequired', e.target.checked)}
            aria-describedby="driver-rule-help"
            className="mt-0.5 size-5 rounded border-slate-300 text-[#0528d6] focus:ring-[#0528d6]"
          />
          <span className="space-y-1">
            <span className="block text-sm font-bold text-slate-900 dark:text-white">Chauffeur obligatoire</span>
            <span id="driver-rule-help" className="block text-xs text-slate-600 dark:text-slate-300">
              Activé, chaque location (réservation en ligne ou au comptoir) doit inclure un chauffeur de vos agences.
              Désactivé, le client choisit avec ou sans chauffeur.
            </span>
          </span>
        </label>
      </Card>

      <Card icon={<ShieldCheck size={18} />} title="Informations légales">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field
            label="RCCM ou n° de déclaration (facultatif)"
            value={form.registrationNumber}
            onChange={(v) => set('registrationNumber', v)}
            error={errors.registrationNumber}
            maxLength={100}
            icon={<Hash size={14} />}
            placeholder="RC/DLA/2020/B/1234"
          />
          <Field
            label="NIU (facultatif)"
            value={form.taxNumber}
            onChange={(v) => set('taxNumber', v)}
            error={errors.taxNumber}
            maxLength={20}
            icon={<ShieldCheck size={14} />}
            placeholder="M012345678901A"
            hint="Numéro d’identifiant unique de la DGI, 14 caractères."
          />
        </div>
      </Card>

      <div className="sticky bottom-0 z-10 -mx-2 px-2 py-4 bg-[#f4f7fe]/90 dark:bg-[#0f1323]/90 backdrop-blur flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1 min-h-[1.5rem]" aria-live="polite">
          {message && (
            <p
              role={message.kind === 'error' ? 'alert' : 'status'}
              className={`text-sm font-bold ${message.kind === 'error' ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}
            >
              {message.text}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={saving}
          aria-busy={saving || undefined}
          className="inline-flex items-center justify-center gap-2 px-8 py-3.5 bg-[#0528d6] text-white rounded-2xl font-black text-sm shadow-xl shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 transition-all"
        >
          {saving ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
          Enregistrer
        </button>
      </div>
    </form>
  );
};

const Card = ({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) => (
  <section className="bg-white dark:bg-[#1a1d2d] rounded-[2rem] p-6 md:p-8 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
    <h3 className="flex items-center gap-3 text-base font-black text-slate-900 dark:text-white">
      <span className="text-[#0528d6] dark:text-blue-400" aria-hidden="true">{icon}</span>
      {title}
    </h3>
    {children}
  </section>
);

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  icon?: React.ReactNode;
  placeholder?: string;
  maxLength?: number;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  autoComplete?: string;
};

const Field = ({
  label, value, onChange, type = 'text', required, error, hint, icon, placeholder, maxLength, inputMode, autoComplete,
}: FieldProps) => {
  const id = useId();
  const describedBy = error || hint ? `${id}-help` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-bold text-slate-600 dark:text-slate-300">
        {label}
        {required && <span className="sr-only"> (obligatoire)</span>}
      </label>
      <div className="relative">
        {icon && <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true">{icon}</span>}
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          placeholder={placeholder}
          maxLength={maxLength}
          inputMode={inputMode}
          autoComplete={autoComplete}
          className={`w-full ${icon ? 'pl-11' : 'pl-4'} pr-4 py-3 bg-slate-50 dark:bg-slate-900 border-2 rounded-xl text-sm font-medium text-slate-900 dark:text-white outline-none transition-colors ${
            error ? 'border-red-300 focus:border-red-500' : 'border-slate-100 dark:border-slate-800 focus:border-[#0528d6]'
          }`}
        />
      </div>
      {error ? (
        <p id={`${id}-help`} className="text-xs font-bold text-red-600 dark:text-red-400">{error}</p>
      ) : hint ? (
        <p id={`${id}-help`} className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>
      ) : null}
    </div>
  );
};

const TextArea = ({ label, value, onChange, icon }: { label: string; value: string; onChange: (v: string) => void; icon?: React.ReactNode }) => {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
        {icon && <span className="text-slate-400" aria-hidden="true">{icon}</span>}
        {label}
      </label>
      <textarea
        id={id}
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full p-3 bg-slate-50 dark:bg-slate-900 border-2 border-slate-100 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white outline-none focus:border-[#0528d6] transition-colors"
      />
    </div>
  );
};

const ReadOnlyField = ({ label, value, note }: { label: string; value: string; note: string }) => (
  <div className="space-y-1.5">
    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">{label}</p>
    <p className="flex items-center gap-2 px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-bold text-slate-800 dark:text-slate-100">
      <Lock size={14} className="text-slate-400 shrink-0" aria-hidden="true" />
      {value || '—'}
    </p>
    <p className="text-xs text-slate-500 dark:text-slate-400">{note}</p>
  </div>
);
