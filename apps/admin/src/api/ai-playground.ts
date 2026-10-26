import { useAuthStore } from '../stores/auth';

export interface ChatMessage {
  role: string;
  content: string;
}

export interface StreamChatParams {
  modelId: string;
  messages: ChatMessage[];
}

export const streamChat = async (
  params: StreamChatParams,
  onChunk: (content: string) => void,
  onDone: () => void,
  onError: (error: string) => void,
) => {
  const token = useAuthStore.getState().accessToken;

  try {
    const response = await fetch('/api/v1/ai/playground/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });

    if (!response.ok) {
      onError(`请求失败: ${response.status}`);
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      onError('无法读取响应流');
      return;
    }

    const decoder = new TextDecoder();
    // SSE 的一条事件是一行 `data: {...}`，但网络分片可能把一个 JSON 劈成两半。
    // 必须按空行切事件并保留残余，否则会丢字（表现为回答中间突然少几个字）。
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split('\n\n');
      // 最后一段可能是不完整的事件，留到下一次拼接
      buffer = events.pop() ?? '';

      for (const event of events) {
        for (const line of event.split('\n')) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6).trim();
          if (data === '[DONE]') {
            onDone();
            return;
          }
          try {
            const parsed = JSON.parse(data);
            if (parsed.error) {
              onError(parsed.error);
              return;
            }
            if (parsed.content) {
              onChunk(parsed.content);
            }
          } catch {
            // 单条事件解析失败不该中断整段输出
          }
        }
      }
    }

    onDone();
  } catch (err) {
    onError((err as Error).message || '未知错误');
  }
};
