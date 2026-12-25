import { useState } from 'react';
import { Dropdown } from '@/components/ui/Dropdown';
import { useI18n } from '@/i18n/i18n';
import { AddonCatalogRow } from './AddonCatalogRows';
import { useEnabledAddons } from './hooks';
import { listableCatalogs } from './stremio';

/** The lists that come with the addons, on a computer: one row, and a choice of which list. */
export function AddonShelf() {
  const { t } = useI18n();
  const { data: addons } = useEnabledAddons();
  const [picked, setPicked] = useState<string | null>(null);
  const lists = (addons ?? []).flatMap((addon) =>
    listableCatalogs(addon).map((catalog) => ({
      id: `${addon.id}:${catalog.type}:${catalog.id}`,
      name: `${catalog.name ?? addon.name} · ${t(catalog.type === 'series' ? 'nav.series' : 'nav.movies')}`,
      addon,
      catalog,
    })),
  );
  const shown = lists.find((l) => l.id === picked) ?? lists[0];
  if (!shown) return null;
  return (
    <AddonCatalogRow
      key={shown.id}
      addon={shown.addon}
      catalog={shown.catalog}
      title={t('home.moreLists')}
      aside={
        lists.length > 1 && (
          <Dropdown
            label={t('home.moreLists')}
            value={shown.id}
            options={lists.map((l) => ({ id: l.id, label: l.name }))}
            onPick={setPicked}
            align="left"
          />
        )
      }
    />
  );
}
