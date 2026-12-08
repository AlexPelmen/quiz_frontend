import { useState } from 'react';
import { Button, Card, Collapse, Drawer, Form, Input, Modal, Popconfirm, Space, Table, Tag, Typography } from 'antd';
import type { UploadFile } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { date, fileURL, formatCount, request } from './api';
import { clueForQuestion, questionAudioURL, questionCoverURL, ruleFor } from './quiz';
import type { QuizPack, QuizPackSummary, QuizStatus } from './quiz';
import { Failure, PageTitle, Refresh, useAction } from './shared';
import { useTags } from './Tags';
import { QuizTemplateEditor } from './QuizTemplateEditor';
import { PackCoverField } from './PackCoverField';
import { getCover, packBody } from './quizSettings';

const statusLabels = { new: 'В очереди', pending: 'Подготовка', ready: 'Готово' };
const statusColors = { new: 'default', pending: 'processing', ready: 'success' };
const isPreparing = (pack: QuizPackSummary) => pack.status !== 'ready' && !pack.clip_error;

function PreparationStatus({ status }: { status: QuizStatus }) {
  return <Tag color={statusColors[status]}>{statusLabels[status]}</Tag>;
}

export function Packs() {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<QuizPackSummary | null>(null);
  const [creating, setCreating] = useState(false);
  const [coverFiles, setCoverFiles] = useState<UploadFile[]>([]);
  const [removeCover, setRemoveCover] = useState(false);
  const [form] = Form.useForm<{ name: string; description: string }>();
  const action = useAction();
  const retry = useAction();
  const tags = useTags();
  const tagOptions = tags.data?.map(tag => ({ value: tag.name, label: tag.name }));
  const query = useQuery({
    queryKey: ['quiz-packs', page],
    queryFn: ({ signal }) => request<QuizPackSummary[]>(`/quiz-packs?limit=20&offset=${(page - 1) * 20}`, { signal }),
    refetchInterval: ({ state }) => state.data?.some(isPreparing) ? 2000 : false,
  });
  const count = useQuery({ queryKey: ['quiz-packs', 'count'], queryFn: ({ signal }) => request<{ count: number }>('/quiz-packs/count', { signal }) });
  const detail = useQuery({
    queryKey: ['quiz-pack', selected], queryFn: ({ signal }) => request<QuizPack>(`/quiz-packs/${selected}`, { signal }),
    enabled: !!selected, refetchInterval: ({ state }) => state.data && isPreparing(state.data) ? 2000 : false,
  });
  const edit = (pack: QuizPackSummary) => {
    action.reset();
    form.resetFields();
    form.setFieldsValue({ name: pack.name, description: pack.description });
    setCoverFiles([]);
    setRemoveCover(false);
    setEditing(pack);
  };
  const preparation = (pack: QuizPackSummary) => <Space orientation="vertical" size={4}>
    {pack.clip_error ? <Typography.Text type="danger">{pack.clip_error}</Typography.Text> : <PreparationStatus status={pack.status} />}
    {pack.clips_total > 0 && <Typography.Text type="secondary">Клипы загружены · {pack.clips_ready} из {pack.clips_total}</Typography.Text>}
    {pack.clip_error && <Button size="small" loading={retry.isPending && retry.variables.path === `/quiz-packs/${pack.id}/retry-clips`}
      onClick={() => retry.mutate({ path: `/quiz-packs/${pack.id}/retry-clips` })}>Повторить подготовку</Button>}
  </Space>;
  return <><PageTitle title="Квиз-пакеты" subtitle="До 100 вопросов · без повторов исполнителей"><Refresh onClick={() => void query.refetch()} /><Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>Создать пакет</Button></PageTitle>
    <Failure error={query.error || count.error || tags.error} /><div className="panel"><div className="table-total">Всего: {count.data?.count?.toLocaleString('ru-RU') ?? '—'}</div><Table<QuizPackSummary> rowKey="id" loading={query.isPending} dataSource={query.data} scroll={{ x: 740 }} pagination={{ current: page, pageSize: 20, total: count.data?.count, showSizeChanger: false, onChange: setPage }} columns={[
      { title: 'Пакет', dataIndex: 'name', render: (name, row) => <Button type="link" onClick={() => setSelected(row.id)}>{name}</Button> },
      { title: 'Описание', dataIndex: 'description' }, { title: 'Создан', dataIndex: 'created_at', render: date },
      { title: 'Подготовка', render: (_, row) => preparation(row) },
      { title: 'Действия', render: (_, row) => <Space><Button onClick={() => edit(row)}>Изменить</Button><Popconfirm title="Удалить пакет?" onConfirm={() => action.mutateAsync({ path: `/quiz-packs/${row.id}`, method: 'DELETE' })}><Button danger>Удалить</Button></Popconfirm></Space> },
    ]} /></div>
    {creating && <QuizTemplateEditor options={tagOptions ?? []} onClose={() => setCreating(false)}
      onCreated={id => { setCreating(false); setSelected(id); }} />}
    <Modal open={!!editing} title="Обложка и описание" zIndex={1100} onCancel={() => setEditing(null)} onOk={() => form.submit()} confirmLoading={action.isPending}>
      <Failure error={action.error} />
      <Form form={form} layout="vertical" onFinish={({ name, description }) => {
        const body = packBody({ name, description, remove_cover: removeCover }, getCover(coverFiles));
        if (editing) action.mutate({ path: `/quiz-packs/${editing.id}`, method: 'PATCH', body },
          { onSuccess: () => setEditing(null) });
      }}>
        <Form.Item name="name" label="Название" rules={[{ required: true, whitespace: true }]}><Input /></Form.Item>
        <Form.Item name="description" label="Описание"><Input.TextArea /></Form.Item>
        <PackCoverField files={coverFiles} onChange={setCoverFiles} coverId={editing?.cover_download_id}
          remove={removeCover} onRemove={setRemoveCover} />
      </Form>
    </Modal>
    <Drawer open={!!selected} title={detail.data?.name || 'Пакет'} onClose={() => setSelected(null)} size="large" loading={detail.isPending}
      extra={detail.data && <Button onClick={() => edit(detail.data)}>Обложка и описание</Button>}>
      <Failure error={detail.error} /><p>{String(detail.data?.description || '')}</p>
      {detail.data?.cover_download_id && <img className="quiz-current-cover" src={fileURL(detail.data.cover_download_id)} alt="Обложка пакета" />}
      {detail.data && <div>{preparation(detail.data)}</div>}
      <Collapse items={detail.data?.rounds?.map(round => ({ key: round.id, label: `Раунд ${round.number} · ${round.name || ruleFor(round.type).name}`, children: round.questions.map(q => {
        if (q.deleted) return <Card key={q.id} size="small" className="question" title={`${q.number}. ${q.primary_text}`} />;
        const hint = clueForQuestion(q, round.type);
        return <Card key={q.id} size="small" className="question" title={`${q.number}. ${q.primary_text}`} extra={<PreparationStatus status={q.status} />}>
          {hint && <p style={{ whiteSpace: 'pre-line' }}>{hint}</p>}
          {(q.kind || round.type) === 'artist_by_cover' && selected
            ? <img className="cover" src={questionCoverURL(selected, q.number)} alt="Обложка с масками" />
            : q.image_download_id && <img className="cover" src={fileURL(q.image_download_id)} alt="Изображение вопроса" />}
          {selected && q.sound_download_id && q.status === 'ready' && <><audio controls preload="none" src={questionAudioURL(selected, q.number)} /><div className="muted">Фрагмент: {q.trackStartSec?.toFixed(1)}–{q.trackFinishSec?.toFixed(1)} сек.</div></>}
          <div className="muted">
            <Typography.Text type="secondary">Метрики на момент создания</Typography.Text>
            {q.answer_info?.material_plays?.length
              ? q.answer_info.material_plays.map((metric, i) => <div key={i}>
                {metric.name} · {metric.kind === 'artist' ? 'Аудитория YouTube Music' : 'Прослушивания'} · {metric.yt_plays == null ? 'Нет данных' : formatCount(metric.yt_plays)}
              </div>)
              : <div>Нет данных</div>}
          </div>
          <details><summary>Показать ответ</summary><p>{q.answer}</p>{!!q.answer_info?.artist && q.answer_info.artist !== q.answer && <p>Исполнитель: {String(q.answer_info.artist)}</p>}{!!q.answer_info?.track && q.answer_info.track !== q.answer && <p>Трек: {String(q.answer_info.track)}</p>}{!!q.answer_info?.album && <p>Альбом: {String(q.answer_info.album)}</p>}</details>
        </Card>;
      }) }))} />
    </Drawer>
  </>;
}

