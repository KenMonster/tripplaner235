import React, { useRef, useState, useCallback, useEffect } from "react";
import { Trash2 } from "lucide-react";
import type { ItineraryItem } from "@workspace/api-client-react";
import { getTagIcon } from "@/lib/tag-icons";
import { fmtCost } from "@/lib/utils";

const PX_PER_MIN = 1.4;
const DAY_START_H = 6;
const DAY_END_H = 24;
const DAY_START_MIN = DAY_START_H * 60;
const DAY_END_MIN = DAY_END_H * 60;
const GRID_HEIGHT = (DAY_END_MIN - DAY_START_MIN) * PX_PER_MIN;
const MIN_DURATION = 15;
const SNAP_MINS = 15;
const DEFAULT_DURATION = 60;
const HOUR_H = 60 * PX_PER_MIN;

const HOURS = Array.from({ length: DAY_END_H - DAY_START_H + 1 }, (_, i) => DAY_START_H + i);

function formatHour(h: number) {
  if (h === 0 || h === 24) return "12 AM";
  if (h === 12) return "12 PM";
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}

function formatTime(mins: number) {
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const ampm = h < 12 ? "AM" : "PM";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, "0")} ${ampm}`;
}

function minToY(min: number) {
  return (min - DAY_START_MIN) * PX_PER_MIN;
}

function computeStartMins(items: ItineraryItem[], localDurations: Map<number, number>): number[] {
  let cur = 8 * 60;
  return items.map((item) => {
    const start = cur;
    cur += localDurations.get(item.id) ?? item.estimatedDuration ?? item.place?.estimatedDuration ?? DEFAULT_DURATION;
    return start;
  });
}

interface Props {
  items: ItineraryItem[];
  selectedItemId: number | null;
  symbol: string;
  onItemClick: (item: ItineraryItem) => void;
  onItemRemove: (itemId: number) => void;
  onDurationChange: (itemId: number, newDuration: number) => Promise<void>;
}

export default function DayTimeline({ items, selectedItemId, symbol, onItemClick, onItemRemove, onDurationChange }: Props) {
  const [localDurations, setLocalDurations] = useState<Map<number, number>>(new Map());
  const dragState = useRef<{ id: number; startY: number; origDuration: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const startMins = computeStartMins(items, localDurations);

  useEffect(() => {
    setLocalDurations(new Map());
  }, [items.map((i) => i.id).join(",")]);

  useEffect(() => {
    if (scrollRef.current) {
      const firstY = minToY(8 * 60) - 24;
      scrollRef.current.scrollTop = Math.max(0, firstY);
    }
  }, []);

  const handleResizeDown = useCallback((e: React.PointerEvent, item: ItineraryItem, origDuration: number) => {
    e.stopPropagation();
    e.preventDefault();
    dragState.current = { id: item.id, startY: e.clientY, origDuration };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }, []);

  const handleResizeMove = useCallback((e: React.PointerEvent, itemId: number) => {
    if (!dragState.current || dragState.current.id !== itemId) return;
    e.preventDefault();
    const dy = e.clientY - dragState.current.startY;
    const rawDelta = dy / PX_PER_MIN;
    const snapped = Math.round(rawDelta / SNAP_MINS) * SNAP_MINS;
    const newDur = Math.max(MIN_DURATION, dragState.current.origDuration + snapped);
    setLocalDurations((prev) => new Map(prev).set(itemId, newDur));
  }, []);

  const handleResizeUp = useCallback(async (e: React.PointerEvent, item: ItineraryItem) => {
    if (!dragState.current || dragState.current.id !== item.id) return;
    const finalDur = localDurations.get(item.id) ?? dragState.current.origDuration;
    dragState.current = null;
    await onDurationChange(item.id, finalDur);
  }, [localDurations, onDurationChange]);

  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const showNowLine = nowMins >= DAY_START_MIN && nowMins < DAY_END_MIN;

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto select-none" style={{ minHeight: 0 }}>
      <div className="flex" style={{ minHeight: GRID_HEIGHT + HOUR_H }}>
        {/* Hour labels */}
        <div className="w-14 shrink-0 relative" style={{ height: GRID_HEIGHT + HOUR_H }}>
          {HOURS.map((h) => (
            <div
              key={h}
              className="absolute right-2 flex items-center"
              style={{ top: minToY(h * 60) - 7, height: 14 }}
            >
              <span className="text-[10px] font-medium text-muted-foreground whitespace-nowrap">
                {h < DAY_END_H ? formatHour(h) : ""}
              </span>
            </div>
          ))}
        </div>

        {/* Grid */}
        <div className="flex-1 relative border-l border-border/40" style={{ height: GRID_HEIGHT + HOUR_H }}>
          {/* Hour lines */}
          {HOURS.map((h) => (
            <div
              key={h}
              className="absolute left-0 right-0 border-t border-border/30"
              style={{ top: minToY(h * 60) }}
            />
          ))}

          {/* Half-hour lines */}
          {HOURS.slice(0, -1).map((h) => (
            <div
              key={`half-${h}`}
              className="absolute left-0 right-0 border-t border-border/15"
              style={{ top: minToY(h * 60 + 30) }}
            />
          ))}

          {/* Now line */}
          {showNowLine && (
            <div
              className="absolute left-0 right-0 z-20 flex items-center"
              style={{ top: minToY(nowMins) }}
            >
              <div className="w-2 h-2 rounded-full bg-red-500 -ml-1 shrink-0" />
              <div className="flex-1 h-px bg-red-500" />
            </div>
          )}

          {/* Items */}
          {items.map((item, idx) => {
            const startMin = startMins[idx];
            const dur = localDurations.get(item.id) ?? item.estimatedDuration ?? item.place?.estimatedDuration ?? DEFAULT_DURATION;
            const top = minToY(startMin);
            const height = Math.max(MIN_DURATION * PX_PER_MIN, dur * PX_PER_MIN);
            const endMin = startMin + dur;
            const isSelected = selectedItemId === item.id;
            const firstTag = item.place?.tags?.[0];
            const accent = firstTag?.color ?? "#6366f1";
            const icon = firstTag ? getTagIcon(firstTag) : null;
            const cost = item.estimatedCost ?? item.place?.estimatedCost;
            const isDraggingThis = dragState.current?.id === item.id;

            return (
              <div
                key={item.id}
                className="absolute left-1 right-1 rounded-md overflow-hidden cursor-pointer group"
                style={{
                  top,
                  height,
                  background: accent + "22",
                  borderLeft: `3px solid ${accent}`,
                  outline: isSelected ? `2px solid ${accent}` : isDraggingThis ? `2px solid ${accent}88` : "none",
                  outlineOffset: "1px",
                  zIndex: isSelected ? 10 : 5,
                }}
                onClick={() => onItemClick(item)}
              >
                {/* Content */}
                <div className="px-1.5 pt-1 pb-5 h-full overflow-hidden">
                  <div className="flex items-start gap-1">
                    {icon && (
                      <span className="text-sm shrink-0 leading-none mt-px">{icon}</span>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] font-semibold leading-tight truncate" style={{ color: accent }}>
                        {item.place?.name ?? item.customName ?? "Địa điểm"}
                      </p>
                      {height > 40 && (
                        <p className="text-[10px] text-muted-foreground leading-tight mt-0.5">
                          {formatTime(startMin)} – {formatTime(endMin)}
                        </p>
                      )}
                      {height > 60 && cost != null && (
                        <p className="text-[10px] font-medium mt-0.5" style={{ color: accent + "cc" }}>
                          {fmtCost(cost, symbol)}
                        </p>
                      )}
                      {height > 80 && (item.place?.tags?.length ?? 0) > 0 && (
                        <div className="flex flex-wrap gap-0.5 mt-1">
                          {item.place!.tags!.slice(0, 2).map((tag) => (
                            <span
                              key={tag.id}
                              className="text-[9px] px-1 py-px rounded-full border leading-tight"
                              style={{ background: tag.color + "22", color: tag.color, borderColor: tag.color + "55" }}
                            >
                              {tag.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      className="shrink-0 p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-destructive/20 text-muted-foreground hover:text-destructive transition-all"
                      onClick={(e) => { e.stopPropagation(); onItemRemove(item.id); }}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Resize handle */}
                <div
                  className="absolute bottom-0 left-0 right-0 h-4 flex items-center justify-center cursor-ns-resize group/resize"
                  onPointerDown={(e) => handleResizeDown(e, item, dur)}
                  onPointerMove={(e) => handleResizeMove(e, item.id)}
                  onPointerUp={(e) => handleResizeUp(e, item)}
                  onPointerCancel={(e) => { dragState.current = null; }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    className="w-8 h-1 rounded-full opacity-40 group-hover/resize:opacity-80 transition-opacity"
                    style={{ background: accent }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
