'use client';

import { useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useI18n } from '@/lib/i18n/client';
import { fill, rich } from '@/lib/i18n/text';
import { googleMapsPinUrl, googleMapsSearchUrl, parseMapsLinkLocally } from '@/lib/maps';
import type { LatLng } from '@/lib/types';
import { IconCheck, IconExternal, IconLocate, IconPin } from './Icons';

export interface LocationValue {
  address: string;
  mapUrl: string;
  coords: LatLng | null;
  /** true when the link had no coordinates and the pin was found from the place name */
  approximate?: boolean;
  /** place name filled in from the homepage; its pin goes once the address no longer names that place */
  preset?: string;
}

export const emptyLocation: LocationValue = { address: '', mapUrl: '', coords: null };

export function presetLocation(p: { name: string; coords: LatLng } | null, approximate: boolean): LocationValue {
  return p ? { address: p.name, mapUrl: googleMapsPinUrl(p.coords), coords: p.coords, approximate, preset: p.name } : emptyLocation;
}

/**
 * Address input + optional Google Maps pin:
 *  1) "เปิด Google Maps" opens a search for the typed address in a new tab
 *  2) the customer drops a pin, taps Share → Copy link, and pastes it back here
 *  3) the link is resolved to coordinates for distance-based pricing
 */
export default function LocationField({
  label,
  placeholder,
  value,
  onChange,
  kind,
  error,
}: {
  label: string;
  placeholder: string;
  value: LocationValue;
  onChange: (v: LocationValue) => void;
  kind: 'pickup' | 'dropoff';
  error?: string;
}) {
  const { t: { location: t } } = useI18n();
  const [open, setOpen] = useState(Boolean(value.mapUrl) && !value.preset);
  const [status, setStatus] = useState<'idle' | 'resolving' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  // Reading a short link takes a moment: keep what the customer typed meanwhile.
  const latest = useRef(value);
  latest.current = value;

  const resolve = async (url: string) => {
    const link = url.trim();
    if (value.preset && link === value.mapUrl) return;
    if (!link) {
      onChange({ ...value, mapUrl: '', coords: null, preset: undefined });
      setStatus('idle');
      return;
    }
    const local = parseMapsLinkLocally(link);
    if (local) {
      onChange({ ...value, mapUrl: link, coords: local, approximate: false, preset: undefined });
      setStatus('idle');
      return;
    }
    setStatus('resolving');
    try {
      // Send the whole pasted text: the server extracts the link and can use the
      // place name in it when the link itself carries no coordinates.
      const r = await api.resolveMap(link);
      onChange({
        address: latest.current.address || r.name || '',
        mapUrl: r.url || link,
        coords: { lat: r.lat, lng: r.lng },
        approximate: r.approximate,
      });
      setStatus('idle');
    } catch (e) {
      onChange({ ...latest.current, mapUrl: link, coords: null, approximate: false, preset: undefined });
      setStatus('error');
      setMsg((e instanceof ApiError && e.message) || t.unreachable);
    }
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) return;
    setStatus('resolving');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) };
        onChange({ address: latest.current.address || t.here, mapUrl: googleMapsPinUrl(coords), coords });
        setOpen(true);
        setStatus('idle');
      },
      () => {
        setStatus('error');
        setMsg(t.denied);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const setAddress = (address: string) => {
    if (value.preset && !address.includes(value.preset)) onChange({ ...emptyLocation, address });
    else onChange({ ...value, address });
  };

  return (
    <div className="loc">
      <label className="lbl" htmlFor={`${kind}-addr`}>{label}</label>
      <div className={`fld ${error ? 'has-err' : ''}`}>
        {kind === 'pickup' ? <IconPin size={20} className="fld-ico rd" /> : <IconPin size={20} className="fld-ico" />}
        <input
          id={`${kind}-addr`}
          value={value.address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder={placeholder}
          autoComplete="street-address"
        />
        {value.coords && <span className="pin-ok" title={t.pinned}><IconCheck size={16} /></span>}
      </div>
      {error && <p className="err">{error}</p>}
      {kind === 'dropoff' && value.preset && value.address.trim() === value.preset && (
        <p className="mut xs">{t.addHotel}</p>
      )}

      <div className="loc-actions">
        <button type="button" className="linkbtn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <IconPin size={14} /> {value.coords ? t.editPin : t.addPin}
        </button>
        {kind === 'pickup' && (
          <button type="button" className="linkbtn" onClick={useMyLocation}>
            <IconLocate size={14} /> {t.useHere}
          </button>
        )}
      </div>

      {open && (
        <div className="loc-panel">
          <ol className="loc-howto mut xs">
            <li>{rich(t.how1)}</li>
            <li>{rich(t.how2)}</li>
            <li>{rich(t.how3)}</li>
          </ol>
          <a className="btn g btn-sm" href={googleMapsSearchUrl(value.address)} target="_blank" rel="noopener noreferrer">
            <IconExternal size={16} /> {t.openMaps}
          </a>
          <div className="fld fld-sm">
            <input
              key={value.preset ?? ''}
              aria-label={fill(t.link, { name: label })}
              placeholder={t.paste}
              defaultValue={value.mapUrl}
              inputMode="url"
              onBlur={(e) => resolve(e.target.value)}
              onPaste={(e) => {
                const text = e.clipboardData.getData('text');
                setTimeout(() => resolve(text), 0);
              }}
            />
          </div>
          {status === 'resolving' && <p className="mut xs">{t.reading}</p>}
          {status === 'error' && <p className="err">{msg}</p>}
          {value.coords && (
            <a className="pin-preview" href={googleMapsPinUrl(value.coords)} target="_blank" rel="noopener noreferrer">
              <span className="pin-dot" />
              <span>
                {value.approximate ? t.approximate : t.pinned} · {value.coords.lat.toFixed(5)}, {value.coords.lng.toFixed(5)}
              </span>
              <IconExternal size={14} />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
