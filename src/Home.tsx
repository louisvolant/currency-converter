// src/Home.tsx

import { useCurrency } from './context/CurrencyContext';
import CurrencyLine from './components/CurrencyLine';
import CurrencyAdder from './components/CurrencyAdder';
import { Plus, RefreshCw } from 'lucide-react';
import { CurrencyLine as CurrencyLineType } from './utils/types';
import { useState, useRef, useEffect } from 'react';

function formatCacheAge(timestamp: number | null, now: number): string {
  if (!timestamp) return 'Not updated yet';
  const diffMinutes = Math.floor(Math.max(0, now - timestamp) / 60_000);
  if (diffMinutes < 1) return 'Updated just now';
  if (diffMinutes < 60) return `Updated ${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Updated ${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `Updated ${diffDays}d ago`;
}

// DnD Kit Imports
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  TouchSensor,
  DragEndEvent
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';

export default function Home() {
  const {
    currencyLines,
    reorderCurrencies,
    ratesUpdatedAt,
    isRefreshingRates,
    ratesError,
    refreshRates,
  } = useCurrency();
  const [showAdder, setShowAdder] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const topRef = useRef<HTMLDivElement>(null);

  // Refresh the relative cache age label every minute
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  // Configure sensors for Mobile PWA (Touch) and Desktop (Pointer)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), // Prevents accidental drags on click
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }), // Long press for mobile
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = currencyLines.findIndex((item) => item.id === active.id);
      const newIndex = currencyLines.findIndex((item) => item.id === over.id);

      // Safety: Do not allow moving anything to index 0 (EUR position)
      // and do not allow moving index 0 (EUR) itself
      if (oldIndex === 0 || newIndex === 0) return;

      reorderCurrencies(oldIndex, newIndex);
    }
  };

  useEffect(() => {
    if (showAdder && topRef.current) {
      topRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [showAdder]);

  return (
    <main className="min-h-screen p-4 md:p-8 text-gray-900 dark:text-white transition-colors duration-300">
      <div ref={topRef} />

      <div className="max-w-xl mx-auto">
        <div className="mb-6 border-b pb-3 border-gray-200 dark:border-gray-700">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-semibold text-gray-900 dark:text-white">
              Your Currencies
            </h2>
            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
              <span
                title={ratesUpdatedAt ? new Date(ratesUpdatedAt).toLocaleString() : undefined}
                data-testid="rates-cache-age"
              >
                {formatCacheAge(ratesUpdatedAt, now)}
              </span>
              <button
                type="button"
                onClick={() => void refreshRates()}
                disabled={isRefreshingRates}
                aria-label="Refresh exchange rates"
                className="inline-flex items-center gap-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2.5 py-1 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-60 transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingRates ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>
          {ratesError && (
            <p role="alert" className="mt-2 text-xs text-amber-700 dark:text-amber-400">
              {ratesError}
            </p>
          )}
        </div>

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={currencyLines.map(c => c.id)}
            strategy={verticalListSortingStrategy}
          >
            {currencyLines.map((currency: CurrencyLineType) => (
              <CurrencyLine
                key={currency.id}
                currency={currency}
                disabled={currency.isBase} // Custom prop to disable drag for EUR
              />
            ))}
          </SortableContext>
        </DndContext>

        <div className="mt-6">
          {!showAdder ? (
            <button
              onClick={() => setShowAdder(true)}
              className="w-full flex items-center justify-center gap-2 py-4 text-lg font-medium text-white bg-blue-600 dark:bg-blue-700 rounded-xl hover:bg-blue-700 dark:hover:bg-blue-800 transition shadow-lg"
            >
              <Plus className="w-6 h-6" />
              Add Currency
            </button>
          ) : (
            <CurrencyAdder onClose={() => setShowAdder(false)} />
          )}
        </div>
      </div>
    </main>
  );
}