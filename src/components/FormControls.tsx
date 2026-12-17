import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

export interface SelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

interface CustomSelectProps {
  id?: string;
  value: string | number;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  id,
  value,
  onChange,
  options,
  placeholder = 'Select...',
  disabled = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; openUp: boolean }>({
    top: 0,
    left: 0,
    width: 200,
    openUp: false,
  });

  const selectedOption = useMemo(
    () => options.find((opt) => String(opt.value) === String(value)),
    [options, value],
  );

  const updatePosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 240 && rect.top > spaceBelow;
    setCoords({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: rect.left,
      width: rect.width,
      openUp,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onScrollOrResize = () => updatePosition();

    document.addEventListener('mousedown', onOutsideClick);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm text-left flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-[#718A75] disabled:opacity-60 transition-colors hover:border-[#718A75]/60 dark:hover:border-[#91AA91]/60 ${
          selectedOption ? 'text-[#29322C] dark:text-[#EFF2ED]' : 'text-[#747E75] dark:text-[#ABB4AA]'
        } ${className}`}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-[#747E75] dark:text-[#ABB4AA] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.openUp ? 'translateY(-100%)' : undefined,
            }}
            className="z-[100] max-h-60 overflow-y-auto rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] shadow-xl p-1.5"
          >
            {options.length === 0 ? (
              <div className="px-3 py-2 text-xs text-[#747E75] dark:text-[#ABB4AA]">
                {placeholder}
              </div>
            ) : (
              options.map((opt) => {
                const isSelected = String(opt.value) === String(value);
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onClick={() => {
                      if (opt.disabled) return;
                      onChange(String(opt.value));
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-lg text-sm text-left flex items-center justify-between gap-2 transition-colors disabled:opacity-50 ${
                      isSelected
                        ? 'bg-[#E8EEE6] dark:bg-[#273329] text-[#5D765F] dark:text-[#A9C2A9] font-medium'
                        : 'text-[#29322C] dark:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>,
          document.body,
        )}
    </>
  );
};

interface FormattedNumberInputProps {
  id?: string;
  value: string;
  onChange: (rawValue: string) => void;
  allowNegative?: boolean;
  allowDecimal?: boolean;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

const formatWithCommas = (raw: string): string => {
  if (!raw) return '';
  if (raw === '-') return '-';
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const dotIdx = unsigned.indexOf('.');
  const intPart = dotIdx >= 0 ? unsigned.slice(0, dotIdx) : unsigned;
  const decPart = dotIdx >= 0 ? unsigned.slice(dotIdx) : '';
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}${formattedInt}${decPart}`;
};

export const FormattedNumberInput: React.FC<FormattedNumberInputProps> = ({
  id,
  value,
  onChange,
  allowNegative = false,
  allowDecimal = false,
  placeholder = '0',
  required,
  disabled,
  className = '',
}) => {
  const displayValue = useMemo(() => formatWithCommas(value), [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target.value;
    const isNegative = allowNegative && input.trimStart().startsWith('-');
    let cleaned = allowDecimal
      ? input.replace(/[^\d.]/g, '')
      : input.replace(/[^\d]/g, '');

    if (allowDecimal) {
      const firstDot = cleaned.indexOf('.');
      if (firstDot >= 0) {
        cleaned = cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
      }
    }

    if (!cleaned && isNegative) {
      onChange('-');
      return;
    }
    onChange(isNegative && cleaned ? `-${cleaned}` : cleaned);
  };

  return (
    <input
      id={id}
      type="text"
      inputMode={allowNegative ? 'text' : allowDecimal ? 'decimal' : 'numeric'}
      value={displayValue}
      onChange={handleChange}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      autoComplete="off"
      className={`w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm font-mono-num text-[#29322C] dark:text-[#EFF2ED] focus:outline-none focus:ring-2 focus:ring-[#718A75] disabled:opacity-60 transition-colors ${className}`}
    />
  );
};

interface CustomDatePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const pad2 = (n: number) => String(n).padStart(2, '0');

const formatDisplayDate = (iso: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  return `${pad2(d)} ${MONTH_NAMES[m - 1]?.slice(0, 3)} ${y}`;
};

export const CustomDatePicker: React.FC<CustomDatePickerProps> = ({
  id,
  value,
  onChange,
  placeholder = 'Select date',
  allowClear = false,
  disabled = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const today = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  }, []);

  const [viewYear, setViewYear] = useState(() => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return Number(value.slice(0, 4));
    return new Date().getFullYear();
  });
  const [viewMonth, setViewMonth] = useState(() => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return Number(value.slice(5, 7)) - 1;
    return new Date().getMonth();
  });

  useEffect(() => {
    if (open && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      setViewYear(Number(value.slice(0, 4)));
      setViewMonth(Number(value.slice(5, 7)) - 1);
    }
  }, [open, value]);

  const [coords, setCoords] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  });

  const updatePosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const popoverWidth = 280;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 320 && rect.top > spaceBelow;
    const left = Math.min(rect.left, Math.max(12, window.innerWidth - popoverWidth - 12));
    setCoords({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left,
      openUp,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onScrollOrResize = () => updatePosition();

    document.addEventListener('mousedown', onOutsideClick);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open]);

  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{ date: string; day: number; currentMonth: boolean }> = [];

    for (let i = firstDayOfMonth - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevM = viewMonth === 0 ? 11 : viewMonth - 1;
      const prevY = viewMonth === 0 ? viewYear - 1 : viewYear;
      cells.push({
        date: `${prevY}-${pad2(prevM + 1)}-${pad2(d)}`,
        day: d,
        currentMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        date: `${viewYear}-${pad2(viewMonth + 1)}-${pad2(d)}`,
        day: d,
        currentMonth: true,
      });
    }

    const remaining = 42 - cells.length;
    for (let d = 1; d <= remaining; d++) {
      const nextM = viewMonth === 11 ? 0 : viewMonth + 1;
      const nextY = viewMonth === 11 ? viewYear + 1 : viewYear;
      cells.push({
        date: `${nextY}-${pad2(nextM + 1)}-${pad2(d)}`,
        day: d,
        currentMonth: false,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full px-3.5 py-2.5 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#F6F7F4] dark:bg-[#171B18] text-sm text-left flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-[#718A75] disabled:opacity-60 transition-colors hover:border-[#718A75]/60 dark:hover:border-[#91AA91]/60 ${
          value ? 'text-[#29322C] dark:text-[#EFF2ED]' : 'text-[#747E75] dark:text-[#ABB4AA]'
        } ${className}`}
      >
        <span className="truncate">{value ? formatDisplayDate(value) : placeholder}</span>
        <Calendar className="w-4 h-4 shrink-0 text-[#747E75] dark:text-[#ABB4AA]" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 280,
              transform: coords.openUp ? 'translateY(-100%)' : undefined,
            }}
            className="z-[100] rounded-2xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] shadow-xl p-3.5"
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-[#29322C] dark:text-[#EFF2ED]">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={goPrevMonth}
                  aria-label="Previous month"
                  className="p-1.5 rounded-lg text-[#747E75] dark:text-[#ABB4AA] hover:text-[#29322C] dark:hover:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goNextMonth}
                  aria-label="Next month"
                  className="p-1.5 rounded-lg text-[#747E75] dark:text-[#ABB4AA] hover:text-[#29322C] dark:hover:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Weekdays */}
            <div className="grid grid-cols-7 gap-1 mb-1.5">
              {WEEKDAYS.map((wd) => (
                <div
                  key={wd}
                  className="text-center text-[11px] font-medium text-[#747E75] dark:text-[#ABB4AA] py-1"
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Days */}
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((cell) => {
                const isSelected = value === cell.date;
                const isToday = today === cell.date;
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => {
                      onChange(cell.date);
                      setOpen(false);
                    }}
                    className={`h-8 rounded-lg text-xs font-medium tabular-nums transition-colors flex items-center justify-center ${
                      isSelected
                        ? 'bg-[#718A75] dark:bg-[#91AA91] text-white dark:text-[#171B18] font-semibold'
                        : isToday
                          ? 'border border-[#718A75] dark:border-[#91AA91] text-[#5D765F] dark:text-[#A9C2A9]'
                          : cell.currentMonth
                            ? 'text-[#29322C] dark:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29]'
                            : 'text-[#929A91]/60 dark:text-[#8A948A]/50 hover:bg-[#EFF2EC]/50 dark:hover:bg-[#272F29]/50'
                    }`}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-[#E7EBE4] dark:border-[#343D35]">
              {allowClear ? (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  className="text-xs font-medium text-[#747E75] dark:text-[#ABB4AA] hover:text-[#C98275] dark:hover:text-[#D69689] transition-colors px-1.5 py-1 rounded-md"
                >
                  Clear
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => {
                  onChange(today);
                  setOpen(false);
                }}
                className="text-xs font-semibold text-[#5D765F] dark:text-[#A9C2A9] hover:underline px-1.5 py-1 rounded-md"
              >
                Today
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};

interface CustomMonthPickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

const formatDisplayMonth = (ym: string): string => {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split('-').map(Number);
  return `${MONTH_NAMES[m - 1] ?? ''} ${y}`;
};

export const CustomMonthPicker: React.FC<CustomMonthPickerProps> = ({
  id,
  value,
  onChange,
  placeholder = 'Select month',
  disabled = false,
  className = '',
  ariaLabel,
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const currentMonthKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
  }, []);

  const [viewYear, setViewYear] = useState(() => {
    if (/^\d{4}-\d{2}$/.test(value)) return Number(value.slice(0, 4));
    return new Date().getFullYear();
  });

  useEffect(() => {
    if (open && /^\d{4}-\d{2}$/.test(value)) {
      setViewYear(Number(value.slice(0, 4)));
    }
  }, [open, value]);

  const [coords, setCoords] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  });

  const updatePosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const popoverWidth = 256;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 260 && rect.top > spaceBelow;
    const left = Math.min(rect.left, Math.max(12, window.innerWidth - popoverWidth - 12));
    setCoords({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left,
      openUp,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onScrollOrResize = () => updatePosition();

    document.addEventListener('mousedown', onOutsideClick);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`px-3.5 py-2 rounded-xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] text-xs font-medium text-left flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-[#718A75] disabled:opacity-60 transition-colors hover:border-[#718A75]/60 dark:hover:border-[#91AA91]/60 ${
          value ? 'text-[#29322C] dark:text-[#EFF2ED]' : 'text-[#747E75] dark:text-[#ABB4AA]'
        } ${className}`}
      >
        <span className="truncate tabular-nums">{value ? formatDisplayMonth(value) : placeholder}</span>
        <Calendar className="w-3.5 h-3.5 shrink-0 text-[#747E75] dark:text-[#ABB4AA]" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 256,
              transform: coords.openUp ? 'translateY(-100%)' : undefined,
            }}
            className="z-[100] rounded-2xl border border-[#E7EBE4] dark:border-[#343D35] bg-[#FFFFFF] dark:bg-[#202722] shadow-xl p-3.5"
          >
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={() => setViewYear((y) => y - 1)}
                aria-label="Previous year"
                className="p-1.5 rounded-lg text-[#747E75] dark:text-[#ABB4AA] hover:text-[#29322C] dark:hover:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-semibold tabular-nums text-[#29322C] dark:text-[#EFF2ED]">
                {viewYear}
              </span>
              <button
                type="button"
                onClick={() => setViewYear((y) => y + 1)}
                aria-label="Next year"
                className="p-1.5 rounded-lg text-[#747E75] dark:text-[#ABB4AA] hover:text-[#29322C] dark:hover:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29] transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {MONTH_NAMES.map((mName, idx) => {
                const ym = `${viewYear}-${pad2(idx + 1)}`;
                const isSelected = value === ym;
                const isCurrent = currentMonthKey === ym;
                return (
                  <button
                    key={ym}
                    type="button"
                    onClick={() => {
                      onChange(ym);
                      setOpen(false);
                    }}
                    className={`py-2 rounded-lg text-xs font-medium transition-colors ${
                      isSelected
                        ? 'bg-[#718A75] dark:bg-[#91AA91] text-white dark:text-[#171B18] font-semibold'
                        : isCurrent
                          ? 'border border-[#718A75] dark:border-[#91AA91] text-[#5D765F] dark:text-[#A9C2A9]'
                          : 'text-[#29322C] dark:text-[#EFF2ED] hover:bg-[#EFF2EC] dark:hover:bg-[#272F29]'
                    }`}
                  >
                    {mName.slice(0, 3)}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-end pt-2.5 mt-2.5 border-t border-[#E7EBE4] dark:border-[#343D35]">
              <button
                type="button"
                onClick={() => {
                  onChange(currentMonthKey);
                  setOpen(false);
                }}
                className="text-xs font-semibold text-[#5D765F] dark:text-[#A9C2A9] hover:underline px-1.5 py-1 rounded-md"
              >
                This month
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
