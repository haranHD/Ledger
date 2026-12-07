import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export default function SelectDropdown({
  options = [],
  value,
  onChange,
  icon: LeadingIcon = null,
  placeholder = '',
  ariaLabel,
  align = 'left',
  size = 'md',
  className = '',
  disabled = false,
  fullWidth = false,
}) {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef(null);
  const listboxId = useId();

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || (placeholder ? null : options[0]),
    [options, value, placeholder]
  );

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  useEffect(() => {
    if (!open) return;
    const idx = options.findIndex((opt) => opt.value === value);
    setHighlightedIndex(idx >= 0 ? idx : 0);

    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };

    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape, true);
    };
  }, [open, options, value]);

  const handleSelect = (nextValue) => {
    onChange?.(nextValue);
    setOpen(false);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((idx) => (options.length ? (idx + 1) % options.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((idx) =>
        options.length ? (idx - 1 + options.length) % options.length : 0
      );
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const target = options[highlightedIndex];
      if (target) handleSelect(target.value);
    }
  };

  const sizeClasses = size === 'sm' ? 'px-3 py-2 text-xs' : 'px-3.5 py-2 text-sm';

  return (
    <div ref={containerRef} className={`relative ${className}`} onKeyDown={handleKeyDown}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        className={`w-full inline-flex items-center justify-between gap-2.5 rounded-lg border bg-white font-medium transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-600 ${sizeClasses} ${
          open
            ? 'border-blue-600 ring-2 ring-blue-600/20 text-slate-900'
            : 'border-slate-300 text-slate-700 hover:border-slate-400 hover:bg-slate-50/60 focus:border-blue-600 focus:ring-blue-600/20'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {LeadingIcon && <LeadingIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
          <span className={`truncate ${selectedOption ? '' : 'text-slate-500'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-blue-600' : ''
          }`}
        />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute top-full mt-1.5 z-40 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl ${fullWidth ? 'w-full' : 'min-w-full w-max max-w-xs'} ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt, index) => {
            const isSelected = opt.value === value;
            const isHighlighted = index === highlightedIndex;
            const OptIcon = opt.icon || null;

            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlightedIndex(index)}
                onClick={() => handleSelect(opt.value)}
                className={`w-full px-3.5 py-2 text-left text-xs sm:text-sm flex items-center justify-between gap-3 transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'bg-blue-50/80 text-blue-700 font-medium'
                    : isHighlighted
                    ? 'bg-slate-50 text-slate-900'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {OptIcon && (
                    <OptIcon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        opt.iconClassName || (isSelected ? 'text-blue-600' : 'text-slate-400')
                      }`}
                    />
                  )}
                  <span className={fullWidth ? 'whitespace-normal break-words min-w-0' : ''}>{opt.label}</span>
                </span>
                <Check
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isSelected ? 'text-blue-600 opacity-100' : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
