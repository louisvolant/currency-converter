import { CurrencyProvider } from './context/CurrencyContext';
import ClientThemeWrapper from './components/ClientThemeWrapper';
import Home from './Home';
import Footer from './Footer';

export default function App() {
  return (
    <>
      <header className="bg-gradient-to-r from-blue-600 to-purple-600 dark:from-blue-800 dark:to-purple-800 text-white shadow-md pt-safe-top">
        <div className="container mx-auto px-4 py-4 flex items-center">
          <img
            src="/icon-currency.png"
            alt="Currency Converter Logo"
            width={32}
            height={32}
            className="h-8 w-8 mr-2"
          />
          <h1 className="text-2xl font-bold">Currency Converter</h1>
        </div>
      </header>

      <CurrencyProvider>
        <ClientThemeWrapper>
          <main>
            <Home />
          </main>
          <Footer />
        </ClientThemeWrapper>
      </CurrencyProvider>
    </>
  );
}
