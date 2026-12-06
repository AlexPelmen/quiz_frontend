import { useState } from 'react';
import { App, Button, Checkbox, Col, Collapse, Dropdown, Form, Input, InputNumber, Modal, Row, Select, Space, Typography, Upload } from 'antd';
import type { FormInstance, UploadFile } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request, save } from './api';
import { difficultyLabels, ruleFor } from './quiz';
import { Failure, useAction } from './shared';

type Order = 'one-by-one' | 'shuffle' | 'random';
type Tags = { in?: string[]; ex?: string[] };
type QuestionSettings = {
  prompt?: string;
  timing?: { guess?: number; last?: number };
  year?: { s?: number; t?: number };
  tags?: Tags;
  ask?: string;
  answer?: string;
  tip?: string;
  difficulty?: string;
  snake_rule?: boolean;
  stairs_rule?: boolean;
  alphabet_rule?: boolean;
};
type Variant = QuestionSettings & { count?: number; probability?: number };
type Round = QuestionSettings & {
  name?: string; desc?: string; question_num?: number; defaults?: QuestionSettings; maps?: Variant[]; shuffling?: Order;
};
type QuizSettings = {
  name?: string; description?: string; desc?: string; tags?: string[]; artist_tag?: string; difficulty?: string;
  defaults?: QuestionSettings; maps?: Variant[]; shuffling?: Order; rounds: Round[];
};
type QuizTemplate = { id: string; name: string; settings: QuizSettings };
type TagOptions = { value: string; label: string }[];
type Path = (string | number)[];

const orders = [
  { value: 'one-by-one', label: 'По очереди' },
  { value: 'shuffle', label: 'Перемешать с точным количеством' },
  { value: 'random', label: 'Выбирать по вероятности' },
];
const difficulties = Object.entries(difficultyLabels).map(([value, label]) => ({ value, label }));
const media = [
  { value: 'song', label: 'Отрывок трека' },
  { value: 'artist_photo', label: 'Фото или логотип исполнителя' },
  { value: 'album.cover', label: 'Обложка альбома' },
  { value: 'album.list', label: 'Список альбомов' },
];
const answers = [{ value: 'artist.name', label: 'Исполнитель' }, { value: 'song.name', label: 'Трек' }];
const hints = [
  { value: 'none', label: 'Без подсказки' },
  { value: 'first_letter', label: 'Первая буква' },
  { value: 'answer_vowels', label: 'Гласные ответа' },
];
const sequenceOptions = [{ value: 'true', label: 'Да' }, { value: 'false', label: 'Нет' }];
const presets: Record<string, QuestionSettings> = {
  artist_by_track: { ask: 'song', answer: 'artist.name', tip: 'none' },
  artist_initial: { ask: 'song', answer: 'artist.name', tip: 'first_letter' },
  track_vowels: { ask: 'song', answer: 'song.name', tip: 'answer_vowels' },
  artist_by_cover: { ask: 'album.cover', answer: 'artist.name', tip: 'none' },
  artist_by_logo: { ask: 'artist_photo', answer: 'artist.name', tip: 'none' },
  artist_by_albums: { ask: 'album.list', answer: 'artist.name', tip: 'none' },
  artist_cities: { ask: 'song', answer: 'artist.name', tip: 'none', snake_rule: true },
  artist_growth: { ask: 'song', answer: 'artist.name', tip: 'none', stairs_rule: true },
  artist_alphabet: { ask: 'song', answer: 'artist.name', tip: 'none', alphabet_rule: true },
};

function TagFilter({ value, onChange, options }: { value?: Tags; onChange?: (tags?: Tags) => void; options: TagOptions }) {
  return <Space orientation="vertical" style={{ width: '100%' }}>
    <Checkbox checked={value !== undefined} onChange={event => onChange?.(event.target.checked ? {} : undefined)}>Свои теги</Checkbox>
    {value !== undefined && <>
      <Select mode="multiple" aria-label="Обязательные теги" placeholder="Обязательные теги" value={value.in ?? []}
        options={options} showSearch={{ optionFilterProp: 'label' }} style={{ width: '100%' }}
        onChange={tags => onChange?.({ ...value, in: tags })} />
      <Select mode="multiple" aria-label="Исключённые теги" placeholder="Исключённые теги" value={value.ex ?? []}
        options={options} showSearch={{ optionFilterProp: 'label' }} style={{ width: '100%' }}
        onChange={tags => onChange?.({ ...value, ex: tags })} />
    </>}
  </Space>;
}

function QuestionFields({ path, options }: { path: Path; options: TagOptions }) {
  return <>
    <Row gutter={[12, 0]}>
      <Col xs={24} sm={8}><Form.Item name={[...path, 'ask']} label="Материал">
        <Select allowClear placeholder="Наследовать" options={media} />
      </Form.Item></Col>
      <Col xs={24} sm={8}><Form.Item name={[...path, 'answer']} label="Что угадать">
        <Select allowClear placeholder="Наследовать" options={answers} />
      </Form.Item></Col>
      <Col xs={24} sm={8}><Form.Item name={[...path, 'difficulty']} label="Сложность подбора">
        <Select allowClear placeholder="Наследовать" options={difficulties} />
      </Form.Item></Col>
    </Row>
    <Form.Item name={[...path, 'tags']} label="Теги материала вопроса"><TagFilter options={options} /></Form.Item>
    <Collapse size="small" items={[{ key: 'more', label: 'Подсказка, время, годы и правила', children: <>
      <Form.Item name={[...path, 'prompt']} label="Текст вопроса"><Input placeholder="Например, «Назовите исполнителя»" /></Form.Item>
      <Form.Item name={[...path, 'tip']} label="Подсказка"><Select allowClear placeholder="Наследовать" options={hints} /></Form.Item>
      <Row gutter={12}>
        <Col xs={24} sm={12}><Form.Item name={[...path, 'timing', 'guess']} label="На вопрос, сек." help="Для трека это максимальная длина отрывка">
          <InputNumber min={1} precision={0} placeholder="Наследовать" style={{ width: '100%' }} />
        </Form.Item></Col>
        <Col xs={24} sm={12}><Form.Item name={[...path, 'timing', 'last']} label="Дополнительное время, сек.">
          <InputNumber min={0} precision={0} placeholder="Наследовать" style={{ width: '100%' }} />
        </Form.Item></Col>
      </Row>
      <Row gutter={12}>
        <Col xs={24} sm={12}><Form.Item name={[...path, 'year', 's']} label="Год выпуска с">
          <InputNumber min={0} max={9999} precision={0} placeholder="0 — без границы" style={{ width: '100%' }} />
        </Form.Item></Col>
        <Col xs={24} sm={12}><Form.Item name={[...path, 'year', 't']} label="Год выпуска по">
          <InputNumber min={0} max={9999} precision={0} placeholder="0 — без границы" style={{ width: '100%' }} />
        </Form.Item></Col>
      </Row>
      <Row gutter={12}>
        {([['snake_rule', 'На последнюю букву'], ['stairs_rule', 'На вырост'], ['alphabet_rule', 'По алфавиту']] as const).map(([key, label]) =>
          <Col key={key} xs={24} sm={8}><Form.Item name={[...path, key]} label={label}
            getValueProps={(value?: boolean) => ({ value: value === undefined ? undefined : String(value) })}
            normalize={(value?: string) => value === undefined ? undefined : value === 'true'}>
            <Select allowClear placeholder="Наследовать" options={sequenceOptions} />
          </Form.Item></Col>)}
      </Row>
    </> }]} />
  </>;
}

function Variants({ name, options, order }: { name: Path; options: TagOptions; order: Order }) {
  return <Form.List name={name}>{(fields, { add, remove, move }) => <>
    <Collapse size="small" items={fields.map((field, index) => ({
      key: field.key,
      label: `Вариант ${index + 1}`,
      extra: <Space onClick={event => event.stopPropagation()}>
        <Button size="small" type="text" aria-label="Поднять вариант" icon={<ArrowUpOutlined />} disabled={index === 0} onClick={() => move(index, index - 1)} />
        <Button size="small" type="text" aria-label="Опустить вариант" icon={<ArrowDownOutlined />} disabled={index === fields.length - 1} onClick={() => move(index, index + 1)} />
        <Button size="small" type="text" danger aria-label="Убрать вариант" icon={<DeleteOutlined />} onClick={() => remove(field.name)} />
      </Space>,
      children: <>
        {order !== 'one-by-one' && <Form.Item name={[field.name, order === 'shuffle' ? 'count' : 'probability']}
          label={order === 'shuffle' ? 'Вопросов' : 'Вероятность, %'}>
          <InputNumber min={1} max={100} precision={0} />
        </Form.Item>}
        <QuestionFields path={[field.name]} options={options} />
      </>,
    }))} />
    <Button type="dashed" icon={<PlusOutlined />} style={{ marginTop: 8 }} onClick={() => add({})}>Добавить вариант</Button>
  </>}</Form.List>;
}

function RoundFields({ index, round, form, options, order }: {
  index: number; round?: Round; form: FormInstance<QuizSettings>; options: TagOptions; order: Order;
}) {
  const path = ['rounds', index] as const;
  return <>
    <Row gutter={12}>
      <Col xs={24} sm={17}><Form.Item name={[index, 'name']} label="Название раунда"><Input /></Form.Item></Col>
      <Col xs={24} sm={7}><Form.Item name={[index, 'question_num']} label="Вопросов">
        <InputNumber min={1} max={100} placeholder="10" precision={0} style={{ width: '100%' }} />
      </Form.Item></Col>
    </Row>
    <Form.Item name={[index, 'desc']} label="Инструкция перед раундом"><Input.TextArea autoSize /></Form.Item>
    <Form.Item name={[index, 'shuffling']} label="Порядок вариантов">
      <Select allowClear placeholder="Как в пакете" options={orders} />
    </Form.Item>
    <Collapse size="small" items={[
      { key: 'defaults', label: 'Настройки вопросов раунда', children: <QuestionFields path={[index, 'defaults']} options={options} /> },
      { key: 'variants', label: 'Варианты вопросов раунда', children: <>
        <Checkbox checked={round?.maps !== undefined}
          onChange={event => form.setFieldValue([...path, 'maps'], event.target.checked ? [] : undefined)}>Свои варианты</Checkbox>
        {round?.maps !== undefined && <Variants name={[index, 'maps']} options={options} order={round.shuffling ?? order} />}
      </> },
    ]} />
  </>;
}

function initialQuiz(template?: QuizTemplate): QuizSettings {
  if (!template) return { rounds: [{ question_num: 10 }] };
  const { rounds, description, desc, ...settings } = template.settings;
  return {
    ...settings,
    description: description || desc,
    rounds: rounds.map(({ name, desc, question_num, defaults, shuffling, maps, ...direct }) => ({
      name, desc, question_num, shuffling, maps, defaults: { ...direct, ...defaults },
    })),
  };
}

function Editor({ template, options, onClose }: { template?: QuizTemplate; options: TagOptions; onClose: () => void }) {
  const [form] = Form.useForm<QuizSettings>();
  const [nameForm] = Form.useForm<{ name: string }>();
  const [naming, setNaming] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(template);
  const [coverFiles, setCoverFiles] = useState<UploadFile[]>([]);
  const { message } = App.useApp();
  const client = useQueryClient();
  const generation = useAction();
  const templateSave = useMutation({
    mutationFn: ({ name, settings, id }: { name: string; settings: QuizSettings; id?: string }) =>
      save<QuizTemplate>(id ? `/quiz-templates/${id}` : '/quiz-templates', id ? 'PATCH' : 'POST', { name, settings }),
    onSuccess: saved => {
      setEditingTemplate(saved);
      setNaming(false);
      void client.invalidateQueries({ queryKey: ['quiz-templates'] });
      void message.success('Шаблон сохранён');
    },
  });
  const order = (Form.useWatch('shuffling', { form, preserve: true }) as Order | undefined) ?? 'one-by-one';
  const rounds = Form.useWatch('rounds', { form, preserve: true }) as Round[] | undefined;
  const total = rounds?.reduce((sum, round) => sum + (round.question_num ?? 10), 0);

  async function settings() {
    return form.validateFields().then(() => form.getFieldsValue(true), () => null);
  }

  async function generate() {
    const values = await settings();
    if (!values) return;
    if (!values.name?.trim()) {
      form.setFields([{ name: 'name', errors: ['Введите название пакета'] }]);
      form.scrollToField('name', { focus: true });
      return;
    }
    let body: unknown = values;
    const cover = coverFiles[0]?.originFileObj;
    if (cover) {
      const data = new FormData();
      data.append('pack', JSON.stringify(values));
      data.append('cover', cover);
      body = data;
    }
    templateSave.reset();
    generation.mutate({ path: '/quiz-packs', body }, { onSuccess: onClose });
  }

  async function saveTemplate(name: string, id?: string) {
    const values = await settings();
    if (!values) return;
    generation.reset();
    templateSave.mutate({ name, settings: values, id });
  }

  return <>
    <Modal open width={880} title="Составить квиз-пакет" onCancel={onClose} footer={
      <Space wrap>
        {editingTemplate && <Button loading={templateSave.isPending && !naming} disabled={generation.isPending}
          onClick={() => void saveTemplate(editingTemplate.name, editingTemplate.id)}>Обновить шаблон</Button>}
        <Button disabled={templateSave.isPending || generation.isPending} onClick={() => {
          templateSave.reset();
          setNaming(true);
        }}>Сохранить как шаблон</Button>
        <Button type="primary" loading={generation.isPending} disabled={templateSave.isPending} onClick={() => void generate()}>Создать пакет</Button>
      </Space>
    }>
      <Failure error={generation.error ?? (naming ? null : templateSave.error)} />
      <Form form={form} layout="vertical" initialValues={initialQuiz(template)} onValuesChange={changed => {
        if ('name' in changed) form.setFields([{ name: 'name', errors: [] }]);
      }}>
        <Form.Item name="name" label="Название пакета"><Input /></Form.Item>
        <Form.Item name="description" label="Описание пакета"><Input.TextArea autoSize /></Form.Item>
        <Row gutter={12}>
          <Col xs={24} sm={12}><Form.Item name="tags" label="Теги пакета">
            <Select mode="multiple" options={options} showSearch={{ optionFilterProp: 'label' }} />
          </Form.Item></Col>
          <Col xs={24} sm={12}><Form.Item name="artist_tag" label="Тег исполнителей">
            <Select allowClear options={options} showSearch={{ optionFilterProp: 'label' }} />
          </Form.Item></Col>
          <Col xs={24} sm={12}><Form.Item name="difficulty" label="Сложность пакета">
            <Select allowClear placeholder="Средняя" options={difficulties} />
          </Form.Item></Col>
          <Col xs={24} sm={12}><Form.Item label="Обложка пакета">
            <Upload accept="image/*" maxCount={1} fileList={coverFiles} beforeUpload={() => false} onChange={({ fileList }) => setCoverFiles(fileList)}>
              <Button>Выбрать изображение</Button>
            </Upload>
          </Form.Item></Col>
        </Row>
        <Collapse items={[
          { key: 'defaults', label: 'Общие настройки вопросов', children: <QuestionFields path={['defaults']} options={options} /> },
          { key: 'variants', label: 'Общие варианты вопросов', children: <>
            <Form.Item name="shuffling" label="Порядок вариантов"><Select allowClear placeholder="По очереди" options={orders} /></Form.Item>
            <Variants name={['maps']} options={options} order={order} />
          </> },
        ]} />
        <Typography.Title level={5}>Раунды{total !== undefined ? ` · ${total} вопросов` : ''}</Typography.Title>
        <Form.List name="rounds" rules={[{ validator: (_, items?: Round[]) =>
          items?.length ? Promise.resolve() : Promise.reject(new Error('Добавьте хотя бы один раунд')) }]}>
          {(fields, { add, remove, move }, { errors }) => <>
            <Collapse items={fields.map((field, index) => ({
              key: field.key,
              label: rounds?.[index]?.name || `Раунд ${index + 1}`,
              extra: <Space onClick={event => event.stopPropagation()}>
                <Button size="small" type="text" aria-label="Поднять раунд" icon={<ArrowUpOutlined />} disabled={index === 0} onClick={() => move(index, index - 1)} />
                <Button size="small" type="text" aria-label="Опустить раунд" icon={<ArrowDownOutlined />} disabled={index === fields.length - 1} onClick={() => move(index, index + 1)} />
                <Button size="small" type="text" danger aria-label="Убрать раунд" icon={<DeleteOutlined />} onClick={() => remove(index)} />
              </Space>,
              children: <RoundFields index={field.name} round={rounds?.[index]} form={form} options={options} order={order} />,
            }))} />
            <Form.ErrorList errors={errors} />
            <Dropdown menu={{
              items: [{ key: 'empty', label: 'Пустой раунд' }, ...Object.keys(presets).map(key => ({ key, label: ruleFor(key).name }))],
              onClick: ({ key }) => add(key === 'empty' ? { question_num: 10 } : {
                name: ruleFor(key).name, desc: ruleFor(key).instructions, question_num: 10, defaults: presets[key],
              }),
            }}>
              <Button type="dashed" icon={<PlusOutlined />} disabled={fields.length >= 10} style={{ marginTop: 8 }}>Добавить раунд</Button>
            </Dropdown>
          </>}
        </Form.List>
      </Form>
    </Modal>
    {naming && <Modal open title="Сохранить шаблон" onCancel={() => { templateSave.reset(); setNaming(false); }}
      onOk={() => nameForm.submit()} okText="Сохранить" confirmLoading={templateSave.isPending}>
      <Failure error={templateSave.error} />
      <Form form={nameForm} name="quiz-template-name" layout="vertical" clearOnDestroy onFinish={({ name }) => void saveTemplate(name)}>
        <Form.Item name="name" label="Название шаблона" rules={[{ required: true, whitespace: true }]}>
          <Input autoFocus />
        </Form.Item>
      </Form>
    </Modal>}
  </>;
}

export function QuizTemplateEditor({ options, onClose }: { options: TagOptions; onClose: () => void }) {
  const [choice, setChoice] = useState<QuizTemplate | 'empty'>();
  const templates = useQuery({
    queryKey: ['quiz-templates'],
    queryFn: ({ signal }) => request<QuizTemplate[]>('/quiz-templates', { signal }),
  });
  if (choice) return <Editor template={choice === 'empty' ? undefined : choice} options={options} onClose={onClose} />;
  return <Modal open title="Выберите шаблон" onCancel={onClose} footer={null}>
    <Failure error={templates.error} />
    <Space orientation="vertical" style={{ width: '100%' }}>
      <Button block onClick={() => setChoice('empty')}>Пустой</Button>
      {templates.isPending && <Typography.Text type="secondary">Загружаем шаблоны…</Typography.Text>}
      {templates.data?.map(template => <Button block key={template.id} onClick={() => setChoice(template)}>{template.name}</Button>)}
    </Space>
  </Modal>;
}
