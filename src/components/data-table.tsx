"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DataTableColumn<T> {
  key: string;
  label: string;
  sortLabel?: string;
  defaultWidth: number;
  minWidth: number;
  align?: "left" | "right" | "center";
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
}

interface SortState {
  key: string;
  dir: "asc" | "desc";
}

interface DragState {
  leftKey: string;
  rightKey: string;
  startX: number;
  tableWidth: number;
  startWidths: Record<string, number>;
  minLeft: number;
  minRight: number;
  lastWidths: Record<string, number>;
}

function buildDefaultWidths<T>(columns: DataTableColumn<T>[]): Record<string, number> {
  const total = columns.reduce((sum, column) => sum + column.defaultWidth, 0) || 1;
  return Object.fromEntries(
    columns.map((column) => [column.key, column.defaultWidth / total]),
  );
}

function cellPadding(index: number, key: string): string {
  if (key === "action") return "px-1.5";
  if (index === 0) return "pl-4 pr-2 xl:pl-5 xl:pr-3";
  return "px-2 xl:px-3";
}

export function DataTable<T>({
  tableId,
  ariaLabel,
  columns,
  rows,
  getRowKey,
}: {
  tableId: string;
  ariaLabel: string;
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => React.Key;
}) {
  const storageKey = `ledgerly:table:${tableId}:widths`;
  const tableRef = React.useRef<HTMLTableElement>(null);
  const columnsRef = React.useRef(columns);
  const dragRef = React.useRef<DragState | null>(null);
  const dragCleanupRef = React.useRef<(() => void) | null>(null);

  const [widths, setWidths] = React.useState<Record<string, number>>(() =>
    buildDefaultWidths(columns),
  );
  const [sort, setSort] = React.useState<SortState | null>(null);
  const [resizing, setResizing] = React.useState<string | null>(null);

  React.useEffect(() => {
    columnsRef.current = columns;
  }, [columns]);

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const currentColumns = columnsRef.current;
      const valid = currentColumns.every((column) => {
        const value = parsed[column.key];
        return typeof value === "number" && Number.isFinite(value) && value > 0;
      });
      if (!valid) return;
      const total = currentColumns.reduce(
        (sum, column) => sum + (parsed[column.key] as number),
        0,
      );
      const next: Record<string, number> = {};
      for (const column of currentColumns) {
        next[column.key] = (parsed[column.key] as number) / total;
      }
      // Sync saved column widths from localStorage after mount.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setWidths(next);
    } catch {
      // Ignore unreadable preferences and keep the defaults.
    }
  }, [storageKey]);

  React.useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
    };
  }, []);

  function persistWidths(next: Record<string, number>) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Private mode or full storage: resizing still works for this session.
    }
  }

  function resetWidths() {
    const defaults = buildDefaultWidths(columnsRef.current);
    setWidths(defaults);
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage errors.
    }
  }

  function toggleSort(key: string) {
    setSort((current) => {
      if (current?.key === key) {
        return { key, dir: current.dir === "asc" ? "desc" : "asc" };
      }
      return { key, dir: "asc" };
    });
  }

  const sortedRows = React.useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((item) => item.key === sort.key && item.sortable && item.sortValue);
    if (!column?.sortValue) return rows;
    const direction = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const left = column.sortValue!(a);
      const right = column.sortValue!(b);
      if (typeof left === "number" && typeof right === "number") {
        return (left - right) * direction;
      }
      return (
        String(left).localeCompare(String(right), undefined, {
          numeric: true,
          sensitivity: "base",
        }) * direction
      );
    });
  }, [columns, rows, sort]);

  function beginResize(event: React.PointerEvent<HTMLSpanElement>, index: number) {
    if (event.button !== 0) return;
    const left = columns[index];
    const right = columns[index + 1];
    const tableWidth = tableRef.current?.getBoundingClientRect().width ?? 0;
    if (!left || !right || !tableWidth) return;
    event.preventDefault();
    event.stopPropagation();
    const startWidths = { ...widths };
    const startX = event.clientX;
    const minLeft = left.minWidth / tableWidth;
    const minRight = right.minWidth / tableWidth;
    dragRef.current = {
      leftKey: left.key,
      rightKey: right.key,
      startX,
      tableWidth,
      startWidths,
      minLeft,
      minRight,
      lastWidths: startWidths,
    };
    setResizing(left.key);

    function cleanup() {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleEnd);
      window.removeEventListener("pointercancel", handleEnd);
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
    }

    function handleMove(moveEvent: PointerEvent) {
      const drag = dragRef.current;
      if (!drag) return;
      const delta = (moveEvent.clientX - startX) / tableWidth;
      const total = startWidths[left.key] + startWidths[right.key];
      const nextLeft = Math.min(Math.max(startWidths[left.key] + delta, minLeft), total - minRight);
      const next = {
        ...startWidths,
        [left.key]: nextLeft,
        [right.key]: total - nextLeft,
      };
      drag.lastWidths = next;
      setWidths(next);
    }

    function handleEnd() {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(drag.lastWidths));
      } catch {
        // Private mode or full storage: resizing still works for this session.
      }
      cleanup();
      setResizing(null);
    }

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleEnd);
    window.addEventListener("pointercancel", handleEnd);
  }

  function nudgeColumn(index: number, pixels: number) {
    const left = columns[index];
    const right = columns[index + 1];
    const tableWidth = tableRef.current?.getBoundingClientRect().width ?? 0;
    if (!left || !right || !tableWidth) return;
    const delta = pixels / tableWidth;
    const total = widths[left.key] + widths[right.key];
    const nextLeft = Math.min(
      Math.max(widths[left.key] + delta, left.minWidth / tableWidth),
      total - right.minWidth / tableWidth,
    );
    const next = {
      ...widths,
      [left.key]: nextLeft,
      [right.key]: total - nextLeft,
    };
    setWidths(next);
    persistWidths(next);
  }

  return (
    <div
      className="overflow-hidden rounded-xl border border-border bg-card"
      data-resizing={resizing ? "true" : undefined}
    >
      <div className="overflow-x-hidden">
        <table
          ref={tableRef}
          aria-label={ariaLabel}
          className={cn("w-full table-fixed text-left text-sm", resizing && "select-none")}
        >
          <colgroup>
            {columns.map((column) => (
              <col key={column.key} style={{ width: `${(widths[column.key] ?? 0) * 100}%` }} />
            ))}
          </colgroup>
          <thead>
            <tr className="border-b border-border bg-muted">
              {columns.map((column, index) => {
                const active = sort?.key === column.key;
                const alignClass =
                  column.align === "right"
                    ? "justify-end text-right"
                    : column.align === "center"
                      ? "justify-center text-center"
                      : "justify-start text-left";
                const padded = cellPadding(index, column.key);
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={
                      active ? (sort?.dir === "asc" ? "ascending" : "descending") : undefined
                    }
                    className="relative p-0 align-middle text-xs font-medium text-muted-foreground"
                  >
                    {column.sortable && column.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column.key)}
                        aria-label={`Sort by ${column.sortLabel ?? column.label}`}
                        title={`Sort by ${column.sortLabel ?? column.label}`}
                        className={cn(
                          "group/sort flex w-full items-center gap-1 overflow-hidden py-3 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:bg-background/60 focus-visible:outline-none",
                          padded,
                          alignClass,
                        )}
                      >
                        <span className="truncate">{column.label}</span>
                        {active ? (
                          sort?.dir === "asc" ? (
                            <ArrowUp className="size-3.5 shrink-0 text-foreground" />
                          ) : (
                            <ArrowDown className="size-3.5 shrink-0 text-foreground" />
                          )
                        ) : (
                          <ChevronsUpDown className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover/sort:opacity-80" />
                        )}
                      </button>
                    ) : (
                      <div className={cn("flex w-full items-center py-3 text-xs font-medium", padded, alignClass)}>
                        {column.label}
                      </div>
                    )}

                    {index < columns.length - 1 ? (
                      <span
                        role="separator"
                        aria-orientation="vertical"
                        aria-label={`Resize ${column.label || "column"} column`}
                        title="Drag to resize. Double-click to reset column widths."
                        tabIndex={0}
                        onPointerDown={(event) => beginResize(event, index)}
                        onDoubleClick={resetWidths}
                        onKeyDown={(event) => {
                          if (event.key === "ArrowLeft") {
                            event.preventDefault();
                            nudgeColumn(index, -16);
                          } else if (event.key === "ArrowRight") {
                            event.preventDefault();
                            nudgeColumn(index, 16);
                          }
                        }}
                        className={cn(
                          "group/handle absolute inset-y-0 right-0 z-10 flex w-2 cursor-col-resize touch-none items-center justify-center outline-none focus-visible:bg-ring/20",
                          resizing === column.key && "bg-ring/20",
                        )}
                      >
                        <span
                          className={cn(
                            "h-4 w-px rounded-full bg-border transition-colors duration-150 group-hover/handle:bg-ring",
                            resizing === column.key && "bg-primary",
                          )}
                        />
                      </span>
                    ) : null}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row) => (
              <tr
                key={getRowKey(row)}
                className="border-b border-border transition-colors duration-150 last:border-0 hover:bg-muted/40"
              >
                {columns.map((column, index) => (
                  <td
                    key={column.key}
                    className={cn(
                      "py-4 align-middle",
                      cellPadding(index, column.key),
                      column.align === "right" && "text-right",
                      column.align === "center" && "text-center",
                    )}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
