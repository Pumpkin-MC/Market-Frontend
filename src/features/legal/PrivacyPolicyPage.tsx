import { Link } from 'react-router-dom';
import { openCookiePreferencesModal } from '../../lib/consent';
import { Shield, Sliders } from 'lucide-react';
import LegalDoc, { LegalLoadError } from './LegalDoc';
import { readLegalSections } from './sections';
import SEO from '../../components/SEO';
import { useTranslation } from 'react-i18next';

const PrivacyPolicyPage = () => {
  const { t } = useTranslation();
  const { t: text } = useTranslation('legal', { useSuspense: true });
  const sections = readLegalSections(text('privacy.sections', { returnObjects: true }));
  if (!sections) return <LegalLoadError />;

  return (
    <>
      <SEO title={text('privacy.seo')} description={text('privacy.lede')} />
      <LegalDoc
        kicker={<><Shield /> {text('privacy.seo')}</>}
        title={<>{text('privacy.heading')}<br /><span className="mark">{text('privacy.mark')}</span></>}
        lede={text('privacy.lede')}
        updated={text('privacy.updated')}
        toc={sections}
        footer={
          <>
            <p>
              {text('privacy.questions')}{' '}
              <a className="link link-pumpkin" href="mailto:privacy@pumpkinmc.org">privacy@pumpkinmc.org</a>
            </p>
            <div className="lg-links">
              <Link className="link" to="/terms">{text('terms.seo')}</Link>
              <Link className="link" to="/">{t('nav.market')}</Link>
              <button type="button" className="link" onClick={openCookiePreferencesModal}>{t('nav.cookie_preferences')}</button>
              <Link className="link" to="/register">{text('privacy.register')}</Link>
            </div>
          </>
        }
      >
        {sections.map(s => (
          <section key={s.id} id={s.id} className="lg-section">
            <h2>{s.title}</h2>
            <div className="lg-body">
              {s.content.split('\n').map((line, i) => {
                const isSubheading = line.length > 0 && !line.startsWith('•') && !line.startsWith(' ') && i > 0 && s.content.split('\n')[i - 1] === '';
                return isSubheading
                  ? <strong key={i}>{line}</strong>
                  : <span key={i}>{line}{'\n'}</span>;
              })}
            </div>
            {s.id === 'cookies' && (
              <button type="button" className="button button-sm" onClick={openCookiePreferencesModal}>
                <Sliders />
                {text('privacy.manage')}
              </button>
            )}
          </section>
        ))}
      </LegalDoc>
    </>
  );
};

export default PrivacyPolicyPage;
