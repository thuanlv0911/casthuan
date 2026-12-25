import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { MODES, PRESETS, loadTheme, saveTheme } from '../utils/theme';
import type { Theme, ThemeColor } from '../utils/theme';

// Where the sliders start while the default colour is on
const DEFAULT_SLIDERS: ThemeColor = { hue: 277, strength: 0.7 };

const toCssVars = ({ hue, strength }: ThemeColor) => ({ '--hue': hue, '--strength': strength }) as React.CSSProperties;

export const AppearancePicker: React.FC = () => {
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const sliders = theme.color ?? DEFAULT_SLIDERS;

  const update = (changes: Partial<Theme>) => {
    const next = { ...theme, ...changes };
    setTheme(next);
    saveTheme(next);
  };

  return (
    <>
      <div className="appearance-modes" role="group" aria-label="Chế độ sáng tối">
        {MODES.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={theme.mode === id} onClick={() => update({ mode: id })}>
            {label}
          </button>
        ))}
      </div>

      <div className="appearance-presets" role="group" aria-label="Màu có sẵn">
        {PRESETS.map(({ label, color }) => {
          const isSelected = color?.hue === theme.color?.hue && color?.strength === theme.color?.strength;
          return (
            <button key={label} type="button" aria-pressed={isSelected} onClick={() => update({ color })}>
              <span
                className={`appearance-swatch ${color ? 'tinted-fill' : ''}`}
                style={color ? toCssVars(color) : { background: '#6366f1', color: '#fff' }}
              >
                {isSelected && <Check size={18} strokeWidth={3} />}
              </span>
              {label}
            </button>
          );
        })}
      </div>

      <div className="form-group">
        <label htmlFor="appearance-hue">Màu</label>
        <input
          id="appearance-hue"
          className="appearance-slider appearance-hue"
          type="range"
          min={0}
          max={359}
          value={sliders.hue}
          onChange={e => update({ color: { ...sliders, hue: Number(e.target.value) } })}
        />
      </div>
      <div className="form-group" style={{ marginBottom: '24px' }}>
        <label htmlFor="appearance-strength">Độ đậm</label>
        <input
          id="appearance-strength"
          className="appearance-slider appearance-strength"
          style={toCssVars(sliders)}
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={sliders.strength}
          onChange={e => update({ color: { ...sliders, strength: Number(e.target.value) } })}
        />
      </div>
    </>
  );
};
