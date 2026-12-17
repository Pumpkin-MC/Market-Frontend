import { useTranslation } from 'react-i18next';
import { Select } from '../../components/Select';

interface ApiVersionFilterProps {
  versions: string[];
  value: string;
  onChange: (version: string) => void;
}

export function ApiVersionFilter({ versions, value, onChange }: ApiVersionFilterProps) {
  const { t } = useTranslation();
  return (
    <label className="field">
      <span className="field-label" id="sf-filter-api-version">Pumpkin API {t('plugin.version')}</span>
      <Select
        options={[
          { value: '', label: t('studio.crashes.filter_all_versions') },
          ...versions.map(version => ({ value: version, label: `v${version}` })),
        ]}
        value={value}
        onChange={onChange}
        aria-labelledby="sf-filter-api-version"
      />
    </label>
  );
}
