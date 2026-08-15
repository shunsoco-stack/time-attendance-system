"use client";

import {
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "./cn";

export interface SegmentedControlOption<T extends string = string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  icon?: ReactNode;
}

export interface SegmentedControlProps<T extends string = string> {
  value: T;
  options: readonly SegmentedControlOption<T>[];
  onValueChange: (value: T) => void;
  label: string;
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
  className?: string;
}

/** Radio semantics with Arrow/Home/End keyboard navigation. */
export function SegmentedControl<T extends string>({
  className,
  fullWidth = false,
  label,
  onValueChange,
  options,
  size = "md",
  value,
}: SegmentedControlProps<T>) {
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = options.findIndex(
    (option) => option.value === value && !option.disabled,
  );
  const fallbackIndex = options.findIndex((option) => !option.disabled);

  function selectAt(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    onValueChange(option.value);
    itemRefs.current[index]?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const enabledIndexes = options.flatMap((option, optionIndex) =>
      option.disabled ? [] : [optionIndex],
    );
    const position = enabledIndexes.indexOf(index);
    let target: number | undefined;

    if (["ArrowRight", "ArrowDown"].includes(event.key)) {
      target = enabledIndexes[(position + 1) % enabledIndexes.length];
    } else if (["ArrowLeft", "ArrowUp"].includes(event.key)) {
      target = enabledIndexes[(position - 1 + enabledIndexes.length) % enabledIndexes.length];
    } else if (event.key === "Home") {
      target = enabledIndexes[0];
    } else if (event.key === "End") {
      target = enabledIndexes[enabledIndexes.length - 1];
    }

    if (target !== undefined) {
      event.preventDefault();
      selectAt(target);
    }
  }

  return (
    <div
      className={cn(
        "ui-segmented",
        size !== "md" && `ui-segmented--${size}`,
        fullWidth && "ui-segmented--full",
        className,
      )}
      role="radiogroup"
      aria-label={label}
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(node) => { itemRefs.current[index] = node; }}
            type="button"
            className="ui-segmented__item"
            role="radio"
            aria-checked={selected}
            tabIndex={
              (!option.disabled && selected) ||
              (selectedIndex === -1 && index === fallbackIndex)
                ? 0
                : -1
            }
            disabled={option.disabled}
            onClick={() => onValueChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {option.icon ? <span aria-hidden="true">{option.icon}</span> : null}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
