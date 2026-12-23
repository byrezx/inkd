import { createContext, useContext, type CSSProperties } from 'react'
import type { Lang, Theme } from '../../../contracts/model'

type Design = Theme['design']
export const DesignContext = createContext<Design>(undefined)

// Keep controls in the interface language while letting translated copy and fallbacks flow independently.
export function textDirection(text: string, lang: Lang, design?: Design) {
  return design?.direction?.[lang] ?? (lang === 'fa' && /\p{Script=Arabic}/u.test(text) ? 'rtl' : 'auto')
}
export function useDirection(lang: Lang) {
  const design = useContext(DesignContext)
  return (text: string) => textDirection(text, lang, design)
}

const fonts = {
  sans: "'Manrope Variable','Vazirmatn Variable',sans-serif",
  serif: "Georgia, 'Vazirmatn Variable', serif",
  system: "system-ui, 'Vazirmatn Variable', sans-serif",
}
export function designProps(design: Design, colors: CSSProperties) {
  return {
    'data-headings': design?.headingFont,
    'data-prose': design?.bodyFont,
    'data-radius': design?.imageRadius,
    'data-width': design?.contentWidth,
    'data-leading': design?.lineHeight,
    style: {
      ...colors,
      '--heading-font':
        design?.headingFont === 'serif'
          ? "Newsreader,Georgia,'Vazirmatn Variable',serif"
          : design?.headingFont && fonts[design.headingFont],
      '--body-font': design?.bodyFont && fonts[design.bodyFont],
      '--design-width': design?.contentWidth && design.contentWidth + 'px',
      '--design-radius': design?.imageRadius != null ? design.imageRadius + 'px' : undefined,
      '--design-leading': design?.lineHeight,
    } as CSSProperties,
  }
}
