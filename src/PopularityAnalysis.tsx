import { useState } from 'react';
import { Card, Empty, Flex, Form, InputNumber, Select, Spin, Tooltip, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { formatCount, request } from './api';
import { Failure } from './shared';
import type { TagOption } from './Tags';
import './popularityAnalysis.css';

type EntityKind = 'track' | 'artist' | 'album';
type Metric = 'yt_plays' | 'yt_subs';

interface PopularityPoint {
  rank: number;
  name: string;
  artist_name?: string;
  yt_plays?: number;
  yt_subs?: number;
}

interface PopularitySample {
  total: number;
  unrated: number;
  max_plays?: number;
  max_subs?: number;
  offset: number;
  max_offset: number;
  points: PopularityPoint[];
}

const kinds: { value: EntityKind; label: string }[] = [
  { value: 'track', label: 'Треки' },
  { value: 'artist', label: 'Исполнители' },
  { value: 'album', label: 'Альбомы' },
];
const metrics: { value: Metric; label: string }[] = [
  { value: 'yt_plays', label: 'Прослушивания' },
  { value: 'yt_subs', label: 'Подписчики' },
];
const defaultOffset = 1;
const compactCount = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 });

function PopularityChart({ sample, metric, label }: { sample: PopularitySample; metric: Metric; label: string }) {
  const maximum = Math.max(4, (metric === 'yt_subs' ? sample.max_subs : sample.max_plays) ?? 0);
  const x = (rank: number) => sample.total === 1 ? 50 : 100 * (rank - 1) / (sample.total - 1);
  const y = (value: number) => 100 * (1 - value / maximum);
  const ranks = new Set([1, Math.round((sample.total + 1) / 2), sample.total]);
  const levels = Array.from({ length: 5 }, (_, i) => Math.round(i * maximum / 4));
  const coordinates = sample.points.map(point => x(point.rank));
  return <div className="popularity-chart" role="group" aria-label="График популярности">
    <Typography.Text type="secondary" className="popularity-metric">{label}</Typography.Text>
    <div className="popularity-axis" aria-hidden="true">
      {levels.map(value => <span key={value} style={{ top: `${y(value)}%` }}>{compactCount.format(value)}</span>)}
    </div>
    <div className="popularity-plot">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {levels.map(value => <line key={value} x1={0} x2={100} y1={y(value)} y2={y(value)}
          className="popularity-gridline" vectorEffect="non-scaling-stroke" />)}
        <polyline points={sample.points.map((point, i) => `${coordinates[i]},${y(point[metric] ?? 0)}`).join(' ')}
          className="popularity-line" vectorEffect="non-scaling-stroke" />
      </svg>
      {sample.points.map((point, i) => {
        const position = coordinates[i];
        const left = i === 0 ? 0 : (coordinates[i - 1] + position) / 2;
        const right = i === coordinates.length - 1 ? 100 : (position + coordinates[i + 1]) / 2;
        const name = point.artist_name ? `${point.artist_name} — ${point.name}` : point.name;
        const details = `Место ${formatCount(point.rank)} · ${formatCount(point[metric])}`;
        return <Tooltip key={point.rank} trigger={['hover', 'focus', 'click']} title={<>
          <strong>{name}</strong><br />{details}
        </>}>
          <button type="button" className="popularity-point" aria-label={`${name}. ${details}`}
            style={{ left: `${left}%`, width: `${right - left}%` }}>
            <span style={{ left: `${100 * (position - left) / (right - left)}%`, top: `${y(point[metric] ?? 0)}%` }} />
          </button>
        </Tooltip>;
      })}
    </div>
    <div className="popularity-ranks" aria-hidden="true">
      {[...ranks].map(rank => <span key={rank} style={{ left: `${x(rank)}%` }}>{compactCount.format(rank)}</span>)}
    </div>
    <Typography.Text type="secondary" className="popularity-rank-label">Место в рейтинге</Typography.Text>
  </div>;
}

export function PopularityAnalysis({ tags, tagsLoading }: { tags: TagOption[]; tagsLoading: boolean }) {
  const [kind, setKind] = useState<EntityKind>('track');
  const [artistMetric, setArtistMetric] = useState<Metric>('yt_plays');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [offset, setOffset] = useState(defaultOffset);
  const metric = kind === 'artist' ? artistMetric : 'yt_plays';
  const filters = new URLSearchParams({ kind, metric });
  [...selectedTags].sort().forEach(tag => filters.append('tag', tag));
  const series = useQuery({
    queryKey: ['analysis', 'popularity', filters.toString(), offset],
    queryFn: ({ signal }) => request<PopularitySample>(`/analysis/popularity?${filters}&offset=${offset}`, { signal }),
    placeholderData: (previous, query) => query?.queryKey[2] === filters.toString() ? previous : undefined,
  });
  const sample = series.data;
  const metricLabel = metric === 'yt_subs' ? 'Подписчики YouTube Music'
    : kind === 'artist' ? 'Аудитория YouTube Music' : 'Прослушивания YouTube Music';

  return <Card className="popularity-card" size="small" title="Популярность каталога">
    <Form component={false} layout="vertical">
      <div className={kind === 'artist' ? 'popularity-filters popularity-filters-artist' : 'popularity-filters'}>
        <Form.Item label="Материал" htmlFor="popularity-kind">
          <Select id="popularity-kind" value={kind} options={kinds} onChange={(value) => {
            setKind(value);
            setOffset(defaultOffset);
          }} />
        </Form.Item>
        {kind === 'artist' && <Form.Item label="Метрика" htmlFor="popularity-metric">
          <Select id="popularity-metric" value={artistMetric} options={metrics} onChange={(value) => {
            setArtistMetric(value);
            setOffset(defaultOffset);
          }} />
        </Form.Item>}
        <Form.Item label="Теги" htmlFor="popularity-tags" extra="Будут выбраны объекты со всеми указанными тегами.">
          <Select id="popularity-tags" mode="multiple" allowClear placeholder="Весь каталог" value={selectedTags}
            loading={tagsLoading} options={tags.map(({ name }) => ({ label: name, value: name }))}
            showSearch={{ optionFilterProp: 'label' }} onChange={values => {
              setSelectedTags(values);
              setOffset(defaultOffset);
            }} />
        </Form.Item>
        <Form.Item label="Смещение" htmlFor="popularity-offset"
          extra={sample?.max_offset ? `0–${formatCount(sample.max_offset)}` : undefined}>
          <InputNumber id="popularity-offset" min={0} max={sample?.max_offset ?? 0} precision={0}
            value={series.isPlaceholderData ? offset : sample?.offset ?? offset} disabled={!sample?.max_offset}
            onChange={value => { if (value !== null) setOffset(value); }} />
        </Form.Item>
      </div>
    </Form>
    <Failure error={series.error} />
    <Spin spinning={series.isFetching}>
      {sample ? <Flex vertical gap="middle">
        <Typography.Text type="secondary" aria-live="polite">
          {formatCount(sample.points.length)} из {formatCount(sample.total)} с метрикой
          {sample.unrated > 0 && ` · Без данных: ${formatCount(sample.unrated)}`}
        </Typography.Text>
        {sample.points.length > 0
          ? <PopularityChart key={`${filters}&${sample.offset}`} sample={sample} metric={metric} label={metricLabel} />
          : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Нет объектов с известной популярностью" />}
      </Flex> : series.isPending && <div className="popularity-loading" />}
    </Spin>
  </Card>;
}
