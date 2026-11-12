import React from 'react';

interface CryptoIconProps {
  symbol: string;
  className?: string;
  size?: number;
}

export const CryptoIcon: React.FC<CryptoIconProps> = ({ symbol, className = 'w-7 h-7', size = 28 }) => {
  switch (symbol.toUpperCase()) {
    case 'BTC':
      return (
        <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="none">
          <circle cx="16" cy="16" r="16" fill="#F7931A" />
          <path
            d="M22.5 13.8c.3-2-1.2-3.1-3.3-3.8l.7-2.7-1.7-.4-.6 2.6c-.4-.1-.9-.2-1.4-.3l.7-2.6-1.7-.4-.7 2.7c-.4-.1-.7-.2-1.1-.3l-2.3-.6-.5 1.8s1.2.3 1.2.3c.7.2.8.7.6 1.1l-1.5 6.1c.1 0 .2.1.3.1l-.3-.1-2.1 8.6c-.1.2-.3.6-.8.4 0 0-1.2-.3-1.2-.3l-.9 2 2.2.5c.4.1.8.2 1.2.3l-.7 2.8 1.7.4.7-2.7c.5.1.9.2 1.4.3l-.7 2.7 1.7.4.7-2.8c2.8.5 5 .3 5.9-2.2.7-2-.1-3.2-1.5-3.9 1.1-.3 1.9-1 2.1-2.6zm-3.8 5.6c-.5 2.1-4 1-5.1.7l.9-3.7c1.1.3 4.7.8 4.2 3zm.5-5.7c-.5 1.9-3.4.9-4.3.7l.8-3.4c1 .2 4 .7 3.5 2.7z"
            fill="white"
          />
        </svg>
      );

    case 'USDT':
      return (
        <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="none">
          <circle cx="16" cy="16" r="16" fill="#26A17B" />
          <path
            d="M17.9 16.5c-.1 0-.7.1-1.9.1-1 0-1.7-.1-1.9-.1-3.6-.2-6.3-.9-6.3-1.8 0-.9 2.7-1.6 6.3-1.8v2.8c.2 0 .9.1 1.9.1 1.2 0 1.8-.1 1.9-.1v-2.8c3.6.2 6.3.9 6.3 1.8 0 .9-2.7 1.6-6.3 1.8zm0-4.3v-2.3h5.1V7.5H9v2.4h5.1v2.3C10 12.4 6.8 13.4 6.8 14.7c0 1.3 3.3 2.3 7.3 2.5v7.3h3.8v-7.3c4.1-.2 7.3-1.2 7.3-2.5 0-1.3-3.2-2.3-7.3-2.5z"
            fill="white"
          />
        </svg>
      );

    case 'USDC':
      return (
        <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="none">
          <circle cx="16" cy="16" r="16" fill="#2775CA" />
          <path
            d="M16 6a10 10 0 100 20 10 10 0 000-20zm0 18a8 8 0 110-16 8 8 0 010 16z"
            fill="white"
            fillOpacity="0.3"
          />
          <path
            d="M16.8 11.5c-1.8 0-2.8.8-2.8 2.2 0 2.2 3.2 2 3.2 3.6 0 .7-.6 1.1-1.3 1.1-.9 0-1.6-.4-1.8-1.2l-1.5.6c.5 1.4 1.7 2.1 3 2.1v1.2h1.4v-1.2c1.7-.1 2.8-.9 2.8-2.3 0-2.3-3.2-2.1-3.2-3.6 0-.6.5-1 1.2-1 .7 0 1.3.3 1.6.9l1.4-.7c-.4-1.1-1.5-1.7-2.8-1.7v-1.1h-1.4v1.2z"
            fill="white"
          />
        </svg>
      );

    case 'ETH':
      return (
        <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="none">
          <circle cx="16" cy="16" r="16" fill="#627EEA" />
          <path d="M16 4l-.2.7v15.7l.2.2 7.3-4.3L16 4z" fill="#C0CBF6" />
          <path d="M16 4L8.7 16.3l7.3 4.3V4z" fill="white" />
          <path d="M16 21.6l-.1.1v6.1l.1.2 7.3-10.2L16 21.6z" fill="#C0CBF6" />
          <path d="M16 28V21.6L8.7 17.8 16 28z" fill="white" />
          <path d="M16 20.6l7.3-4.3-7.3-3.3v7.6z" fill="#8197EE" />
          <path d="M8.7 16.3l7.3 4.3v-7.6l-7.3 3.3z" fill="#C0CBF6" />
        </svg>
      );

    case 'SOL':
      return (
        <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="none">
          <circle cx="16" cy="16" r="16" fill="#18181B" stroke="#27272A" />
          <path
            d="M9 20.7a.8.8 0 01.5-.3h12.8a.4.4 0 01.3.7l-2.4 2.4a.8.8 0 01-.5.3H6.9a.4.4 0 01-.3-.7l2.4-2.4zm0-9.4a.8.8 0 01.5-.3h12.8a.4.4 0 01.3.7l-2.4 2.4a.8.8 0 01-.5.3H6.9a.4.4 0 01-.3-.7l2.4-2.4zm14 4.7a.8.8 0 01-.5.3H9.7a.4.4 0 01-.3-.7l2.4-2.4a.8.8 0 01.5-.3h12.8a.4.4 0 01.3.7l-2.4 2.4z"
            fill="url(#sol_icon_grad)"
          />
          <defs>
            <linearGradient id="sol_icon_grad" x1="6.5" y1="23.8" x2="22.6" y2="11" gradientUnits="userSpaceOnUse">
              <stop stopColor="#00FFA3" />
              <stop offset="1" stopColor="#DC1FFF" />
            </linearGradient>
          </defs>
        </svg>
      );

    case 'TRX':
      return (
        <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="none">
          <circle cx="16" cy="16" r="16" fill="#FF0013" />
          <path d="M8 8.5l14.2 4.1L8.5 24 8 8.5zm1.8 1.9l.4 10.9 9.9-8.4-10.3-2.5zm11.7 2.6l-8.6 7.3 10.4-1.9-1.8-5.4z" fill="white" />
        </svg>
      );

    case 'DOGE':
      return (
        <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="none">
          <circle cx="16" cy="16" r="16" fill="#C2A633" />
          <path
            d="M12.5 8h4.8c4.2 0 7.2 2.8 7.2 8s-3 8-7.2 8h-4.8V8zm3.2 3.2v3.3h3.5v2h-3.5v4.3h1.6c2.4 0 4.1-1.6 4.1-4.8 0-3.3-1.7-4.8-4.1-4.8h-1.6z"
            fill="white"
          />
        </svg>
      );

    default:
      return (
        <div className={`${className} rounded-full bg-[#27272A] flex items-center justify-center text-white font-bold text-xs`}>
          {symbol.slice(0, 3)}
        </div>
      );
  }
};

export const NetworkBadge: React.FC<{ network: string; compact?: boolean }> = ({ network, compact = true }) => {
  let badgeStyle = 'bg-[#222226] text-[#A1A1AA] border-[#2E2E34]';
  let label = network;

  if (compact) {
    if (network.includes('TRC20')) label = 'TRC20';
    else if (network.includes('Base')) label = 'Base';
    else if (network.includes('ERC20')) label = 'ERC20';
    else if (network.includes('Bitcoin')) label = 'Native';
    else if (network.includes('Solana')) label = 'SPL';
    else if (network.includes('Tron')) label = 'TRX';
    else if (network.includes('Dogecoin')) label = 'DOGE';
  }

  if (network.includes('Tron') || network.includes('TRC20')) {
    badgeStyle = 'bg-[#2B1414] text-[#F87171] border-[#4A1D1D]';
  } else if (network.includes('Base')) {
    badgeStyle = 'bg-[#0E1F3D] text-[#60A5FA] border-[#1E3A8A]';
  } else if (network.includes('Ethereum') || network.includes('ERC20')) {
    badgeStyle = 'bg-[#181E30] text-[#93C5FD] border-[#1E293B]';
  } else if (network.includes('Bitcoin')) {
    badgeStyle = 'bg-[#2B2012] text-[#FDBA74] border-[#432A15]';
  } else if (network.includes('Solana')) {
    badgeStyle = 'bg-[#142624] text-[#5EEAD4] border-[#134E4A]';
  } else if (network.includes('Dogecoin')) {
    badgeStyle = 'bg-[#282410] text-[#FDE047] border-[#423C13]';
  }

  return (
    <span className={`text-[9px] sm:text-[10px] font-semibold px-1.5 sm:px-2 py-0.5 rounded-md border tracking-wide uppercase ${badgeStyle}`}>
      {label}
    </span>
  );
};
