import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { erpApi, erpTokens } from '../lib/api.js';

export const COUNTRIES = [
  { code: 'IN', name: 'India', currency: 'INR', locale: 'en-IN' },
  { code: 'US', name: 'United States', currency: 'USD', locale: 'en-US' },
  { code: 'GB', name: 'United Kingdom', currency: 'GBP', locale: 'en-GB' },
  { code: 'AE', name: 'United Arab Emirates', currency: 'AED', locale: 'en-AE' },
  { code: 'SA', name: 'Saudi Arabia', currency: 'SAR', locale: 'en-SA' },
  { code: 'EU', name: 'European Union', currency: 'EUR', locale: 'de-DE' },
  { code: 'SG', name: 'Singapore', currency: 'SGD', locale: 'en-SG' },
  { code: 'MY', name: 'Malaysia', currency: 'MYR', locale: 'en-MY' },
  { code: 'AU', name: 'Australia', currency: 'AUD', locale: 'en-AU' },
  { code: 'CA', name: 'Canada', currency: 'CAD', locale: 'en-CA' },
  { code: 'JP', name: 'Japan', currency: 'JPY', locale: 'ja-JP' },
  { code: 'BD', name: 'Bangladesh', currency: 'BDT', locale: 'en-BD' },
  { code: 'NP', name: 'Nepal', currency: 'NPR', locale: 'en-NP' },
];

export const CURRENCIES = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee (INR)', locale: 'en-IN', decimals: 2 },
  { code: 'USD', symbol: '$', name: 'US Dollar (USD)', locale: 'en-US', decimals: 2 },
  { code: 'GBP', symbol: '£', name: 'British Pound (GBP)', locale: 'en-GB', decimals: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro (EUR)', locale: 'de-DE', decimals: 2 },
  { code: 'AED', symbol: 'د.إ ', name: 'UAE Dirham (AED)', locale: 'en-AE', decimals: 2 },
  { code: 'SAR', symbol: '﷼ ', name: 'Saudi Riyal (SAR)', locale: 'en-SA', decimals: 2 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar (SGD)', locale: 'en-SG', decimals: 2 },
  { code: 'MYR', symbol: 'RM ', name: 'Malaysian Ringgit (MYR)', locale: 'en-MY', decimals: 2 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar (AUD)', locale: 'en-AU', decimals: 2 },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar (CAD)', locale: 'en-CA', decimals: 2 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen (JPY)', locale: 'ja-JP', decimals: 0 },
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka (BDT)', locale: 'en-BD', decimals: 2 },
  { code: 'NPR', symbol: '₨', name: 'Nepalese Rupee (NPR)', locale: 'en-NP', decimals: 2 },
];

export const LANGUAGES = [
  { code: 'en', name: 'English', dir: 'ltr' },
  { code: 'hi', name: 'हिन्दी (Hindi)', dir: 'ltr' },
  { code: 'mr', name: 'मराठी (Marathi)', dir: 'ltr' },
  { code: 'gu', name: 'ગુજરાતી (Gujarati)', dir: 'ltr' },
  { code: 'ta', name: 'தமிழ் (Tamil)', dir: 'ltr' },
  { code: 'ar', name: 'العربية (Arabic)', dir: 'rtl' },
  { code: 'es', name: 'Español (Spanish)', dir: 'ltr' },
  { code: 'fr', name: 'Français (French)', dir: 'ltr' },
];

const TRANSLATIONS = {
  en: {
    'nav.dashboard': 'Dashboard',
    'nav.pos': 'POS',
    'nav.sales': 'Sales',
    'nav.products': 'Products',
    'nav.barcode': 'Barcode & Labels',
    'nav.inventory': 'Stock & Inventory',
    'nav.purchases': 'Purchases',
    'nav.catBrands': 'Categories & Brands',
    'nav.customers': 'Customers',
    'nav.suppliers': 'Suppliers',
    'nav.accounting': 'Profit & Loss / Accounts',
    'nav.reports': 'Reports & GST',
    'nav.industry': 'Industry Module',
    'nav.communication': 'Communication',
    'nav.staff': 'Staff & Roles',
    'nav.invoiceDesigner': 'Invoice Designer',
    'nav.forms': 'Form Builder',
    'nav.firms': 'Firm Details',
    'nav.settings': 'Settings',
    'common.signOut': 'Sign out',
    'common.firm': 'Firm',
    'common.branch': 'Branch',
    'common.allFirms': 'All Firms',
    'settings.title': 'ERP Settings',
    'settings.subtitle': 'Customize language, country, currency, appearance theme and account security',
    'settings.localeTitle': 'Language, Country & Currency',
    'settings.language': 'Language',
    'settings.country': 'Country / Region',
    'settings.currency': 'Currency',
    'settings.saveLocale': 'Save Regional Settings',
  },
  hi: {
    'nav.dashboard': 'डैशबोर्ड',
    'nav.pos': 'पीओएस (POS)',
    'nav.sales': 'बिक्री (Sales)',
    'nav.products': 'उत्पाद (Products)',
    'nav.barcode': 'बारकोड और लेबल',
    'nav.inventory': 'स्टॉक और इन्वेंटरी',
    'nav.purchases': 'खरीद (Purchases)',
    'nav.catBrands': 'श्रेणियाँ और ब्रांड',
    'nav.customers': 'ग्राहक',
    'nav.suppliers': 'आपूर्तिकर्ता',
    'nav.accounting': 'लाभ-हानि और खाते',
    'nav.reports': 'रिपोर्ट और जीएसटी',
    'nav.industry': 'इंडस्ट्री मॉड्यूल',
    'nav.communication': 'संपर्क',
    'nav.staff': 'स्टाफ और भूमिकाएँ',
    'nav.invoiceDesigner': 'इनवॉइस डिज़ाइनर',
    'nav.forms': 'फॉर्म बिल्डर',
    'nav.firms': 'फर्म विवरण',
    'nav.settings': 'सेटिंग्स',
    'common.signOut': 'साइन आउट',
    'common.firm': 'फर्म',
    'common.branch': 'शाखा',
    'common.allFirms': 'सभी फर्म',
    'settings.title': 'ERP सेटिंग्स',
    'settings.subtitle': 'भाषा, देश, मुद्रा, थीम और सुरक्षा अनुकूलित करें',
    'settings.localeTitle': 'भाषा, देश और मुद्रा',
    'settings.language': 'भाषा',
    'settings.country': 'देश / क्षेत्र',
    'settings.currency': 'मुद्रा',
    'settings.saveLocale': 'क्षेत्रीय सेटिंग्स सहेजें',
  },
  mr: {
    'nav.dashboard': 'डॅशबोर्ड',
    'nav.pos': 'पीओएस (POS)',
    'nav.sales': 'विक्री (Sales)',
    'nav.products': 'उत्पादने (Products)',
    'nav.barcode': 'बारकोड आणि लेबल्स',
    'nav.inventory': 'स्टॉक आणि इन्व्हेंटरी',
    'nav.purchases': 'खरेदी (Purchases)',
    'nav.catBrands': 'वर्ग आणि ब्रँड',
    'nav.customers': 'ग्राहक',
    'nav.suppliers': 'पुरवठादार',
    'nav.accounting': 'नफा-तोटा आणि हिशोब',
    'nav.reports': 'अहवाल आणि जीएसटी',
    'nav.industry': 'इंडस्ट्री मॉड्यूल',
    'nav.communication': 'संवाद',
    'nav.staff': 'कर्मचारी आणि भूमिका',
    'nav.invoiceDesigner': 'इनव्हॉइस डिझायनर',
    'nav.forms': 'फॉर्म बिल्डर',
    'nav.firms': 'फर्म तपशील',
    'nav.settings': 'सेटिंग्ज',
    'common.signOut': 'साइन आउट',
    'common.firm': 'फर्म',
    'common.branch': 'शाखा',
    'common.allFirms': 'सर्व फर्म्स',
    'settings.title': 'ERP सेटिंग्ज',
    'settings.subtitle': 'भाषा, देश, चलन, थीम आणि सुरक्षा सेट करा',
    'settings.localeTitle': 'भाषा, देश आणि चलन',
    'settings.language': 'भाषा',
    'settings.country': 'देश / प्रदेश',
    'settings.currency': 'चलन',
    'settings.saveLocale': 'सेटिंग्ज जतन करा',
  },
  gu: {
    'nav.dashboard': 'ડેશબોર્ડ',
    'nav.pos': 'પીઓએસ (POS)',
    'nav.sales': 'વેચાણ',
    'nav.products': 'ઉત્પાદનો',
    'nav.barcode': 'બારકોડ અને લેબલ',
    'nav.inventory': 'સ્ટોક અને ઇન્વેન્ટરી',
    'nav.purchases': 'ખરીદી',
    'nav.catBrands': 'કેટેગરી અને બ્રાન્ડ',
    'nav.customers': 'ગ્રાહકો',
    'nav.suppliers': 'સપ્લાયર્સ',
    'nav.accounting': 'નફો-નુકસાન અને ખાતા',
    'nav.reports': 'રિપોર્ટ્સ અને GST',
    'nav.industry': 'ઇન્ડસ્ટ્રી મોડ્યુલ',
    'nav.communication': 'સંવાદ',
    'nav.staff': 'સ્ટાફ અને રોલ્સ',
    'nav.invoiceDesigner': 'ઇન્વોઇસ ડિઝાઇનર',
    'nav.forms': 'ફોર્મ બિલ્ડર',
    'nav.firms': 'ફર્મ વિગતો',
    'nav.settings': 'સેટિંગ્સ',
    'common.signOut': 'સાઇન આઉટ',
    'common.firm': 'ફર્મ',
    'common.branch': 'બ્રાન્ચ',
    'common.allFirms': 'બધી ફર્મ્સ',
    'settings.title': 'ERP સેટિંગ્સ',
    'settings.subtitle': 'ભાષા, દેશ, ચલણ અને થીમ સેટ કરો',
    'settings.localeTitle': 'ભાષા, દેશ અને ચલણ',
    'settings.language': 'ભાષા',
    'settings.country': 'દેશ / પ્રદેશ',
    'settings.currency': 'ચલણ',
    'settings.saveLocale': 'સેટિંગ્સ સાચવો',
  },
  ta: {
    'nav.dashboard': 'டாஷ்போர்டு',
    'nav.pos': 'விற்பனை முனையம் (POS)',
    'nav.sales': 'விற்பனை',
    'nav.products': 'பொருட்கள்',
    'nav.barcode': 'பார்கோடு & லேபிள்',
    'nav.inventory': 'சரக்கு & இருப்பு',
    'nav.purchases': 'கொள்முதல்',
    'nav.catBrands': 'வகைகள் & பிராண்டுகள்',
    'nav.customers': 'வாடிக்கையாளர்கள்',
    'nav.suppliers': 'சப்ளையர்கள்',
    'nav.accounting': 'லாப நஷ்டம் & கணக்குகள்',
    'nav.reports': 'அறிக்கைகள் & GST',
    'nav.industry': 'தொழில் தொகுதி',
    'nav.communication': 'தொடர்பு',
    'nav.staff': 'ஊழியர்கள் & பொறுப்புகள்',
    'nav.invoiceDesigner': 'விலைப்பட்டியல் வடிவமைப்பு',
    'nav.forms': 'படிவ உருவாக்கி',
    'nav.firms': 'நிறுவன விவரங்கள்',
    'nav.settings': 'அமைப்புகள்',
    'common.signOut': 'வெளியேறு',
    'common.firm': 'நிறுவனம்',
    'common.branch': 'கிளை',
    'common.allFirms': 'அனைத்து நிறுவனங்கள்',
    'settings.title': 'ERP அமைப்புகள்',
    'settings.subtitle': 'மொழி, நாடு, நாணயம் மற்றும் தீம் அமைக்கவும்',
    'settings.localeTitle': 'மொழி, நாடு & நாணயம்',
    'settings.language': 'மொழி',
    'settings.country': 'நாடு / பிராந்தியம்',
    'settings.currency': 'நாணயம்',
    'settings.saveLocale': 'அமைப்புகளை சேமி',
  },
  ar: {
    'nav.dashboard': 'لوحة التحكم',
    'nav.pos': 'نقطة البيع (POS)',
    'nav.sales': 'المبيعات',
    'nav.products': 'المنتجات',
    'nav.barcode': 'الباركود والملصقات',
    'nav.inventory': 'المخزون والجرد',
    'nav.purchases': 'المشتريات',
    'nav.catBrands': 'الفئات والعلامات التجارية',
    'nav.customers': 'العملاء',
    'nav.suppliers': 'الموردون',
    'nav.accounting': 'الأرباح والخسائر والحسابات',
    'nav.reports': 'التقارير والضرائب',
    'nav.industry': 'وحدة الصناعة',
    'nav.communication': 'التواصل',
    'nav.staff': 'الموظفون والصلاحيات',
    'nav.invoiceDesigner': 'مصمم الفواتير',
    'nav.forms': 'منشئ النماذج',
    'nav.firms': 'تفاصيل الشركة',
    'nav.settings': 'الإعدادات',
    'common.signOut': 'تسجيل الخروج',
    'common.firm': 'الشركة',
    'common.branch': 'الفرع',
    'common.allFirms': 'جميع الشركات',
    'settings.title': 'إعدادات النظام',
    'settings.subtitle': 'تخصيص اللغة والدولة والعملة والمظهر والأمان',
    'settings.localeTitle': 'اللغة والدولة والعملة',
    'settings.language': 'اللغة',
    'settings.country': 'الدولة / المنطقة',
    'settings.currency': 'العملة',
    'settings.saveLocale': 'حفظ الإعدادات الإقليمية',
  },
  es: {
    'nav.dashboard': 'Panel',
    'nav.pos': 'Punto de Venta (POS)',
    'nav.sales': 'Ventas',
    'nav.products': 'Productos',
    'nav.barcode': 'Códigos y Etiquetas',
    'nav.inventory': 'Stock e Inventario',
    'nav.purchases': 'Compras',
    'nav.catBrands': 'Categorías y Marcas',
    'nav.customers': 'Clientes',
    'nav.suppliers': 'Proveedores',
    'nav.accounting': 'Ganancias y Cuentas',
    'nav.reports': 'Reportes e Impuestos',
    'nav.industry': 'Módulo de Industria',
    'nav.communication': 'Comunicación',
    'nav.staff': 'Personal y Roles',
    'nav.invoiceDesigner': 'Diseñador de Facturas',
    'nav.forms': 'Constructor de Formularios',
    'nav.firms': 'Datos de Empresa',
    'nav.settings': 'Configuración',
    'common.signOut': 'Cerrar sesión',
    'common.firm': 'Empresa',
    'common.branch': 'Sucursal',
    'common.allFirms': 'Todas las Empresas',
    'settings.title': 'Configuración ERP',
    'settings.subtitle': 'Personaliza idioma, país, moneda, tema y seguridad',
    'settings.localeTitle': 'Idioma, País y Moneda',
    'settings.language': 'Idioma',
    'settings.country': 'País / Región',
    'settings.currency': 'Moneda',
    'settings.saveLocale': 'Guardar Configuración Regional',
  },
  fr: {
    'nav.dashboard': 'Tableau de bord',
    'nav.pos': 'Caisse (POS)',
    'nav.sales': 'Ventes',
    'nav.products': 'Produits',
    'nav.barcode': 'Codes-barres & Étiquettes',
    'nav.inventory': 'Stock & Inventaire',
    'nav.purchases': 'Achats',
    'nav.catBrands': 'Catégories & Marques',
    'nav.customers': 'Clients',
    'nav.suppliers': 'Fournisseurs',
    'nav.accounting': 'Résultats & Comptes',
    'nav.reports': 'Rapports & Taxes',
    'nav.industry': 'Module Métier',
    'nav.communication': 'Communication',
    'nav.staff': 'Équipe & Rôles',
    'nav.invoiceDesigner': 'Éditeur de Factures',
    'nav.forms': 'Constructeur de Formulaires',
    'nav.firms': 'Entreprise',
    'nav.settings': 'Paramètres',
    'common.signOut': 'Déconnexion',
    'common.firm': 'Entreprise',
    'common.branch': 'Succursale',
    'common.allFirms': 'Toutes les Entreprises',
    'settings.title': 'Paramètres ERP',
    'settings.subtitle': 'Langue, pays, devise, thème et sécurité du compte',
    'settings.localeTitle': 'Langue, Pays et Devise',
    'settings.language': 'Langue',
    'settings.country': 'Pays / Région',
    'settings.currency': 'Devise',
    'settings.saveLocale': 'Enregistrer les paramètres',
  },
};

const STORAGE_KEY = 'sb_erp_locale_v1';
const DEFAULT_LOCALE = { language: 'en', country: 'IN', currency: 'INR' };

let activeCurrencyConfig = CURRENCIES[0];

export function formatMoney(n) {
  const cfg = activeCurrencyConfig || CURRENCIES[0];
  return `${cfg.symbol}${Number(n || 0).toLocaleString(cfg.locale, {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  })}`;
}

const LocaleContext = createContext(null);

export function LocaleProvider({ children }) {
  const [locale, setLocaleState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? { ...DEFAULT_LOCALE, ...JSON.parse(saved) } : DEFAULT_LOCALE;
    } catch {
      return DEFAULT_LOCALE;
    }
  });

  useEffect(() => {
    if (!erpTokens.getAccess()) return;
    erpApi('/custom-fields/locale')
      .then((d) => {
        if (d?.language && d?.currency) {
          setLocaleState(d);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const cur = CURRENCIES.find((c) => c.code === locale.currency) || CURRENCIES[0];
    activeCurrencyConfig = cur;
    const langMeta = LANGUAGES.find((l) => l.code === locale.language) || LANGUAGES[0];
    document.documentElement.lang = langMeta.code;
    document.documentElement.dir = langMeta.dir;
  }, [locale]);

  const setLocale = (patch) => {
    setLocaleState((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const t = useMemo(() => {
    const dict = TRANSLATIONS[locale.language] || TRANSLATIONS.en;
    return (key, fallback) => dict[key] || TRANSLATIONS.en[key] || fallback || key;
  }, [locale.language]);

  const currencyMeta = useMemo(
    () => CURRENCIES.find((c) => c.code === locale.currency) || CURRENCIES[0],
    [locale.currency],
  );

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t, currencyMeta, formatMoney }}>
      {children}
    </LocaleContext.Provider>
  );
}

export const useLocale = () => useContext(LocaleContext);
