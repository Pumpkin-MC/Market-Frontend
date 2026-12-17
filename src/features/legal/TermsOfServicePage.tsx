import { Link } from 'react-router-dom';
import LegalDoc, { LegalLoadError } from './LegalDoc';
import { readLegalSections } from './sections';
import SEO from '../../components/SEO';
import { useTranslation } from 'react-i18next';

const TermsOfServicePage = () => {
  const { t } = useTranslation();
  const { t: text } = useTranslation('legal', { useSuspense: true });
  const sections = readLegalSections(text('terms.sections', { returnObjects: true }));
  if (!sections) return <LegalLoadError />;

  return (
    <>
      <SEO title={text('terms.seo')} description={text('terms.lede')} />
      <LegalDoc
        kicker={t('nav.legal')}
        title={<>{text('terms.heading')}<br /><span className="mark">{text('terms.seo')}</span></>}
        lede={text('terms.lede')}
        updated={text('terms.updated')}
        toc={sections}
        footer={
          <>
            <p>
              {text('terms.questions')}{' '}
              <a className="link link-pumpkin" href="mailto:support@pumpkinmc.org">support@pumpkinmc.org</a>{' '}
              {text('terms.join')} <a className="link link-pumpkin" href="https://discord.gg/pumpkinmc">{text('terms.discord')}</a>{text('terms.period')}
            </p>
            <Link to="/register" className="button button-primary">
              {text('terms.register')}
            </Link>
          </>
        }
      >
        {sections.map(s => (
          <section key={s.id} id={s.id} className="lg-section">
            <h2>{s.title}</h2>
            <div className="lg-body">{s.content}</div>
          </section>
        ))}
      </LegalDoc>
    </>
  );
};

export default TermsOfServicePage;
