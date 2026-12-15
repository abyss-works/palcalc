"use client";

import type { ReactNode } from "react";
import { Button } from "./button";
import { StatusIcon } from "./icons";
import { TableSkeleton } from "./skeleton";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: "left" | "right";
  mono?: boolean;
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  caption: string;
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  selectedKey?: string;
  highlightedKey?: string;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
}

export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  selectedKey,
  highlightedKey,
  onRowClick,
  loading = false,
  errorMessage,
  onRetry,
  emptyTitle = "조건에 맞는 결과가 없습니다",
  emptyDescription = "제외 팰 필터를 완화하거나 탐색 깊이 여유를 늘려 보세요.",
  emptyAction,
}: DataTableProps<T>) {
  if (loading) {
    return <TableSkeleton rows={4} cols={columns.length} />;
  }

  if (errorMessage) {
    return (
      <div
        role="alert"
        className="p-4 flex flex-col items-start gap-2 text-[13px] bg-[var(--status-error-bg)] border border-[var(--status-error-border)] rounded-[var(--radius-sm)] m-2"
      >
        <div className="flex items-center gap-2 font-bold text-[var(--status-error-ink)]">
          <StatusIcon status="error" size={15} />
          <span>데이터를 표시할 수 없습니다</span>
        </div>
        <p className="text-[12px] text-[var(--ink-secondary)]">{errorMessage}</p>
        {onRetry ? (
          <Button variant="danger" size="sm" onClick={onRetry}>
            다시 불러오기
          </Button>
        ) : null}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="p-6 text-center flex flex-col items-center gap-2">
        <p className="text-[13px] font-semibold text-[var(--ink-primary)]">
          {emptyTitle}
        </p>
        <p className="text-[12px] text-[var(--ink-muted)] max-w-[36ch]">
          {emptyDescription}
        </p>
        {emptyAction ? <div className="mt-1">{emptyAction}</div> : null}
      </div>
    );
  }

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full border-collapse text-[12px]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-rail)]">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={[
                  "px-2 sm:px-3 py-2 font-semibold text-[var(--ink-muted)] whitespace-nowrap",
                  col.align === "right" ? "text-right" : "text-left",
                ].join(" ")}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const key = rowKey(row);
            const isSelected = selectedKey === key;
            const isHighlighted = highlightedKey === key;
            return (
              <tr
                key={key}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={[
                  "border-b border-[var(--border-subtle)] last:border-b-0 transition-colors duration-150",
                  onRowClick ? "cursor-pointer" : "",
                  isSelected
                    ? "bg-[var(--accent-signal-tint)]"
                    : isHighlighted
                      ? "bg-[var(--accent-bridge-tint)]"
                      : "hover:bg-[var(--surface-raised)]",
                ].join(" ")}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={[
                      "px-2 sm:px-3 py-2 text-[var(--ink-primary)] whitespace-nowrap",
                      col.align === "right" ? "text-right" : "text-left",
                      col.mono ? "font-mono tabular-nums" : "",
                    ].join(" ")}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
