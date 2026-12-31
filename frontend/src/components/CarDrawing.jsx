import { useId } from 'react'

// Five body shapes, drawn on a 300 by 98 grid with the wheels on the ground line.
const SHAPES = {
  saloon: {
    body: "M12 72C10 62 14 56 26 53C50 48 72 46 92 44C112 27 130 20 160 20C190 20 208 28 224 43C250 45 276 48 286 54C291 60 291 68 288 75L254 76A21 21 0 0 0 212 76L85 76A21 21 0 0 0 43 76L15 76Z",
    windows: ["M104 44C118 32 134 26 156 26V44Z", "M163 26C184 26 198 32 210 43L163 44Z"],
    details: "M159 50V72M168 53h10",
  },
  coupe: {
    body: "M10 73C9 64 16 59 30 56C56 50 84 48 104 46C124 32 146 25 172 25C206 25 234 38 258 47C276 49 286 53 289 60C291 68 289 72 286 75L254 76A21 21 0 0 0 212 76L85 76A21 21 0 0 0 43 76L13 76Z",
    windows: ["M117 46C132 35 148 31 170 31V46Z", "M177 31C196 32 212 38 226 46H177Z"],
    details: "M174 51C176 60 174 68 170 73M182 54h10",
  },
  convertible: {
    body: "M10 73C9 64 16 58 30 55C58 50 88 48 112 47H204C212 41 224 41 232 46C258 48 280 51 288 58C291 66 290 71 286 75L254 76A21 21 0 0 0 212 76L85 76A21 21 0 0 0 43 76L13 76Z",
    windows: ["M113 47L138 25L142 27L129 47Z"],
    details: "M168 51C170 60 168 68 164 73M176 54h10",
  },
  suv: {
    body: "M38 73C35 60 37 51 46 48C60 44 78 42 96 40C103 24 110 10 126 7C132 6 140 6 148 6H240C250 6 254 10 256 18L262 44C264 52 264 64 263 75L244 76A24 24 0 0 0 196 76L108 76A24 24 0 0 0 60 76L41 76Z",
    windows: ["M107 40C113 27 119 13 131 12H153V40Z", "M160 12H201V40H160Z", "M208 12H238C244 12 247 14 248 19L253 40H208Z"],
    details: "M156 46V72M205 46V58M165 49h10",
    wheels: [84, 220],
  },
  super: {
    body: "M8 74C10 66 26 61 48 57C78 52 100 41 122 31C138 25 160 24 178 27C206 32 236 41 262 45C280 46 288 50 290 58C292 66 290 72 286 75L254 76A21 21 0 0 0 212 76L85 76A21 21 0 0 0 43 76L12 76Z",
    windows: ["M110 46C126 36 140 30 160 30C176 31 186 35 196 42L166 47Z"],
    details: "M200 48L186 62L206 58M166 50C168 60 164 68 158 73",
  },
}

const INK = '#101a2d'
const NAVY = '#122c5e'
const PALE = '#e6ecf6'
const GREY = '#535f78'
const STRIPE = '#c6d0e0'

/**
 * One car. status: Available = filled, Rented = outline, Maintenance = striped.
 * status 'Taken' is a faded filled car, for a car that is not free on the chosen dates.
 * line: the colour of the outline, white on a navy band.
 * The drawing is decorative: always write the car's name and status next to it.
 */
export default function CarDrawing({ style = 'saloon', status = 'Available', line = NAVY, width = '100%' }) {
  const id = useId().replace(/:/g, '')
  const { body, windows, details, wheels = [64, 233] } = SHAPES[style] || SHAPES.saloon
  const free = status === 'Available'
  const shop = status === 'Maintenance'
  const taken = status === 'Taken'
  const solid = free || taken
  const stroke = shop ? GREY : taken ? STRIPE : line
  const fill = solid ? stroke : shop ? `url(#${id})` : 'none'
  const glass = free ? PALE : shop || taken ? '#fff' : 'none'
  const radius = style === 'suv' ? 18 : 16
  const open = style === 'convertible'

  return (
    <svg aria-hidden="true" viewBox="0 0 300 98" style={{ display: 'block', width, height: 'auto', flex: 'none' }}>
      {shop && (
        <defs>
          <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#fff" />
            <rect width="3" height="8" fill={STRIPE} />
          </pattern>
        </defs>
      )}
      {open && [152, 180].map(x => (
        <path key={x} d={`M${x} 47C${x - 1} 36 ${x + 3} 32 ${x + 8} 32C${x + 14} 32 ${x + 15} 40 ${x + 15} 47`}
          fill={fill} stroke={stroke} strokeWidth="2.6" />
      ))}
      <path d={body} fill={fill} stroke={stroke} strokeWidth="2.6" strokeLinejoin="round" />
      {windows.map(d => (
        <path key={d} d={d} fill={glass} stroke={stroke} strokeWidth={solid && !open ? 0 : 2.6} strokeLinejoin="round" />
      ))}
      <path d={details} fill="none" stroke={free ? PALE : taken ? '#fff' : stroke} strokeWidth="1.8" strokeLinecap="round" />
      {wheels.map(x => (
        <g key={x}>
          <circle cx={x} cy="76" r={radius} fill={free ? INK : taken ? STRIPE : 'none'} stroke={free ? INK : taken ? '#fff' : stroke} strokeWidth="2.6" />
          <circle cx={x} cy="76" r={radius - 6} fill={free ? PALE : taken ? '#fff' : 'none'} stroke={stroke} strokeWidth="1.6" />
          <path d={`M${x} ${83 - radius}V${69 + radius}M${x - radius + 7} 76H${x + radius - 7}`} stroke={stroke} strokeWidth="1.6" />
        </g>
      ))}
    </svg>
  )
}
