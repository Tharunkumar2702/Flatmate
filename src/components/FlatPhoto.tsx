import type { ReactNode } from 'react'
import { sanitizeFlatPhoto } from '../utils/validate'

const SCENES: Record<string, { label: string; className: string; art: ReactNode }> = {
  'scene:living': {
    label: 'Living room',
    className: 'scene-living',
    art: (
      <>
        <rect x="30" y="20" width="58" height="66" rx="5" fill="#f7faf8" fillOpacity=".72" />
        <path d="M59 20v66M30 53h58" stroke="#8fbfa8" strokeWidth="3" />
        <rect x="144" y="28" width="46" height="34" rx="3" fill="#fff8ef" />
        <circle cx="158" cy="40" r="5" fill="#e8926a" />
        <path d="M148 58l13-11 8 6 7-5 10 10z" fill="#6fa890" />
        <path d="M208 64v76" stroke="#244a40" strokeWidth="3" strokeLinecap="round" />
        <path d="M196 64h24l-5-18h-14z" fill="#f6d7a7" />
        <ellipse cx="208" cy="142" rx="11" ry="3" fill="#244a40" />
        <ellipse cx="118" cy="147" rx="80" ry="7" fill="#1c2b26" fillOpacity=".16" />
        <rect x="62" y="86" width="112" height="32" rx="10" fill="#c96248" />
        <rect x="56" y="108" width="124" height="28" rx="9" fill="#e07a5f" />
        <rect x="46" y="98" width="22" height="40" rx="9" fill="#c96248" />
        <rect x="168" y="98" width="22" height="40" rx="9" fill="#c96248" />
        <rect x="76" y="93" width="34" height="20" rx="7" fill="#f3d4c4" />
        <rect x="124" y="93" width="34" height="20" rx="7" fill="#fbe7da" />
        <path d="M60 138v6M176 138v6" stroke="#244a40" strokeWidth="4" strokeLinecap="round" />
        <path d="M12 126h22l-3 20h-16z" fill="#e8926a" />
        <path
          d="M23 126c-10-8-12-20-6-30 4 8 6 18 6 30zM23 126c8-10 16-14 22-12-4 8-12 12-22 12zM23 126c-4-12 0-26 10-32 0 10-4 22-10 32z"
          fill="#2f5f52"
        />
      </>
    ),
  },
  'scene:kitchen': {
    label: 'Kitchen',
    className: 'scene-kitchen',
    art: (
      <>
        <rect x="24" y="24" width="54" height="48" rx="4" fill="#ffffff" fillOpacity=".72" />
        <path d="M51 24v48" stroke="#c5ddd0" strokeWidth="3" />
        <path d="M120 0v30" stroke="#244a40" strokeWidth="2" />
        <path d="M105 41a15 12 0 0 1 30 0z" fill="#e07a5f" />
        <circle cx="120" cy="43" r="3" fill="#f6d7a7" />
        <path d="M150 46h68M150 78h68" stroke="#2f5f52" strokeWidth="3" strokeLinecap="round" />
        <rect x="156" y="30" width="10" height="16" rx="2" fill="#e8926a" />
        <rect x="170" y="34" width="10" height="12" rx="2" fill="#f7faf8" />
        <circle cx="198" cy="37" r="8" fill="#f3efe4" stroke="#6fa890" strokeWidth="2" />
        <rect x="158" y="63" width="16" height="15" rx="3" fill="#6fa890" />
        <rect x="181" y="58" width="8" height="20" rx="2" fill="#c96248" />
        <rect x="196" y="65" width="15" height="13" rx="3" fill="#f7faf8" />
        <path d="M34 96h16l-2 12H36z" fill="#c96248" />
        <path d="M42 96c-6-6-6-14-2-20 3 6 4 13 2 20zM42 96c5-7 11-9 15-8-3 6-9 8-15 8z" fill="#2f5f52" />
        <rect x="80" y="100" width="36" height="8" rx="2" fill="#f3d4c4" />
        <circle cx="91" cy="96" r="5" fill="#e8926a" />
        <circle cx="104" cy="96.5" r="4.5" fill="#6fa890" />
        <path d="M150 92h22l-2 16h-18z" fill="#e07a5f" />
        <path d="M172 95c6 0 6 9 0 9" stroke="#c96248" strokeWidth="2.5" fill="none" />
        <rect x="156" y="88" width="10" height="4" rx="2" fill="#c96248" />
        <rect x="14" y="108" width="212" height="9" rx="3" fill="#2f5f52" />
        <rect x="20" y="117" width="200" height="31" rx="3" fill="#6fa890" />
        <path d="M70 117v31M120 117v31M170 117v31" stroke="#3d7a68" strokeWidth="2" />
        <path
          d="M60 128v8M80 128v8M110 128v8M130 128v8M160 128v8M180 128v8"
          stroke="#f7faf8"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <ellipse cx="120" cy="152" rx="104" ry="4" fill="#1c2b26" fillOpacity=".12" />
      </>
    ),
  },
  'scene:bedroom': {
    label: 'Bedroom',
    className: 'scene-bedroom',
    art: (
      <>
        <rect x="24" y="22" width="50" height="62" rx="4" fill="#e9eefb" fillOpacity=".75" />
        <circle cx="56" cy="40" r="7" fill="#f8ddd2" />
        <path
          d="M20 20c4 22 2 46-2 70h12c2-24 2-48-2-70zM78 20c-4 22-2 46 2 70H68c-2-24-2-48 2-70z"
          fill="#f3d4c4"
        />
        <path d="M16 19h66" stroke="#2c3d66" strokeWidth="3" strokeLinecap="round" />
        <rect x="112" y="34" width="22" height="26" rx="2" fill="#f7faf8" fillOpacity=".85" />
        <rect x="140" y="40" width="28" height="20" rx="2" fill="#f6d7a7" />
        <rect x="88" y="70" width="112" height="48" rx="14" fill="#3d7a68" />
        <rect x="98" y="89" width="40" height="17" rx="7" fill="#ffffff" />
        <rect x="148" y="89" width="40" height="17" rx="7" fill="#f7faf8" />
        <rect x="82" y="104" width="124" height="18" rx="6" fill="#f3efe4" />
        <path d="M82 112h124v18a6 6 0 0 1-6 6H88a6 6 0 0 1-6-6z" fill="#e07a5f" />
        <path d="M82 119h124" stroke="#c96248" strokeWidth="2" />
        <rect x="210" y="112" width="24" height="26" rx="3" fill="#f3efe4" />
        <path d="M222 112v-10" stroke="#244a40" strokeWidth="2" />
        <path d="M213 102h18l-4-12h-10z" fill="#f6d7a7" />
        <ellipse cx="146" cy="144" rx="82" ry="6" fill="#1c2b26" fillOpacity=".18" />
      </>
    ),
  },
  'scene:balcony': {
    label: 'Balcony',
    className: 'scene-balcony',
    art: (
      <>
        <circle cx="184" cy="40" r="18" fill="#f6c7a8" />
        <path
          d="M0 112V84h18V72h16v14h12V64h20v20h14V76h18v16h16V70h22v22h14V80h20v12h16V74h18v38z"
          fill="#3d7a68"
          fillOpacity=".35"
        />
        <path d="M40 0v20" stroke="#244a40" strokeWidth="2" />
        <path d="M30 20h20l-3 12H33z" fill="#e07a5f" />
        <path
          d="M34 32c-2 8-6 14-10 18M40 32c0 10-2 18-4 24M46 32c3 8 6 12 10 16"
          stroke="#2f5f52"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
        <path d="M0 96h240" stroke="#244a40" strokeWidth="4" />
        <path
          d="M8 96v44M24 96v44M40 96v44M56 96v44M72 96v44M88 96v44M104 96v44M120 96v44M136 96v44M152 96v44M168 96v44M184 96v44M200 96v44M216 96v44M232 96v44"
          stroke="#244a40"
          strokeWidth="2.5"
          strokeOpacity=".55"
        />
        <ellipse cx="120" cy="142" rx="72" ry="5" fill="#1c2b26" fillOpacity=".16" />
        <rect x="76" y="80" width="8" height="36" rx="4" fill="#3d7a68" />
        <rect x="76" y="110" width="28" height="7" rx="3.5" fill="#3d7a68" />
        <path d="M80 117v21M100 117v21" stroke="#244a40" strokeWidth="3" strokeLinecap="round" />
        <rect x="156" y="80" width="8" height="36" rx="4" fill="#3d7a68" />
        <rect x="136" y="110" width="28" height="7" rx="3.5" fill="#3d7a68" />
        <path d="M140 117v21M160 117v21" stroke="#244a40" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="120" cy="104" rx="22" ry="5" fill="#f7faf8" />
        <path d="M120 105v32M110 138h20" stroke="#244a40" strokeWidth="3" strokeLinecap="round" />
        <rect x="113" y="93" width="10" height="10" rx="2" fill="#e07a5f" />
        <path d="M204 116h28l-4 24h-20z" fill="#e07a5f" />
        <path
          d="M218 116c-8-10-8-22-2-30 4 10 4 20 2 30zM218 116c6-12 14-16 20-14-4 8-12 12-20 14zM218 116c-10-4-16-12-16-20 8 2 14 10 16 20z"
          fill="#2f5f52"
        />
      </>
    ),
  },
}

export function FlatPhoto({ photo, alt }: { photo: string; alt: string }) {
  const clean = sanitizeFlatPhoto(photo)
  if (!clean) return null
  const scene = SCENES[clean]
  if (scene) {
    return (
      <span className={`flat-photo ${scene.className}`} role="img" aria-label={alt || scene.label}>
        <svg
          className="scene-art"
          viewBox="0 0 240 180"
          preserveAspectRatio="xMidYMax meet"
          aria-hidden="true"
          focusable="false"
        >
          {scene.art}
        </svg>
      </span>
    )
  }
  return <img className="flat-photo" src={clean} alt={alt} draggable={false} />
}
