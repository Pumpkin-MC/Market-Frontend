import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';
import { Key, Eye, EyeOff, X, AlertCircle, Check } from 'lucide-react';
import '../../styles/account.css';
import api from '../../lib/api';
import { formErrorText, type FormError } from './formError';
import { apiErrorDetail } from '../../lib/errors';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { t } = useTranslation();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [logoutOtherDevices, setLogoutOtherDevices] = useState(true);

  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

  const handleResetForm = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setLogoutOtherDevices(true);
    setError(null);
    setSuccess(false);
    setIsSubmitting(false);
  };

  const handleClose = () => {
    handleResetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!currentPassword) {
      setError({ key: 'accountUi.enter_password' });
      return;
    }
    if (newPassword.length < 8) {
      setError({ key: 'accountUi.new_password_length' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setError({ key: 'accountUi.new_mismatch' });
      return;
    }

    setIsSubmitting(true);
    try {
      await api.post('/user/settings', {
        currentPassword,
        newPassword,
        logoutOtherDevices,
      });

      setSuccess(true);
      setTimeout(() => {
        handleClose();
        if (onSuccess) onSuccess();
      }, 1500);
    } catch (err) {
      setError({ key: 'accountUi.password_error', detail: apiErrorDetail(err) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const passwordField = (
    id: string,
    label: string,
    value: string,
    setValue: (v: string) => void,
    show: boolean,
    setShow: React.Dispatch<React.SetStateAction<boolean>>,
    placeholder: string,
    autoComplete: string,
    invalid = false,
  ) => (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      <span className="control">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          className="input"
          placeholder={placeholder}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete={autoComplete}
          required
          aria-invalid={invalid || undefined}
        />
        <button
          type="button"
          className="ac-eye"
          onClick={() => setShow((s) => !s)}
          tabIndex={-1}
          aria-label={show ? t('accountUi.hide_password') : t('accountUi.show_password')}
        >
          {show ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </div>
  );

  const mismatch = Boolean(newPassword && confirmPassword && newPassword !== confirmPassword);

  return (
    <div
      className="overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="sheet ac-sheet" role="dialog" aria-modal="true" aria-labelledby="changePasswordTitle">
        <div className="sheet-head">
          <span className="ac-icon ac-icon-pumpkin"><Key /></span>
          <div>
            <h2 className="h2" id="changePasswordTitle">{t('profile.security.change_password')}</h2>
            <p className="small">{t('accountUi.password_hint')}</p>
          </div>
          <button
            type="button"
            className="button button-ghost button-icon button-sm"
            onClick={handleClose}
            aria-label={t('common.close')}
          >
            <X />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="sheet-body">
            {error && (
              <div className="notice notice-danger ac-alert" role="alert">
                <span className="mark-box mark-box-danger"><AlertCircle /></span>
                <p className="notice-text">{formErrorText(error, t)}</p>
              </div>
            )}

            {success && (
              <div className="notice notice-success ac-alert" role="status">
                <span className="mark-box mark-box-success"><Check /></span>
                <p className="notice-text">{t('accountUi.password_success')}</p>
              </div>
            )}

            {passwordField('modalCurrentPassword', t('profile.security.current_password'), currentPassword, setCurrentPassword, showCurrentPw, setShowCurrentPw, t('accountUi.password_placeholder'), 'current-password')}
            {passwordField('modalNewPassword', t('profile.security.new_password'), newPassword, setNewPassword, showNewPw, setShowNewPw, t('accountUi.min_length'), 'new-password')}
            <div className="stack ac-tight">
              {passwordField('modalConfirmPassword', t('profile.security.confirm_password'), confirmPassword, setConfirmPassword, showConfirmPw, setShowConfirmPw, t('accountUi.repeat_password'), 'new-password', mismatch)}
              {mismatch && (
                <span className="field-error"><AlertCircle size={14} /> {t('accountUi.mismatch')}</span>
              )}
            </div>

            <label className="choice ac-choice-box" htmlFor="modalLogoutOtherDevices">
              <input
                type="checkbox"
                className="check"
                id="modalLogoutOtherDevices"
                checked={logoutOtherDevices}
                onChange={(e) => setLogoutOtherDevices(e.target.checked)}
              />
              <span>
                {t('accountUi.logout_others')}
                <span className="small">
                  {t('accountUi.logout_others_desc')}
                </span>
              </span>
            </label>
          </div>

          <div className="sheet-foot">
            <button
              type="button"
              className="button button-ghost"
              onClick={handleClose}
              disabled={isSubmitting}
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="button button-primary"
              disabled={isSubmitting || success}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? (
                <span>{t('accountUi.updating')}</span>
              ) : (
                <>
                  <Key /> {t('accountUi.update_password')}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
