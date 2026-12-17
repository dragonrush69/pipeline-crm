"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { DndContext, DragOverlay, PointerSensor, pointerWithin, rectIntersection, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from "@dnd-kit/core";
import { ArrowRightLeft, CalendarClock, GripVertical, ListChecks, Trophy, X, XCircle } from "lucide-react";
import { ConfidenceBadge, DealFlag } from "@/components/badges";
import { buttonClass, inputClass, selectClass } from "@/components/styles";
import { closeFlag, formatUsd, type Confidence, type StageKind } from "@/lib/domain/pipeline";
import type { Option } from "@/lib/data";
import { cn } from "@/lib/utils";
import { moveDeal } from "./actions";

export interface BoardStage { id: string; name: string; kind: StageKind; probability: number; position: number; stepCount: number }
export interface BoardDeal {
  id: string;
  name: string;
  value: number;
  stageId: string;
  companyName: string | null;
  expectedClose: string | null;
  confidence: Confidence;
  pushes: number;
  goingCold: boolean;
  stepsDone: number;
  nextStep: string | null;
  ownerName: string | null;
  editable: boolean;
}

const shortDate = (d: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

/** F-032: the pipeline board. Drag a card by its handle, or use its Move button (phones, keyboards). */
export function Board(props: { stages: BoardStage[]; deals: BoardDeal[]; lossReasons: Option[]; today: string; showOwner: boolean }) {
  const router = useRouter();
  const [deals, setDeals] = useState(props.deals);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ dealId: string; stageId?: string } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [, startTransition] = useTransition();
  useEffect(() => setDeals(props.deals), [props.deals]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  // Drop on the column under the pointer; fall back to overlap when the pointer is between columns.
  const collision: CollisionDetection = (args) => (pointerWithin(args).length ? pointerWithin(args) : rectIntersection(args));

  const open = props.stages.filter((s) => s.kind === "open");
  const closed = props.stages.filter((s) => s.kind !== "open");
  const stageOf = (id: string) => props.stages.find((s) => s.id === id)!;

  function move(dealId: string, stageId: string, loss?: { reasonId: string; notes: string }) {
    const before = deals;
    setDeals((ds) => ds.map((d) => (d.id === dealId ? { ...d, stageId } : d)));
    setDialog(null);
    startTransition(async () => {
      const result = await moveDeal({ dealId, stageId, lossReasonId: loss?.reasonId, lostNotes: loss?.notes });
      if (!result.ok) setDeals(before);
      if (result.message) setMessage({ ok: result.ok, text: result.message });
      router.refresh();
    });
  }

  /** Open stages move straight away; Won asks to confirm and Lost asks why. */
  function choose(dealId: string, stageId: string) {
    const deal = deals.find((d) => d.id === dealId);
    if (!deal || deal.stageId === stageId) return setDialog(null);
    if (stageOf(stageId).kind === "open") move(dealId, stageId);
    else setDialog({ dealId, stageId });
  }

  function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    if (e.over) choose(String(e.active.id), String(e.over.id));
  }

  const draggingDeal = deals.find((d) => d.id === dragging);
  const dialogDeal = dialog && deals.find((d) => d.id === dialog.dealId);

  return (
    <DndContext sensors={sensors} collisionDetection={collision} onDragStart={(e) => setDragging(String(e.active.id))} onDragCancel={() => setDragging(null)} onDragEnd={onDragEnd}>
      <p aria-live="polite" className="sr-only">{message?.text}</p>
      {message && (
        <div role="status" className={cn("flex items-start justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium", message.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")} data-testid="board-message">
          <span>{message.text}</span>
          <button type="button" onClick={() => setMessage(null)} aria-label="Dismiss" className="-my-2 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-black/5">
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}

      <div className="-mx-4 flex items-start snap-x lg:items-stretch snap-mandatory gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:snap-none lg:overflow-visible lg:px-0" style={{ gridTemplateColumns: `repeat(${open.length}, minmax(0, 1fr))` }} data-testid="board">
        {open.map((s) => {
          const inStage = deals.filter((d) => d.stageId === s.id);
          const total = inStage.reduce((sum, d) => sum + d.value, 0);
          return (
            <Column key={s.id} id={s.id} label={`${s.name} column`} className="w-[82vw] max-w-sm shrink-0 snap-start sm:w-80 lg:w-auto lg:max-w-none">
              <div className="mb-3 flex items-baseline justify-between gap-2 px-1">
                <h2 className="font-bold text-slate-900">{s.name} <span className="font-medium text-slate-600">· {inStage.length}</span></h2>
                <span className="text-sm font-semibold text-slate-600">{formatUsd(total)}</span>
              </div>
              <ul className="space-y-3">
                {inStage.map((d) => (
                  <DealCard key={d.id} deal={d} stage={s} today={props.today} showOwner={props.showOwner} faded={dragging === d.id} onMove={() => setDialog({ dealId: d.id })} />
                ))}
                {inStage.length === 0 && <li className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">No deals</li>}
              </ul>
            </Column>
          );
        })}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {closed.map((s) => {
          const inStage = deals.filter((d) => d.stageId === s.id);
          const Icon = s.kind === "won" ? Trophy : XCircle;
          return (
            <Column key={s.id} id={s.id} label={`${s.name} column`} closed={s.kind} active={!!dragging}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="flex items-center gap-2 font-bold text-slate-900">
                  <Icon className={cn("size-5", s.kind === "won" ? "text-emerald-600" : "text-slate-500")} aria-hidden /> {s.name} <span className="font-medium text-slate-600">· {inStage.length}</span>
                </h2>
                <span className="text-sm font-semibold text-slate-600">{formatUsd(inStage.reduce((sum, d) => sum + d.value, 0))}</span>
              </div>
              {dragging && <p className="mt-2 text-sm font-medium text-slate-600">Drop here to mark as {s.kind}</p>}
              {inStage.length > 0 && (
                <ul className="mt-2 divide-y divide-slate-200/70">
                  {inStage.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-3">
                      <Link href={`/deals/view?id=${d.id}`} className="flex min-h-11 min-w-0 items-center truncate font-medium text-slate-800 hover:underline">{d.name}</Link>
                      <span className="shrink-0 text-sm text-slate-600">{formatUsd(d.value)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-1 text-xs text-slate-600">Closed in the last 90 days</p>
            </Column>
          );
        })}
      </div>

      <DragOverlay>
        {draggingDeal && (
          <div className="rotate-1 rounded-xl border border-slate-300 bg-white p-4 shadow-xl">
            <p className="font-semibold text-slate-900">{draggingDeal.name}</p>
            <p className="text-sm text-slate-600">{formatUsd(draggingDeal.value)}</p>
          </div>
        )}
      </DragOverlay>

      {dialog && dialogDeal && (
        <MoveDialog
          deal={dialogDeal}
          stages={props.stages}
          stageId={dialog.stageId}
          lossReasons={props.lossReasons}
          onPick={(stageId) => choose(dialogDeal.id, stageId)}
          onConfirm={(stageId, loss) => move(dialogDeal.id, stageId, loss)}
          onClose={() => setDialog(null)}
        />
      )}
    </DndContext>
  );
}

function Column(props: { id: string; label: string; className?: string; closed?: StageKind; active?: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: props.id });
  return (
    <section
      ref={setNodeRef}
      aria-label={props.label}
      data-testid={`column-${props.id}`}
      className={cn(
        "rounded-2xl border p-3 transition-colors",
        props.closed
          ? cn("border-dashed p-4", props.closed === "won" ? "border-emerald-300 bg-emerald-50/50" : "border-slate-300 bg-slate-50", props.active && "border-2")
          : "border-slate-200 bg-slate-100/70",
        isOver && "border-slate-900 bg-white ring-2 ring-slate-900/20",
        props.className,
      )}
    >
      {props.children}
    </section>
  );
}

function DealCard(props: { deal: BoardDeal; stage: BoardStage; today: string; showOwner: boolean; faded: boolean; onMove: () => void }) {
  const d = props.deal;
  const { setNodeRef, attributes, listeners } = useDraggable({ id: d.id, disabled: !d.editable });
  const flag = closeFlag({ expectedClose: d.expectedClose, pushes: d.pushes, kind: "open" }, props.today);
  return (
    <li ref={setNodeRef} className={cn("rounded-xl border border-slate-200 bg-white p-3 shadow-xs", props.faded && "opacity-40")} data-testid="deal-card">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <Link href={`/deals/view?id=${d.id}`} className="flex min-h-11 items-center font-semibold break-words text-slate-900 hover:underline">{d.name}</Link>
          {d.companyName && <p className="-mt-1 truncate text-sm text-slate-600">{d.companyName}</p>}
        </div>
        {d.editable && (
          <>
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Drag "${d.name}"`}
              tabIndex={-1}
              className="hidden size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing md:flex"
            >
              <GripVertical className="size-5" aria-hidden />
            </button>
            <button type="button" onClick={props.onMove} aria-label={`Move "${d.name}"`} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800">
              <ArrowRightLeft className="size-5" aria-hidden />
            </button>
          </>
        )}
      </div>
      <p className="mt-1 text-lg font-bold text-slate-900">{formatUsd(d.value)}</p>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-slate-600">
        <CalendarClock className="size-4" aria-hidden />
        <span>{d.expectedClose ? `Closes ${shortDate(d.expectedClose)}` : "No close date"}</span>
        <ConfidenceBadge confidence={d.confidence} compact />
      </div>
      {(flag || d.goingCold) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {flag && <DealFlag flag={flag} />}
          {d.goingCold && <DealFlag flag="cold" />}
        </div>
      )}
      <div className="mt-2 space-y-0.5 text-sm text-slate-500">
        {props.stage.stepCount > 0 && (
          <p className="flex items-center gap-1.5"><ListChecks className="size-4" aria-hidden /> {d.stepsDone} of {props.stage.stepCount} steps</p>
        )}
        <p className="truncate">Next: {d.nextStep ?? <em>none</em>}</p>
        {props.showOwner && d.ownerName && <p className="truncate">{d.ownerName}</p>}
      </div>
    </li>
  );
}

function MoveDialog(props: {
  deal: BoardDeal;
  stages: BoardStage[];
  stageId?: string;
  lossReasons: Option[];
  onPick: (stageId: string) => void;
  onConfirm: (stageId: string, loss?: { reasonId: string; notes: string }) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const target = props.stages.find((s) => s.id === props.stageId);
  const { onClose } = props;
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button:not([disabled]):not([aria-label='Close']), select")?.focus();
  }, [target?.id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const title = !target ? `Move "${props.deal.name}"` : target.kind === "won" ? "Mark as won?" : "Mark as lost";
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" onClick={props.onClose}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="move-title" className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id="move-title" className="text-xl font-bold text-slate-900">{title}</h2>
          <button type="button" onClick={props.onClose} aria-label="Close" className="-mt-2 -mr-2 flex size-11 items-center justify-center rounded-lg hover:bg-slate-100">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {!target && (
          <ul className="grid gap-2">
            {props.stages.map((s) => {
              const current = s.id === props.deal.stageId;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    disabled={current}
                    onClick={() => props.onPick(s.id)}
                    className={cn(
                      "flex min-h-12 w-full items-center justify-between rounded-xl border px-4 font-semibold",
                      current ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50",
                    )}
                  >
                    {s.name}
                    <span className={cn("text-sm font-medium", current ? "text-slate-300" : "text-slate-500")}>{current ? "Current" : `${s.probability}%`}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {target?.kind === "won" && (
          <div className="space-y-4">
            <p className="text-slate-700">
              {props.deal.companyName ? `${props.deal.companyName} and its contacts` : "The deal's contact"} will become Customers.
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={() => props.onConfirm(target.id)} className={cn(buttonClass("primary"), "bg-emerald-700 hover:bg-emerald-800")}>
                <Trophy className="size-4" aria-hidden /> Mark as won
              </button>
              <button type="button" onClick={props.onClose} className={buttonClass("secondary")}>Cancel</button>
            </div>
          </div>
        )}

        {target?.kind === "lost" && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!reason) return setError("Pick why the deal was lost.");
              props.onConfirm(target.id, { reasonId: reason, notes });
            }}
          >
            <div className="space-y-1.5">
              <label htmlFor="board-loss-reason" className="block text-sm font-semibold text-slate-700">Why was it lost?</label>
              <select id="board-loss-reason" value={reason} onChange={(e) => { setReason(e.target.value); setError(""); }} aria-invalid={!!error || undefined} aria-describedby={error ? "board-loss-error" : undefined} className={selectClass}>
                <option value="">Pick a reason</option>
                {props.lossReasons.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
              {error && <p id="board-loss-error" className="text-sm font-medium text-red-700">{error}</p>}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="board-loss-notes" className="block text-sm font-semibold text-slate-700">Notes <span className="font-normal text-slate-500">(optional)</span></label>
              <textarea id="board-loss-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className={`${inputClass} py-3`} />
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="submit" className={buttonClass("danger")}>Mark as lost</button>
              <button type="button" onClick={props.onClose} className={buttonClass("secondary")}>Cancel</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
