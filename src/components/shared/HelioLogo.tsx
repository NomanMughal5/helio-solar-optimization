import React from 'react'

interface HelioLogoProps {
  showSubtitle?: boolean
  theme?: 'light' | 'dark'
  size?: 'sm' | 'md'
}

export const HelioLogo: React.FC<HelioLogoProps> = ({
  showSubtitle = false,
  theme = 'dark',
  size = 'md',
}) => {
  const textColor = theme === 'light' ? 'text-[#171B1B]' : 'text-[#F5F1E8]'
  const subColor = theme === 'light' ? 'text-[#171B1B]/70' : 'text-[#E8DFCF]/65'
  const horizonStroke = theme === 'light' ? '#171B1B' : '#8CD8F5'

  return (
    <div className="flex items-center gap-3 select-none">
      <div className={size === 'sm' ? 'w-8 h-8' : 'w-9 h-9'}>
        <svg viewBox="0 0 36 36" fill="none" className="w-full h-full">
          <circle
            cx="18"
            cy="18"
            r="17"
            stroke={theme === 'light' ? 'rgba(23,27,27,0.16)' : 'rgba(245,241,232,0.16)'}
            strokeWidth="1"
          />
          <path
            d="M7 22.5H29"
            stroke={horizonStroke}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M11.5 22.5A6.5 6.5 0 0 1 24.5 22.5"
            stroke="#F2BE68"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M18 9.5V12.5M10.5 13.5L12.6 15.6M25.5 13.5L23.4 15.6"
            stroke="#F2BE68"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="flex flex-col leading-none">
        <span
          className={`font-bold tracking-[0.22em] ${textColor} ${
            size === 'sm' ? 'text-sm' : 'text-base'
          }`}
        >
          HELIO
        </span>
        {showSubtitle && (
          <span className={`text-[11px] font-medium tracking-wide mt-1 ${subColor}`}>
            A Calculus-Based Solar Optimization Project.
          </span>
        )}
      </div>
    </div>
  )
}
