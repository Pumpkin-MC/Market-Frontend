import LegalDoc, { LegalLoadError } from './LegalDoc';
import { readLegalSections } from './sections';
import { Link } from 'react-router-dom';
import SEO from '../../components/SEO';
import { useTranslation } from 'react-i18next';

export const DeveloperTermsPage = () => {
  const { t: text } = useTranslation('legal', { useSuspense: true });
  const sections = readLegalSections(text('developer.sections', { returnObjects: true }));
  if (!sections) return <LegalLoadError />;

  return (
    <>
      <SEO
        title={text('developer.seo')}
        description={text('developer.description')}
      />
      <LegalDoc
        title={<>{text('developer.heading')}<span className="mark">{text('developer.mark')}</span></>}
        lede={text('developer.lede')}
        updated={text('developer.updated')}
        toc={sections}
        footer={
          <div className="lg-links">
            <Link className="link" to="/terms">→ {text('developer.general')}</Link>
            <Link className="link" to="/guidelines">→ {text('developer.guidelines')}</Link>
            <Link className="link" to="/privacy">→ {text('privacy.seo')}</Link>
          </div>
        }
      >
        <aside className="lg-callout">
          <h2 className="sticker">{text('developer.summary')}</h2>
          <ul>
            <li><strong>{text('developer.ownershipLabel')}</strong> {text('developer.ownership')}</li>
            <li><strong>{text('developer.distributionLabel')}</strong> {text('developer.distribution')}</li>
            <li><strong>{text('developer.controlLabel')}</strong> {text('developer.control')}</li>
            <li><strong>{text('developer.revenueLabel')}</strong> {text('developer.revenue')}</li>
            <li><strong>{text('developer.securityLabel')}</strong> {text('developer.security')}</li>
          </ul>
        </aside>

        {sections.map(sec => (
          <section key={sec.id} id={sec.id} className="lg-section">
            <h2>{sec.title}</h2>
            <div className="lg-body">{sec.content}</div>
          </section>
        ))}
      </LegalDoc>
    </>
  );
};

export default DeveloperTermsPage;
