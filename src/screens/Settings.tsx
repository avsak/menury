import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { daysBetween, toLocalDate } from '../domain/dates';
import { period, plural } from '../domain/format';
import { useToday } from '../hooks';
import { navigate } from '../router';
import { addDays } from '../domain/dates';
import type { ThemePref } from '../theme';
import { exportBackup, ImportButton, LAST_EXPORT_KEY } from '../ui/backup';
import { DownloadIcon, UploadIcon } from '../ui/icons';
import { TopBar } from './CoverPicker';
import { goBack } from '../router';
import { Segmented } from '../ui/Segmented';

const THEME_HINT: Record<ThemePref, string> = {
  dark: 'Всегда тёмная',
  light: 'Всегда светлая — по умолчанию',
  system: 'Как настроен телефон',
};

export function Settings({ theme, setTheme }: { theme: ThemePref; setTheme: (t: ThemePref) => void }) {
  const today = useToday();
  const count = useLiveQuery(() => db.dishes.count(), []);
  const journalCount = useLiveQuery(() => db.history.count(), []);
  const monthCount = useLiveQuery(() => db.history.where('date').aboveOrEqual(addDays(today, -29)).count(), [today]);
  const lastExport = useLiveQuery(() => db.meta.get(LAST_EXPORT_KEY).then((r) => r?.value ?? null), []);
  const [message, setMessage] = useState('');

  const onExport = async () => {
    try {
      if (await exportBackup()) setMessage('Файл сохранён');
    } catch {
      setMessage('Не получилось сохранить файл');
    }
  };

  return (
    <div className="screen screen--form settings">
      <TopBar title="Настройки" onBack={() => goBack('/ideas')} />

      <div className="stack">
        <section className="panel">
          <button type="button" className="settings-link" onClick={() => navigate('/stats')}>
            <span className="settings-link__text">
              <span className="settings-link__title">Статистика</span>
              <span className="field__hint">
                {monthCount ? `За месяц: ${monthCount} ${plural(monthCount, ['решение', 'решения', 'решений'])}` : 'Что вы выбираете чаще всего'}
              </span>
            </span>
            <span className="settings-link__arrow" aria-hidden="true">›</span>
          </button>
        </section>

        <section className="panel">
          <span className="field__label">Тема</span>
          <Segmented
            label="Тема"
            variant="accent"
            options={[
              { value: 'light', label: 'Светлая' },
              { value: 'dark', label: 'Тёмная' },
              { value: 'system', label: 'Как в системе' },
            ]}
            value={theme}
            onChange={setTheme}
          />
          <span className="field__hint">{THEME_HINT[theme]}</span>
        </section>


        <section className="panel">
          <span className="field__label">Резервная копия</span>
          <p className="panel__text">
            Файл с блюдами и журналом — запасная копия на всякий случай. Сохраняй его время от времени в «Файлы» или iCloud Drive.
          </p>
          <div className="backup-actions">
            <button type="button" className="btn-accent" onClick={() => void onExport()} disabled={!count && !journalCount}>
              <DownloadIcon size={18} />
              Сохранить
            </button>
            <ImportButton className="btn-secondary" onDone={setMessage}>
              <UploadIcon size={18} />
              Загрузить
            </ImportButton>
          </div>
          <span className="field__hint">
            {count !== undefined && `${count} ${plural(count, ['блюдо', 'блюда', 'блюд'])} · `}
            {!!journalCount && `${journalCount} ${plural(journalCount, ['запись', 'записи', 'записей'])} в журнале · `}
            {lastExportLabel(lastExport, today)}
          </span>
          {message && <p className="notice">{message}</p>}
        </section>
      </div>
    </div>
  );
}

function lastExportLabel(iso: string | null | undefined, today: string): string {
  if (!iso) return 'файл ещё не сохраняли';
  const days = daysBetween(toLocalDate(new Date(iso)), today);
  if (days <= 0) return 'файл сохранён сегодня';
  if (days === 1) return 'файл сохранён вчера';
  return `файл сохранён ${period(days)} назад`;
}
