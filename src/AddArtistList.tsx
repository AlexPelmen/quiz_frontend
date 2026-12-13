import { useState } from 'react';
import { Alert, App, Button, Input, Modal, Progress, Select, Typography } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { saveArtistListEntry } from './api';
import { parseArtistList, type ArtistListError } from './artistList';
import { useTags } from './Tags';

export function AddArtistList() {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [errors, setErrors] = useState<ArtistListError[]>([]);
  const [result, setResult] = useState<{ added: number; included: number } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [running, setRunning] = useState(false);
  const { message } = App.useApp();
  const client = useQueryClient();
  const tags = useTags();

  const close = () => { setOpen(false); setValue(''); setSelectedTags([]); setErrors([]); setResult(null); setProgress(null); };
  const submit = async () => {
    if (running) return;
    const parsed = parseArtistList(value);
    setResult(null);
    if (!parsed.entries.length) {
      setErrors(parsed.errors);
      return;
    }
    setErrors([]);
    setRunning(true);
    setProgress({ done: 0, total: parsed.entries.length });
    const failures = [...parsed.errors];
    let added = 0;
    let included = 0;
    for (const [index, entry] of parsed.entries.entries()) {
      try {
        if (await saveArtistListEntry(entry.body, selectedTags)) {
          added++;
        } else {
          included++;
        }
      } catch (error) {
        failures.push({ input: entry.original, position: entry.position, message: error instanceof Error ? error.message : 'Не удалось создать запись.' });
      }
      setProgress({ done: index + 1, total: parsed.entries.length });
    }
    await client.invalidateQueries({ queryKey: ['artists'] });
    await client.invalidateQueries({ queryKey: ['artist-options'] });
    setRunning(false);
    setProgress(null);
    if (!failures.length) {
      close();
      void message.success(summary(added, included));
    } else {
      failures.sort((a, b) => a.position - b.position);
      setResult({ added, included });
      setErrors(failures);
      setValue(failures.map(item => item.input).join('\n'));
    }
  };

  return <>
    <Button className="artist-bulk-button" onClick={() => setOpen(true)}>Добавить список имён/ссылок</Button>
    <Modal title="Добавить исполнителей списком" open={open} onCancel={close} onOk={() => void submit()}
      okText="Добавить" cancelText="Отмена" confirmLoading={running} closable={!running} mask={{ closable: !running }}
      cancelButtonProps={{ disabled: running }} keyboard={!running}>
      <Typography.Paragraph>Введите имена исполнителей или ссылки на их каналы YouTube / YouTube Music.
        Разделяйте записи новой строкой, запятой, точкой с запятой, вертикальной чертой или табуляцией.
        В именах запятые и точки с запятой считаются разделителями.</Typography.Paragraph>
      <Typography.Paragraph type="secondary">Поддерживаются ссылки на каналы в формате /@имя и /channel/UC….
        Повторные ссылки пропускаются. Добавление по имени включает найденного исполнителя в квиз.</Typography.Paragraph>
      {result && <Alert type="info" showIcon title={summary(result.added, result.included)} style={{ marginBottom: 12 }} />}
      {errors.length > 0 && <Alert type="error" showIcon title={result ? `Пропущено строк: ${errors.length}` : 'Проверьте список'}
        description={<ul className="artist-list-errors">{errors.map(item =>
          <li key={item.position}>{item.input && <strong>{item.input} — </strong>}{item.message}</li>)}</ul>} style={{ marginBottom: 12 }} />}
      <Input.TextArea aria-label="Имена или ссылки исполнителей" value={value} disabled={running} autoSize={{ minRows: 7, maxRows: 15 }}
        placeholder={'Vampire Weekend\nThe Fray\nhttps://www.youtube.com/@artist'} onChange={event => setValue(event.target.value)} />
      <div style={{ marginTop: 16 }}>
        <Typography.Text>Теги для всех исполнителей</Typography.Text>
        <Select aria-label="Теги для всех исполнителей" mode="multiple" showSearch={{ optionFilterProp: 'label' }}
          placeholder="Выберите теги" value={selectedTags} onChange={setSelectedTags} style={{ width: '100%', marginTop: 4 }}
          options={tags.data?.map(tag => ({ value: tag.name, label: tag.name }))} loading={tags.isPending}
          disabled={running || tags.isError} />
        {tags.isError && <Alert type="error" showIcon title="Не удалось загрузить теги" description={<Button type="link" onClick={() => void tags.refetch()}>Повторить</Button>} />}
      </div>
      {progress && <Progress aria-label="Добавление исполнителей" percent={Math.round(progress.done / progress.total * 100)}
        format={() => `${progress.done} / ${progress.total}`} />}
    </Modal>
  </>;
}

function summary(added: number, included: number) {
  return included ? `Добавлено карточек: ${added}. Включено в квиз по имени: ${included}` : `Добавлено карточек: ${added}`;
}
