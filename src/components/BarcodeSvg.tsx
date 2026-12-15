import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface BarcodeSvgProps {
  value: string;
  height?: number;
  width?: number;
  fontSize?: number;
  margin?: number;
  textMargin?: number;
  displayValue?: boolean;
  className?: string;
}

export function BarcodeSvg({
  value,
  height = 44,
  width = 1.6,
  fontSize = 11,
  margin = 4,
  textMargin = 2,
  displayValue = true,
  className = '',
}: BarcodeSvgProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        width,
        height,
        displayValue,
        fontSize,
        font: 'IBM Plex Mono, monospace',
        margin,
        textMargin,
        background: '#ffffff',
        lineColor: '#000000',
      });
    } catch (err) {
      console.error('Barcode render failed:', err);
    }
  }, [value, height, width, fontSize, margin, textMargin, displayValue]);

  return (
    <svg
      ref={svgRef}
      aria-label={`Barcode ${value}`}
      className={`max-w-full h-auto ${className}`}
    />
  );
}
