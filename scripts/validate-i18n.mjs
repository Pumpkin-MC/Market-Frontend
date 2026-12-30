import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rootDir = path.resolve(__dirname, '..');
const localesDir = path.join(rootDir, 'src', 'locales');
const srcDir = path.join(rootDir, 'src');

let hasErrors = false;

function logError(msg) {
  console.error(`\x1b[31m✖ ${msg}\x1b[0m`);
  hasErrors = true;
}

function logSuccess(msg) {
  console.log(`\x1b[32m✔ ${msg}\x1b[0m`);
}

function logInfo(msg) {
  console.log(`\x1b[36mℹ ${msg}\x1b[0m`);
}

// 1. Load and parse all locale files
logInfo('Validating locale JSON files...');
// Helper to flatten nested object keys
function flattenKeys(obj, prefix = '') {
  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      result[fullKey] = { type: 'object', value };
      Object.assign(result, flattenKeys(value, fullKey));
    } else {
      result[fullKey] = { type: typeof value, value };
    }
  }
  return result;
}

// Helper to get nested value by dot path
function getNestedValue(obj, keyPath) {
  const parts = keyPath.split('.');
  let current = obj;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = current[part];
    } else {
      return undefined;
    }
  }
  return current;
}

// Compare both interpolation variables and rich text components used by <Trans>.
function placeholders(value) {
  return (value.match(/{{[^{}]+}}|<\/?[\w-]+\s*\/?>/g) ?? []).sort().join(' ');
}

// Every language ships the marketplace UI. Some have additional account,
// studio and server pages. Staff also use server labels and directory tags.
const staffServerKeys = new Set(
  fs.readFileSync(path.join(srcDir, 'features/staff/StaffPage.tsx'), 'utf8').match(/serversUi\.\w+/g)
);

function requiredUiKey(lang, key) {
  if (lang === 'en_us' || lang.startsWith('zh_')) return true;
  if (key.startsWith('serversUi.')) return key.startsWith('serversUi.tag_') || staffServerKeys.has(key);
  return !key.startsWith('accountUi.') && !key.startsWith('studioUi.');
}

function validateCatalog(folder) {
  const dir = path.join(localesDir, folder);
  const locales = {};
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
    if (!/^[a-z]{2}_[a-z]{2}\.json$/.test(file)) {
      logError(`Expected a language_region filename for ${folder}${file}`);
      continue;
    }
    try {
      locales[path.basename(file, '.json')] = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8'));
    } catch (err) {
      logError(`Invalid JSON in ${folder}${file}: ${err.message}`);
    }
  }

  if (!locales.en_us) {
    logError(`Missing reference locale: ${folder}en_us.json`);
    process.exit(1);
  }

  if (folder === 'ui/') {
    for (const file of fs.readdirSync(localesDir).filter(name => name.endsWith('.json'))) {
      if (!locales[path.basename(file, '.json')]) logError(`Missing UI catalog: ui/${file}`);
    }
  }

  const reference = flattenKeys(locales.en_us);
  const keys = Object.keys(reference).filter(key => reference[key].type === 'string');
  logSuccess(`Reference locale ${folder}en_us.json has ${keys.length} string keys.`);

  for (const [lang, data] of Object.entries(locales)) {
    const flat = flattenKeys(data);
    const file = `${folder}${lang}.json`;
    for (const key of keys) {
      const entry = flat[key];
      if (!entry) {
        if (folder === 'ui/' && !requiredUiKey(lang, key)) continue;
        logError(`[${file}] Missing translation key: "${key}"`);
      } else if (entry.type !== 'string' || !entry.value.trim()) {
        logError(`[${file}] Expected a non-empty string for "${key}"`);
      } else if (placeholders(entry.value) !== placeholders(reference[key].value)) {
        logError(`[${file}] Mismatched placeholders for "${key}"`);
      }
    }
    for (const key of Object.keys(flat)) {
      if (flat[key].type === 'string' && reference[key]?.type !== 'string') {
        logError(`[${file}] Extraneous translation key not in en_us.json: "${key}"`);
      }
    }
  }
  return locales.en_us;
}

const base = validateCatalog('');
const ui = validateCatalog('ui/');
validateCatalog('legal/');
for (const key of Object.keys(ui)) {
  if (key in base) logError(`UI translation group "${key}" shadows a base group`);
}
const en = { ...base, ...ui };
const enFlat = flattenKeys(en);
const enLeafKeys = Object.keys(enFlat).filter(k => enFlat[k].type === 'string');

// 3. Scan source code for t('...') usages
logInfo('Scanning source code for t(...) and <Trans> translations...');
const tRegex = /\b(?:t\(|i18nKey=)\s*['"`]([^'"`]+)['"`]/g;

function scanDir(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'locales' || entry.name === 'node_modules' || entry.name === 'dist') {
        continue;
      }
      scanDir(fullPath);
    } else if (/\.(tsx?|jsx?)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      const content = fs.readFileSync(fullPath, 'utf-8');
      const lines = content.split('\n');
      const relPath = path.relative(rootDir, fullPath);

      lines.forEach((line, lineIndex) => {
        // Strip single line comments
        const cleanLine = line.replace(/\/\/.*$/, '');
        let match;
        tRegex.lastIndex = 0;
        while ((match = tRegex.exec(cleanLine)) !== null) {
          const key = match[1];
          const lineNum = lineIndex + 1;

          // Handle dynamic template keys like `guidelines.items.${item.key}.title`
          if (key.includes('${')) {
            const regexSource =
              '^' +
              key
                .replace(/\$\{[^}]+\}/g, '__WILDCARD__')
                .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
                .replace(/__WILDCARD__/g, '[^.]+') +
              '$';
            const pattern = new RegExp(regexSource);
            const matchingKeys = enLeafKeys.filter(k => pattern.test(k));
            if (matchingKeys.length === 0) {
              logError(`${relPath}:${lineNum} - Dynamic translation key pattern "${key}" does not match any string key in en_us.json`);
            }
            continue;
          }

          // Check if key exists in en_us.json
          const value = getNestedValue(en, key);

          if (value === undefined) {
            logError(`${relPath}:${lineNum} - Translation key "${key}" does not exist in en_us.json`);
          } else if (typeof value === 'object' && value !== null) {
            logError(
              `${relPath}:${lineNum} - Translation key "${key}" returned an object instead of string! Did you mean a nested key like "${key}.${Object.keys(value)[0]}"?`
            );
          } else if (typeof value !== 'string') {
            logError(`${relPath}:${lineNum} - Translation key "${key}" is of type ${typeof value}, expected string`);
          }
        }
      });
    }
  }
}

scanDir(srcDir);

if (hasErrors) {
  console.error('\n\x1b[31m❌ i18n validation failed with errors above.\x1b[0m\n');
  process.exit(1);
} else {
  console.log('\n\x1b[32m✔ All translation keys and locale files validated successfully!\x1b[0m\n');
  process.exit(0);
}
