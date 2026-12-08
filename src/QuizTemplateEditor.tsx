import { useState } from 'react';
import { Alert, App, Button, Checkbox, Flex, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Spin, Typography } from 'antd';
import type { UploadFile } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined, CopyOutlined, DeleteOutlined, MinusOutlined, PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request, save } from './api';
import { PackCoverField } from './PackCoverField';
import { difficultyLabels } from './quiz';
import { editQuiz, getCover, newRound, newSelection, packBody, packSettings, variantCount } from './quizSettings';
import type { Order, QuestionSettings, QuizDraft, QuizSettings, QuizTemplate, Round, Selection, TagOptions } from './quizSettings';
import { Failure } from './shared';

const difficulties = Object.entries(difficultyLabels).map(([value, label]) => ({ value, label }));
const formats = {
  artist: { label: 'Исполнителя по треку', ask: 'song', answer: 'artist.name' },
  track: { label: 'Трек по отрывку', ask: 'song', answer: 'song.name' },
  cover: { label: 'Исполнителя по обложке', ask: 'album.cover', answer: 'artist.name' },
  photo: { label: 'Исполнителя по фото', ask: 'artist_photo', answer: 'artist.name' },
  albums: { label: 'Исполнителя по списку альбомов', ask: 'album.list', answer: 'artist.name' },
};
const hints = [{ value: 'first_letter', label: 'Первая буква' }, { value: 'answer_vowels', label: 'Гласные ответа' }];
const rules = [{ value: 'snake_rule', label: 'Игра в города' }, { value: 'stairs_rule', label: 'На вырост' },
  { value: 'alphabet_rule', label: 'По алфавиту' }] as const;
const orders = [
  { value: 'one-by-one', label: 'Чередовать' },
  { value: 'shuffle-even', label: 'Перемешать поровну' },
  { value: 'blocks', label: 'Варианты подряд' },
  { value: 'shuffle', label: 'Перемешать с точными квотами' },
  { value: 'random', label: 'Выбирать по вероятности' },
];
const scopes = [{ value: 'artist', label: 'Теги исполнителя' }, { value: 'material', label: 'Теги материала вопроса' }];
const roundLabel = (round: Round, index: number) => round.name.trim() || `Раунд ${index + 1}`;
const includesLabel = (tags?: { in?: string[]; ex?: string[] }) =>
  [tags?.in?.join(' + '), tags?.ex?.length ? `без ${tags.ex.join(', ')}` : ''].filter(Boolean).join(' · ') || 'Любые теги';

function RoundEditor({ round, selection, selections, difficulty, index, length, change, move, duplicate, remove, editSelection }: {
  round: Round; selection: Selection; selections: Selection[]; difficulty: string; index: number; length: number;
  change: (patch: Partial<Round>) => void; move: (offset: number) => void; duplicate: () => void; remove: () => void; editSelection: () => void;
}) {
  const [openQuestionFields, setOpenQuestionFields] = useState<string[]>([]);
  const toggleQuestionField = (field: string) => setOpenQuestionFields(current =>
    current.includes(field) ? current.filter(item => item !== field) : [...current, field]);
  const config = round.defaults;
  const changeConfig = (patch: Partial<QuestionSettings>) => change({ defaults: { ...config, ...patch } });
  const format = (Object.entries(formats).find(([, item]) =>
    item.ask === (config.ask ?? 'song') && item.answer === (config.answer ?? 'artist.name'))?.[0] ?? 'artist') as keyof typeof formats;
  const activeRule = rules.find(item => config[item.value])?.value;
  const mediaWithoutYear = format === 'photo';
  const timeLabel = format === 'artist' || format === 'track' ? 'Отрывок' : 'Время на вопрос';
  const questionFields = [
    { key: 'difficulty', label: 'Сложность', control: <label className="quiz-field">Сложность раунда
      <Select aria-label="Сложность раунда" value={config.difficulty ?? ''}
        options={[{ value: '', label: `Как в пакете · ${difficultyLabels[difficulty]}` }, ...difficulties]}
        onChange={value => changeConfig({ difficulty: value || undefined })} />
    </label> },
    { key: 'number', label: 'Количество вопросов', control: <label className="quiz-field">Количество вопросов
      <InputNumber min={1} max={100} precision={0} value={round.question_num} onChange={value => value !== null && change({ question_num: value })} />
    </label> },
    { key: 'time', label: 'Время', control: <div className="quiz-editor-grid">
      <label className="quiz-field">{timeLabel}, сек.
        <InputNumber min={1} precision={0} value={config.timing?.guess ?? 30}
          onChange={value => value !== null && changeConfig({ timing: { ...config.timing, guess: value } })} />
      </label>
      <label className="quiz-field">Дополнительное время, сек.
        <InputNumber min={0} precision={0} value={config.timing?.last ?? 5}
          onChange={value => changeConfig({ timing: { ...config.timing, last: value ?? undefined } })} />
      </label>
    </div> },
    { key: 'tip', label: 'Подсказка', control: <label className="quiz-field">Подсказка
      <Select aria-label="Подсказка" options={[{ value: 'none', label: 'Без подсказки' }, ...hints]} value={config.tip ?? 'none'}
        onChange={tip => changeConfig({ tip })} />
    </label> },
    { key: 'rule', label: 'Правило', control: <label className="quiz-field">Правило
      <Select aria-label="Правило" options={[{ value: '', label: 'Без правила' }, ...rules]} value={activeRule ?? ''}
        onChange={value => changeConfig({ snake_rule: value === 'snake_rule', stairs_rule: value === 'stairs_rule', alphabet_rule: value === 'alphabet_rule' })} />
    </label> },
    { key: 'prompt', label: 'Текст', control: <label className="quiz-field">Текст вопроса
      <Input.TextArea value={config.prompt ?? ''} autoSize={{ minRows: 2 }} onChange={event => changeConfig({ prompt: event.target.value })} />
    </label> },
  ];
  return <section className="quiz-editor-section" aria-label="Настройки выбранного раунда">
    <Flex className="quiz-editor-head" align="center" justify="space-between" wrap>
      <Typography.Title level={5}>Раунд {index + 1}</Typography.Title>
      <Space wrap>
        <Button size="small" icon={<ArrowUpOutlined />} aria-label="Поднять раунд" disabled={index === 0} onClick={() => move(-1)} />
        <Button size="small" icon={<ArrowDownOutlined />} aria-label="Опустить раунд" disabled={index === length - 1} onClick={() => move(1)} />
        <Button size="small" icon={<CopyOutlined />} disabled={length >= 10} onClick={duplicate}>Дублировать</Button>
        {length > 1 && <Popconfirm title="Убрать этот раунд?" onConfirm={remove}>
          <Button size="small" icon={<DeleteOutlined />} aria-label="Убрать раунд" />
        </Popconfirm>}
      </Space>
    </Flex>
    <div className="quiz-editor-grid">
      <label className="quiz-field">Название раунда<Input value={round.name} onChange={event => change({ name: event.target.value })} /></label>
      <label className="quiz-field">Инструкция перед раундом
        <Input.TextArea value={round.desc ?? ''} autoSize={{ minRows: 2 }} onChange={event => change({ desc: event.target.value })} />
      </label>
    </div>
    <div className="quiz-editor-group">
      <Typography.Title level={5}>Вопросы</Typography.Title>
      <div className="quiz-editor-grid">
        <label className="quiz-field">Что угадываем
          <Select aria-label="Что угадываем" value={format} options={Object.entries(formats).map(([value, item]) => ({ value, label: item.label }))}
            onChange={(value: keyof typeof formats) => {
              const { ask, answer } = formats[value];
              changeConfig({ ask, answer });
            }} />
        </label>
      </div>
      <Space wrap className="quiz-inline-actions">
        {questionFields.map(({ key, label }) => {
          const expanded = openQuestionFields.includes(key);
          return <Button key={key} type="link" icon={expanded ? <MinusOutlined /> : <PlusOutlined />}
            aria-expanded={expanded} onClick={() => toggleQuestionField(key)}>{label}</Button>;
        })}
      </Space>
      {openQuestionFields.length > 0 && <div className="quiz-editor-grid quiz-inline-actions">
        {questionFields.filter(field => openQuestionFields.includes(field.key)).map(field =>
          <div key={field.key} style={field.key === 'time' ? { gridColumn: '1 / -1' } : undefined}>{field.control}</div>)}
      </div>}
    </div>
    <div className="quiz-editor-group">
      <Flex className="quiz-editor-head" align="center" justify="space-between" wrap>
        <Typography.Title level={5}>Музыка раунда</Typography.Title>
        <Button type="link" onClick={editSelection}>Настроить подборку</Button>
      </Flex>
      <Select aria-label="Подборка музыки" value={selection.id} options={selections.map(item => ({ value: item.id, label: item.name }))}
        onChange={selection_id => change({ selection_id })} style={{ width: '100%' }} />
      <div className="quiz-selection-summary">
        <Typography.Text type="secondary">{scopes.find(item => item.value === selection.tag_scope)?.label}
          {selection.maps.length > 1 && ` · ${orders.find(item => item.value === selection.shuffling)?.label}`}</Typography.Text>
        <ul>{selection.maps.map((item, index) => {
          const count = variantCount(round, selection, index);
          return <li key={index}>{count === undefined ? `${item.probability ?? item.posibility ?? 0}%` : count} · {includesLabel(item.tags)}</li>;
        })}</ul>
      </div>
      {!mediaWithoutYear && <>
        {config.year && <div className="quiz-editor-grid">
          <label className="quiz-field">Год выпуска с<InputNumber min={0} max={9999} precision={0} value={config.year.s}
            onChange={value => changeConfig({ year: { ...config.year, s: value ?? undefined } })} /></label>
          <label className="quiz-field">Год выпуска по<InputNumber min={0} max={9999} precision={0} value={config.year.t}
            onChange={value => changeConfig({ year: { ...config.year, t: value ?? undefined } })} /></label>
        </div>}
        <Button type="link" icon={config.year ? undefined : <PlusOutlined />} onClick={() => changeConfig({ year: config.year ? undefined : {} })}>
          {config.year ? 'Убрать годы' : 'Годы выпуска'}
        </Button>
      </>}
    </div>
  </section>;
}

function SelectionEditor({ selection, tags, used, change, locked }: {
  selection: Selection; tags: TagOptions; used: number; change: (patch: Partial<Selection>) => void; locked: boolean;
}) {
  return <section className="quiz-editor-section" aria-label="Настройки подборки">
    <Flex className="quiz-editor-head" align="center" justify="space-between" wrap>
      <Typography.Title level={5}>{selection.name}</Typography.Title>
      <Typography.Text type="secondary">Раундов с этой подборкой · {used}</Typography.Text>
    </Flex>
    <div className="quiz-editor-grid">
      {!locked && <label className="quiz-field">Название подборки<Input value={selection.name}
        onChange={event => change({ name: event.target.value })} /></label>}
      <label className="quiz-field">Где искать теги<Select aria-label="Где искать теги" options={scopes} value={selection.tag_scope}
        onChange={tag_scope => change({ tag_scope, maps: selection.maps.map(({ tag_scope: _scope, ...variant }) => {
          void _scope;
          return variant;
        }) })} /></label>
      {selection.maps.length > 1 && <label className="quiz-field">Порядок вариантов
        <Select<Order> aria-label="Порядок вариантов" value={selection.shuffling}
          options={orders} onChange={shuffling => change({ shuffling })} />
      </label>}
    </div>
    {selection.maps.length > 1 && selection.shuffling === 'blocks' && <Typography.Text type="secondary">
      Сначала вопросы первого варианта, затем второго и следующих.
    </Typography.Text>}
    {selection.maps.map((item, index) => {
      const { tags: included, count, probability, posibility, ...details } = item;
      const patchVariant = (patch: Partial<typeof item>) => change({ maps: selection.maps.map((value, i) => i === index ? { ...value, ...patch } : value) });
      return <div key={index} className="quiz-editor-group">
        <Flex className="quiz-editor-head" align="center" justify="space-between" wrap>
          <Typography.Title level={5}>Вариант {index + 1}</Typography.Title>
          {selection.maps.length > 1 && <Popconfirm title="Убрать вариант из подборки?" onConfirm={() => {
            const maps = selection.maps.filter((_, i) => i !== index);
            change({ maps, shuffling: maps.length === 1 ? 'one-by-one' : selection.shuffling });
          }}>
            <Button type="text" icon={<DeleteOutlined />} aria-label={`Убрать вариант ${index + 1}`} />
          </Popconfirm>}
        </Flex>
        <div className="quiz-editor-grid">
          <label className="quiz-field">Включить теги
            <Select mode="multiple" aria-label={`Включить теги в варианте ${index + 1}`} options={tags} value={included?.in ?? []}
              placeholder="Любые теги" showSearch={{ optionFilterProp: 'label' }} onChange={values => patchVariant({ tags: { ...included, in: values } })} />
          </label>
          <label className="quiz-field">Исключить теги
            <Select mode="multiple" aria-label={`Исключить теги в варианте ${index + 1}`} options={tags} value={included?.ex ?? []}
              placeholder="Без исключений" showSearch={{ optionFilterProp: 'label' }} onChange={values => patchVariant({ tags: { ...included, ex: values } })} />
          </label>
          {selection.shuffling === 'shuffle' && <label className="quiz-field">Вопросов по квоте
            <InputNumber min={1} max={100} value={count} onChange={value => patchVariant({ count: value ?? undefined })} />
          </label>}
          {selection.shuffling === 'random' && <label className="quiz-field">Вероятность, %
            <InputNumber min={1} max={100} value={probability ?? posibility} onChange={value => patchVariant({ probability: value ?? undefined })} />
          </label>}
        </div>
        {Object.values(details).some(value => value != null) && <Flex align="center" gap={4} wrap>
          <Typography.Text type="secondary">Этот вариант переопределяет настройки вопроса из старого шаблона.</Typography.Text>
          <Button type="link" onClick={() => change({
            maps: selection.maps.map((value, i) => i === index ? { tags: included, count, probability, posibility } : value),
          })}>Использовать настройки раунда</Button>
        </Flex>}
      </div>;
    })}
    <Button className="quiz-inline-actions" icon={<PlusOutlined />} onClick={() => change({ maps: [...selection.maps, { tags: {} }] })}
      disabled={selection.maps.length >= 100}>Добавить вариант</Button>
  </section>;
}

export function QuizTemplateEditor({ options, onClose, onCreated }: {
  options: TagOptions; onClose: () => void; onCreated: (id: string) => void;
}) {
  const { message } = App.useApp();
  const client = useQueryClient();
  const [draft, setDraft] = useState<QuizDraft>();
  const [list, setList] = useState(true);
  const [template, setTemplate] = useState<QuizTemplate>();
  const [page, setPage] = useState<'rounds' | 'selections'>('rounds');
  const [index, setIndex] = useState(0);
  const [selectionId, setSelectionId] = useState('');
  const [pendingSelections, setPendingSelections] = useState<string[]>([]);
  const [details, setDetails] = useState(false);
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [naming, setNaming] = useState(false);
  const [form] = Form.useForm<{ name: string; choose: boolean }>();
  const templates = useQuery({
    queryKey: ['quiz-templates'],
    queryFn: ({ signal }) => request<QuizTemplate[]>('/quiz-templates', { signal }),
  });
  const generation = useMutation({
    mutationFn: ({ settings, cover }: { settings: QuizSettings; cover?: File }) =>
      save<{ id: string }>('/quiz-packs', 'POST', packBody(settings, cover)),
    onSuccess: async pack => {
      void message.success('Пакет создан');
      await client.invalidateQueries({ queryKey: ['quiz-packs'] });
      onCreated(pack.id);
    },
  });
  const templateSave = useMutation({
    mutationFn: ({ name, settings, id }: { name: string; settings: QuizSettings; id?: string }) =>
      save<QuizTemplate>(id ? `/quiz-templates/${id}` : '/quiz-templates', id ? 'PATCH' : 'POST', { name, settings }),
    onSuccess: saved => {
      setTemplate(saved);
      setNaming(false);
      void client.invalidateQueries({ queryKey: ['quiz-templates'] });
      void message.success('Шаблон сохранён');
    },
  });
  const templateDelete = useMutation({
    mutationFn: (id: string) => save<void>(`/quiz-templates/${id}`, 'DELETE'),
    onSuccess: (_, id) => {
      setTemplate(current => current?.id === id ? undefined : current);
      client.setQueryData<QuizTemplate[]>(['quiz-templates'], current => current?.filter(item => item.id !== id));
      void client.invalidateQueries({ queryKey: ['quiz-templates'] });
      void message.success('Шаблон удалён');
    },
  });
  const saving = generation.isPending || templateSave.isPending || templateDelete.isPending;

  function open(source?: QuizTemplate, quick = false) {
    generation.reset();
    const config = editQuiz(source?.settings, source?.name);
    if (quick && source && !source.settings.choose_tags_on_launch) {
      generation.mutate({ settings: packSettings(config) });
      return;
    }
    const needsTags = quick ? [...new Set(config.rounds.map(round => round.selection_id))] : [];
    setDraft(config);
    setList(false);
    setTemplate(source);
    setIndex(0);
    setSelectionId(needsTags[0] || config.rounds[0].selection_id);
    setPendingSelections(needsTags);
    setPage(needsTags.length ? 'selections' : 'rounds');
    setDetails(false);
    setFiles([]);
  }

  function generate(config: QuizDraft) {
    if (!config.name.trim()) {
      void message.warning('Введите название пакета');
      return;
    }
    generation.mutate({ settings: packSettings(config), cover: getCover(files) });
  }

  if (list || !draft) return <Modal open onCancel={saving ? undefined : onClose} footer={null} title="Создать квиз-пакет" width={640}>
    <Failure error={templates.error || generation.error || templateDelete.error} />
    <Space wrap>
      <Button icon={<PlusOutlined />} disabled={saving} onClick={() => open()}>С нуля</Button>
      {draft && <Button disabled={saving} onClick={() => setList(false)}>Вернуться к текущему пакету</Button>}
    </Space>
    {templates.isPending ? <div className="quiz-editor-group"><Spin aria-label="Загружаем шаблоны" /></div> :
      templates.data?.map(item => <Flex key={item.id} className="quiz-editor-group" align="center" justify="space-between" gap={8} wrap>
        <div><Typography.Text strong>{item.name}</Typography.Text>
          <div className="muted">Раундов · {item.settings.rounds.length}{item.settings.choose_tags_on_launch ? ' · теги при запуске' : ''}</div>
        </div>
        <Space wrap>
          <Popconfirm title={`Удалить шаблон «${item.name}»?`} okText="Удалить" cancelText="Отмена"
            okButtonProps={{ danger: true }} onConfirm={() => templateDelete.mutateAsync(item.id)}>
            <Button icon={<DeleteOutlined />} aria-label={`Удалить шаблон «${item.name}»`} disabled={saving}
              loading={templateDelete.isPending && templateDelete.variables === item.id} />
          </Popconfirm>
          <Button disabled={saving} onClick={() => open(item)}>Настроить</Button>
          <Button type="primary" loading={generation.isPending && generation.variables.settings.name === (item.settings.name?.trim() || item.name)}
            disabled={saving} onClick={() => open(item, true)}>Создать</Button>
        </Space>
      </Flex>)}
  </Modal>;

  const round = draft.rounds[index];
  const selection = draft.selections.find(item => item.id === (page === 'rounds' ? round.selection_id : selectionId)) ?? draft.selections[0];
  const used = draft.rounds.filter(item => item.selection_id === selection.id).length;
  const choosing = pendingSelections.length > 0;
  const change = (patch: Partial<QuizDraft>) => setDraft({ ...draft, ...patch });
  const changeRound = (patch: Partial<Round>) => change({ rounds: draft.rounds.map((item, i) => i === index ? { ...item, ...patch } : item) });
  const changeSelection = (patch: Partial<Selection>) => change({ selections: draft.selections.map(item => item.id === selection.id ? { ...item, ...patch } : item) });
  function move(offset: number) {
    if (!draft) return;
    const other = index + offset;
    if (other < 0 || other >= draft.rounds.length) return;
    const rounds = [...draft.rounds];
    [rounds[index], rounds[other]] = [rounds[other], rounds[index]];
    change({ rounds });
    setIndex(other);
  }
  function applySelection() {
    const rest = pendingSelections.slice(1);
    if (rest.length) {
      setSelectionId(rest[0]);
      setPendingSelections(rest);
    } else {
      setPendingSelections([]);
      setPage('rounds');
      if (draft) generate(draft);
    }
  }
  function toTemplates() {
    generation.reset();
    if (pendingSelections.length) {
      setDraft(undefined);
      setPendingSelections([]);
    }
    setList(true);
  }
  return <>
    <Modal open width={940} title={choosing ? 'Подберите музыку для этого пакета' : 'Редактор квиз-пакета'}
      onCancel={saving ? undefined : onClose} footer={<Flex align="center" justify="space-between" gap={8} wrap>
        <Typography.Text type="secondary">
          {choosing ? `Осталось подборок · ${pendingSelections.length}` :
            `Раундов ${draft.rounds.length} · Вопросов ${draft.rounds.reduce((sum, item) => sum + item.question_num, 0)}`}
        </Typography.Text>
        <Space wrap>
          {choosing ? <><Button onClick={toTemplates}>Отмена</Button><Button type="primary" onClick={applySelection}>
            {pendingSelections.length === 1 ? 'Создать пакет' : 'Следующая подборка'}
          </Button></> : <>
            <Button disabled={saving} onClick={() => {
              templateSave.reset();
              form.setFieldsValue({ name: '', choose: template?.settings.choose_tags_on_launch ?? false });
              setNaming(true);
            }}>Сохранить как шаблон</Button>
            <Button type="primary" loading={generation.isPending} disabled={templateSave.isPending} onClick={() => generate(draft)}>Создать пакет</Button>
          </>}
        </Space>
      </Flex>}>
      <Failure error={generation.error || (!naming ? templateSave.error : null)} />
      {choosing ? <Alert showIcon type="info" title="Теги можно изменить для этого запуска. Сохранённый шаблон сохранит свои настройки." /> : <>
        <div className="quiz-editor-grid quiz-package-header">
          <label className="quiz-field">Название пакета<Input value={draft.name} onChange={event => change({ name: event.target.value })} /></label>
          <label className="quiz-field">Сложность пакета<Select aria-label="Сложность пакета" options={difficulties} value={draft.difficulty}
            onChange={difficulty => change({ difficulty })} /></label>
        </div>
        <Button className="quiz-appearance-toggle" type="link" onClick={() => setDetails(!details)} aria-expanded={details}>
          {details ? 'Свернуть оформление' : 'Обложка и описание'}
        </Button>
        {details && <div className="quiz-editor-grid quiz-appearance">
          <label className="quiz-field">Описание пакета<Input.TextArea value={draft.description}
            onChange={event => change({ description: event.target.value })} autoSize={{ minRows: 2 }} /></label>
          <PackCoverField files={files} onChange={setFiles} />
        </div>}
        {draft.artist_tag && <label className="quiz-field quiz-appearance">Общий тег исполнителя из старого шаблона
          <Select allowClear aria-label="Общий тег исполнителя из старого шаблона" options={options} value={draft.artist_tag}
            onChange={artist_tag => change({ artist_tag })} />
        </label>}
        <Flex className="quiz-editor-nav" justify="space-between" gap={8} wrap>
          <Space wrap>
            <Button type={page === 'rounds' ? 'primary' : 'default'} onClick={() => setPage('rounds')}>Раунды</Button>
            <Button type={page === 'selections' ? 'primary' : 'default'} onClick={() => setPage('selections')}>Подборки</Button>
          </Space>
          <Button type="text" disabled={saving} onClick={toTemplates}>Шаблоны</Button>
        </Flex>
      </>}
      <div className={choosing ? 'quiz-editor-layout quiz-editor-single' : 'quiz-editor-layout'}>
        {!choosing && <aside className="quiz-editor-section" aria-label={page === 'rounds' ? 'Порядок раундов' : 'Подборки музыки'}>
          {page === 'rounds' ? <>
            {draft.rounds.map((item, i) => <Button key={item.id} block className="quiz-editor-choice" type={index === i ? 'primary' : 'text'}
              aria-current={index === i} onClick={() => setIndex(i)}>
              <span>{i + 1}. {roundLabel(item, i)}</span><small>{difficultyLabels[item.defaults.difficulty || draft.difficulty]} · {item.question_num} вопр.</small>
            </Button>)}
            <Button type="link" icon={<PlusOutlined />} disabled={draft.rounds.length >= 10} onClick={() => {
              change({ rounds: [...draft.rounds, newRound(round.selection_id)] });
              setIndex(draft.rounds.length);
            }}>Добавить раунд</Button>
          </> : <>
            {draft.selections.map(item => <Button key={item.id} block className="quiz-editor-choice" type={selection.id === item.id ? 'primary' : 'text'}
              aria-current={selection.id === item.id} onClick={() => setSelectionId(item.id)}>
              <span>{item.name || 'Подборка без названия'}</span><small>Раундов · {draft.rounds.filter(round => round.selection_id === item.id).length}</small>
            </Button>)}
            <Button type="link" icon={<PlusOutlined />} onClick={() => {
              const item = newSelection();
              change({ selections: [...draft.selections, item] });
              setSelectionId(item.id);
            }}>Новая подборка</Button>
            {used === 0 && <Popconfirm title="Удалить подборку?" onConfirm={() => {
              const selections = draft.selections.filter(item => item.id !== selection.id);
              change({ selections });
              setSelectionId(selections[0].id);
            }}><Button type="text" danger>Удалить подборку</Button></Popconfirm>}
          </>}
        </aside>}
        {page === 'rounds' ?
          <RoundEditor key={round.id} round={round} selection={selection} selections={draft.selections} difficulty={draft.difficulty}
            index={index} length={draft.rounds.length} change={changeRound} move={move}
            duplicate={() => {
              const rounds = [...draft.rounds];
              rounds.splice(index + 1, 0, { ...round, id: crypto.randomUUID() });
              change({ rounds });
              setIndex(index + 1);
            }}
            remove={() => {
              change({ rounds: draft.rounds.filter((_, i) => i !== index) });
              setIndex(Math.min(index, draft.rounds.length - 2));
            }}
            editSelection={() => {
              setSelectionId(round.selection_id);
              setPage('selections');
            }} /> :
          <SelectionEditor selection={selection} tags={options} used={used} change={changeSelection} locked={choosing} />}
      </div>
    </Modal>
    {naming && <Modal open title="Сохранить шаблон" onCancel={() => setNaming(false)}
      footer={<Space wrap>
        {template && <Button disabled={templateSave.isPending} onClick={() =>
          templateSave.mutate({ id: template.id, name: template.name, settings: packSettings(draft, form.getFieldValue('choose')) })}>Обновить «{template.name}»</Button>}
        <Button type="primary" loading={templateSave.isPending} onClick={() => form.submit()}>Сохранить новый</Button>
      </Space>}>
      <Failure error={templateSave.error} />
      <Form form={form} name="quiz-template-name" layout="vertical" clearOnDestroy onFinish={({ name, choose }) =>
        templateSave.mutate({ name, settings: packSettings(draft, choose) })}>
        <Form.Item name="name" label="Название нового шаблона" rules={[{ required: true, whitespace: true }]}><Input /></Form.Item>
        <Form.Item name="choose" valuePropName="checked">
          <Checkbox>Выбирать теги при запуске</Checkbox>
        </Form.Item>
      </Form>
    </Modal>}
  </>;
}
