/**
 * Moving an item to another meal of the day (owner, DL-113): drag its handle onto a meal, or tap the handle and
 * choose the meal from a list (the way for VoiceOver and the keyboard, NFR-9). Only the day changes; the plan and
 * what is logged for the item stay as they are. A moved item says which meal it came from, and moves back the same
 * way.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PlacedItem } from '../../domain/diary/arrange';
import type { Meal } from '../../domain/plan/plan';
import type { DiaryDay } from '../../domain/shared/diaryDay';
import { useServices } from '../app/services';
import { useI18n } from '../i18n/I18nProvider';

/** How far the finger goes before a press becomes a drag, in CSS pixels. */
const DRAG_START = 6;
/** Near the top or bottom of the screen, the page scrolls while dragging. */
const EDGE = 90;

/** The meal card under a point, by its `data-meal-key`. */
const mealAt = (x: number, y: number): HTMLElement | null =>
  (document.elementFromPoint(x, y)?.closest('[data-meal-key]') as HTMLElement | null) ?? null;

export function MovableItem(props: {
  day: DiaryDay;
  item: PlacedItem;
  /** The meal the item is shown in on the day */
  placedIn: Meal;
  meals: readonly Meal[];
  name: string;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const { diary } = useServices();
  const { item, placedIn } = props;
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const ghost = useRef<HTMLDivElement>(null);
  const press = useRef<{ id: number; x: number; y: number; dragging: boolean } | null>(null);
  const target = useRef<HTMLElement | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const frame = useRef<number | null>(null);
  const justDragged = useRef(false);
  const moved = item.home.key !== placedIn.key;

  const move = (toMealKey: string) => {
    setOpen(false);
    if (toMealKey !== placedIn.key)
      void diary.moveItem(props.day, { fromMealKey: item.home.key, componentKey: item.component.key }, toMealKey);
  };

  const mark = (el: HTMLElement | null) => {
    if (target.current === el) return;
    target.current?.classList.remove('drop-target');
    target.current = el;
    el?.classList.add('drop-target');
  };

  // While dragging, the page scrolls by itself near the top and bottom of the screen.
  const scrollLoop = () => {
    const y = pointer.current.y;
    const speed =
      y < EDGE ? -(EDGE - y) / 4 : y > window.innerHeight - EDGE ? (y - (window.innerHeight - EDGE)) / 4 : 0;
    if (speed !== 0) window.scrollBy(0, speed);
    frame.current = requestAnimationFrame(scrollLoop);
  };

  const stop = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    mark(null);
    setDragging(false);
    document.body.classList.remove('dragging-item');
    press.current = null;
  };
  // Leaving the screen in the middle of a drag leaves nothing behind.
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      document.body.classList.remove('dragging-item');
    },
    [],
  );

  return (
    <div className={`movable${dragging ? ' lifted' : ''}`}>
      <div className="movable-body">
        {moved && <p className="moved-from muted small-print">{t('today.move.from', { meal: item.home.name })}</p>}
        {props.children}
        {open && (
          <div className="move-menu" role="group" aria-label={t('today.move.menu', { item: props.name })}>
            <span className="muted small-print">{t('today.move.to')}</span>
            {props.meals
              .filter((m) => m.key !== placedIn.key)
              .map((m) => (
                <button key={m.key} type="button" className="secondary small" onClick={() => move(m.key)}>
                  {m.key === item.home.key ? t('today.move.back', { meal: m.name }) : m.name}
                </button>
              ))}
            <button type="button" className="link-button small-print" onClick={() => setOpen(false)}>
              {t('review.cancel')}
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        className="move-handle"
        aria-label={t('today.move.handle', { item: props.name })}
        aria-expanded={open}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (!p || p.id !== e.pointerId) return;
          if (!p.dragging) {
            if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_START) return;
            p.dragging = true;
            setOpen(false);
            setDragging(true);
            document.body.classList.add('dragging-item');
            frame.current = requestAnimationFrame(scrollLoop);
          }
          pointer.current = { x: e.clientX, y: e.clientY };
          // The ghost follows the finger in screen pixels, so it is placed from the left whatever the direction.
          if (ghost.current) ghost.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
          mark(mealAt(e.clientX, e.clientY));
        }}
        onPointerUp={(e) => {
          const p = press.current;
          if (!p || p.id !== e.pointerId) return;
          if (p.dragging) {
            justDragged.current = true;
            const to = mealAt(e.clientX, e.clientY)?.dataset.mealKey;
            if (to) move(to);
          }
          stop();
        }}
        onPointerCancel={stop}
        onClick={() => {
          // The click that ends a drag is not a tap.
          if (justDragged.current) {
            justDragged.current = false;
            return;
          }
          setOpen(!open);
        }}
      >
        <svg viewBox="0 0 12 20" width="12" height="20" aria-hidden="true">
          {[3, 10, 17].flatMap((y) => [3, 9].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.8" />))}
        </svg>
      </button>
      {dragging && (
        <div
          ref={(el) => {
            ghost.current = el;
            if (el) el.style.transform = `translate(${pointer.current.x}px, ${pointer.current.y}px)`;
          }}
          className="drag-ghost"
          aria-hidden="true"
        >
          {props.name}
        </div>
      )}
    </div>
  );
}
