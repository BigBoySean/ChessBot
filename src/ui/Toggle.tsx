interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: () => void;
}

export function Toggle({ label, checked, onChange }: ToggleProps) {
  return (
    <div className="toggle">
      <span className="toggle__label">{label}</span>
      <button
        type="button"
        className="switch"
        data-on={checked}
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onChange}
      >
        <span className="switch__knob" />
      </button>
    </div>
  );
}
