import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { Copy, Check } from 'lucide-react';
import { CryptoIcon } from './CryptoIcons.tsx';

interface QRCodeDisplayProps {
  value: string;
  size?: number;
  label?: string;
  network?: string;
  currencySymbol?: string;
}

export const QRCodeDisplay: React.FC<QRCodeDisplayProps> = ({
  value,
  size = 190,
  label,
  network,
  currencySymbol,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!value) return;
    let cancelled = false;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      color: {
        dark: '#0A0A0B',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'H',
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch((err) => console.error('QR code generation failed:', err));
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col items-center">
      {/* High-Contrast Crisp White QR Canvas for 100% Optical Scanning */}
      <div className="relative p-3.5 bg-white rounded-2xl sm:rounded-3xl shadow-2xl flex items-center justify-center">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={label || 'Deposit QR Code'}
            width={size}
            height={size}
            className="rounded-xl block"
          />
        ) : (
          <div
            style={{ width: size, height: size }}
            className="flex items-center justify-center text-[#71717A] text-xs font-mono"
          >
            Generating QR...
          </div>
        )}

        {/* Center Coin Badge Overlay */}
        {currencySymbol && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="p-1.5 bg-white rounded-full shadow-md border border-[#E5E7EB]">
              <CryptoIcon symbol={currencySymbol} size={28} className="w-7 h-7" />
            </div>
          </div>
        )}
      </div>

      {label && (
        <p className="text-[11px] text-[#A1A1AA] mt-3 text-center max-w-xs font-medium">
          {label}
        </p>
      )}
    </div>
  );
};
