import { Button, Space, Upload } from 'antd';
import type { UploadFile } from 'antd';
import { fileURL } from './api';

export function PackCoverField({ files, onChange, coverId, remove, onRemove }: {
  files: UploadFile[]; onChange: (files: UploadFile[]) => void; coverId?: string | null;
  remove?: boolean; onRemove?: (remove: boolean) => void;
}) {
  return <div className="quiz-field">
    <span>Обложка пакета</span>
    <Space align="start" wrap>
      {coverId && !remove && !files.length && <img className="quiz-current-cover" src={fileURL(coverId)} alt="Текущая обложка пакета" />}
      <Upload accept="image/*" maxCount={1} fileList={files} beforeUpload={() => false} onChange={({ fileList }) => {
        onChange(fileList);
        if (fileList.length) onRemove?.(false);
      }}>
        <Button>{coverId ? 'Заменить обложку' : 'Выбрать обложку'}</Button>
      </Upload>
      {coverId && onRemove && !files.length && <Button type="text" onClick={() => onRemove(!remove)}>
        {remove ? 'Вернуть обложку' : 'Убрать обложку'}
      </Button>}
    </Space>
  </div>;
}
