import { cubeTypes } from '@rubiks/cube-engine';
import type { CubeType } from '@rubiks/cube-engine';
import { compactButtonClass } from './controlStyles';

export default function CubeSizeSelector({
  value,
  onChange,
  label,
  disabled,
}: {
  value: CubeType;
  onChange: (value: CubeType) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1">
      {cubeTypes.map(type => (
        <button
          key={type}
          type="button"
          aria-pressed={type === value}
          className={`${compactButtonClass} aria-pressed:bg-accent aria-pressed:text-on-accent`}
          disabled={disabled}
          onClick={() => onChange(type)}
        >
          {type}
        </button>
      ))}
    </div>
  );
}
