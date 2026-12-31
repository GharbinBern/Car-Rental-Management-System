const colour = (name) => `var(--${name})`

module.exports = {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    // These replace the default palette, so no other colour can be used by accident.
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      white: '#fff',
      navy: colour('navy'),
      pale: colour('pale'),
      rule: colour('rule'),
      ink: colour('ink'),
      grey: colour('grey'),
    },
    fontFamily: { sans: ['Jost', 'Futura', 'Century Gothic', 'sans-serif'] },
  },
  plugins: [],
}
