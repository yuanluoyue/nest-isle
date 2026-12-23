import { useState, useEffect, useRef, useCallback } from 'react';
import { Modal, Input, Empty, Spin, Tag, Typography } from '../ui';
import { SearchOutlined, DeleteOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { globalSearch, getSearchHistory, clearSearchHistory } from '../../api/search';
import type { SearchItem, SearchHistoryItem } from '../../types/api';

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
}

const providerLabel: Record<string, string> = {
  menu: '菜单',
  user: '用户',
  form: '表单',
  prompt: '提示词',
};

const SearchModal = ({ open, onClose }: SearchModalProps) => {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState<SearchItem[]>([]);
  const [history, setHistory] = useState<SearchHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<any>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const data = await getSearchHistory();
      setHistory(data);
    } catch {
      // ignore
    }
  }, []);

  // 打开时聚焦输入框 + 加载历史
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100);
      loadHistory();
    } else {
      setKeyword('');
      setResults([]);
    }
  }, [open, loadHistory]);

  // 防抖搜索
  const doSearch = useCallback((kw: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!kw.trim()) {
      setResults([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await globalSearch(kw.trim());
        setResults(data);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setKeyword(val);
    doSearch(val);
  };

  const handleHistoryClick = (kw: string) => {
    setKeyword(kw);
    doSearch(kw);
    inputRef.current?.focus();
  };

  const handleResultClick = (item: SearchItem) => {
    navigate(item.url);
    onClose();
  };

  const handleClearHistory = async () => {
    try {
      await clearSearchHistory();
      setHistory([]);
    } catch {
      // ignore
    }
  };

  const showHistory = !keyword.trim() && history.length > 0;

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      closable={false}
      width={560}
      className="console-search-modal"
      styles={{ body: { padding: '16px 20px 20px' } }}
    >
      <Input
        ref={inputRef}
        prefix={<SearchOutlined style={{ color: 'var(--text-faint)' }} />}
        suffix={
          <Typography.Text keyboard className="small">
            Ctrl K
          </Typography.Text>
        }
        placeholder="搜索菜单、用户、表单、提示词..."
        value={keyword}
        onChange={handleInputChange}
        size="large"
        allowClear
      />

      {loading && (
        <div className="console-search-modal__empty">
          <Spin />
        </div>
      )}

      {!loading && keyword.trim() && results.length === 0 && (
        <div className="console-search-modal__empty">未找到相关结果</div>
      )}

      {!loading && keyword.trim() && results.length > 0 && (
        <div className="console-search-modal__results">
          {results.map((item) => (
            <button
              key={`${item.provider}-${item.url}-${item.title}`}
              type="button"
              className="console-search-modal__item"
              onClick={() => handleResultClick(item)}
            >
              <span>
                <span>{item.title}</span>
                {item.subtitle || item.description ? (
                  <span
                    className="faint small"
                    style={{ display: 'block', marginTop: 2 }}
                  >
                    {item.subtitle ?? item.description}
                  </span>
                ) : null}
              </span>
              <Tag style={{ marginInlineEnd: 0 }}>
                {providerLabel[item.provider] ?? item.provider}
              </Tag>
            </button>
          ))}
        </div>
      )}

      {showHistory && (
        <div style={{ marginTop: 14 }}>
          <div className="row-between" style={{ marginBottom: 8 }}>
            <Typography.Text type="secondary" className="small">
              搜索历史
            </Typography.Text>
            <Typography.Link onClick={handleClearHistory} className="small">
              <DeleteOutlined /> 清空
            </Typography.Link>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {history.map((item) => (
              <Tag
                key={item.id}
                style={{ cursor: 'pointer', marginInlineEnd: 0 }}
                onClick={() => handleHistoryClick(item.keyword)}
              >
                {item.keyword}
              </Tag>
            ))}
          </div>
        </div>
      )}

      {!keyword.trim() && !showHistory && (
        <div className="console-search-modal__empty">
          <Empty description="输入关键字开始搜索" />
        </div>
      )}
    </Modal>
  );
};

export default SearchModal;
