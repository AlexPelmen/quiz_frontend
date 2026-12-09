import { Alert, App, Button, Card, Flex, Form, InputNumber, Select, Space, Spin, Typography } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { date, formatCount, request, save } from './api';
import { PopularityAnalysis } from './PopularityAnalysis';
import { Failure, PageTitle, Status } from './shared';
import { useTags, type TagOption } from './Tags';

interface TargetRow {
  subscribers: number;
  tracks: number;
  albums: number;
}

interface AnalysisSettings {
  default: TargetRow[];
  tags: { tag_id: string; rows: TargetRow[] }[];
}

interface AnalysisRun {
  id: string;
  status: string;
  processed: number;
  fields: number;
  created_at: string;
  error?: string;
}

const settingsKey = ['analysis', 'settings'];
const runsKey = ['analysis', 'runs'];
const initialRow: TargetRow = { subscribers: 0, tracks: 1, albums: 1 };
const columns = [
  { field: 'subscribers', label: 'От скольких подписчиков', min: 0, max: Number.MAX_SAFE_INTEGER },
  { field: 'tracks', label: 'Треков', min: 1, max: 2147483647 },
  { field: 'albums', label: 'Альбомов', min: 1, max: 2147483647 },
] as const;

function TargetRows({ name }: { name: string | (string | number)[] }) {
  return <Form.List name={name}>
    {(fields, { add, remove }) => <>
      {fields.map((row) => <Flex key={row.key} align="start" gap="small" wrap>
        {columns.map(({ field, label, min, max }) => <Form.Item key={field} name={[row.name, field]} label={label}
          rules={[{ required: true, type: 'integer', min, max, message: 'Укажите целое число в допустимом диапазоне' }]}>
          <InputNumber min={min} max={max} precision={0} style={{ width: field === 'subscribers' ? 175 : 105 }} />
        </Form.Item>)}
        <Form.Item label="Действие">
          <Button danger disabled={fields.length <= 1} onClick={() => remove(row.name)}>Удалить строку</Button>
        </Form.Item>
      </Flex>)}
      <Button onClick={() => add({ tracks: 1, albums: 1 })}>Добавить порог</Button>
    </>}
  </Form.List>;
}

function RulesForm({ settings, tags }: { settings: AnalysisSettings; tags: TagOption[] }) {
  const [form] = Form.useForm<AnalysisSettings>();
  const client = useQueryClient();
  const { message } = App.useApp();
  const update = useMutation({
    mutationFn: (values: AnalysisSettings) => save<AnalysisSettings>('/analysis/settings', 'PUT', values),
    onSuccess: (value) => {
      client.setQueryData(settingsKey, value);
      form.setFieldsValue(value);
      message.success('Правила анализа сохранены');
    },
  });
  return <Form form={form} layout="vertical" initialValues={settings} disabled={update.isPending}
    onFinish={(value) => update.mutate(value)}>
    <Flex vertical gap="middle">
      <Failure error={update.error} />
      <Card size="small" title="Общая таблица"><TargetRows name="default" /></Card>
      <Typography.Text type="secondary">Если совпадает несколько тегов, используется первая таблица в списке.</Typography.Text>
      <Form.List name="tags">{(fields, { add, move, remove }) => <Flex vertical gap="middle">
        {fields.map((rule, index) => <Card key={rule.key} size="small" title="Таблица для тега">
          <Form.Item name={[rule.name, 'tag_id']} label="Тег" rules={[{ required: true, message: 'Выберите тег' }]}>
            <Select showSearch={{ optionFilterProp: 'label' }} options={tags.map(({ id, name }) => ({ value: id, label: name }))}
              labelRender={({ value, label }) => label ?? ('Тег недоступен (' + value + ')')} />
          </Form.Item>
          <TargetRows name={[rule.name, 'rows']} />
          <Flex wrap gap="small" style={{ marginTop: 16 }}>
            <Button disabled={index === 0} onClick={() => move(index, index - 1)}>Выше</Button>
            <Button disabled={index === fields.length - 1} onClick={() => move(index, index + 1)}>Ниже</Button>
            <Button danger onClick={() => remove(rule.name)}>Убрать таблицу</Button>
          </Flex>
        </Card>)}
        <div><Button disabled={!tags.length} onClick={() => add({ rows: [initialRow] })}>Добавить таблицу для тега</Button></div>
      </Flex>}</Form.List>
      <div><Button type="primary" htmlType="submit" loading={update.isPending}>Сохранить правила</Button></div>
    </Flex>
  </Form>;
}

export function Analysis() {
  const client = useQueryClient();
  const rules = useQuery({
    queryKey: settingsKey, queryFn: ({ signal }) => request<AnalysisSettings>('/analysis/settings', { signal }),
    refetchOnWindowFocus: false,
  });
  const tags = useTags();
  const runs = useQuery({
    queryKey: runsKey, queryFn: ({ signal }) => request<AnalysisRun[]>('/analysis/runs?limit=1', { signal }),
    refetchInterval: 3000,
  });
  const latest = runs.data?.[0];
  const busy = latest?.status === 'running' || latest?.status === 'pending';
  const start = useMutation({
    mutationFn: () => save<AnalysisRun>('/analysis/runs', 'POST'),
    onSuccess: (run) => {
      client.setQueryData(runsKey, [run]);
      void client.invalidateQueries({ queryKey: runsKey });
    },
  });
  return <>
    <PageTitle title="Анализ" subtitle="Популярность каталога и цели импорта.">
      <Button type="primary" disabled={busy || runs.isPending} loading={start.isPending} onClick={() => start.mutate()}>
        Запустить анализ
      </Button>
    </PageTitle>
    <Failure error={tags.error} />
    <PopularityAnalysis tags={tags.data ?? []} tagsLoading={tags.isPending} />
    <Failure error={runs.error || start.error} />
    <Card size="small" title="Последний запуск" style={{ marginBottom: 16 }} loading={runs.isPending}>
      {latest ? <Flex vertical gap="small">
        <Space wrap><Status value={latest.status} /><span>{date(latest.created_at)}</span></Space>
        <Space wrap><span>Обработано {formatCount(latest.processed)}</span><span>Изменено целей у {formatCount(latest.fields)} исполнителей</span></Space>
        {latest.error && <Alert showIcon type="error" title={latest.error} />}
      </Flex> : <Typography.Text type="secondary">Анализ ещё не запускался</Typography.Text>}
    </Card>
    <Failure error={rules.error} />
    {(rules.isPending || tags.isPending) && <Spin />}
    {rules.data && tags.data && <RulesForm settings={rules.data} tags={tags.data} />}
  </>;
}
