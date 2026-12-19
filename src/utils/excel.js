import * as XLSX from 'xlsx';
import { EXCEL_HEADERS } from '../data/constants';

function toTitleCase(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

function cleanPlaceholder(val) {
  const s = String(val ?? '').trim();
  if (!s || s.toUpperCase() === 'N' || s.toUpperCase() === 'N/A' || s === '-') {
    return '';
  }
  return s;
}

function normalizeVehicleName(raw) {
  const cleaned = cleanPlaceholder(raw);
  if (!cleaned) return '';
  const upper = cleaned.toUpperCase();
  if (upper === 'DZIRE' || upper === 'SWIFT DEZIRE' || upper === 'SWIFT DZIRE') return 'Swift Dzire';
  if (upper === 'CRYSTA' || upper === 'INNOVA CRYSTA') return 'Innova Crysta';
  if (upper === 'WAGENOR' || upper === 'WAGONR' || upper === 'WAGON R') return 'WagonR';
  if (upper === 'TRAVELLER' || upper === 'TEMPO TRAVELLER') return 'Tempo Traveller 17 seater';
  if (upper === 'SCORPIO N') return 'Scorpio N';
  return toTitleCase(cleaned);
}

function splitMultiLine(raw) {
  return String(raw ?? '')
    .split(/[\r\n,;/]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function parsePhones(raw) {
  const cleaned = cleanPlaceholder(raw);
  if (!cleaned) return [];
  return String(raw)
    .split(/[\r\n,;/]+/)
    .map((p) => p.replace(/[^\d+]/g, '').trim())
    .filter((p) => p.length >= 6);
}

function parseCategories(raw) {
  const cleaned = cleanPlaceholder(raw);
  if (!cleaned) return ['Driver'];
  const tokens = splitMultiLine(cleaned);
  const valid = new Set();
  tokens.forEach((t) => {
    const u = t.toUpperCase();
    if (u.includes('OWNER')) valid.add('Owner');
    if (u.includes('VENDOR')) valid.add('Vendor');
    if (u.includes('DRIVER')) valid.add('Driver');
  });
  return valid.size > 0 ? Array.from(valid) : ['Driver'];
}

function computeRating(vehicleQuality, driverBehavior) {
  const scoreMap = { GOOD: 5, MEDIUM: 3, AVERAGE: 3, POOR: 1, BAD: 1, UNKNOWN: 0 };
  const v = scoreMap[vehicleQuality] || 0;
  const b = scoreMap[driverBehavior] || 0;
  if (v && b) return Math.round((v + b) / 2);
  if (v) return v === 5 ? 4 : v === 3 ? 3 : 1;
  if (b) return b === 5 ? 4 : b === 3 ? 3 : 1;
  return 0;
}

function getColumnValue(row, candidates) {
  const keys = Object.keys(row);
  for (const candidate of candidates) {
    const match = keys.find(
      (k) => k.toUpperCase().replace(/\s+/g, ' ').trim() === candidate
    );
    if (match !== undefined && row[match] !== undefined) {
      return row[match];
    }
  }
  for (const candidate of candidates) {
    const match = keys.find((k) =>
      k.toUpperCase().includes(candidate)
    );
    if (match !== undefined && row[match] !== undefined) {
      return row[match];
    }
  }
  return '';
}

export async function parseSpreadsheetFile(file) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json(worksheet, { defval: '', raw: false });

  const parsedRecords = [];

  rows.forEach((row, index) => {
    const cityRaw = getColumnValue(row, ['PLACE / CITY', 'PLACE', 'CITY']);
    const areaRaw = getColumnValue(row, ['STAND NAME / AREA', 'AREA / STAND', 'STAND NAME', 'AREA', 'STAND']);
    const vehicleRaw = getColumnValue(row, ['VEHICLE CATEGORY', 'CAR CATEGORY', 'VEHICLE MODEL', 'VEHICLE']);
    const plateRaw = getColumnValue(row, ['NUMBER PLATE', 'PLATE TYPE', 'PLATE']);
    const vehicleNoRaw = getColumnValue(row, ['VEHICLE NUMBER', 'REG NO', 'REGISTRATION']);
    const categoryRaw = getColumnValue(row, ['CONTACT CATEGORY', 'CATEGORY', 'ROLE']);
    const nameRaw = getColumnValue(row, ['CONTACT NAME', 'FULL NAME', 'DRIVER NAME', 'NAME']);
    const phoneRaw = getColumnValue(row, ['CONTACT NUMBER', 'PHONE NUMBER', 'PHONE', 'MOBILE', 'NUMBER']);
    const whatsappRaw = getColumnValue(row, ['WHATSAPP NUMBER', 'WHATSAPP']);
    const qualityRaw = getColumnValue(row, ['VEHICLE QUALITY', 'QUALITY']);
    const behaviorRaw = getColumnValue(row, ['DRIVER BEHAVIOR', 'BEHAVIOR', 'BEHAVIOUR']);

    const city = toTitleCase(cleanPlaceholder(cityRaw));
    const area = toTitleCase(cleanPlaceholder(areaRaw));
    const phones = parsePhones(phoneRaw);
    const name = toTitleCase(cleanPlaceholder(nameRaw));
    const vehicles = splitMultiLine(vehicleRaw)
      .map(normalizeVehicleName)
      .filter(Boolean);

    // Skip empty divider rows (like row 2 in the reference Excel sheet)
    if (!city && !area && !name && phones.length === 0 && vehicles.length === 0) {
      return;
    }

    const qualityUpper = cleanPlaceholder(qualityRaw).toUpperCase();
    const vehicleQuality = ['GOOD', 'MEDIUM', 'POOR', 'UNKNOWN'].includes(qualityUpper) ? qualityUpper : 'UNKNOWN';

    const behaviorUpper = cleanPlaceholder(behaviorRaw).toUpperCase();
    const driverBehavior = ['GOOD', 'AVERAGE', 'BAD', 'UNKNOWN'].includes(behaviorUpper)
      ? behaviorUpper
      : behaviorUpper === 'MEDIUM'
        ? 'AVERAGE'
        : 'UNKNOWN';

    const plateUpper = cleanPlaceholder(plateRaw).toUpperCase();
    const numberPlate = plateUpper === 'PRIVATE' ? 'PRIVATE' : 'COMMERCIAL';

    const displayName = name || (area ? `${area} Contact` : city ? `${city} Contact` : `Driver ${index + 1}`);
    const whatsapp = parsePhones(whatsappRaw)[0] || phones[0] || '';

    parsedRecords.push({
      id: `imp-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
      name: displayName,
      phones: phones.length > 0 ? phones : [],
      whatsapp,
      vehicles: vehicles.length > 0 ? Array.from(new Set(vehicles)) : ['Unspecified'],
      city: city || 'Unknown',
      area: area || 'Main Stand',
      numberPlate,
      vehicleNumber: cleanPlaceholder(vehicleNoRaw).toUpperCase(),
      categories: parseCategories(categoryRaw),
      vehicleQuality,
      driverBehavior,
      rating: computeRating(vehicleQuality, driverBehavior),
      createdAt: new Date().toISOString(),
    });
  });

  return parsedRecords;
}

function mapDriverToExcelRow(driver) {
  return {
    'PLACE / CITY': (driver.city || '').toUpperCase(),
    'STAND NAME / AREA': (driver.area || '').toUpperCase(),
    'VEHICLE CATEGORY': (driver.vehicles || []).join('\n').toUpperCase(),
    'NUMBER PLATE': (driver.numberPlate || 'COMMERCIAL').toUpperCase(),
    'VEHICLE NUMBER': driver.vehicleNumber || 'N',
    'CONTACT CATEGORY': (driver.categories || []).join(', ').toUpperCase(),
    'CONTACT NAME': (driver.name || 'N').toUpperCase(),
    'CONTACT NUMBER': (driver.phones || []).join('\n'),
    'VEHICLE QUALITY': (driver.vehicleQuality || 'UNKNOWN').toUpperCase(),
    'DRIVER BEHAVIOR': (driver.driverBehavior || 'UNKNOWN').toUpperCase(),
  };
}

export function exportDriversToExcel(drivers, filename = 'drivers-contact-directory.xlsx') {
  const rows = drivers.map(mapDriverToExcelRow);
  const worksheet = XLSX.utils.json_to_sheet(rows, { header: EXCEL_HEADERS });
  worksheet['!cols'] = [
    { wch: 16 },
    { wch: 24 },
    { wch: 24 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 22 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Drivers Contact');
  XLSX.writeFile(workbook, filename);
}

export function exportDriversToCSV(drivers, filename = 'drivers-contact-directory.csv') {
  const rows = drivers.map(mapDriverToExcelRow);
  const worksheet = XLSX.utils.json_to_sheet(rows, { header: EXCEL_HEADERS });
  const csv = XLSX.utils.sheet_to_csv(worksheet);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadExcelTemplate() {
  const sample = [
    {
      'PLACE / CITY': 'SILIGURI',
      'STAND NAME / AREA': 'NJP',
      'VEHICLE CATEGORY': 'SWIFT DZIRE',
      'NUMBER PLATE': 'COMMERCIAL',
      'VEHICLE NUMBER': 'WB76C1768',
      'CONTACT CATEGORY': 'OWNER',
      'CONTACT NAME': 'GANESH MANDAL',
      'CONTACT NUMBER': '9832500507',
      'VEHICLE QUALITY': 'GOOD',
      'DRIVER BEHAVIOR': 'GOOD',
    },
    {
      'PLACE / CITY': 'MATIGARA',
      'STAND NAME / AREA': 'KHAPRAIL MORE',
      'VEHICLE CATEGORY': 'DZIRE\nINNOVA\nCRYSTA',
      'NUMBER PLATE': 'COMMERCIAL',
      'VEHICLE NUMBER': 'N',
      'CONTACT CATEGORY': 'OWNER',
      'CONTACT NAME': 'BIPUL ROY',
      'CONTACT NUMBER': '832698060\n933442873',
      'VEHICLE QUALITY': 'GOOD',
      'DRIVER BEHAVIOR': 'UNKNOWN',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(sample, { header: EXCEL_HEADERS });
  worksheet['!cols'] = EXCEL_HEADERS.map(() => ({ wch: 20 }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Template');
  XLSX.writeFile(workbook, 'drivers-contact-template.xlsx');
}
