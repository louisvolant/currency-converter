// src/lib/api.ts
import { ISO_FIAT_CURRENCIES } from '../utils/currencyData';
import type { RatePoint } from '../utils/types';

// Define the structure of the response from frankfurter.dev (old API)
interface FrankfurterResponse {
  amount: number;
  base: string;
  date: string;
  rates: Record<string, number>;
}

// Define the structure of the response for the rates from fawazahmed0 (new API)
interface FawazahmedRatesResponse {
  date: string;
  eur: Record<string, number>; // Rates against the base 'eur'
}

// Define the structure for the currencies list (new API)
type FawazahmedCurrenciesListResponse = Record<string, string>;

// --- NEW/UPDATED EXPORT TYPES ---
export interface CurrencyNameMap {
    [code: string]: string; // e.g., 'USD': 'United States Dollar'
}
export interface ExchangeData {
    rates: Record<string, number>;
    names: CurrencyNameMap;
}

// --- FRANKFURTER API FUNCTION ---

/**
 * Fetches the latest exchange rates from the Frankfurter API, using EUR as the base.
 * @returns A promise that resolves to a record of currency codes to their exchange rate relative to EUR.
 */
export async function fetchExchangeRatesFrankFurterDev(): Promise<Record<string, number>> {
    const API_URL = 'https://api.frankfurter.dev/v1/latest?from=EUR';

    try {
        const response = await fetch(API_URL);

        if (!response.ok) {
            throw new Error(`Frankfurter API returned status ${response.status}: ${response.statusText}`);
        }

        const data: FrankfurterResponse = await response.json();

        return {
            ...data.rates,
            [data.base]: 1, // Ensure EUR is present with rate 1
        };

    } catch (error) {
        console.error("Error fetching rates from Frankfurter:", error);
        throw error;
    }
}


interface FrankfurterSeriesResponse {
  amount: number;
  base: string;
  start_date: string;
  end_date: string;
  rates: Record<string, Record<string, number>>;
}

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Fetches 30-day daily exchange rate series from the Frankfurter API (EUR base)
 * in a single batched request. Currencies not covered by ECB/Frankfurter are omitted.
 */
export async function fetchHistoricalRatesFrankfurter(
  symbols: string[],
  days = 30
): Promise<Record<string, RatePoint[]>> {
  const uniqueSymbols = Array.from(
    new Set(symbols.map((code) => code.toUpperCase()).filter((code) => code !== 'EUR'))
  ).sort();

  if (uniqueSymbols.length === 0) return {};

  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);
  const url = `https://api.frankfurter.dev/v1/${formatIsoDate(startDate)}..${formatIsoDate(endDate)}?from=EUR&to=${uniqueSymbols.join(',')}`;

  const response = await fetch(url);
  if (response.status === 404) {
    // Frankfurter returns 404 when none of the requested currencies are supported.
    return {};
  }
  if (!response.ok) {
    throw new Error(`Frankfurter history API returned status ${response.status}: ${response.statusText}`);
  }

  const data: FrankfurterSeriesResponse = await response.json();
  const series: Record<string, RatePoint[]> = {};
  const sortedDates = Object.keys(data.rates || {}).sort();

  for (const date of sortedDates) {
    const dayRates = data.rates[date];
    if (!dayRates) continue;
    for (const [code, rate] of Object.entries(dayRates)) {
      const upper = code.toUpperCase();
      if (!series[upper]) series[upper] = [];
      series[upper].push({ date, rate });
    }
  }

  return series;
}

// --- FAWAZAHMED0 API FUNCTION (NEW) ---

/**
 * Fetches the latest exchange rates and currency names from the Fawazahmed0 API.
 * It filters the results to only include 3-letter codes.
 * FIX: Ensures the currency name is looked up using the correct lowercase key.
 * @returns A promise that resolves to an object containing filtered rates and names.
 */
export async function fetchExchangeRatesFawazahmed0(): Promise<ExchangeData> {
    const RATES_URL = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.json';
    const NAMES_URL = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies.json';

    try {
        // Fetch rates and names in parallel
        const [ratesResponse, namesResponse] = await Promise.all([
            fetch(RATES_URL),
            fetch(NAMES_URL),
        ]);

        if (!ratesResponse.ok) {
            throw new Error(`Fawazahmed0 Rates API returned status ${ratesResponse.status}: ${ratesResponse.statusText}`);
        }
        if (!namesResponse.ok) {
            throw new Error(`Fawazahmed0 Names API returned status ${namesResponse.status}: ${namesResponse.statusText}`);
        }

        const ratesData: FawazahmedRatesResponse = await ratesResponse.json();
        const namesData: FawazahmedCurrenciesListResponse = await namesResponse.json();

        const rawRates = ratesData.eur || {};
        const rawNames = namesData || {};

        const filteredRates: Record<string, number> = {};
        const filteredNames: CurrencyNameMap = {};

        // Iterate over the rates (e.g., 'mad', 'usd')
        for (const [codeLower, rate] of Object.entries(rawRates)) {
            const codeUpper = codeLower.toUpperCase();

            // Filter over the code beeing in the ISO FIAT list
            if (ISO_FIAT_CURRENCIES.has(codeUpper)) {
                filteredRates[codeUpper] = rate;
                filteredNames[codeUpper] = rawNames[codeLower] || codeUpper;
            }
        }

        return {
            rates: filteredRates,
            names: filteredNames
        };

    } catch (error) {
        console.error("Error fetching data from Fawazahmed0:", error);
        throw error;
    }
}