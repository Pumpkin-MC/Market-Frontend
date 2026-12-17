import { Link } from 'react-router-dom';
import { Scale } from 'lucide-react';
import LegalDoc, { LegalLoadError } from './LegalDoc';
import { readLegalSections } from './sections';
import SEO from '../../components/SEO';
import { useTranslation } from 'react-i18next';

const LegalNoticePage = () => {
  const { t } = useTranslation();
  const { t: text } = useTranslation('legal', { useSuspense: true });
  const sections = readLegalSections(text('notice.sections', { returnObjects: true }));
  if (!sections) return <LegalLoadError />;

  return (
    <>
      <SEO title={text('notice.seo')} description={text('notice.lede')} />
      <LegalDoc
        kicker={<><Scale /> {text('notice.kicker')}</>}
        title={<>{text('notice.heading')}<br /><span className="mark">{text('notice.mark')}</span></>}
        lede={text('notice.lede')}
        updated={text('notice.updated')}
        toc={sections}
        footer={
          <>
            <p>
              {text('notice.contact')}{' '}
              <a className="link link-pumpkin" href="mailto:lilalexmed@proton.me">lilalexmed@proton.me</a>
            </p>
            <div className="lg-links">
              <Link className="link" to="/terms">{text('terms.seo')}</Link>
              <Link className="link" to="/privacy">{text('privacy.seo')}</Link>
              <Link className="link" to="/">{t('nav.market')}</Link>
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
          </section>
        ))}
      </LegalDoc>
    </>
  );
};

export default LegalNoticePage;
