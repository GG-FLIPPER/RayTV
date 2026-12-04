import { useEffect, useState } from 'react';
import type { VcrIntensity } from '../../types/broadcast';

interface VcrOverlayProps {
  enabled: boolean;
  intensity: VcrIntensity;
  isStaticBurst: boolean;
}

let cachedNoiseDataUrl: string | null = null;

function getNoiseTileDataUrl(): string {
  if (cachedNoiseDataUrl) return cachedNoiseDataUrl;
  if (typeof document === 'undefined') return '';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const img = ctx.createImageData(128, 128);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    cachedNoiseDataUrl = canvas.toDataURL('image/png');
    return cachedNoiseDataUrl;
  } catch {
    return '';
  }
}

export function VcrOverlay({
  enabled,
  intensity,
  isStaticBurst,
}: VcrOverlayProps) {
  const [noiseUrl, setNoiseUrl] = useState('');

  useEffect(() => {
    setNoiseUrl(getNoiseTileDataUrl());
  }, []);

  return (
    <>
      {enabled && (
        <div
          className={`vcr-overlay vcr-${intensity}`}
          aria-hidden="true"
        >
          <div
            className="vcr-grain-layer"
            style={
              noiseUrl ? { backgroundImage: `url(${noiseUrl})` } : undefined
            }
          />
          <div className="vcr-scanlines" />
          <div className="vcr-tracking-bar" />
          <div className="vcr-vignette" />
        </div>
      )}

      {isStaticBurst && (
        <div
          className="channel-static-burst"
          style={noiseUrl ? { backgroundImage: `url(${noiseUrl})` } : undefined}
          aria-hidden="true"
        />
      )}
    </>
  );
}
