import { cloneElement, isValidElement, useId, useState, type ReactElement } from 'react';

export interface TooltipProps {
  label: string;
  children: ReactElement<{
    'aria-describedby'?: string;
    onMouseEnter?: (e: unknown) => void;
    onMouseLeave?: (e: unknown) => void;
    onFocus?: (e: unknown) => void;
    onBlur?: (e: unknown) => void;
    onKeyDown?: (e: { key?: string }) => void;
  }>;
}

export function Tooltip({ label, children }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);

  if (!isValidElement(children)) {
    return children;
  }

  const trigger = cloneElement(children, {
    'aria-describedby': open ? id : children.props['aria-describedby'],
    onMouseEnter: (e: unknown) => {
      setOpen(true);
      children.props.onMouseEnter?.(e);
    },
    onMouseLeave: (e: unknown) => {
      setOpen(false);
      children.props.onMouseLeave?.(e);
    },
    onFocus: (e: unknown) => {
      setOpen(true);
      children.props.onFocus?.(e);
    },
    onBlur: (e: unknown) => {
      setOpen(false);
      children.props.onBlur?.(e);
    },
    onKeyDown: (e: { key?: string }) => {
      if (e?.key === 'Escape') setOpen(false);
      children.props.onKeyDown?.(e);
    },
  });

  return (
    <span className="bh-tooltip-wrap">
      {trigger}
      {open ? (
        <span id={id} role="tooltip" className="bh-tooltip-bubble">
          {label}
        </span>
      ) : null}
    </span>
  );
}
