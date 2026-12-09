import { useState } from 'react';
import { Button, Popconfirm, Space, Table, Tabs, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { request } from './api';
import { Failure, PageTitle, useAction } from './shared';
import type { CatalogResource } from './CatalogDetail';

interface BlacklistEntry {
  id: string;
  name: string;
  artist_name?: string;
  yt_music_id?: string;
  genius_id?: number;
  musicbrainz_id?: string;
}

const kinds: { key: CatalogResource; label: string }[] = [
  { key: 'tracks', label: 'Треки' },
  { key: 'artists', label: 'Исполнители' },
  { key: 'albums', label: 'Альбомы' },
];

export function Blacklist() {
  const [kind, setKind] = useState<CatalogResource>('tracks');
  const action = useAction();
  const path = `/blacklist/${kind}`;
  const list = useQuery({ queryKey: ['blacklist', kind], queryFn: ({ signal }) => request<BlacklistEntry[]>(path, { signal }) });

  return <>
    <PageTitle title="Чёрный список" subtitle="Записи, которые парсер пропускает при импорте." />
    <Failure error={list.error || action.error} />
    <Tabs activeKey={kind} items={kinds} onChange={key => {
      action.reset();
      setKind(key as CatalogResource);
    }} />
    <div className="panel">
      <Table<BlacklistEntry> key={kind} rowKey="id" loading={list.isPending} dataSource={list.data}
        pagination={{ defaultPageSize: 25, hideOnSinglePage: true }}
        locale={{ emptyText: 'Список пуст' }} scroll={{ x: 620 }} columns={[
          { title: 'Название', dataIndex: 'name' },
          ...(kind === 'artists' ? [] : [{ title: 'Исполнитель', dataIndex: 'artist_name' }]),
          { title: 'Идентификаторы', render: (_, item) => <Space direction="vertical" size={2}>
            {item.yt_music_id && <Typography.Text>YouTube Music · {item.yt_music_id}</Typography.Text>}
            {item.genius_id != null && <Typography.Text>Genius · {item.genius_id}</Typography.Text>}
            {item.musicbrainz_id && <Typography.Text>MusicBrainz · {item.musicbrainz_id}</Typography.Text>}
          </Space> },
          { title: 'Действие', render: (_, row) => <Popconfirm title="Удалить из чёрного списка?"
            description="Парсер снова сможет импортировать эту запись." okText="Удалить"
            onConfirm={() => action.mutateAsync({ path: `${path}/${row.id}`, method: 'DELETE' })}>
            <Button danger disabled={action.isPending}>Удалить</Button>
          </Popconfirm> },
        ]} />
    </div>
  </>;
}
