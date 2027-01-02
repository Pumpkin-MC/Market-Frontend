import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isAxiosError } from 'axios';
import { Check, Clock, Landmark, Lock, Pencil } from 'lucide-react';
import api from '../../lib/api';
import { getCountryOptions } from '../../lib/regions';
import { Select } from '../../components/Select';
import type { SettingsMessage } from './SettingsPage';

interface Balance {
  availableCents: number;
  pendingCents: number;
  currency: string;
}

interface PayoutMethod {
  method: string;
  accountHolderName: string;
  country: string;
  currency: string;
  detailsMasked: string;
  changedAt: string;
  payoutsHeldUntil: string | null;
}

type EntryType = 'sale' | 'refund' | 'chargeback' | 'dispute_won' | 'payout' | 'payout_reversal' | 'adjustment';

type PayoutStatus = 'pending' | 'awaiting_funding' | 'processing' | 'sent' | 'failed' | 'cancelled';

interface PayoutRecord {
  id: number;
  status: PayoutStatus;
  amountCents: number;
  currency: string;
  targetCurrency: string;
  detailsMasked: string;
  createdAt: string;
  sentAt: string | null;
}

interface Transaction {
  id: number;
  entryType: EntryType;
  amountCents: number;
  currency: string;
  availableAt: string;
  createdAt: string;
  pluginName: string | null;
}

const CURRENCIES = [
  'EUR', 'USD', 'GBP', 'CHF', 'PLN', 'CZK', 'HUF', 'RON', 'SEK', 'NOK', 'DKK', 'TRY', 'UAH', 'INR', 'BDT',
  'IDR', 'PHP', 'VND', 'THB', 'MYR', 'SGD', 'CNY', 'JPY', 'KRW', 'KZT', 'AED', 'EGP', 'BRL', 'MXN', 'CLP',
  'COP', 'PEN', 'CAD', 'AUD', 'NZD',
];

const EURO_COUNTRIES = new Set([
  'AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK',
]);

const COUNTRY_CURRENCY: Record<string, string> = {
  US: 'USD', GB: 'GBP', CH: 'CHF', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', SE: 'SEK', NO: 'NOK', DK: 'DKK',
  TR: 'TRY', UA: 'UAH', IN: 'INR', BD: 'BDT', ID: 'IDR', PH: 'PHP', VN: 'VND', TH: 'THB', MY: 'MYR', SG: 'SGD',
  CN: 'CNY', JP: 'JPY', KR: 'KRW', KZ: 'KZT', AE: 'AED', EG: 'EGP', BR: 'BRL', MX: 'MXN', CL: 'CLP', CO: 'COP',
  PE: 'PEN', CA: 'CAD', AU: 'AUD', NZ: 'NZD',
};

// Countries whose banks are identified by IBAN rather than account number + bank code.
const IBAN_COUNTRIES = new Set([
  ...EURO_COUNTRIES, 'AD', 'AE', 'AL', 'AZ', 'BA', 'BG', 'BH', 'BR', 'CH', 'CR', 'CZ', 'DK', 'DO', 'EG', 'FO', 'GB',
  'GE', 'GI', 'GL', 'GT', 'HU', 'IL', 'IQ', 'IS', 'JO', 'KW', 'KZ', 'LB', 'LI', 'MC', 'MD', 'ME', 'MK', 'MR', 'NO',
  'PK', 'PL', 'PS', 'QA', 'RO', 'RS', 'SA', 'SE', 'SM', 'TN', 'TR', 'UA', 'VA', 'XK',
]);

const currencyFor = (country: string) =>
  EURO_COUNTRIES.has(country) ? 'EUR' : COUNTRY_CURRENCY[country] ?? 'USD';

const emptyForm = (country: string) => ({
  accountHolderName: '',
  country,
  currency: country ? currencyFor(country) : 'EUR',
  mode: (!country || IBAN_COUNTRIES.has(country) ? 'iban' : 'account') as 'iban' | 'account',
  iban: '',
  bic: '',
  accountNumber: '',
  bankCode: '',
  bankName: '',
  addressLine: '',
  city: '',
  postCode: '',
  state: '',
  password: '',
});

export const BankPayoutSection: React.FC<{
  defaultCountry?: string | null;
  onToast: (message: SettingsMessage, type: 'success' | 'error') => void;
  onMethodSaved?: () => void;
}> = ({ defaultCountry, onToast, onMethodSaved }) => {
  const { t, i18n } = useTranslation();
  const [balance, setBalance] = useState<Balance | null>(null);
  const [method, setMethod] = useState<PayoutMethod | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const initialCountry = (defaultCountry ?? '').toUpperCase();
  const [form, setForm] = useState(() => emptyForm(initialCountry));

  const countryOptions = useMemo(
    () => getCountryOptions(i18n.language).map(o => ({ value: o.value.toUpperCase(), label: o.label })),
    [i18n.language],
  );
  const money = useCallback(
    (cents: number, currency: string) =>
      new Intl.NumberFormat(i18n.language, { style: 'currency', currency }).format(cents / 100),
    [i18n.language],
  );
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }), [i18n.language]);

  useEffect(() => {
    const load = async () => {
      try {
        const [b, m, tx, history] = await Promise.all([
          api.get<Balance>('/payouts/balance'),
          api.get<PayoutMethod | null>('/payouts/method'),
          api.get<Transaction[]>('/payouts/transactions'),
          api.get<PayoutRecord[]>('/payouts/history'),
        ]);
        setBalance(b.data);
        setMethod(m.data);
        setTransactions(tx.data);
        setPayouts(history.data);
      } catch {
        onToast('studio.settings.bank.load_failed', 'error');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [onToast]);

  const startEditing = () => {
    const base = emptyForm(method?.country ?? initialCountry);
    if (method) {
      base.accountHolderName = method.accountHolderName;
      base.currency = method.currency;
    }
    setForm(base);
    setEditing(true);
  };

  const setCountry = (country: string) => {
    setForm(f => ({
      ...f,
      country,
      currency: currencyFor(country),
      mode: IBAN_COUNTRIES.has(country) ? 'iban' : 'account',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const iban = form.mode === 'iban';
      const res = await api.put<PayoutMethod>('/payouts/method', {
        password: form.password,
        accountHolderName: form.accountHolderName,
        country: form.country,
        currency: form.currency,
        iban: iban ? form.iban : null,
        bic: form.bic || null,
        accountNumber: iban ? null : form.accountNumber,
        bankCode: iban ? null : form.bankCode,
        bankName: form.bankName || null,
        addressLine: form.addressLine || null,
        city: form.city || null,
        postCode: form.postCode || null,
        state: form.state || null,
      });
      setMethod(res.data);
      setEditing(false);
      setForm(f => ({ ...f, password: '' }));
      onToast('studio.settings.bank.saved', 'success');
      onMethodSaved?.();
    } catch (err) {
      const status = isAxiosError(err) ? err.response?.status : undefined;
      const detail = isAxiosError(err) ? err.response?.data?.error : undefined;
      if (status === 400 && typeof detail === 'string') {
        onToast(() => detail, 'error');
      } else if (status === 401) {
        onToast('studio.settings.bank.wrong_password', 'error');
      } else {
        onToast('studio.settings.bank.save_failed', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p className="small muted">{t('studio.settings.bank.loading')}</p>;
  }

  const currency = balance?.currency ?? 'EUR';
  const typeLabel: Record<EntryType, string> = {
    sale: t('studio.settings.bank.tx_sale'),
    refund: t('studio.settings.bank.tx_refund'),
    chargeback: t('studio.settings.bank.tx_chargeback'),
    dispute_won: t('studio.settings.bank.tx_dispute_won'),
    payout: t('studio.settings.bank.tx_payout'),
    payout_reversal: t('studio.settings.bank.tx_payout_reversal'),
    adjustment: t('studio.settings.bank.tx_adjustment'),
  };

  const statusLabel: Record<PayoutStatus, string> = {
    pending: t('studio.settings.bank.payout_status.pending'),
    awaiting_funding: t('studio.settings.bank.payout_status.pending'),
    processing: t('studio.settings.bank.payout_status.processing'),
    sent: t('studio.settings.bank.payout_status.sent'),
    failed: t('studio.settings.bank.payout_status.failed'),
    cancelled: t('studio.settings.bank.payout_status.cancelled'),
  };
  const statusTag: Record<PayoutStatus, string> = {
    pending: 'tag',
    awaiting_funding: 'tag',
    processing: 'tag tag-info',
    sent: 'tag tag-success',
    failed: 'tag tag-danger',
    cancelled: 'tag tag-warning',
  };
  const addressRequired = form.mode === 'account';

  return (
    <div className="stack">
      <div className="stats">
        <div className="stat">
          <span className="label">{t('studio.settings.bank.available')}</span>
          <span className="stat-value">{money(balance?.availableCents ?? 0, currency)}</span>
          <span className="small">{t('studio.settings.bank.available_hint')}</span>
        </div>
        <div className="stat">
          <span className="label">{t('studio.settings.bank.pending')}</span>
          <span className="stat-value">{money(balance?.pendingCents ?? 0, currency)}</span>
          <span className="small">{t('studio.settings.bank.pending_hint')}</span>
        </div>
      </div>

      {method && !editing && (
        <>
          <div className="status ac-status-block">
            <span className="mark-box mark-box-success"><Check /></span>
            <div>
              <strong>{t('studio.settings.bank.method_saved', { details: method.detailsMasked })}</strong>
              <p className="small">
                {method.accountHolderName} · {method.country} · {method.currency}
              </p>
            </div>
          </div>
          {method.payoutsHeldUntil && (
            <p className="status small">
              <span className="mark-box mark-box-warning"><Clock /></span>
              {t('studio.settings.bank.held_until', { date: dateFormat.format(new Date(method.payoutsHeldUntil)) })}
            </p>
          )}
          <div className="row">
            <button type="button" className="button" onClick={startEditing}>
              <Pencil /> {t('studio.settings.bank.change')}
            </button>
          </div>
        </>
      )}

      {!method && !editing && (
        <>
          <p className="status">
            <span className="dot" />
            <span className="muted">{t('studio.settings.bank.none')}</span>
          </p>
          <div className="row">
            <button type="button" className="button button-primary" onClick={startEditing}>
              <Landmark /> {t('studio.settings.bank.add')}
            </button>
          </div>
        </>
      )}

      {editing && (
        <form className="fields ac-fields-2" onSubmit={handleSubmit}>
          <label className="field ac-span">
            <span className="field-label">{t('studio.settings.bank.holder')}</span>
            <span className="control">
              <input
                className="input"
                type="text"
                value={form.accountHolderName}
                onChange={e => setForm({ ...form, accountHolderName: e.target.value })}
                autoComplete="name"
                maxLength={100}
                required
              />
            </span>
            <span className="field-hint">{t('studio.settings.bank.holder_hint')}</span>
          </label>

          <div className="field">
            <span className="field-label" id="bank-country-label">{t('studio.settings.bank.country')}</span>
            <Select
              options={countryOptions}
              value={form.country}
              onChange={setCountry}
              placeholder={t('studio.settings.bank.country_placeholder')}
              aria-labelledby="bank-country-label"
            />
          </div>

          <div className="field">
            <span className="field-label" id="bank-currency-label">{t('studio.settings.bank.currency')}</span>
            <Select
              options={CURRENCIES}
              value={form.currency}
              onChange={currency => setForm({ ...form, currency })}
              aria-labelledby="bank-currency-label"
            />
          </div>

          <div className="ac-span">
            <div className="segmented" role="group" aria-label={t('studio.settings.bank.format')}>
              <button type="button" aria-pressed={form.mode === 'iban'} onClick={() => setForm({ ...form, mode: 'iban' })}>
                {t('studio.settings.bank.mode_iban')}
              </button>
              <button type="button" aria-pressed={form.mode === 'account'} onClick={() => setForm({ ...form, mode: 'account' })}>
                {t('studio.settings.bank.mode_account')}
              </button>
            </div>
          </div>

          {form.mode === 'iban' ? (
            <label className="field ac-span">
              <span className="field-label">{t('studio.settings.bank.iban')}</span>
              <span className="control">
                <input
                  className="input"
                  type="text"
                  value={form.iban}
                  onChange={e => setForm({ ...form, iban: e.target.value })}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="DE89 3704 0044 0532 0130 00"
                  required
                />
              </span>
            </label>
          ) : (
            <>
              <label className="field">
                <span className="field-label">{t('studio.settings.bank.account_number')}</span>
                <span className="control">
                  <input
                    className="input"
                    type="text"
                    value={form.accountNumber}
                    onChange={e => setForm({ ...form, accountNumber: e.target.value })}
                    autoComplete="off"
                    spellCheck={false}
                    required
                  />
                </span>
              </label>
              <label className="field">
                <span className="field-label">{t('studio.settings.bank.bank_code')}</span>
                <span className="control">
                  <input
                    className="input"
                    type="text"
                    value={form.bankCode}
                    onChange={e => setForm({ ...form, bankCode: e.target.value })}
                    autoComplete="off"
                    spellCheck={false}
                    required
                  />
                </span>
                <span className="field-hint">{t('studio.settings.bank.bank_code_hint')}</span>
              </label>
            </>
          )}

          <label className="field">
            <span className="field-label">{t('studio.settings.bank.bic')}</span>
            <span className="control">
              <input
                className="input"
                type="text"
                value={form.bic}
                onChange={e => setForm({ ...form, bic: e.target.value })}
                autoComplete="off"
                spellCheck={false}
              />
            </span>
            <span className="field-hint">{t('studio.settings.bank.optional')}</span>
          </label>

          <label className="field">
            <span className="field-label">{t('studio.settings.bank.bank_name')}</span>
            <span className="control">
              <input
                className="input"
                type="text"
                value={form.bankName}
                onChange={e => setForm({ ...form, bankName: e.target.value })}
                autoComplete="off"
                maxLength={100}
              />
            </span>
            <span className="field-hint">{t('studio.settings.bank.optional')}</span>
          </label>

          <label className="field ac-span">
            <span className="field-label">{t('studio.settings.bank.address_line')}</span>
            <span className="control">
              <input
                className="input"
                type="text"
                value={form.addressLine}
                onChange={e => setForm({ ...form, addressLine: e.target.value })}
                autoComplete="street-address"
                maxLength={100}
                required={addressRequired}
              />
            </span>
            <span className="field-hint">
              {addressRequired ? t('studio.settings.bank.address_hint_required') : t('studio.settings.bank.address_hint_optional')}
            </span>
          </label>

          <label className="field">
            <span className="field-label">{t('studio.settings.bank.city')}</span>
            <span className="control">
              <input
                className="input"
                type="text"
                value={form.city}
                onChange={e => setForm({ ...form, city: e.target.value })}
                autoComplete="address-level2"
                maxLength={60}
                required={addressRequired || !!form.addressLine}
              />
            </span>
          </label>

          <label className="field">
            <span className="field-label">{t('studio.settings.bank.post_code')}</span>
            <span className="control">
              <input
                className="input"
                type="text"
                value={form.postCode}
                onChange={e => setForm({ ...form, postCode: e.target.value })}
                autoComplete="postal-code"
                maxLength={20}
                required={addressRequired || !!form.addressLine}
              />
            </span>
          </label>

          <label className="field ac-span">
            <span className="field-label">{t('studio.settings.bank.state')}</span>
            <span className="control">
              <input
                className="input"
                type="text"
                value={form.state}
                onChange={e => setForm({ ...form, state: e.target.value })}
                autoComplete="address-level1"
                maxLength={60}
              />
            </span>
            <span className="field-hint">{t('studio.settings.bank.state_hint')}</span>
          </label>

          <label className="field ac-span">
            <span className="field-label">{t('studio.settings.bank.password')}</span>
            <span className="control">
              <input
                className="input"
                type="password"
                value={form.password}
                onChange={e => setForm({ ...form, password: e.target.value })}
                autoComplete="current-password"
                required
              />
            </span>
          </label>

          <p className="status small ac-span">
            <span className="mark-box"><Lock /></span>
            {t('studio.settings.bank.security_note')}
          </p>

          <div className="row ac-span">
            <button type="submit" className="button button-primary" disabled={saving || !form.country} aria-busy={saving}>
              {saving ? t('studio.listing.saving') : t('studio.settings.bank.save')}
            </button>
            <button type="button" className="button" onClick={() => setEditing(false)} disabled={saving}>
              {t('studio.settings.bank.cancel')}
            </button>
          </div>
        </form>
      )}

      {payouts.length > 0 && (
        <div className="stack">
          <p className="h3">{t('studio.settings.bank.payouts')}</p>
          <div className="scroll-x">
            <table className="ledger">
              <thead>
                <tr>
                  <th>{t('studio.settings.bank.col_date')}</th>
                  <th>{t('studio.settings.bank.col_status')}</th>
                  <th className="end">{t('studio.settings.bank.col_amount')}</th>
                </tr>
              </thead>
              <tbody>
                {payouts.map(p => (
                  <tr key={p.id}>
                    <td>
                      {dateFormat.format(new Date(p.sentAt ?? p.createdAt))}
                      <span className="ledger-sub">{p.detailsMasked}</span>
                    </td>
                    <td><span className={statusTag[p.status] ?? 'tag'}>{statusLabel[p.status] ?? p.status}</span></td>
                    <td className="end">{money(p.amountCents, p.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted">{t('studio.settings.bank.payouts_hint')}</p>
        </div>
      )}

      <div className="stack">
        <p className="h3">{t('studio.settings.bank.transactions')}</p>
        {transactions.length === 0 ? (
          <p className="small muted">{t('studio.settings.bank.tx_empty')}</p>
        ) : (
          <div className="scroll-x">
            <table className="ledger">
              <thead>
                <tr>
                  <th>{t('studio.settings.bank.col_date')}</th>
                  <th>{t('studio.settings.bank.col_type')}</th>
                  <th className="end">{t('studio.settings.bank.col_amount')}</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map(tx => (
                  <tr key={tx.id}>
                    <td>{dateFormat.format(new Date(tx.createdAt))}</td>
                    <td>
                      {typeLabel[tx.entryType] ?? tx.entryType}
                      {tx.pluginName && <span className="ledger-sub">{tx.pluginName}</span>}
                    </td>
                    <td className="end">{money(tx.amountCents, tx.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
