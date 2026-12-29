import type { FloorOption } from './types';

interface FloorSelectorProps {
  floors: FloorOption[];
  value: string | null;
  onChange: (floorId: string) => void;
  label?: string;
  disabled?: boolean;
  showDraftHint?: boolean;
}

export function FloorSelector({
  floors,
  value,
  onChange,
  label = 'Floor',
  disabled = false,
  showDraftHint = false,
}: FloorSelectorProps) {
  const inputId = `floor-selector-${label.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
  return (
    <div className="fp-floor-selector">
      <label htmlFor={inputId}>{label}</label>
      <select
        id={inputId}
        value={value ?? ''}
        disabled={disabled || floors.length === 0}
        onChange={(event) => onChange(event.target.value)}
      >
        {floors.length === 0 && <option value="">No floors available</option>}
        {floors.map((floor) => (
          <option key={floor.id} value={floor.id}>
            {floor.name}
            {showDraftHint && floor.publishedVersion && floor.latestVersion && floor.latestVersion > floor.publishedVersion
              ? ' · unpublished changes'
              : ''}
          </option>
        ))}
      </select>
    </div>
  );
}
