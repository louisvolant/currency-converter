// src/context/CurrencyContext.tsx

import React, { createContext, useState, useContext, useEffect, useCallback, useRef, ReactNode } from 'react';
import { CurrencyLine, CurrencyContextType, CachedRates, RatePoint } from '../utils/types';
import {
  fetchExchangeRatesFawazahmed0,
  fetchHistoricalRatesFrankfurter,
} from '@/lib/api';
import { arrayMove } from '@dnd-kit/sortable';
import {
  loadCurrencyLines,
  saveCurrencyLines,
  loadRatesCache,
  saveRatesCache,
  loadHistoryCache,
  saveHistoryCache,
} from '@/lib/currencyDB';

// Initialize the context with undefined or null, and use a type assertion
const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

// Initial state for the currency lines (EUR is the base)
const initialCurrencyLines: CurrencyLine[] = [
  { id: 1, code: 'EUR', value: 1.00, isBase: true },
];

export const CurrencyProvider = ({ children }: { children: ReactNode }) => {
  // 1. Dark Mode State
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    // Read initial theme lazily to avoid a cascading setState in an effect.
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const savedTheme = window.localStorage.getItem('theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    return savedTheme === 'dark' || (!savedTheme && prefersDark);
  });
  // Keep the document class in sync with the theme state.
  useEffect(() => {
    const classList = document.documentElement.classList;
    if (isDarkMode) {
      classList.add('dark');
    } else {
      classList.remove('dark');
    }
  }, [isDarkMode]);

  // Toggle Function
  const toggleDarkMode = () => {
    setIsDarkMode((prev) => {
      const newMode = !prev;
      if (newMode) {
        document.documentElement.classList.add('dark');
        localStorage.setItem('theme', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('theme', 'light');
      }
      return newMode;
    });
  };

  // 2. Currency State
  const [currencyLines, setCurrencyLines] = useState<CurrencyLine[]>(initialCurrencyLines);
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>({});
  const [availableCurrencies, setAvailableCurrencies] = useState<string[]>([]);
  const [currencyNames, setCurrencyNames] = useState<Record<string, string>>({});
  const [rateHistory, setRateHistory] = useState<Record<string, RatePoint[]>>({});
  const [historyTimestamp, setHistoryTimestamp] = useState<number | null>(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [ratesUpdatedAt, setRatesUpdatedAt] = useState<number | null>(null);
  const [isRefreshingRates, setIsRefreshingRates] = useState(false);
  const [ratesError, setRatesError] = useState<string | null>(null);
  const isRefreshingRef = useRef(false);
  const attemptedHistoryCodesRef = useRef<Set<string>>(new Set());
  const currencyLinesRef = useRef<CurrencyLine[]>(initialCurrencyLines);

  // New State: specific flag to track if we have loaded from IndexedDB yet
  const [isInitialized, setIsInitialized] = useState(false);

  // --- 3. PERSISTENCE LOGIC (Load & Save via IndexedDB) ---

  // A. LOAD STATE ON MOUNT
  useEffect(() => {
    const loadFromDB = async () => {
      const savedLines = await loadCurrencyLines();
      if (savedLines && Array.isArray(savedLines) && savedLines.length > 0) {
        setCurrencyLines(savedLines);
      }
      setIsInitialized(true);
    };

    loadFromDB();
  }, []);

  // Keep a ref to latest currency lines for manual refresh callbacks
  useEffect(() => {
    currencyLinesRef.current = currencyLines;
  }, [currencyLines]);

  // B. SAVE STATE ON CHANGE (IndexedDB)
  useEffect(() => {
    const saveToDB = async () => {
      if (!isInitialized) return;
      await saveCurrencyLines(currencyLines);
    };
    saveToDB();
  }, [currencyLines, isInitialized]);

  // --- 4. Fetch Exchange Rates (IndexedDB + 24h TTL + Manual Refresh) ---
  const applyRates = useCallback((ratesData: Record<string, number>, namesData: Record<string, string>, timestamp: number) => {
    setExchangeRates(ratesData);
    setCurrencyNames(namesData);
    setAvailableCurrencies(Object.keys(ratesData).sort());
    setRatesUpdatedAt(timestamp);

    // Recalculate non-base lines against the current EUR value when fresh rates arrive
    setCurrencyLines((prevLines) => {
      const baseValue = prevLines.find((line) => line.isBase)?.value ?? 1;
      return prevLines.map((line) => {
        if (line.isBase || !ratesData[line.code]) return line;
        return {
          ...line,
          value: parseFloat((baseValue * ratesData[line.code]).toFixed(4)),
        };
      });
    });
  }, []);

  const fetchFreshRates = useCallback(async (showSpinner: boolean) => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    if (showSpinner) setIsRefreshingRates(true);
    setRatesError(null);

    try {
      const apiData = await fetchExchangeRatesFawazahmed0();
      if (Object.keys(apiData.rates).length > 0) {
        const now = Date.now();
        const newCache: CachedRates = {
          timestamp: now,
          rates: apiData.rates,
          names: apiData.names,
        };
        await saveRatesCache(newCache);
        applyRates(apiData.rates, apiData.names, now);
      }
    } catch (error) {
      console.error('Failed to fetch fresh rates (keeping cached rates if available).', error);
      setRatesError('Unable to refresh rates. Showing cached data.');
    } finally {
      isRefreshingRef.current = false;
      if (showSpinner) setIsRefreshingRates(false);
    }
  }, [applyRates]);

  // --- 4b. Fetch 30-day Historical Rates (Frankfurter, batched + IndexedDB 24h TTL) ---
  const fetchHistoryForCodes = useCallback(async (codes: string[], force = false) => {
    const uniqueCodes = Array.from(
      new Set(codes.map((c) => c.toUpperCase()).filter((c) => c !== 'EUR'))
    );
    if (uniqueCodes.length === 0) return;

    const targetCodes = force
      ? uniqueCodes
      : uniqueCodes.filter((code) => !attemptedHistoryCodesRef.current.has(code));
    if (targetCodes.length === 0) return;

    targetCodes.forEach((code) => attemptedHistoryCodesRef.current.add(code));

    try {
      const fetched = await fetchHistoricalRatesFrankfurter(targetCodes, 30);
      if (Object.keys(fetched).length === 0) return;

      const now = Date.now();
      setHistoryTimestamp(now);
      setRateHistory((prev) => {
        const merged = { ...prev, ...fetched };
        void saveHistoryCache({ timestamp: now, series: merged });
        return merged;
      });
    } catch (error) {
      // Allow retrying later when back online
      targetCodes.forEach((code) => attemptedHistoryCodesRef.current.delete(code));
      console.error('Failed to fetch 30-day history from Frankfurter.', error);
    }
  }, []);

  useEffect(() => {
    const loadHistory = async () => {
      const cached = await loadHistoryCache();
      if (cached && cached.series) {
        setRateHistory(cached.series);
        setHistoryTimestamp(cached.timestamp);
      }
      setHistoryLoaded(true);
    };
    void loadHistory();
  }, []);

  useEffect(() => {
    if (!isInitialized || !historyLoaded) return;
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    const isFresh = historyTimestamp !== null && Date.now() - historyTimestamp < ONE_DAY_MS;
    const nonBaseCodes = currencyLines.filter((l) => !l.isBase).map((l) => l.code);
    const codesToFetch = (
      isFresh ? nonBaseCodes.filter((code) => !rateHistory[code]) : nonBaseCodes
    ).filter((code) => !attemptedHistoryCodesRef.current.has(code));

    if (codesToFetch.length === 0) return;
    let cancelled = false;
    codesToFetch.forEach((code) => attemptedHistoryCodesRef.current.add(code));

    void fetchHistoricalRatesFrankfurter(codesToFetch, 30)
      .then((fetched) => {
        if (cancelled || Object.keys(fetched).length === 0) return;
        const now = Date.now();
        setHistoryTimestamp(now);
        setRateHistory((prev) => {
          const merged = { ...prev, ...fetched };
          void saveHistoryCache({ timestamp: now, series: merged });
          return merged;
        });
      })
      .catch((error) => {
        codesToFetch.forEach((code) => attemptedHistoryCodesRef.current.delete(code));
        console.error('Failed to fetch 30-day history from Frankfurter.', error);
      });

    return () => {
      cancelled = true;
    };
  }, [currencyLines, isInitialized, historyLoaded, historyTimestamp, rateHistory]);

  const refreshRates = useCallback(async () => {
    const nonBaseCodes = currencyLinesRef.current.filter((l) => !l.isBase).map((l) => l.code);
    await Promise.all([
      fetchFreshRates(true),
      nonBaseCodes.length > 0 ? fetchHistoryForCodes(nonBaseCodes, true) : Promise.resolve(),
    ]);
  }, [fetchFreshRates, fetchHistoryForCodes]);

  useEffect(() => {
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;

    const loadAndFetchRates = async () => {
      let isCacheValid = false;

      const cached = await loadRatesCache();
      if (cached && Object.keys(cached.rates).length > 0) {
        applyRates(cached.rates, cached.names, cached.timestamp);
        if (Date.now() - cached.timestamp < ONE_DAY_MS) {
          isCacheValid = true;
        }
      }

      if (!isCacheValid) {
        await fetchFreshRates(true);
      }
    };

    loadAndFetchRates();
  }, [applyRates, fetchFreshRates]);

  // --- 5. Action Functions ---
  const addCurrencyLine = (code?: string) => {
    // Use provided code, or default to USD if available, otherwise pick the first available currency
    const newCode = code || (availableCurrencies.includes('USD') ? 'USD' : (availableCurrencies[0] || 'USD'));

    // Check for duplicate to prevent adding the same currency twice
    if (currencyLines.some(line => line.code === newCode)) {
      console.warn(`Currency ${newCode} is already added. Skipping duplicate.`);
      return;
    }

    // Ensure unique ID
    const newId = currencyLines.length > 0 ? Math.max(...currencyLines.map(c => c.id)) + 1 : 1;

    // Calculate initial value based on EUR (assuming EUR line is always present)
    const baseEuroValue = currencyLines.find(line => line.isBase)?.value || 1.00;
    const rate = exchangeRates[newCode] || 1;
    const initialValue = baseEuroValue * rate;

    setCurrencyLines(prev => [
      ...prev,
      { id: newId, code: newCode, value: parseFloat(initialValue.toFixed(4)), isBase: false },
    ]);
  };

  // 5. Main Conversion Function
  const updateValue = (id: number, newValueString: string) => {
    const newValue = parseFloat(newValueString) || 0;
    const lines = [...currencyLines];
    const updatedLineIndex = lines.findIndex(line => line.id === id);
    if (updatedLineIndex === -1) return;

    // Update the edited line's value
    lines[updatedLineIndex].value = newValue;
    const editedLine = lines[updatedLineIndex];

    // 1. Determine the value in EUR based on the edited line
    let valueInEUR: number;

    if (editedLine.isBase) {
      // If editing EUR (base), EUR value is the new value
      valueInEUR = editedLine.value;
    } else {
      // If editing another currency, calculate its EUR equivalent
      const rateToEUR = 1 / (exchangeRates[editedLine.code] || 1); // Use 1 as fallback
      valueInEUR = editedLine.value * rateToEUR;
    }

    // 2. Update all other lines
    lines.forEach(line => {
      if (line.id !== id) {
        if (line.isBase) {
          // If it's EUR, set to the calculated EUR value
          line.value = valueInEUR;
        } else {
          // Apply the conversion rate from EUR
          const rateFromEUR = exchangeRates[line.code] || 1;
          line.value = valueInEUR * rateFromEUR;
        }
      }
      // Round for display purposes
      line.value = parseFloat(line.value.toFixed(4));
    });
    setCurrencyLines(lines);
  };

  // 6. Function to update a currency line's code
    const updateCurrencyCode = (id: number, newCode: string) => {
      setCurrencyLines(prevLines => {
        const lines = [...prevLines];
        const lineIndex = lines.findIndex(line => line.id === id);
        if (lineIndex === -1) return prevLines;

        // 1. Update the code
        lines[lineIndex].code = newCode;

        // 2. Recalculate the value based on the base currency (EUR)
        const baseEuroValue = lines.find(line => line.isBase)?.value || 1.00;

        // Get the new rate for the selected code
        const newRateFromEUR = exchangeRates[newCode] || 1;

        // Calculate the new value for this specific line
        lines[lineIndex].value = parseFloat((baseEuroValue * newRateFromEUR).toFixed(4));

        // IMPORTANT: Since the base value (EUR) hasn't changed, we don't need to recalculate *all* other lines.

        return lines;
      });
    };

  // 7. Function to remove a currency line
  const removeCurrencyLine = (id: number) => {
    setCurrencyLines(prevLines => {
      // Prevent deleting the base currency (EUR)
      if (prevLines.length <= 1) return prevLines;
      return prevLines.filter(line => line.id !== id);
    });
  };

  // 8. Function to be able to reorder currencies
  const reorderCurrencies = (oldIndex: number, newIndex: number) => {
    setCurrencyLines((items) => arrayMove(items, oldIndex, newIndex));
  };


  // The context value, ensuring it matches CurrencyContextType
  const contextValue: CurrencyContextType = {
    isDarkMode,
    toggleDarkMode,
    currencyLines,
    exchangeRates,
    availableCurrencies,
    currencyNames,
    rateHistory,
    ratesUpdatedAt,
    isRefreshingRates,
    ratesError,
    refreshRates,
    addCurrencyLine,
    updateValue,
    updateCurrencyCode,
    removeCurrencyLine,
    reorderCurrencies,
  };

  return (
    <CurrencyContext.Provider value={contextValue}>
      {children}
    </CurrencyContext.Provider>
  );
};

// Custom hook to use the context
export const useCurrency = (): CurrencyContextType => {
  const context = useContext(CurrencyContext);
  if (context === undefined) {
    throw new Error('useCurrency must be used within a CurrencyProvider');
  }
  return context;
};