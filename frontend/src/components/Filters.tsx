type FiltersProps<T extends string> = {
  label: string;
  options: { value: T; label: string }[];
  active: T;
  onChange: (value: T) => void;
};

export function Filters<T extends string>({ label, options, active, onChange }: FiltersProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 gap-1 overflow-x-auto">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={active === option.value}
          onClick={() => onChange(option.value)}
          className="min-h-11 shrink-0 whitespace-nowrap rounded-lg px-3 text-[15px] font-medium -outline-offset-2 text-ink-2 hover:bg-surface aria-pressed:bg-ink aria-pressed:text-bg"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
