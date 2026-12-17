import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';
import { ShieldAlert, Download, Copy, Check, Printer, AlertTriangle } from 'lucide-react';
import '../../styles/account.css';

interface RecoveryCodesModalProps {
    isOpen: boolean;
    codes: string[];
    onClose: () => void;
}

export const RecoveryCodesModal: React.FC<RecoveryCodesModalProps> = ({
    isOpen,
    codes,
    onClose,
}) => {
    const { t, i18n } = useTranslation();
    const [copied, setCopied] = useState(false);

    if (!isOpen || codes.length === 0) return null;

    const formatCodes = () => t('accountUi.recovery_text', {
        date: new Date().toLocaleString(i18n.language),
        codes: codes.map((code, i) => `${i + 1}. ${code}`).join('\n'),
    });

    const handleCopyAll = () => {
        const text = formatCodes();
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
    };

    const handleDownload = () => {
        const text = formatCodes();
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `pumpkin-market-recovery-codes-${Date.now()}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handlePrint = () => {
        window.print();
    };

    return (
        <div className="overlay">
            <div className="sheet ac-sheet" role="dialog" aria-modal="true" aria-labelledby="recoveryCodesTitle">
                <div className="sheet-head">
                    <span className="ac-icon ac-icon-pumpkin"><ShieldAlert /></span>
                    <div>
                        <h3 className="h2" id="recoveryCodesTitle">{t('accountUi.save_recovery')}</h3>
                        <p className="small">
                            {t('accountUi.recovery_desc', { count: codes.length })}
                        </p>
                    </div>
                </div>

                <div className="sheet-body">
                    <div className="notice notice-warning ac-alert">
                        <span className="mark-box mark-box-warning"><AlertTriangle /></span>
                        <p className="notice-text"><strong>{t('accountUi.important')}</strong> {t('accountUi.recovery_warning')}</p>
                    </div>

                    <div className="ac-codes">
                        {codes.map((code, idx) => (
                            <span key={idx}>{code}</span>
                        ))}
                    </div>

                    <div className="row">
                        <button type="button" className="button button-sm" onClick={handleCopyAll}>
                            {copied ? <Check /> : <Copy />}
                            {copied ? t('plugin.copied') : t('accountUi.copy_all')}
                        </button>
                        <button type="button" className="button button-sm" onClick={handleDownload}>
                            <Download /> {t('accountUi.download_codes')}
                        </button>
                        <button
                            type="button"
                            className="button button-sm button-icon"
                            onClick={handlePrint}
                            title={t('accountUi.print_codes')}
                            aria-label={t('accountUi.print_codes')}
                        >
                            <Printer />
                        </button>
                    </div>
                </div>

                <div className="sheet-foot">
                    <button
                        type="button"
                        className="button button-primary button-block"
                        onClick={onClose}
                    >
                        {t('accountUi.codes_saved')}
                    </button>
                </div>
            </div>
        </div>
    );
};
